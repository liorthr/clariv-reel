"""Outils communs voix : Edge TTS (2 rôles : Léo et l'interlocuteur), ffmpeg, contrôle d'identité de la voix.

Le service Edge TTS peut, sous charge, renvoyer SANS ERREUR la voix par défaut (constaté le 2026-12-03 :
3 voix féminines demandées, 3 fois l'audio de fr-FR-DeniseNeural). Chaque synthèse est donc vérifiée :
hauteur médiane (F0) dans la plage attendue pour le rôle, sinon nouvel essai, puis échec propre.
"""
import asyncio, json, os, ssl, subprocess, time
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
VOICE = json.loads((ROOT / "config/voice.json").read_text())
SR = int(VOICE["sample_rate"])


def role(name: str) -> dict:
    return VOICE["roles"][name]


def _patch_ssl():
    # Respecte SSL_CERT_FILE (proxys d'entreprise / bacs à sable). Sans effet en CI.
    ca = os.environ.get("SSL_CERT_FILE")
    if ca and os.path.exists(ca):
        import edge_tts.communicate as c
        c._SSL_CTX = ssl.create_default_context(cafile=ca)


async def _edge(text: str, out_mp3: Path, r: dict):
    import edge_tts
    _patch_ssl()
    com = edge_tts.Communicate(
        text, r["voice"], rate=r.get("rate", "+0%"), pitch=r.get("pitch", "+0Hz"),
        boundary="WordBoundary", proxy=os.environ.get("HTTPS_PROXY") or None,
    )
    words, audio = [], bytearray()
    async for ch in com.stream():
        if ch["type"] == "audio":
            audio += ch["data"]
        elif ch["type"] == "WordBoundary":
            s = ch["offset"] / 1e7
            words.append({"text": ch["text"], "start": round(s, 3), "end": round(s + ch["duration"] / 1e7, 3)})
    if not audio or not words:
        raise RuntimeError("Edge TTS a renvoyé un flux vide")
    out_mp3.write_bytes(bytes(audio))
    return words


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


def check_identity(mp3: Path, r: dict) -> float:
    f0 = median_f0(decode(mp3))
    lo, hi = r["f0_range"]
    if not (lo <= f0 <= hi):
        raise RuntimeError(f"voix suspecte : F0 médiane {f0:.0f} Hz hors [{lo}, {hi}] pour {r['voice']} (repli silencieux du service ?)")
    return f0


def synthesize(text: str, out_mp3: Path, role_name: str = "leo", attempts: int = 4):
    """Synthèse avec la voix figée du rôle, contrôle d'identité. Essais avec backoff, puis échec propre (aucun repli)."""
    if VOICE["engine"] != "edge-tts":
        raise SystemExit(f"Moteur {VOICE['engine']} non géré.")
    r = role(role_name)
    last = None
    for i in range(attempts):
        try:
            words = asyncio.run(_edge(text, out_mp3, r))
            check_identity(out_mp3, r)
            return words
        except Exception as e:  # noqa
            last = e
            print(f"[tts] {role_name} essai {i + 1}/{attempts} échoué : {type(e).__name__}: {e}")
            time.sleep(3 * (i + 1))
    raise SystemExit(f"[tts] ÉCHEC Edge TTS ({role_name}) après {attempts} essais ({last}). Pas de repli de voix.")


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
