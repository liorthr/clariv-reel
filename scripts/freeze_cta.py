"""Fige le CTA audio (« Cliquez sur le lien en bio. ») : mp3 normalisé -16 LUFS + horodatage mot à mot + SHA-256.
Usage : python scripts/freeze_cta.py [--src réplique_validée.wav] [--force]
Sans --src, la réplique est synthétisée avec la voix figée de Léo (contrôles texte + timbre).
Une fois figé, le fichier n'est plus jamais régénéré : check_cta.py vérifie l'empreinte avant chaque rendu.
"""
import argparse, datetime, hashlib, json, sys, tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from voice_common import ROOT, ff, normalize_to_wav, duration, check_identity  # noqa: E402
import asr_check  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("--src")
ap.add_argument("--force", action="store_true")
a = ap.parse_args()
cfg_p = ROOT / "config/cta.json"
cfg = json.loads(cfg_p.read_text())
if cfg.get("frozen") and not a.force:
    sys.exit("CTA déjà figé : refus de le régénérer (--force pour remplacer volontairement).")
text = cfg["spoken_text"]
mp3, tim = ROOT / cfg["audio"], ROOT / cfg["timings"]
mp3.parent.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory() as td:
    raw = Path(a.src) if a.src else Path(td) / "raw.wav"
    if not a.src:
        from voice_common import synthesize
        synthesize(text, raw, "leo")
    w = Path(td) / "n.wav"
    normalize_to_wav(raw, w)
    ff("-i", str(w), "-ar", "48000", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "192k", "-map_metadata", "-1", "-id3v2_version", "0", "-write_xing", "0", str(mp3))
words = asr_check.transcribe(str(mp3))
sc = asr_check.score(text, words)
if sc < 0.95:
    sys.exit(f"CTA non conforme (score {sc:.2f}) : {words}")
f0 = check_identity(mp3, "leo")
tim.write_text(json.dumps({"text": text, "duration_s": round(duration(mp3), 3), "words": words}, ensure_ascii=False, indent=1) + "\n")
cfg.update(frozen=True, sha256=hashlib.sha256(mp3.read_bytes()).hexdigest(),
           timings_sha256=hashlib.sha256(tim.read_bytes()).hexdigest(),
           frozen_on=datetime.date.today().isoformat(), voice="leo (assets/voices/leo.wav)")
cfg.pop("note", None)
cfg_p.write_text(json.dumps(cfg, ensure_ascii=False, indent=2) + "\n")
print(f"[cta] figé : {mp3.name} {duration(mp3):.2f} s, F0 {f0:.0f} Hz, score {sc:.2f}, sha256 {cfg['sha256'][:16]}…")
