"""Étape 2 : échantillons à écouter (voix de Léo, voix de l'interlocuteur, CTA) + démo du son POV mixé.
Usage : python scripts/demo_step2.py  -> out/etape2/*.mp3
"""
import asyncio, sys, tempfile
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from voice_common import _edge, decode, normalize_to_wav, median_f0, ff  # noqa: E402
import sfx  # noqa: E402

OUT = sfx.ROOT / "out/etape2"
OUT.mkdir(parents=True, exist_ok=True)

LEO_1 = "Votre premier client ne viendra peut-être pas d'une publicité. Il est souvent déjà dans votre entourage."
CLIENT = "Bonjour ! J'ai vu votre page. Vous pourriez créer le site de mon salon ?"
LEO_2 = "Avant de parler de prix, reformulez sa demande. Elle verra que vous avez compris son besoin."
CTA = "Cliquez sur le lien en bio."

LEO_VOICES = {"A-francais": "fr-FR-YvesNeural", "B-brian": "en-US-BrianMultilingualNeural", "C-william": "en-AU-WilliamMultilingualNeural"}
INTER_VOICES = {"A-francaise": "fr-FR-YvetteNeural", "B-ava": "en-US-AvaMultilingualNeural", "C-emma": "en-US-EmmaMultilingualNeural"}


def say(text: str, voice: str, td: Path) -> np.ndarray:
    raw, wav = td / "raw.mp3", td / "n.wav"
    raw.unlink(missing_ok=True)
    for a in range(5):
        try:
            asyncio.run(_edge(text, raw, {"voice": voice}))
            break
        except Exception as e:  # noqa
            print("  essai", a, voice, type(e).__name__)
            asyncio.run(asyncio.sleep(5))
    else:
        raise SystemExit(f"échec définitif {voice}")
    normalize_to_wav(raw, wav)
    return decode(wav)


def mp3(path: Path, x: np.ndarray):
    with tempfile.TemporaryDirectory() as td:
        w = Path(td) / "a.wav"
        sfx.write_wav(w, x if x.ndim == 2 else sfx.stereo(x * np.sqrt(2)))
        ff("-i", str(w), "-c:a", "libmp3lame", "-b:a", "192k", str(path))


def seq(parts, gap=0.35):
    out = []
    for p in parts:
        out += [p, np.zeros(int(gap * sfx.SR), np.float32)]
    return np.concatenate(out)


with tempfile.TemporaryDirectory() as t:
    td = Path(t)
    # 1) Léo : chaque voix lit les deux répliques + le CTA
    leo_cache = {}
    for k, v in LEO_VOICES.items():
        a, b, c = say(LEO_1, v, td), say(LEO_2, v, td), say(CTA, v, td)
        leo_cache[k] = (a, b, c)
        mp3(OUT / f"1-voix-leo-{k}.mp3", seq([a, b, c]))
        print(f"[leo] {k} ({v}) F0 {median_f0(a):.0f} Hz")
    # 2) Interlocutrice (cliente), en « message vocal » (son de téléphone)
    inter_cache = {}
    for k, v in INTER_VOICES.items():
        x = say(CLIENT, v, td)
        inter_cache[k] = x
        mp3(OUT / f"2-voix-cliente-{k}.mp3", x)
        print(f"[cliente] {k} ({v}) F0 {median_f0(x):.0f} Hz")

    # 3) Démo POV mixée (Léo A + cliente A), scène café
    a, b, cta = leo_cache["A-francais"]
    cl = sfx.bp(inter_cache["A-francaise"], 280, 4200)  # timbre de haut-parleur de téléphone
    cl = cl / (np.sqrt(np.mean(cl ** 2)) + 1e-9) * np.sqrt(np.mean(inter_cache["A-francaise"] ** 2))
    S = sfx.SR
    timeline = []  # (t, mono voix)
    t = 1.15
    timeline.append((t, a)); t += len(a) / S + 0.45
    t_notif = t; t += 1.0
    timeline.append((t, cl)); t_cl = t; t += len(cl) / S + 0.5
    timeline.append((t, b)); t_b = t; t += len(b) / S + 0.4
    t_cta = t; timeline.append((t, cta)); t += len(cta) / S + 0.8
    total = t
    n = int(total * S)
    voice = np.zeros(n, np.float32)
    for t0, x in timeline:
        i = int(t0 * S)
        voice[i:i + len(x)] += x[: n - i]
    vox = sfx.stereo(voice * np.sqrt(2), 0.0)
    # la cliente sort du téléphone tenu à droite
    i = int(t_cl * S)
    vox[i:i + len(cl)] = sfx.stereo(voice[i:i + len(cl)] * np.sqrt(2), 0.25)

    bed = sfx.duck(sfx.ambience("cafe", total), voice, depth_db=-8)
    fx = np.zeros((n, 2), np.float32)
    sfx.place(fx, sfx.breath("in", seed=1), 0.05)                 # inspiration avant le hook
    sfx.place(fx, sfx.breath("out", seed=2), 1.15 + len(a) / S - 0.2, -8)
    sfx.place(fx, sfx.notif(), t_notif)                           # message reçu
    sfx.place(fx, sfx.breath("in", seed=3, dur=0.7), t_notif + 0.35, -3)  # petit souffle de surprise
    sfx.place(fx, sfx.pop(), t_b + 0.95)                          # carte « Astuce » qui apparaît
    sfx.place(fx, sfx.typing(1.6, seed=4, pan=0.05), t_b + len(b) / S - 1.2, -4)
    sfx.place(fx, sfx.cup_down(seed=5, pan=-0.35), t_cta - 0.2, -6)
    sfx.place(fx, sfx.breath("out", seed=6), total - 1.4, -6)
    mix = vox + bed + fx
    mp3(OUT / "4-demo-pov-cafe.mp3", mix)
    print(f"[demo] {total:.1f} s")

    # 4) Les 5 ambiances, 6 s chacune, avec une respiration
    parts = []
    for name in sfx.AMBIANCES:
        bedn = sfx.ambience(name, 6.0)
        sfx.place(bedn, sfx.breath("in", seed=7), 1.5, -2)
        sfx.place(bedn, sfx.breath("out", seed=8), 2.7, -2)
        parts += [bedn, np.zeros((int(0.5 * S), 2), np.float32)]
        print(f"[amb] {name}")
    mp3(OUT / "5-ambiances-bureau-cafe-train-coworking-pluie.mp3", np.concatenate(parts))
    # 5) Bruitages seuls
    g = np.zeros((int(0.5 * S), 2), np.float32)
    mp3(OUT / "6-bruitages-notif-clavier-tasse-page-pop.mp3", np.concatenate([sfx.notif(), g, sfx.typing(1.8), g, sfx.cup_down(), g, sfx.page_turn(), g, sfx.pop(), g]))
print("OK", OUT)
