"""Bande-son + données vidéo d'un épisode Clariv POV.

Usage : python scripts/build_episode.py --id clariv-001 [--stories content/stories.json]
1. chaque réplique est synthétisée avec la voix figée de son rôle (cache .cache/tts), contrôlée (texte + timbre) ;
2. la timeline est posée : pauses, téléphone levé pour les messages / appels, CTA figé (jamais régénéré) ;
3. mixage POV : voix, ambiance du décor (baissée sous la voix), respirations, notification, sonnerie, bruitages ;
4. sorties : out/<id>/audio.mp3 (-16 LUFS), out/<id>/props.json (Remotion), public/runtime/<id>.mp3.
Codes de sortie : 0 ok, 2 durée hors bornes (raccourcir / allonger l'histoire), 3 CTA altéré, 1 autre erreur.
"""
import argparse, hashlib, json, shutil, subprocess, sys, tempfile
from difflib import SequenceMatcher
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from voice_common import ROOT, VOICE, SR, decode, normalize_to_wav, ff  # noqa: E402
import sfx  # noqa: E402
from asr_check import norm  # noqa: E402

FPS = 30
PAUSE = VOICE["pause_between_lines_ms"] / 1000
PHONE_IN = 1.25    # notification -> téléphone levé -> la voix commence
PHONE_KEEP = 3.5   # si deux passages au téléphone sont plus proches que ça, le téléphone reste levé
TAIL_HOLD = 0.9    # écran final tenu après le CTA


def die(msg, code=1):
    print(f"[episode] ERREUR : {msg}", file=sys.stderr)
    sys.exit(code)


# ------------------------------------------------------------------ voix

def line_audio(text: str, role: str):
    """Réplique synthétisée (ou reprise du cache) puis normalisée : (mono 48 kHz, mots ASR relatifs)."""
    r = VOICE["roles"][role]
    ref_sha = hashlib.sha256((ROOT / r["ref_audio"]).read_bytes()).hexdigest()
    key = hashlib.sha256(json.dumps([text, role, VOICE["model"]["revision"], ref_sha, r["ref_text"]]).encode()).hexdigest()[:20]
    cache = ROOT / ".cache/tts"
    cache.mkdir(parents=True, exist_ok=True)
    raw, rawj = cache / f"{key}.wav", cache / f"{key}.json"
    if not (raw.exists() and rawj.exists()):
        from voice_common import synthesize
        synthesize(text, raw, role)
    else:
        print(f"[tts] cache {role} {key}")
    with tempfile.TemporaryDirectory() as td:
        w = Path(td) / "n.wav"
        normalize_to_wav(raw, w)
        x = decode(w)
        # les horodatages sont repris sur le fichier normalisé (silences de début / fin retirés)
        if not rawj.exists():
            import asr_check
            rawj.write_text(json.dumps(asr_check.transcribe(str(w)), ensure_ascii=False))
    return x, json.loads(rawj.read_text())


def align(text: str, asr_words):
    """Mots du script (orthographe exacte, ponctuation) calés sur les horodatages de la transcription."""
    disp = text.split()
    s_tok, s_owner = [], []
    for i, w in enumerate(disp):
        for t in norm(w):
            s_tok.append(t); s_owner.append(i)
    a_tok, a_time = [], []
    for w in asr_words:
        toks = norm(w["text"]) or []
        for k, t in enumerate(toks):
            d = (w["end"] - w["start"]) / len(toks)
            a_tok.append(t); a_time.append((w["start"] + k * d, w["start"] + (k + 1) * d))
    times = [None] * len(disp)
    for b in SequenceMatcher(None, s_tok, a_tok, autojunk=False).get_matching_blocks():
        for k in range(b.size):
            i, (st, en) = s_owner[b.a + k], a_time[b.b + k]
            times[i] = [min(st, times[i][0]), max(en, times[i][1])] if times[i] else [st, en]
    # mots non reconnus : interpolés entre leurs voisins
    end_all = asr_words[-1]["end"] if asr_words else 0.5
    for i in range(len(disp)):
        if times[i] is None:
            prev = next((times[j][1] for j in range(i - 1, -1, -1) if times[j]), 0.0)
            nxt_i = next((j for j in range(i + 1, len(disp)) if times[j]), None)
            nxt = times[nxt_i][0] if nxt_i is not None else end_all
            gap = (nxt_i if nxt_i is not None else len(disp)) - i + 1
            times[i] = [prev, prev + max(0.08, (nxt - prev) / gap)]
    return [{"text": w, "start": round(t[0], 3), "end": round(t[1], 3)} for w, t in zip(disp, times)]


def find_word(words, trigger: str, t_from=0.0):
    tn = norm(trigger)
    for i, w in enumerate(words):
        if w["start"] + 1e-3 < t_from:
            continue
        seq = [t for x in words[i:i + len(tn) + 1] for t in norm(x["text"])]
        if seq[:len(tn)] == tn:
            return w["start"]
    die(f"mot déclencheur « {trigger} » introuvable dans la réplique")


def phone_fx(x):
    """Voix entendue dans le téléphone (message vocal / appel) : bande 280-4200 Hz, même niveau perçu."""
    y = sfx.bp(x, 280, 4200)
    return (y * (sfx.rms(x) / sfx.rms(y))).astype(np.float32)


def mouth_env(mono, n_frames):
    """Ouverture de bouche de Léo image par image (30 i/s) à partir de l'enveloppe de sa voix."""
    hop = SR // FPS
    m = np.zeros(n_frames, np.float32)
    k = min(n_frames, len(mono) // hop)
    lv = np.sqrt(np.mean(mono[:k * hop].reshape(k, hop) ** 2, axis=1))
    voiced = lv[lv > sfx.db(-40)]
    ref = np.percentile(voiced, 90) if len(voiced) else 1.0
    raw = np.clip(lv / ref, 0, 1.2) ** 0.75
    raw[lv < sfx.db(-42)] = 0
    cur = 0.0
    for i in range(k):  # attaque rapide, relâchement doux
        a = 0.65 if raw[i] > cur else 0.4
        cur = cur + a * (raw[i] - cur)
        m[i] = min(1.0, cur)
    return [round(float(v), 2) for v in m]


# ------------------------------------------------------------------ épisode

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--id", required=True)
    ap.add_argument("--stories", default=str(ROOT / "content/stories.json"))
    ap.add_argument("--out")
    a = ap.parse_args()
    story = next((s for s in json.loads(Path(a.stories).read_text()) if s["id"] == a.id), None) or die(f"{a.id} introuvable")
    out = Path(a.out or ROOT / "out" / a.id)
    out.mkdir(parents=True, exist_ok=True)

    if subprocess.run([sys.executable, str(ROOT / "scripts/check_cta.py")]).returncode != 0:
        die("CTA altéré (empreinte SHA-256)", 3)
    cta_cfg = json.loads((ROOT / "config/cta.json").read_text())
    cta_t = json.loads((ROOT / cta_cfg["timings"]).read_text())
    cta = decode(ROOT / cta_cfg["audio"])  # décodé tel quel, jamais retraité

    # --- synthèse + timeline
    t = 0.6  # petite inspiration du spectateur avant le hook
    lines, events, prev_ch = [], [], "face"
    for i, L in enumerate(story["lines"]):
        ch = L.get("channel", "face") if L["role"] == "interlocuteur" else "face"
        x, asr = line_audio(L["text"], L["role"])
        if ch != "face":
            x = phone_fx(x)
        if i > 0:
            t += PAUSE
            if ch != "face" and prev_ch == "face":
                t += PHONE_IN if ch == "message" else PHONE_IN + 1.6  # sonnerie avant un appel
            elif ch == "face" and prev_ch != "face":
                t += 0.35
        words = [{**w, "start": round(w["start"] + t, 3), "end": round(w["end"] + t, 3)} for w in align(L["text"], asr)]
        d = len(x) / SR
        lines.append({**L, "channel": ch, "start": round(t, 3), "end": round(t + d, 3), "words": words, "_x": x})
        t += d
        prev_ch = ch
    t += VOICE["pause_before_cta_ms"] / 1000 + 0.25
    cta_start = round(t, 3)
    total = round(cta_start + cta_t["duration_s"] + TAIL_HOLD, 3)
    mn, mx = VOICE["min_total_s"], VOICE["max_total_s"]
    print(f"[episode] {a.id} : {len(lines)} répliques, CTA à {cta_start:.2f} s, total {total:.2f} s")
    if not (mn <= total <= mx):
        die(f"durée {total:.2f} s hors [{mn}, {mx}] s : {'raccourcir' if total > mx else 'allonger'} l'histoire {a.id}", 2)

    # --- passages au téléphone (fusionnés s'ils sont proches)
    phone = []
    for L in lines:
        if L["channel"] == "face":
            continue
        up = L["start"] - (PHONE_IN - 0.25 if L["channel"] == "message" else PHONE_IN + 1.35)
        if phone and up - phone[-1]["end"] < PHONE_KEEP and phone[-1]["mode"] == L["channel"]:
            phone[-1]["end"] = L["end"] + 0.25
            phone[-1]["lines"].append(len([x for x in lines[:lines.index(L)] if x["channel"] != "face"]))
        else:
            phone.append({"mode": L["channel"], "start": round(up, 3), "end": round(L["end"] + 0.25, 3),
                          "lines": [len([x for x in lines[:lines.index(L)] if x["channel"] != "face"])]})
    for p in phone:
        p["end"] = round(p["end"], 3)

    # --- cartes (déclenchées par un mot prononcé)
    cards = [{"kind": "hook", "title": lines[0]["text"], "items": [], "start": 0.15, "end": lines[0]["end"] + 0.2}]
    for i, L in enumerate(lines):
        c = L.get("card")
        if not c:
            continue
        nxt = next((M for M in lines[i + 1:] if M.get("card")), None)
        st = find_word(L["words"], c["trigger"]) if c.get("trigger") else L["start"]
        items = [{"label": it["label"], "at": find_word(L["words"], it["trigger"])} for it in c.get("items", [])]
        if items and not c.get("trigger"):
            st = max(L["start"], items[0]["at"] - 0.9)
        end = min(nxt["start"] if nxt else cta_start, (L["end"] + 6.0)) - 0.05
        cards.append({k: v for k, v in c.items() if k not in ("trigger", "items")} | {"items": items, "start": round(st, 3), "end": round(end, 3)})
    cards.append({"kind": "cta", "title": cta_cfg["display"], "items": [], "start": cta_start, "end": total})

    # --- pistes audio
    n = int((total + 0.1) * SR)
    vox = np.zeros((n, 2), np.float32)
    leo = np.zeros(n, np.float32)   # pour la bouche de Léo
    mono = np.zeros(n, np.float32)  # pour le ducking
    for L in lines:
        i = int(L["start"] * SR)
        x = L.pop("_x")
        vox[i:i + len(x)] += sfx.stereo(x * np.sqrt(2), 0.22 if L["channel"] != "face" else 0.0)
        mono[i:i + len(x)] += x
        if L["role"] == "leo":
            leo[i:i + len(x)] += x
    i = int(cta_start * SR)
    vox[i:i + len(cta)] += sfx.stereo(cta * np.sqrt(2), 0.0)
    mono[i:i + len(cta)] += cta
    leo[i:i + len(cta)] += cta

    bed = sfx.duck(sfx.ambience(story["decor"], n / SR)[:n], mono, depth_db=-8)
    fx = np.zeros((n, 2), np.float32)
    sfx.place(fx, sfx.breath("in", seed=1), 0.0, 1)
    sfx.place(fx, sfx.breath("out", seed=2), lines[0]["end"] + 0.05, -6)
    for k, p in enumerate(phone):
        if p["mode"] == "message":
            sfx.place(fx, sfx.notif(seed=20 + k), p["start"] - 0.05)
        else:
            sfx.place(fx, sfx.ring(seed=20 + k), p["start"] - 0.2)
            sfx.place(fx, sfx.blip(up=True), p["start"] + 1.95)
            sfx.place(fx, sfx.blip(up=False), p["end"] - 0.1)
        sfx.place(fx, sfx.breath("in", seed=30 + k, dur=0.7), p["start"] + 0.35, -3)
    for k, c in enumerate(cards[1:-1]):
        sfx.place(fx, sfx.pop(seed=40 + k), c["start"], -9)
        for j, it in enumerate(c["items"]):
            sfx.place(fx, sfx.pop(seed=60 + 7 * k + j), it["at"], -12)
    quiet = [L["end"] for L in lines[1:-1] if L["channel"] == "face"]
    if quiet:
        sfx.place(fx, sfx.cup_down(seed=7, pan=0.35), quiet[len(quiet) // 2] + 0.05, -7)
    sfx.place(fx, sfx.breath("out", seed=3), cta_start + cta_t["duration_s"] + 0.1, -5)

    mix = vox + bed + fx
    with tempfile.TemporaryDirectory() as td:
        w = Path(td) / "mix.wav"
        sfx.write_wav(w, mix)
        ff("-i", str(w), "-af", f"loudnorm=I={VOICE['target_lufs']}:TP={VOICE['true_peak_db']}:LRA=11", "-ar", "48000", "-ac", "2",
           "-c:a", "libmp3lame", "-b:a", "192k", str(out / "audio.mp3"))

    # --- props Remotion
    n_frames = int(np.ceil(total * FPS))
    words = [w | {"role": L["role"]} for L in lines for w in L["words"]]
    words += [{"text": w["text"], "start": round(cta_start + w["start"], 3), "end": round(cta_start + w["end"], 3), "role": "leo"} for w in cta_t["words"]]
    props = {
        "id": a.id, "decor": story["decor"], "contact": story["contact"],
        "lines": [{k: L[k] for k in ("beat", "role", "channel", "text", "start", "end")} | {"gesture": L.get("gesture", "explique")} for L in lines],
        "phone": phone, "cards": cards, "words": words, "mouth": mouth_env(leo, n_frames),
        "cta": {"start": cta_start, "end": round(cta_start + cta_t["duration_s"], 3)},
        "audioSrc": f"runtime/{a.id}.mp3", "totalDuration": total,
    }
    (out / "props.json").write_text(json.dumps(props, ensure_ascii=False))
    rt = ROOT / "public/runtime"
    rt.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(out / "audio.mp3", rt / f"{a.id}.mp3")
    print(f"[episode] {a.id} : {' '.join(f'{L['beat']}/{L['role'][:3]}@{L['start']:.1f}' for L in lines)} | cartes {len(cards)} | téléphone {[(p['mode'], p['start'], p['end']) for p in phone]}")


if __name__ == "__main__":
    main()
