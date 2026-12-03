"""Génère UNE FOIS assets/audio/amb/cafe-babble.wav : brouhaha de café inintelligible, fait de voix de synthèse
(Edge TTS) mélangées, décalées, filtrées et réverbérées. Aucun enregistrement tiers. Boucle sans couture de 30 s.
Usage : python scripts/make_babble.py [--force]
"""
import asyncio, os, sys, tempfile
from pathlib import Path

import numpy as np
from scipy.signal import resample

sys.path.insert(0, str(Path(__file__).parent))
from voice_common import decode  # noqa: E402


async def _edge(text, out_mp3, r):
    """Outil ponctuel (asset déjà généré et versionné) : voix Edge TTS mélangées en brouhaha inintelligible.
    Nécessite `pip install edge-tts==7.3.1` ; jamais utilisé par le pipeline de production."""
    import ssl
    import edge_tts
    import edge_tts.communicate as c
    ca = os.environ.get("SSL_CERT_FILE")
    if ca and os.path.exists(ca):
        c._SSL_CTX = ssl.create_default_context(cafile=ca)
    audio = bytearray()
    async for ch in edge_tts.Communicate(text, r["voice"], proxy=os.environ.get("HTTPS_PROXY") or None).stream():
        if ch["type"] == "audio":
            audio += ch["data"]
    out_mp3.write_bytes(bytes(audio))
import sfx  # noqa: E402

OUT = sfx.ROOT / "assets/audio/amb/cafe-babble.mp3"
LINES = [
    "Tu as vu le match hier soir ? Non, je travaillais tard, raconte-moi.",
    "On se retrouve à quelle heure demain pour la réunion avec l'équipe ?",
    "Je prendrai un grand café et un croissant, s'il vous plaît, merci beaucoup.",
    "Elle m'a dit que le nouveau projet commençait en janvier, c'est rapide.",
    "Franchement, ce restaurant était super, il faut absolument que tu y ailles.",
    "Les enfants sont partis chez leurs grands-parents pour les vacances.",
    "J'ai enfin terminé ce livre, la fin m'a vraiment surpris, tu sais.",
    "Il fait un temps magnifique aujourd'hui, on pourrait marcher un peu après.",
]
VOICES = ["fr-FR-YvesNeural", "fr-FR-YvetteNeural", "en-US-BrianMultilingualNeural", "en-US-AvaMultilingualNeural",
          "en-US-EmmaMultilingualNeural", "fr-CA-AntoineNeural", "fr-CA-SylvieNeural", "fr-BE-CharlineNeural"]
LOOP = 30.0

if OUT.exists() and "--force" not in sys.argv:
    raise SystemExit(f"{OUT} existe déjà (figé). --force pour regénérer.")

rng = np.random.default_rng(42)
n = int(LOOP * sfx.SR)
mix = np.zeros((n, 2), np.float32)
with tempfile.TemporaryDirectory() as td:
    k = 0
    for rep in range(3):
        for i, line in enumerate(LINES):
            v = VOICES[(i + rep * 3) % len(VOICES)]
            p = Path(td) / f"{k}.mp3"
            for a in range(4):
                try:
                    asyncio.run(_edge(line, p, {"voice": v}))
                    break
                except Exception as e:  # noqa
                    print("essai", a, v, e)
                    asyncio.run(asyncio.sleep(3))
            x = decode(p)
            x = resample(x, int(len(x) * rng.uniform(0.9, 1.12)))  # change hauteur et débit : plus de locuteurs différents
            s = sfx.stereo(x / (np.abs(x).max() + 1e-9), rng.uniform(-0.9, 0.9))
            t0 = int(rng.uniform(0, LOOP) * sfx.SR)
            idx = (t0 + np.arange(len(s))) % n  # placement circulaire : boucle sans couture
            np.add.at(mix, idx, s * rng.uniform(0.4, 1.0))
            k += 1
mix = sfx.bp(mix, 180, 1600)
mix = sfx.reverb(mix, rt=1.1, wet=0.55, seed=9)
wav = OUT.with_suffix(".wav")
sfx.write_wav(wav, sfx.at_level(mix, -20))
from voice_common import ff  # noqa: E402
ff("-i", str(wav), "-c:a", "libmp3lame", "-b:a", "256k", str(OUT))
wav.unlink()
print(f"[babble] {OUT} ({LOOP:.0f} s)")
