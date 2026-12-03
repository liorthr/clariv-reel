"""Contrôle par reconnaissance vocale (faster-whisper, MIT, local) :
1. la voix générée dit bien le texte demandé (les modèles neuronaux peuvent sauter ou inventer des mots) ;
2. horodatage mot à mot pour les sous-titres (remplace les WordBoundary d'Edge TTS).
Usage : python scripts/asr_check.py fichier.wav "texte attendu" [...]
"""
import json, re, sys, unicodedata
from difflib import SequenceMatcher
from pathlib import Path

_model = None


def model():
    global _model
    if _model is None:
        from faster_whisper import WhisperModel
        cfg = json.loads((Path(__file__).resolve().parent.parent / "config/voice.json").read_text())["asr"]
        _model = WhisperModel(cfg["repo"], device="cpu", compute_type="int8", revision=cfg["revision"])
    return _model


def norm(s: str) -> list[str]:
    s = unicodedata.normalize("NFD", s.lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.findall(r"[a-z0-9]+", s.replace("'", " ").replace("’", " "))


def load16k(path: str):
    """Décodage par ffmpeg en 16 kHz mono (évite la dépendance à la version de PyAV)."""
    import subprocess
    import numpy as np
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "1", "-ar", "16000", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def transcribe(path: str):
    segs, _ = model().transcribe(load16k(path), language="fr", word_timestamps=True, beam_size=5, vad_filter=False)
    words = []
    for s in segs:
        for w in s.words:
            words.append({"text": w.word.strip(), "start": round(float(w.start), 3), "end": round(float(w.end), 3)})
    return words


def score(expected: str, words) -> float:
    a, b = norm(expected), norm(" ".join(w["text"] for w in words))
    return SequenceMatcher(None, a, b).ratio()


if __name__ == "__main__":
    args = sys.argv[1:]
    worst = 1.0
    for path, exp in zip(args[::2], args[1::2]):
        w = transcribe(path)
        sc = score(exp, w)
        worst = min(worst, sc)
        print(f"{sc:.2f}  {path.split('/')[-1]:38s} « {' '.join(x['text'] for x in w)} »")
    sys.exit(0 if worst >= 0.85 else 2)
