"""Vérifie que le CTA figé n'a pas bougé (SHA-256 du mp3 et des timings). Code 1 sinon : le rendu s'arrête."""
import hashlib, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
cfg = json.loads((ROOT / "config/cta.json").read_text())
if not cfg.get("frozen"):
    sys.exit("CTA non figé : lancer scripts/freeze_cta.py")
for key, sha_key in (("audio", "sha256"), ("timings", "timings_sha256")):
    got = hashlib.sha256((ROOT / cfg[key]).read_bytes()).hexdigest()
    if got != cfg[sha_key]:
        sys.exit(f"CTA modifié : {cfg[key]} sha256 {got[:16]}… ≠ {cfg[sha_key][:16]}…")
print("[cta] OK, empreintes conformes")
