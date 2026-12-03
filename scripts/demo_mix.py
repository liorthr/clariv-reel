"""Démo d'écoute : scénette POV « café » mixée à partir des répliques générées (Qwen3-TTS) + sons POV.
Usage : python scripts/demo_mix.py --dir out/etape2b --leo leo-A-chaleureux --cliente cliente-A-naturelle --name 4-demo
"""
import argparse, sys, tempfile
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from voice_common import decode, normalize_to_wav, ff  # noqa: E402
import sfx  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("--dir", default="out/etape2b")
ap.add_argument("--leo", default="leo-A-chaleureux")
ap.add_argument("--cliente", default="cliente-A-naturelle")
ap.add_argument("--name", default="4-demo-pov-cafe")
a = ap.parse_args()
D = Path(a.dir)
S = sfx.SR


def line(name):
    with tempfile.TemporaryDirectory() as td:
        w = Path(td) / "n.wav"
        normalize_to_wav(D / f"{name}.wav", w)
        return decode(w)


hook, astuce, joie, cta = (line(f"{a.leo}-{t}") for t in ("hook", "astuce", "joie", "cta"))
msg, doute = (line(f"{a.cliente}-{t}") for t in ("message", "doute"))
phone = lambda x: sfx.bp(x, 280, 4200) * (np.sqrt(np.mean(x ** 2)) / (np.sqrt(np.mean(sfx.bp(x, 280, 4200) ** 2)) + 1e-9))
msg = phone(msg)

plan = [(1.1, hook, 0.0), (None, "notif", 0), (None, msg, 0.28), (0.5, astuce, 0.0), (0.45, doute, -0.3), (0.45, joie, 0.0), (0.5, cta, 0.0)]
t, events, voice_track = 0.0, [], []
for gap, x, pan in plan:
    if isinstance(x, str):
        events.append((t + 0.35, x)); t += 1.3; continue
    t += gap or 0
    voice_track.append((t, x, pan)); t += len(x) / S
total = t + 0.9
n = int(total * S)
mono = np.zeros(n, np.float32)
vox = np.zeros((n, 2), np.float32)
for t0, x, pan in voice_track:
    i = int(t0 * S)
    mono[i:i + len(x)] += x
    vox[i:i + len(x)] += sfx.stereo(x * np.sqrt(2), pan)
bed = sfx.duck(sfx.ambience("cafe", total), mono, depth_db=-8)
fx = np.zeros((n, 2), np.float32)
sfx.place(fx, sfx.breath("in", seed=1), 0.05)
for te, kind in events:
    sfx.place(fx, sfx.notif(), te)
    sfx.place(fx, sfx.breath("in", seed=3, dur=0.7), te + 0.4, -3)
t_ast = voice_track[2][0]
sfx.place(fx, sfx.pop(), t_ast + 1.0)
sfx.place(fx, sfx.typing(1.5, seed=4, pan=0.05), voice_track[3][0] - 1.6, -5)
sfx.place(fx, sfx.breath("out", seed=5), voice_track[4][0] + len(joie) / S - 0.4, -6)
sfx.place(fx, sfx.cup_down(seed=6, pan=-0.35), voice_track[5][0] - 0.3, -6)
mix = vox + bed + fx
with tempfile.TemporaryDirectory() as td:
    w = Path(td) / "m.wav"
    sfx.write_wav(w, mix)
    ff("-i", str(w), "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", "48000", "-c:a", "libmp3lame", "-b:a", "192k", str(D / f"{a.name}.mp3"))
print(f"[demo] {D / (a.name + '.mp3')} {total:.1f} s")
