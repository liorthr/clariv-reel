"""Sons POV générés par calcul (aucune banque de sons : aucun problème de droits). Graine fixe : rendu identique.

Tous les sons sont des tableaux numpy float32 stéréo (N, 2) à 48 kHz.
- Ambiances (lit sonore en boucle) : bureau, cafe, train, coworking, pluie.
- Bruitages ponctuels : respiration (inspiration / expiration), notification, frappe au clavier, tasse posée, page, « pop » de carte.
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

SR = 48000
ROOT = Path(__file__).resolve().parent.parent


def db(x: float) -> float:
    return 10 ** (x / 20)


def _sos(kind, f, order=2):
    return butter(order, f, btype=kind, fs=SR, output="sos")


def lp(x, f, o=2): return sosfilt(_sos("lowpass", f, o), x, axis=0)
def hp(x, f, o=2): return sosfilt(_sos("highpass", f, o), x, axis=0)
def bp(x, lo, hi, o=2): return sosfilt(_sos("bandpass", [lo, hi], o), x, axis=0)


def rms(x): return float(np.sqrt(np.mean(np.square(x))) + 1e-12)
def at_level(x, dbfs): return x * (db(dbfs) / rms(x))


def stereo(m, pan=0.0):
    """Mono -> stéréo, pan -1 (gauche) .. +1 (droite), loi à puissance constante."""
    a = (pan + 1) * np.pi / 4
    return np.stack([m * np.cos(a), m * np.sin(a)], axis=1).astype(np.float32)


def pink(n, rng):
    w = np.fft.rfft(rng.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / SR)
    f[0] = f[1]
    return np.fft.irfft(w / np.sqrt(f), n)


def brown(n, rng):
    b = np.cumsum(rng.standard_normal(n))
    return hp(b - b.mean(), 20)


def env(n, a, r, shape="sin"):
    """Enveloppe attaque / relâchement (en échantillons), forme douce."""
    e = np.ones(n)
    a, r = max(1, int(a)), max(1, int(r))
    e[:a] = np.sin(np.linspace(0, np.pi / 2, a)) ** 2 if shape == "sin" else np.linspace(0, 1, a)
    e[-r:] = np.cos(np.linspace(0, np.pi / 2, r)) ** 2
    return e


def reverb(x, rt=0.5, wet=0.3, seed=7, predelay=0.012):
    """Réverbération de pièce : réponse impulsionnelle de bruit décroissant, décorrélée gauche/droite."""
    rng = np.random.default_rng(seed)
    n = int(rt * SR)
    t = np.arange(n) / SR
    out = []
    xs = x if x.ndim == 2 else stereo(x)
    for ch in range(2):
        ir = rng.standard_normal(n) * np.exp(-6.9 * t / rt)
        ir = lp(ir, 6000)
        ir = np.concatenate([np.zeros(int(predelay * SR)), ir])
        ir /= np.sqrt(np.sum(ir ** 2))
        out.append(fftconvolve(xs[:, ch], ir)[: len(xs)])
    w = np.stack(out, axis=1)
    return ((1 - wet) * xs + wet * w).astype(np.float32)


def place(bed, snd, t, gain_db=0.0):
    i = int(t * SR)
    if i >= len(bed):
        return
    j = min(len(bed), i + len(snd))
    bed[i:j] += snd[: j - i] * db(gain_db)


# ---------------------------------------------------------------- bruitages ponctuels

def breath(kind="in", seed=1, dur=None):
    """Respiration douce par le nez : bruit filtré (formants ~1,1 et 2,4 kHz), enveloppe lente."""
    rng = np.random.default_rng(seed)
    d = dur or (1.05 if kind == "in" else 1.45)
    n = int(d * SR)
    x = pink(n, rng)
    x = 0.6 * bp(x, 700, 1600) + 0.4 * bp(x, 1900, 3400) + (0.25 if kind == "in" else 0.1) * bp(x, 3500, 7000)
    if kind == "out":
        x = 0.8 * x + 0.5 * bp(pink(n, rng), 250, 700)
    a, r = (0.55, 0.35) if kind == "in" else (0.18, 0.95)
    e = env(n, a * n, r * n)
    # petite irrégularité du souffle
    e *= 1 + 0.12 * np.sin(np.linspace(0, 2 * np.pi * rng.uniform(2, 4), n) + rng.uniform(0, 6))
    return stereo(at_level(x * e, -30), 0.0)


def notif(seed=2):
    """Notification de messagerie : deux notes cristallines (mi, si), brève résonance."""
    out = np.zeros(int(0.9 * SR))
    for k, (f, t0) in enumerate([(1318.5, 0.0), (1975.5, 0.11)]):
        n = int(0.6 * SR)
        t = np.arange(n) / SR
        tone = sum(a * np.sin(2 * np.pi * f * m * t) * np.exp(-t * dec) for m, a, dec in [(1, 1, 7), (2.01, 0.25, 12), (3.98, 0.08, 20)])
        tone *= env(n, 0.003 * SR, 0.05 * SR, "lin")
        i = int(t0 * SR)
        out[i:i + n] += tone
    return reverb(stereo(at_level(out, -20), 0.25), rt=0.35, wet=0.18)


def key_click(rng, heavy=False):
    n = int(0.045 * SR)
    t = np.arange(n) / SR
    click = bp(rng.standard_normal(n), 1800, 7000) * np.exp(-t * 260)
    thock = np.sin(2 * np.pi * rng.uniform(170, 240) * t) * np.exp(-t * (90 if heavy else 140))
    return click * 0.7 + thock * (0.9 if heavy else 0.5)


def typing(dur=2.0, seed=3, pan=0.0):
    """Frappe au clavier d'ordinateur portable, rythme humain (rafales de mots, espaces plus sourds)."""
    rng = np.random.default_rng(seed)
    out = np.zeros(int(dur * SR) + SR)
    t = 0.02
    while t < dur:
        word = rng.integers(3, 8)
        for _ in range(word):
            c = key_click(rng) * rng.uniform(0.6, 1.0)
            i = int(t * SR)
            out[i:i + len(c)] += c
            t += rng.uniform(0.07, 0.16)
        sp = key_click(rng, heavy=True)
        i = int(t * SR)
        out[i:i + len(sp)] += sp
        t += rng.uniform(0.15, 0.35)
    return reverb(stereo(at_level(out[: int(dur * SR)], -27), pan), rt=0.3, wet=0.15)


def cup_down(seed=4, pan=0.3):
    """Tasse en céramique posée sur la table : choc sourd + tintement bref."""
    rng = np.random.default_rng(seed)
    n = int(0.5 * SR)
    t = np.arange(n) / SR
    thud = lp(rng.standard_normal(n), 300) * np.exp(-t * 45)
    clink = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t * d) for f, a, d in [(2830, 0.5, 30), (5120, 0.3, 45), (7390, 0.15, 60)])
    return reverb(stereo(at_level(thud * 1.4 + clink * 0.35, -24), pan), rt=0.35, wet=0.2)


def page_turn(seed=5, pan=-0.2):
    rng = np.random.default_rng(seed)
    n = int(0.42 * SR)
    x = bp(rng.standard_normal(n), 900, 6500)
    flutter = 1 + 0.6 * np.sin(np.linspace(0, 2 * np.pi * 9, n)) ** 2
    return reverb(stereo(at_level(x * env(n, 0.25 * n, 0.55 * n) * flutter, -28), pan), rt=0.3, wet=0.15)


def pop(seed=6):
    """« Pop » doux à l'apparition d'une carte (signature sonore Clariv)."""
    n = int(0.14 * SR)
    t = np.arange(n) / SR
    f = 620 + 500 * (1 - np.exp(-t * 40))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 30) * env(n, 0.004 * SR, 0.03 * SR, "lin")
    return reverb(stereo(at_level(x, -26), 0.0), rt=0.25, wet=0.15)


# ---------------------------------------------------------------- ambiances (lits sonores)


def ring(seed=8, dur=2.2):
    """Sonnerie d'appel vidéo : arpège doux type marimba (do-mi-sol), deux fois."""
    out = np.zeros(int(dur * SR))
    for rep in range(2):
        for k, f in enumerate([523.25, 659.25, 783.99]):
            n = int(0.7 * SR)
            t = np.arange(n) / SR
            tone = (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * 4 * f * t) * np.exp(-t * 30)) * np.exp(-t * 6)
            i = int((rep * 1.1 + k * 0.12) * SR)
            j = min(len(out), i + n)
            out[i:j] += (tone * env(n, 0.002 * SR, 0.05 * SR, "lin"))[: j - i]
    return reverb(stereo(at_level(out, -22), 0.25), rt=0.4, wet=0.2)


def blip(seed=9, up=True):
    """Appel connecté / raccroché : deux notes brèves."""
    out = np.zeros(int(0.35 * SR))
    for k, f in enumerate([880, 1320] if up else [1320, 880]):
        n = int(0.14 * SR)
        t = np.arange(n) / SR
        i = int(k * 0.1 * SR)
        out[i:i + n] += np.sin(2 * np.pi * f * t) * np.exp(-t * 25)
    return stereo(at_level(out, -26), 0.25)


def _chirp(rng):
    n = int(rng.uniform(0.05, 0.13) * SR)
    t = np.arange(n) / SR
    f0, f1 = rng.uniform(2800, 3800), rng.uniform(4200, 5600)
    f = f0 + (f1 - f0) * (t / t[-1]) + 300 * np.sin(2 * np.pi * rng.uniform(25, 45) * t)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / t[-1]) ** 2


def amb_bureau(dur, seed=11):
    """Bureau à domicile : silence de pièce, oiseaux lointains derrière la fenêtre (à gauche)."""
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    room = stereo(lp(brown(n, rng), 180), 0) + stereo(hp(pink(n, rng), 2000) * 0.05, 0)
    room = at_level(room, -50)
    birds = np.zeros((n, 2), np.float32)
    t = rng.uniform(0.3, 1.5)
    while t < dur - 0.5:
        for k in range(rng.integers(2, 5)):
            c = _chirp(rng)
            place(birds, stereo(c, -0.7), t + k * rng.uniform(0.1, 0.18))
        t += rng.uniform(1.6, 4.0)
    birds = lp(reverb(birds, rt=0.8, wet=0.5), 6000)
    return (room + at_level(birds, -52)).astype(np.float32)


_BABBLE = ROOT / "assets/audio/amb/cafe-babble.mp3"


def amb_cafe(dur, seed=12):
    """Café : brouhaha inintelligible (voix de synthèse mélangées, filtrées, réverbérées), tasses, machine à café."""
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    if _BABBLE.exists():
        from voice_common import decode
        b = decode(_BABBLE, channels=2)
        reps = int(np.ceil(n / len(b))) + 1
        off = rng.integers(0, len(b))
        bab = np.tile(b, (reps, 1))[off: off + n]
    else:
        bab = stereo(bp(pink(n, rng), 200, 1500), 0)
    bed = at_level(bab, -36) + at_level(stereo(lp(brown(n, rng), 200), 0), -48)
    t = rng.uniform(0.5, 2)
    while t < dur - 0.6:
        place(bed, cup_down(seed=int(t * 100), pan=rng.uniform(-0.9, 0.9)), t, -12)
        t += rng.uniform(2.5, 6)
    # machine à café au loin (une fois)
    m = int(2.4 * SR)
    hiss = bp(rng.standard_normal(m), 2500, 8000) * env(m, 0.2 * m, 0.4 * m)
    place(bed, reverb(stereo(at_level(hiss, -44), 0.6), rt=0.6, wet=0.5), rng.uniform(0.25, 0.5) * dur)
    return bed.astype(np.float32)


def amb_train(dur, seed=13):
    """Train : roulement grave, souffle d'air, rythme des rails (double « ta-tac »)."""
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    t = np.arange(n) / SR
    rumble = lp(brown(n, rng), 140) * (1 + 0.15 * np.sin(2 * np.pi * 0.23 * t))
    air = bp(pink(n, rng), 300, 1800) * 0.4
    bed = at_level(stereo(rumble, -0.1), -34) + at_level(stereo(air, 0.1), -44)
    k = 0.3
    while k < dur:
        for dt in (0.0, 0.13):
            m = int(0.09 * SR)
            tt = np.arange(m) / SR
            clack = lp(rng.standard_normal(m), 900) * np.exp(-tt * 55) + np.sin(2 * np.pi * 170 * tt) * np.exp(-tt * 40)
            place(bed, stereo(at_level(clack, -30), 0), k + dt)
        k += rng.uniform(0.92, 1.05)
    return reverb(bed, rt=0.3, wet=0.12)


def amb_coworking(dur, seed=14):
    """Coworking : ventilation, claviers lointains, rares murmures."""
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    hvac = at_level(stereo(lp(pink(n, rng), 400), 0), -46)
    keys = typing(dur, seed=seed + 1, pan=0.6)
    keys2 = typing(dur, seed=seed + 2, pan=-0.7)
    far = lp(reverb(keys + keys2, rt=0.9, wet=0.7), 3500)
    return (hvac + at_level(far, -47)).astype(np.float32)


def amb_pluie(dur, seed=15):
    """Chambre d'étudiant, pluie sur la vitre."""
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    wash = at_level(stereo(bp(pink(n, rng), 600, 9000), -0.3), -40)
    drops = np.zeros(n)
    for i in rng.integers(0, n - 2000, int(dur * 28)):
        m = int(0.012 * SR)
        drops[i:i + m] += bp(rng.standard_normal(m), 2000, 6000) * np.exp(-np.arange(m) / SR * 400) * rng.uniform(0.2, 1)
    return (wash + at_level(stereo(drops, -0.5), -44)).astype(np.float32)


AMBIANCES = {"bureau": amb_bureau, "cafe": amb_cafe, "train": amb_train, "coworking": amb_coworking, "pluie": amb_pluie}


def ambience(name, dur, fade=0.6):
    bed = AMBIANCES[name](dur)
    e = env(len(bed), fade * SR, fade * SR)
    return (bed * e[:, None]).astype(np.float32)


# ---------------------------------------------------------------- mixage

def duck(bed, voice_mono, depth_db=-9.0, attack=0.04, release=0.35):
    """Baisse le lit sonore sous la voix (suiveur d'enveloppe)."""
    frame = int(0.02 * SR)
    m = len(voice_mono) // frame
    lv = np.sqrt(np.mean(voice_mono[: m * frame].reshape(m, frame) ** 2, axis=1))
    on = (lv > db(-45)).astype(float)
    g = np.zeros(m)
    ka, kr = np.exp(-0.02 / attack), np.exp(-0.02 / release)
    cur = 0.0
    for i in range(m):
        k = ka if on[i] > cur else kr
        cur = k * cur + (1 - k) * on[i]
        g[i] = cur
    gain = db(depth_db) ** np.repeat(g, frame)
    gain = np.concatenate([gain, np.full(max(0, len(bed) - len(gain)), gain[-1] if len(gain) else 1.0)])[: len(bed)]
    return (bed * gain[:, None]).astype(np.float32)


def write_wav(path: Path, x: np.ndarray):
    from scipy.io import wavfile
    path.parent.mkdir(parents=True, exist_ok=True)
    peak = np.max(np.abs(x))
    if peak > db(-1.0):
        x = x * (db(-1.0) / peak)
    wavfile.write(str(path), SR, (np.clip(x, -1, 1) * 32767).astype(np.int16))
