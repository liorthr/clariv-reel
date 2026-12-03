"""Outils communs voix : Qwen3-TTS (Apache-2.0, local, gratuit, sans compte), ffmpeg, contrôles.

Deux voix figées (config/voice.json -> roles) : chaque réplique est clonée à partir d'une référence de ~6 s
(assets/voices/<rôle>.wav), voix synthétiques conçues par description : aucune personne réelle n'est imitée.
Les modèles neuronaux peuvent sauter, répéter ou inventer des mots : chaque réplique est donc
1. transcrite par faster-whisper et comparée au texte demandé (score >= asr.min_score) ;
2. contrôlée en hauteur (F0 médiane dans la plage du rôle : pas de dérive de timbre) ;
sinon nouvel essai (graine différente), puis échec propre. La transcription donne aussi l'horodatage mot à mot
des sous-titres.
"""
import json, subprocess, sys, time
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
VOICE = json.loads((ROOT / "config/voice.json").read_text())
SR = int(VOICE["sample_rate"])
_tts = None
_prompts = {}


def role(name: str) -> dict:
    return VOICE["roles"][name]


def decode(path: Path, sr: int = SR, channels: int = 1) -> np.ndarray:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", str(channels), "-ar", str(sr), "-"],
                         capture_output=True, check=True).stdout
    a = np.frombuffer(raw, dtype=np.float32).copy()
    return a.reshape(-1, channels) if channels > 1 else a


def median_f0(x: np.ndarray, sr: int = SR) -> float:
    """Hauteur médiane des trames voisées (autocorrélation), en Hz. Suffit à distinguer les voix retenues."""
    n, hop = int(0.04 * sr), int(0.02 * sr)
    lo, hi = int(sr / 350), int(sr / 70)
    rms_all = np.sqrt(np.mean(x ** 2)) + 1e-9
    f0s = []
    for i in range(0, len(x) - n, hop):
        f = x[i:i + n] * np.hanning(n)
        if np.sqrt(np.mean(f ** 2)) < 0.5 * rms_all:
            continue
        ac = np.correlate(f, f, "full")[n - 1:]
        if ac[0] <= 0:
            continue
        k = lo + int(np.argmax(ac[lo:hi]))
        if ac[k] / ac[0] > 0.45:
            f0s.append(sr / k)
    return float(np.median(f0s)) if f0s else 0.0


def check_identity(path: Path, role_name: str) -> float:
    f0 = median_f0(decode(path))
    lo, hi = role(role_name)["f0_range"]
    if not (lo <= f0 <= hi):
        raise RuntimeError(f"timbre suspect : F0 médiane {f0:.0f} Hz hors [{lo}, {hi}] pour {role_name}")
    return f0


def _model():
    global _tts
    if _tts is None:
        import torch
        from huggingface_hub import snapshot_download
        from qwen_tts import Qwen3TTSModel
        m = VOICE["model"]
        path = snapshot_download(m["repo"], revision=m["revision"])
        _tts = Qwen3TTSModel.from_pretrained(path, device_map="cpu", dtype=torch.float32)
    return _tts


def _prompt(role_name: str):
    if role_name not in _prompts:
        r = role(role_name)
        _prompts[role_name] = _model().create_voice_clone_prompt(ref_audio=str(ROOT / r["ref_audio"]), ref_text=r["ref_text"])
    return _prompts[role_name]


def synthesize(text: str, out_wav: Path, role_name: str = "leo", attempts: int | None = None):
    """Synthèse avec la voix figée du rôle + contrôles (texte, timbre). Renvoie les mots horodatés (s).
    Essais avec graines différentes, puis échec propre (aucun repli sur une autre voix)."""
    if VOICE["engine"] != "qwen3-tts":
        raise SystemExit(f"Moteur {VOICE['engine']} non géré.")
    import soundfile as sf
    import torch
    sys.path.insert(0, str(Path(__file__).parent))
    import asr_check
    attempts = attempts or int(VOICE.get("attempts", 4))
    min_score = float(VOICE["asr"]["min_score"])
    last = None
    for i in range(attempts):
        try:
            torch.manual_seed(1234 + 7919 * i)
            t0 = time.time()
            w, sr = _model().generate_voice_clone(text=text, language="French", voice_clone_prompt=_prompt(role_name))
            sf.write(out_wav, w[0], sr)
            words = asr_check.transcribe(str(out_wav))
            sc = asr_check.score(text, words)
            if sc < min_score:
                raise RuntimeError(f"texte non conforme (score {sc:.2f}) : « {' '.join(x['text'] for x in words)} »")
            check_identity(out_wav, role_name)
            print(f"[tts] {role_name} {len(w[0]) / sr:.1f} s en {time.time() - t0:.0f} s, score {sc:.2f}", flush=True)
            return words
        except Exception as e:  # noqa
            last = e
            print(f"[tts] {role_name} essai {i + 1}/{attempts} rejeté : {type(e).__name__}: {e}", flush=True)
    raise SystemExit(f"[tts] ÉCHEC ({role_name}) après {attempts} essais ({last}). Pas de repli de voix.")


def ff(*args):
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *args], check=True)


def duration(path: Path) -> float:
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                       capture_output=True, text=True, check=True)
    return float(r.stdout.strip())


def normalize_to_wav(src: Path, dst: Path, trim=True):
    """Normalise à ~-16 LUFS, mono 48 kHz, retire les silences de début et de fin."""
    af = f"loudnorm=I={VOICE['target_lufs']}:TP={VOICE['true_peak_db']}:LRA=11"
    if trim:
        cut = "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05"
        af = f"{cut},areverse,{cut},areverse,{af}"
    ff("-i", str(src), "-af", af, "-ar", str(SR), "-ac", "1", str(dst))
