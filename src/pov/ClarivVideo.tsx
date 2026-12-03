import React from "react";
import { AbsoluteFill, Audio, staticFile, useCurrentFrame, spring, interpolate } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { RBox, type V3 } from "./kit";
import { Hand, Forearm } from "./Hand";
import { Leo } from "./Leo";
import { PhoneInHand, type Contact, type Screen } from "./Phone";
import { BR, SKIN, SLEEVE, Env, Cam, Lights, Cup, Laptop, HomeOffice, Cafe, Train, useNoteTex } from "./PovV2";
import { fontFamily } from "../font";

/**
 * Vidéo Clariv « POV » : un seul plan continu, caméra = yeux du spectateur (respiration lente), Léo en face qui parle,
 * le téléphone se lève quand l'interlocuteur écrit / appelle. Tout est piloté par props.json (scripts/build_episode.py).
 */
export const FPS = 30;
export type Decor = "bureau" | "cafe" | "train";
type Beat = "hook" | "probleme" | "astuce" | "exemple" | "conclusion";
type Gesture = "explique" | "accueil" | "repos";
export type CardSpec = {
  kind: "hook" | "astuce" | "etape" | "checklist" | "chiffre" | "cta";
  tag?: string; title: string; sub?: string; source?: string;
  items: { label: string; at: number }[];
  start: number; end: number;
};
export type ClarivProps = {
  id: string;
  decor: Decor;
  contact: Contact;
  lines: { beat: Beat; role: "leo" | "interlocuteur"; channel: "face" | "message" | "appel"; text: string; start: number; end: number; gesture: Gesture }[];
  phone: { mode: "message" | "appel"; start: number; end: number; lines: number[] }[];
  cards: CardSpec[];
  words: { text: string; start: number; end: number; role: string }[];
  mouth: number[];
  cta: { start: number; end: number };
  audioSrc: string;
  totalDuration: number;
};

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x: number) => { const k = clamp(x); return k * k * (3 - 2 * k); };
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const lerp3 = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const hash = (k: number) => { const s = Math.sin(k * 12.9898) * 43758.5453; return s - Math.floor(s); };

/** Valeur cible lissée : moyenne de la cible sur les 0,35 s précédentes (transitions douces, sans état). */
const smooth = <T extends number[]>(t: number, f: (t: number) => T, win = 0.35, n = 8): T => {
  const acc = f(t).map(() => 0) as T;
  for (let i = 0; i < n; i++) f(t - (win * i) / (n - 1)).forEach((v, j) => (acc[j] += v / n));
  return acc;
};

const SMILE: Record<Beat, number> = { hook: 0.65, probleme: 0.25, astuce: 0.6, exemple: 0.7, conclusion: 0.85 };
const BROW: Record<Beat, number> = { hook: 0.45, probleme: 0.15, astuce: 0.5, exemple: 0.35, conclusion: 0.4 };

/* ---------------- décor : position du téléphone au repos, mains et objets du spectateur ---------------- */
const PHONE_UP = { p: [0.0, 1.075, -0.265] as V3, r: [-0.5, 0, 0] as V3 };
const DECOR: Record<Decor, { bg: string; table: string; tableS: V3; phoneRest: { p: V3; r: V3 }; light: string }> = {
  bureau: { bg: "#efe8e0", table: "#d6b48e", tableS: [1.9, 0.04, 1.3], phoneRest: { p: [0.1, 0.96, -0.4], r: [-0.62, -0.18, -0.08] }, light: "#fff1df" },
  cafe: { bg: "#e6d3c3", table: "#f2ede6", tableS: [1.9, 0.04, 1.3], phoneRest: { p: [0.26, 0.5, -0.18], r: [-0.62, -0.18, -0.08] }, light: "#fff1df" },
  train: { bg: "#e3e6ee", table: "#e8e2d6", tableS: [1.0, 0.04, 1.0], phoneRest: { p: [0.26, 0.5, -0.18], r: [-0.62, -0.18, -0.08] }, light: "#ffffff" },
};

const ViewerProps: React.FC<{ decor: Decor; up: number; t: number }> = ({ decor, up, t }) => {
  const note = useNoteTex();
  const br = 0.003 * Math.sin((2 * Math.PI * t) / 4.2); // les mains suivent la respiration
  const drop = (p: V3): V3 => [p[0] + 0.05 * up, p[1] - 0.45 * up + br, p[2] + 0.3 * up]; // la main droite part prendre le téléphone
  if (decor === "bureau") return (
    <>
      <Hand wrist={[-0.15, 0.772 + br, -0.58]} fingerDir={[0.3, -0.06, -0.95]} palmNormal={[0, -1, 0]} side={-1} skin={SKIN} curls={[0.25, 0.3, 0.38, 0.45]} />
      <Forearm wrist={[-0.15, 0.772 + br, -0.58]} elbow={[-0.36, 0.62, 0.05]} skin={SKIN} sleeve={SLEEVE} />
      <Cup p={[0.32, 0.75, -0.98]} c={BR.brand} />
    </>
  );
  if (decor === "cafe") return (
    <>
      <Laptop />
      <Hand wrist={[-0.085, 0.79 + br, -0.53]} fingerDir={[0.15, -0.25, -0.96]} palmNormal={[0.05, -0.96, 0.25]} side={-1} skin={SKIN} curls={[0.55, 0.6, 0.65, 0.7]} />
      <Forearm wrist={[-0.085, 0.79 + br, -0.53]} elbow={[-0.26, 0.66, -0.05]} skin={SKIN} sleeve={SLEEVE} />
      <Hand wrist={drop([0.12, 0.79, -0.53])} fingerDir={[-0.15, -0.25, -0.96]} palmNormal={[-0.05, -0.96, 0.25]} side={1} skin={SKIN} curls={[0.3, 0.65, 0.65, 0.7]} />
      <Forearm wrist={drop([0.12, 0.79, -0.53])} elbow={drop([0.3, 0.66, -0.05])} skin={SKIN} sleeve={SLEEVE} />
      <Cup p={[-0.36, 0.75, -0.6]} c="#ffffff" />
      <Cup p={[0.25, 0.75, -1.2]} c={BR.brand} />
    </>
  );
  return (
    <>
      <group position={[-0.08, 0.755, -0.62]} rotation={[0, 0.12, 0]}>
        <RBox p={[0, 0, 0]} s={[0.22, 0.012, 0.29]} c="#fffdf8" rad={0.004} />
        <mesh position={[0, 0.0065, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[0.21, 0.28]} /><meshStandardMaterial map={note} roughness={0.9} /></mesh>
      </group>
      <Hand wrist={[-0.21, 0.775 + br, -0.5]} fingerDir={[0.55, -0.08, -0.83]} palmNormal={[0, -1, 0]} side={-1} skin={SKIN} curls={[0.2, 0.3, 0.4, 0.45]} />
      <Forearm wrist={[-0.21, 0.775 + br, -0.5]} elbow={[-0.38, 0.62, 0.05]} skin={SKIN} sleeve={SLEEVE} />
      <Cup p={[0.2, 0.75, -0.55]} c="#ffffff" lid />
      <Hand wrist={drop([0.285, 0.83, -0.52])} fingerDir={[-0.3, 0, -0.95]} palmNormal={[-1, 0, 0.1]} side={1} skin={SKIN} curls={[1.0, 1.05, 1.1, 1.1]} thumb={{ open: 0.2, curl: 0.4 }} />
      <Forearm wrist={drop([0.285, 0.83, -0.52])} elbow={drop([0.4, 0.66, -0.02])} skin={SKIN} sleeve={SLEEVE} />
    </>
  );
};

/* ---------------- cartes et sous-titres ---------------- */
const Card: React.FC<{ c: CardSpec; t: number; frame: number }> = ({ c, t, frame }) => {
  const sIn = spring({ frame: frame - Math.round(c.start * FPS), fps: FPS, config: { damping: 14, stiffness: 170 } });
  const out = ease((t - (c.end - 0.25)) / 0.25);
  const k = sIn * (1 - out);
  if (k <= 0.001) return null;
  const box: React.CSSProperties = {
    background: "rgba(255,255,255,0.97)", borderRadius: 30, boxShadow: "0 16px 40px rgba(51,31,124,0.22)", padding: "24px 36px",
    border: `1px solid ${BR.line}`, transform: `translateY(${(1 - k) * -40}px) scale(${0.9 + 0.1 * k})`, opacity: k, maxWidth: 920,
  };
  const pill = (txt: string, bg = BR.brand) => <div style={{ display: "inline-block", fontSize: 26, fontWeight: 800, color: "#fff", background: bg, borderRadius: 999, padding: "4px 16px", letterSpacing: 1.5 }}>{txt}</div>;
  let body: React.ReactNode;
  if (c.kind === "hook") body = <div style={{ fontSize: 54, fontWeight: 800, color: BR.ink, lineHeight: 1.16, textAlign: "center" }}>{c.title}</div>;
  else if (c.kind === "cta") {
    const bounce = Math.abs(Math.sin(t * 5)) * 16;
    body = (
      <div style={{ display: "flex", alignItems: "center", gap: 26 }}>
        <div style={{ fontSize: 84, fontWeight: 900, color: BR.brand, transform: `translateY(${-bounce}px)` }}>↑</div>
        <div>
          <div style={{ fontSize: 66, fontWeight: 900, color: BR.ink, lineHeight: 1.05 }}>{c.title}</div>
          <div style={{ fontSize: 32, fontWeight: 700, color: BR.muted, marginTop: 6 }}>Clariv · apprendre à utiliser l'IA</div>
        </div>
      </div>
    );
  } else {
    body = (
      <>
        {c.tag && pill(c.tag)}
        <div style={{ fontSize: 56, fontWeight: 800, color: BR.ink, lineHeight: 1.12, marginTop: 8 }}>{c.title}</div>
        {c.sub && <div style={{ fontSize: 34, fontWeight: 700, color: BR.muted, marginTop: 4 }}>{c.sub}</div>}
        {c.items.map((it, i) => {
          const s = spring({ frame: frame - Math.round(it.at * FPS), fps: FPS, config: { damping: 12, stiffness: 200 } });
          return (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 18, marginTop: 14, opacity: 0.25 + 0.75 * s, transform: `translateX(${(1 - s) * 30}px)` }}>
              <div style={{ width: 48, height: 48, borderRadius: 14, background: s > 0.5 ? BR.brand : "#e4e1f3", color: "#fff", fontSize: 34, fontWeight: 900, display: "flex", alignItems: "center", justifyContent: "center", transform: `scale(${0.6 + 0.4 * s})` }}>✓</div>
              <div style={{ fontSize: 42, fontWeight: 800, color: BR.ink }}>{it.label}</div>
            </div>
          );
        })}
        {c.source && <div style={{ fontSize: 24, fontWeight: 700, color: BR.muted, marginTop: 10 }}>Source : {c.source}</div>}
      </>
    );
  }
  return <div style={{ position: "absolute", top: 110, left: 70, right: 70, display: "flex", justifyContent: "center" }}><div style={box}>{body}</div></div>;
};

const Subtitle: React.FC<{ words: ClarivProps["words"]; t: number; frame: number; top: number }> = ({ words, t, frame, top }) => {
  let i = -1;
  for (let k = 0; k < words.length; k++) if (words[k].start <= t + 0.02) i = k; else break;
  if (i < 0) return null;
  const w = words[i], next = words[i + 1];
  if (t > (next ? Math.min(next.start, w.end + 0.6) : w.end + 0.6)) return null;
  const pop = spring({ frame: frame - Math.round(w.start * FPS), fps: FPS, config: { damping: 11, stiffness: 260 } });
  const txt = w.text.replace(/[.,!?;:…«»"]+$/u, "").replace(/^[«"]+/u, "").toUpperCase();
  const len = txt.length;
  return (
    <div style={{ position: "absolute", top, width: "100%", textAlign: "center", fontSize: len > 12 ? 92 : 112, fontWeight: 900, color: w.role === "leo" ? "#fff" : "#ffd66b",
      WebkitTextStroke: `13px ${BR.ink}`, paintOrder: "stroke fill", letterSpacing: -1, transform: `scale(${0.82 + 0.18 * pop})` }}>{txt}</div>
  );
};

/* ---------------- composition ---------------- */
export const ClarivVideo: React.FC<ClarivProps> = (P) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const D = DECOR[P.decor];

  // téléphone levé (0 -> 1), avec montée / descente douces
  let up = 0, seg: ClarivProps["phone"][number] | undefined;
  for (const s of P.phone) {
    const k = ease((t - s.start) / 0.6) * (1 - ease((t - s.end) / 0.55));
    if (k > up) { up = k; seg = s; }
  }
  const lastPhone = [...P.phone].reverse().find((s) => s.start <= t) ?? seg;

  // caméra : respiration lente + regard vers le téléphone quand il est levé
  const breathe = Math.sin((2 * Math.PI * t) / 4.2);
  const camPos: V3 = [0.004 * Math.sin((2 * Math.PI * t) / 6.7), 1.22 + 0.006 * breathe, 0.004 * Math.sin((2 * Math.PI * t) / 5.3) + 0.02 * up];
  const camLook: V3 = [0.01 * Math.sin((2 * Math.PI * t) / 7.9), 0.97 - 0.09 * up + 0.004 * breathe, -1.4];

  // écran du téléphone
  const msgLines = P.lines.filter((l) => l.channel !== "face");
  let screen: Screen = { mode: "accueil" };
  if (lastPhone) {
    if (lastPhone.mode === "message") {
      const shownUntil = Math.max(...lastPhone.lines);
      const msgs = msgLines.slice(0, shownUntil + 1).filter((l) => l.channel === "message" && l.start - 0.9 <= t)
        .map((l) => ({ text: l.text, dur: l.end - l.start, progress: Math.round(clamp((t - l.start) / (l.end - l.start)) * 26) / 26 }));
      screen = msgs.length ? { mode: "message", msgs } : { mode: "accueil" };
    } else {
      const cur = msgLines.find((l) => l.start <= t && t <= l.end);
      const talk = cur ? 0.45 + 0.45 * Math.abs(Math.sin(t * 9.1) * Math.cos(t * 3.7)) : 0.05; // anneau qui pulse quand il parle
      screen = { mode: "appel", level: Math.round(talk * 8) / 8, seconds: Math.floor(Math.max(0, t - lastPhone.start - 1.9)) };
    }
  }
  const pr = D.phoneRest;
  const ph = { p: lerp3(pr.p, PHONE_UP.p, up), r: lerp3(pr.r, PHONE_UP.r, up) };
  // petit tremblé de la main tenant le téléphone
  ph.p = [ph.p[0] + 0.0015 * Math.sin(t * 2.3), ph.p[1] + 0.002 * Math.sin(t * 1.7 + 1), ph.p[2]];

  // Léo
  const line = (tt: number) => P.lines.find((l) => l.start - 0.15 <= tt && tt <= l.end + 0.1);
  const inCta = (tt: number) => tt >= P.cta.start - 0.2;
  const target = (tt: number): [number, number, number, number, number] => {
    if (inCta(tt)) return [0, 0, 1, 0.9, 0.5];
    const l = line(tt);
    if (!l || l.role !== "leo") return [1, 0, 0, l ? 0.55 : 0.45, 0.3];
    const g = l.gesture;
    return [g === "repos" ? 1 : 0, g === "explique" ? 1 : 0, g === "accueil" ? 1 : 0, SMILE[l.beat], BROW[l.beat]];
  };
  const [gR, gE, gA, smile, brow] = smooth(t, target);
  const mouth = P.mouth[frame] ?? 0;
  const speaking = smooth(t, (tt) => [P.mouth[Math.max(0, Math.round(tt * FPS))] ?? 0], 0.6, 6)[0];
  const k = Math.floor(t / 3.6), bt = k * 3.6 + 0.4 + hash(k) * 2.2;
  const blink = t >= bt && t < bt + 0.16 ? 1 - Math.abs((t - bt) / 0.08 - 1) : 0;
  const pose = {
    mouth, smile, brow, blink, gesture: "repos" as const, mix: [gR, gE, gA] as [number, number, number],
    nod: 0.035 * speaking * Math.sin(t * 5.3) + 0.03 * up, yaw: 0.04 * Math.sin((2 * Math.PI * t) / 5.3) - 0.06 * up,
    headTilt: 0.035 * Math.sin((2 * Math.PI * t) / 6.1), lean: 0.03 * speaking,
  };

  const layer = (children: React.ReactNode, dpr: number, shadows: boolean, style?: React.CSSProperties) => (
    <div style={{ position: "absolute", inset: 0, ...style }}>
      <ThreeCanvas width={1080} height={1920} dpr={dpr} shadows={shadows ? "soft" : false} gl={{ alpha: true, antialias: true }} camera={{ fov: 66, position: camPos, near: 0.02, far: 40 }}>
        <Env />
        <Cam pos={camPos} look={camLook} />
        <Lights key2={D.light} />
        {children}
      </ThreeCanvas>
    </div>
  );

  const subTop = lerp(1000, 800, ease(up));
  return (
    <AbsoluteFill style={{ fontFamily, background: D.bg }}>
      <Audio src={staticFile(P.audioSrc)} />
      {/* décor flou (profondeur de champ), rendu en basse résolution : il est flouté de toute façon */}
      {layer(<>{P.decor === "bureau" && <HomeOffice />}{P.decor === "cafe" && <Cafe />}{P.decor === "train" && <Train />}</>, 0.35, false, { filter: "blur(10px) saturate(1.08)" })}
      {layer(
        <>
          <RBox p={[0, 0.73, -0.9]} s={D.tableS} c={D.table} rad={0.015} rough={0.55} />
          <Leo pose={pose} p={[-0.03, 0.75, -1.62]} ry={0.05} />
          <ViewerProps decor={P.decor} up={P.decor === "bureau" ? 0 : up} t={t} />
          <PhoneInHand p={ph.p} r={ph.r} screen={screen} contact={P.contact} />
        </>,
        0.75, true,
      )}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 42%, transparent 58%, rgba(25,27,29,0.22) 100%)" }} />
      {P.cards.map((c, i) => (t >= c.start - 0.05 && t <= c.end + 0.05 ? <Card key={i} c={c} t={t} frame={frame} /> : null))}
      <Subtitle words={P.words} t={t} frame={frame} top={subTop} />
      <div style={{ position: "absolute", bottom: 40, left: 0, right: 0, textAlign: "center" }}>
        <span style={{ fontSize: 24, fontWeight: 700, color: "rgba(255,255,255,0.92)", background: "rgba(25,27,29,0.55)", borderRadius: 999, padding: "8px 22px" }}>
          Contenu généré avec l'IA · les résultats varient
        </span>
      </div>
      {/* fondu d'entrée très court */}
      <AbsoluteFill style={{ background: "#000", opacity: interpolate(frame, [0, 6], [0.6, 0], { extrapolateRight: "clamp" }) }} />
    </AbsoluteFill>
  );
};
