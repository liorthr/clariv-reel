"""Voix Qwen3-TTS (Apache 2.0, local, gratuit, sans compte) : conception d'une voix par description, puis clonage
de CETTE voix pour toutes les répliques (même timbre dans toutes les vidéos). Aucune personne réelle n'est imitée.

Usage (essais de l'étape 2) : python scripts/qwen_voices.py --out out/etape2b
Phase 1 : modèle VoiceDesign -> une référence de ~8 s par voix candidate (assets/voices/<id>.wav quand elle est validée).
Phase 2 : modèle Base -> chaque réplique est clonée à partir de la référence.
Les deux modèles ne tiennent pas ensemble en RAM sur un runner GitHub (16 Go) : ils sont chargés l'un après l'autre.
"""
import argparse, gc, json, time
from pathlib import Path

import soundfile as sf
import torch

DESIGN_MODEL = "Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign"
BASE_MODEL = "Qwen/Qwen3-TTS-12Hz-1.7B-Base"

REF_TEXT = {
    "leo": "Salut, moi c'est Léo. Aujourd'hui je vais vous montrer une astuce toute simple, et vous allez voir, ça change tout.",
    "cliente": "Bonjour, je vous appelle parce que j'ai vu votre page, et j'aurais une petite question à vous poser.",
}
CANDIDATES = {
    "leo-A-chaleureux": ("leo", "A French man in his early thirties with a warm, medium-pitched voice and a native Parisian French accent. "
                         "A friendly mentor talking directly to a friend: smiling, relaxed but energetic, natural conversational intonation, expressive emphasis."),
    "leo-B-dynamique": ("leo", "A young French man around twenty-five with a bright, energetic voice and a native French accent. "
                        "Enthusiastic content creator: lively rhythm, playful, confident, very expressive emotions."),
    "leo-C-pose": ("leo", "A French man around forty with a deep, calm, resonant voice and a native French accent. "
                   "Reassuring coach: confident and kind, deliberate pace, emotional warmth."),
    "cliente-A-naturelle": ("cliente", "A French woman around thirty-five with a natural, warm voice and a native French accent, "
                            "a small business owner leaving a friendly voice message: curious, slightly hurried, spontaneous."),
    "cliente-B-enjouee": ("cliente", "A young French woman around twenty-five with a bright, cheerful voice and a native French accent: enthusiastic and spontaneous."),
    "cliente-C-sceptique": ("cliente", "A French woman around fifty with a calm, mature voice and a native French accent: polite, thoughtful, a little skeptical."),
}
LINES = {
    "leo": [
        ("hook", "Votre premier client ne viendra peut-être pas d'une publicité. Il est souvent déjà dans votre entourage."),
        ("astuce", "Avant de parler de prix, reformulez sa demande. Elle verra que vous avez compris son besoin."),
        ("joie", "Et là, elle vous répond : c'est exactement ça ! Une première vente peut commencer comme ça."),
        ("cta", "Cliquez sur le lien en bio."),
    ],
    "cliente": [
        ("message", "Bonjour ! J'ai vu votre page. Vous pourriez créer le site de mon salon ?"),
        ("doute", "Franchement… l'IA, ça marche vraiment pour faire un site ?"),
    ],
}


def load(name):
    from qwen_tts import Qwen3TTSModel
    torch.set_num_threads(max(1, torch.get_num_threads()))
    return Qwen3TTSModel.from_pretrained(name, device_map="cpu", dtype=torch.float32)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="out/etape2b")
    ap.add_argument("--only", nargs="*")
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    cands = {k: v for k, v in CANDIDATES.items() if not a.only or k in a.only}
    stats = {}

    m = load(DESIGN_MODEL)
    for cid, (role, desc) in cands.items():
        t0 = time.time()
        w, sr = m.generate_voice_design(text=REF_TEXT[role], instruct=desc, language="French")
        sf.write(out / f"ref-{cid}.wav", w[0], sr)
        stats[cid] = {"design_s": round(time.time() - t0), "ref_s": round(len(w[0]) / sr, 1)}
        print(f"[design] {cid} : {stats[cid]}", flush=True)
    del m
    gc.collect()

    m = load(BASE_MODEL)
    for cid, (role, _) in cands.items():
        prompt = m.create_voice_clone_prompt(ref_audio=str(out / f"ref-{cid}.wav"), ref_text=REF_TEXT[role])
        for tag, text in LINES[role]:
            t0 = time.time()
            w, sr = m.generate_voice_clone(text=text, language="French", voice_clone_prompt=prompt)
            sf.write(out / f"{cid}-{tag}.wav", w[0], sr)
            d = len(w[0]) / sr
            print(f"[clone] {cid} {tag} : {d:.1f} s en {time.time() - t0:.0f} s", flush=True)
            stats[cid].setdefault("clone", []).append([tag, round(d, 1), round(time.time() - t0)])
    (out / "stats.json").write_text(json.dumps(stats, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
