import React, { useMemo, useEffect } from "react";
import { AbsoluteFill } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RBox, Sph, Cyl, Torus, useCanvasTex, roundRect, wrap, type V3 } from "./kit";
import { Hand, Forearm } from "./Hand";
import { Leo, type LeoPose } from "./Leo";
import { fontFamily } from "../font";

/**
 * STYLE CLARIV « POV doux » (figé pour toutes les vidéos) — voir docs/style.md
 * Couleurs relevées sur le site Clariv (capture du 2026-12-03).
 */
export const BR = { brand: "#5b3fd0", deep: "#331f7c", ink: "#191b1d", white: "#ffffff", soft: "#f4f2fb", line: "#eaeaea", muted: "#6b6e75",
  red: "#cd3a51", blue: "#1a76c4", green: "#198268" };
export const SKIN = "#e3ad87", SLEEVE = "#3a3d4a";
export const DPR = 0.75;

/**
 * Tonemapping ACES appliqué PENDANT le rendu (pas dans un effet) : chaque image, y compris la première d'un onglet
 * de rendu, est identique. Constat du 2026-12-03 : la lumière d'environnement (RoomEnvironment) appliquée dans un
 * effet n'apparaissait que sur une partie des images (vidéo délavée) ; le style validé correspond à l'éclairage
 * direct seul. Intensité d'environnement à 0 par défaut = style validé à l'étape 1.
 */
export const Env: React.FC<{ intensity?: number }> = ({ intensity = 0 }) => {
  const { gl, scene } = useThree();
  const env = useMemo(() => {
    if (intensity <= 0) return null;
    const pm = new THREE.PMREMGenerator(gl);
    const tex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    return tex;
  }, [gl, intensity > 0]);
  scene.environment = env;
  (scene as any).environmentIntensity = intensity;
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.05;
  useEffect(() => () => env?.dispose(), [env]);
  return null;
};

export const Cam: React.FC<{ pos: V3; look: V3 }> = ({ pos, look }) => {
  const { camera } = useThree();
  camera.position.set(...pos);
  camera.lookAt(...look);
  return null;
};

/** Éclairage unique du style : clé chaude côté fenêtre, contre-jour froid, débouchage doux. */
export const Lights: React.FC<{ key2?: string }> = ({ key2 = "#fff1df" }) => (
  <>
    <hemisphereLight args={["#f3f0ff", "#6d6270", 0.55]} />
    <directionalLight position={[-2.2, 3.0, 1.0]} color={key2} intensity={2.6} castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024}
      shadow-camera-left={-1.6} shadow-camera-right={1.6} shadow-camera-top={1.6} shadow-camera-bottom={-1.6} shadow-radius={8} shadow-bias={-0.0006} shadow-normalBias={0.02} />
    <directionalLight position={[1.5, 2.2, -3.0]} color="#cfd8ff" intensity={1.6} />
    <pointLight position={[0.6, 1.5, 0.3]} color="#ffe7d6" intensity={0.8} distance={3} />
  </>
);

/* ---------------- Écrans ---------------- */
const usePhoneTex = () =>
  useCanvasTex(540, 1120, (g) => {
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, 540, 1120);
    g.fillStyle = BR.soft; g.fillRect(0, 0, 540, 160);
    g.fillStyle = BR.brand; g.beginPath(); g.arc(70, 98, 36, 0, 7); g.fill();
    g.fillStyle = "#fff"; g.font = "800 36px Inter, sans-serif"; g.fillText("J", 59, 111);
    g.fillStyle = BR.ink; g.font = "800 33px Inter, sans-serif"; g.fillText("Julie · Salon Coupe & Co", 124, 92);
    g.fillStyle = BR.muted; g.font = "600 24px Inter, sans-serif"; g.fillText("Nouveau message", 124, 126);
    g.fillStyle = BR.soft; roundRect(g, 28, 200, 400, 210, 30); g.fill();
    g.fillStyle = BR.ink; g.font = "600 31px Inter, sans-serif"; wrap(g, "Bonjour ! J'ai vu votre page. Vous pourriez créer le site de mon salon ?", 54, 252, 350, 41);
    g.fillStyle = BR.soft; roundRect(g, 28, 440, 330, 92, 30); g.fill();
    g.fillStyle = BR.ink; wrap(g, "Et vos tarifs ?", 54, 498, 300, 41);
    g.fillStyle = BR.brand; roundRect(g, 330, 580, 180, 72, 36); g.fill();
    g.fillStyle = "#fff"; [380, 420, 460].forEach((x) => { g.beginPath(); g.arc(x, 616, 10, 0, 7); g.fill(); });
    g.strokeStyle = BR.line; g.lineWidth = 3; roundRect(g, 24, 1000, 492, 84, 42); g.stroke();
    g.fillStyle = "#a3a4ad"; g.font = "600 28px Inter, sans-serif"; g.fillText("Écrire une réponse…", 60, 1052);
  }, []);

const useLaptopTex = () =>
  useCanvasTex(1100, 700, (g) => {
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, 1100, 700);
    g.fillStyle = BR.soft; g.fillRect(0, 0, 1100, 74);
    g.fillStyle = BR.brand; g.font = "900 34px Inter, sans-serif"; g.fillText("◐", 34, 50);
    g.fillStyle = BR.ink; g.font = "800 32px Inter, sans-serif"; g.fillText("Assistant IA · Montage vidéo", 84, 49);
    g.fillStyle = BR.brand; roundRect(g, 420, 110, 640, 130, 28); g.fill();
    g.fillStyle = "#fff"; g.font = "600 31px Inter, sans-serif"; wrap(g, "Propose un découpage en 5 plans pour la vidéo d'une boulangerie.", 450, 162, 590, 42);
    g.strokeStyle = BR.line; g.lineWidth = 3; roundRect(g, 40, 280, 820, 370, 28); g.stroke();
    g.fillStyle = BR.ink; g.font = "800 32px Inter, sans-serif";
    ["1. Le four qui s'ouvre", "2. Les mains dans la farine", "3. La vitrine du matin"].forEach((t, i) => g.fillText(t, 80, 345 + i * 62));
    g.fillStyle = "#d9dae0"; [535, 590].forEach((y, i) => { roundRect(g, 80, y - 16, [600, 420][i], 22, 11); g.fill(); });
  }, []);

export const useNoteTex = () =>
  useCanvasTex(600, 800, (g) => {
    g.fillStyle = "#fffdf8"; g.fillRect(0, 0, 600, 800);
    g.strokeStyle = "#dfe6f2"; g.lineWidth = 3; for (let y = 120; y < 800; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(600, y); g.stroke(); }
    g.fillStyle = BR.brand; g.font = "800 46px Inter, sans-serif"; g.fillText("Mes 3 premiers clients", 40, 90);
    g.fillStyle = BR.ink; g.font = "600 40px Inter, sans-serif";
    ["☑ Ma boulangerie", "☑ Le club de foot", "☐ Le salon de Julie"].forEach((t, i) => g.fillText(t, 50, 230 + i * 128));
  }, []);

/* ---------------- Objets du spectateur ---------------- */
const PhoneInHand: React.FC = () => {
  const tex = usePhoneTex();
  const W = 0.074, H = 0.155;
  const glass = useMemo(() => new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05, emissive: new THREE.Color("#ffffff"), emissiveMap: tex, emissiveIntensity: 0.55 }), [tex]);
  return (
    <group position={[0.1, 0.96, -0.4]} rotation={[-0.62, -0.18, -0.08]}>
      <RBox p={[0, 0, 0]} s={[W, H, 0.009]} c="#2a2b33" rad={0.009} rough={0.3} />
      <mesh position={[0, 0, 0.0047]} material={glass}><planeGeometry args={[W - 0.006, H - 0.007]} /></mesh>
      {/* main droite : paume derrière, doigts qui s'enroulent sur le bord gauche */}
      <Hand wrist={[0.047, -0.035, -0.026]} fingerDir={[-1, 0.18, 0]} palmNormal={[0, 0, 1]} side={1} skin={SKIN} curls={[1.15, 1.2, 1.2, 1.15]} spread={0.02} hideThumb />
      {/* pouce sur le bord droit, posé sur l'écran */}
      <mesh position={[0.036, -0.045, 0.006]} rotation={[0, 0, 0.75]} castShadow><capsuleGeometry args={[0.0115, 0.04, 6, 16]} /><meshPhysicalMaterial color={SKIN} roughness={0.55} sheen={0.4} /></mesh>
      <mesh position={[0.022, -0.026, 0.012]} rotation={[0, 0, 0.75]}><sphereGeometry args={[0.0082, 12, 8]} /><meshPhysicalMaterial color="#f3c9bd" roughness={0.25} clearcoat={0.6} /></mesh>
      <Forearm wrist={[0.05, -0.075, -0.03]} elbow={[0.16, -0.42, 0.24]} skin={SKIN} sleeve={SLEEVE} />
    </group>
  );
};

export const Laptop: React.FC = () => {
  const tex = useLaptopTex();
  const scr = useMemo(() => new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), [tex]);
  return (
    <group position={[0.02, 0.75, -0.62]}>
      <RBox p={[0, 0.008, 0]} s={[0.36, 0.016, 0.24]} c="#d4d5dd" rad={0.008} rough={0.35} />
      {Array.from({ length: 4 }).map((_, r) => Array.from({ length: 12 }).map((_, k) => (
        <RBox key={`${r}${k}`} p={[-0.149 + k * 0.027, 0.0175, -0.088 + r * 0.028]} s={[0.023, 0.004, 0.023]} c="#2f3038" rad={0.003} cast={false} />
      )))}
      <RBox p={[0, 0.0175, 0.025]} s={[0.15, 0.003, 0.022]} c="#2f3038" rad={0.003} cast={false} />
      <RBox p={[0, 0.017, 0.085]} s={[0.12, 0.002, 0.06]} c="#c6c7d0" rad={0.004} cast={false} />
      <group position={[0, 0.016, -0.12]} rotation={[-0.3, 0, 0]}>
        <RBox p={[0, 0.115, 0]} s={[0.36, 0.23, 0.01]} c="#d4d5dd" rad={0.008} rough={0.35} />
        <mesh position={[0, 0.118, 0.0056]} material={scr}><planeGeometry args={[0.338, 0.208]} /></mesh>
      </group>
    </group>
  );
};

export const Cup: React.FC<{ p: V3; c: string; lid?: boolean }> = ({ p, c, lid }) => (
  <group position={p}>
    <Cyl p={[0, 0.055, 0]} r={0.036} r2={0.042} h={0.11} c={c} rough={0.5} />
    <Cyl p={[0, 0.05, 0]} r={0.0375} r2={0.041} h={0.045} c="#c8a27a" rough={0.9} />
    {lid ? <Cyl p={[0, 0.116, 0]} r={0.044} r2={0.04} h={0.014} c="#ffffff" rough={0.4} /> : <Cyl p={[0, 0.108, 0]} r={0.038} h={0.004} c="#6b3f22" />}
  </group>
);

export const Plant: React.FC<{ p: V3; s?: number }> = ({ p, s = 1 }) => (
  <group position={p} scale={s}>
    <Cyl p={[0, 0.12, 0]} r={0.1} r2={0.13} h={0.24} c="#efe6dc" rough={0.9} />
    {Array.from({ length: 9 }).map((_, i) => {
      const a = i * 2.4, r = 0.05 + (i % 3) * 0.03;
      return <Sph key={i} p={[Math.cos(a) * r, 0.3 + (i % 4) * 0.07, Math.sin(a) * r]} r={0.1} s={[0.6, 1.4, 0.35]} rot={[0.3 * Math.sin(a), a, 0.4 * Math.cos(a)]} c={i % 2 ? "#4e9a6e" : "#3f8a5f"} rough={0.7} />;
    })}
  </group>
);

/* ---------------- Décors (flous) ---------------- */
export const HomeOffice = () => (
  <group>
    <RBox p={[0, 1.5, -2.7]} s={[5, 3, 0.1]} c="#f2ede7" rad={0.01} rough={0.95} />
    <RBox p={[1.0, 1.55, -2.62]} s={[1.1, 1.35, 0.05]} c="#ffffff" rad={0.02} />
    <RBox p={[1.0, 1.55, -2.6]} s={[0.98, 1.22, 0.03]} c="#d6ecff" e={1.3} rad={0.01} />
    <RBox p={[1.0, 1.55, -2.58]} s={[0.035, 1.22, 0.02]} c="#ffffff" rad={0.005} />
    <RBox p={[1.0, 1.55, -2.58]} s={[0.98, 0.035, 0.02]} c="#ffffff" rad={0.005} />
    {[1.75, 1.25].map((y) => <RBox key={y} p={[-1.05, y, -2.55]} s={[1.1, 0.04, 0.24]} c="#cfa77c" rad={0.01} />)}
    {Array.from({ length: 9 }).map((_, i) => <RBox key={i} p={[-1.5 + i * 0.075, 1.86, -2.55]} s={[0.05, 0.18 + (i % 3) * 0.02, 0.17]} c={[BR.brand, "#f4f2fb", BR.red, BR.blue, BR.green][i % 5]} rad={0.008} />)}
    <Plant p={[-0.6, 1.27, -2.55]} s={0.55} />
    <Plant p={[1.95, 0, -2.2]} s={1.8} />
    <group position={[-1.95, 0, -2.2]}>
      <Cyl p={[0, 0.8, 0]} r={0.015} h={1.6} c={BR.ink} />
      <Cyl p={[0, 1.65, 0]} r={0.08} r2={0.18} h={0.2} c="#fff6e6" e={0.9} />
    </group>
    <RBox p={[0, -0.02, -1.5]} s={[6, 0.04, 4]} c="#d8c3a8" rad={0.01} />
  </group>
);

export const Cafe = () => (
  <group>
    <RBox p={[0, 1.5, -2.8]} s={[5, 3, 0.1]} c="#ead9c8" rad={0.01} rough={0.95} />
    {Array.from({ length: 14 }).map((_, i) => <RBox key={i} p={[-2.4 + i * 0.37, 0.5, -2.74]} s={[0.34, 1.0, 0.04]} c={i % 2 ? "#2d6a5a" : "#2a6355"} rad={0.01} />)}
    <RBox p={[-0.95, 1.7, -2.7]} s={[1.0, 0.72, 0.04]} c="#26282d" rad={0.02} />
    {[0, 1, 2].map((i) => <RBox key={i} p={[-1.08 + i * 0.1, 1.86 - i * 0.13, -2.67]} s={[0.46 - i * 0.1, 0.03, 0.01]} c="#f3efe6" rad={0.004} />)}
    <RBox p={[0.95, 0.55, -2.2]} s={[1.6, 1.1, 0.6]} c="#8a573b" rad={0.03} />
    <RBox p={[0.95, 1.12, -2.2]} s={[1.7, 0.05, 0.7]} c="#f4efe9" rad={0.01} />
    <RBox p={[1.25, 1.33, -2.25]} s={[0.36, 0.36, 0.3]} c="#c9ccd6" rad={0.04} rough={0.25} />
    {[-1.2, 0, 1.2].map((x) => (
      <group key={x}>
        <Cyl p={[x, 2.45, -1.8]} r={0.005} h={0.7} c="#222" />
        <Cyl p={[x, 2.05, -1.8]} r={0.03} r2={0.17} h={0.15} c="#2d6a5a" />
        <Sph p={[x, 1.97, -1.8]} r={0.065} c="#fff2c8" e={2} />
      </group>
    ))}
    <Plant p={[-2.0, 0, -2.3]} s={1.6} />
    <RBox p={[0, -0.02, -1.5]} s={[6, 0.04, 4]} c="#b98b66" rad={0.01} />
  </group>
);

export const Train = () => (
  <group>
    {/* paroi + grande fenêtre avec paysage */}
    <RBox p={[-0.95, 1.2, -1.4]} s={[0.08, 2.4, 3]} c="#e9ebf0" rad={0.02} />
    <RBox p={[-0.9, 1.3, -1.55]} s={[0.02, 0.62, 1.1]} c="#bfe2ff" e={1.4} rad={0.05} />
    <Sph p={[-0.88, 1.12, -1.3]} r={0.35} s={[0.05, 0.35, 1.6]} c="#7fbf8a" e={0.6} />
    <Sph p={[-0.88, 1.14, -1.9]} r={0.3} s={[0.05, 0.4, 1.2]} c="#6aae7a" e={0.6} />
    <RBox p={[0, 2.25, -1.4]} s={[2, 0.05, 3]} c="#f4f5f8" rad={0.01} />
    <RBox p={[0.1, 2.0, -1.5]} s={[1.5, 0.04, 0.4]} c="#b9bcc7" rad={0.01} />
    {/* siège bleu derrière Léo */}
    <RBox p={[-0.05, 1.2, -1.95]} s={[0.75, 1.2, 0.2]} c="#2d4f8f" rad={0.08} rough={0.95} />
    <RBox p={[-0.05, 1.86, -1.93]} s={[0.5, 0.24, 0.22]} c="#2d4f8f" rad={0.08} rough={0.95} />
    <RBox p={[-0.05, 1.86, -1.81]} s={[0.4, 0.14, 0.02]} c="#f4f5f8" rad={0.01} />
    <RBox p={[0.95, 1.2, -1.95]} s={[0.75, 1.2, 0.2]} c="#2d4f8f" rad={0.08} rough={0.95} />
    <RBox p={[1.6, 1.2, -1.4]} s={[0.08, 2.4, 3]} c="#e9ebf0" rad={0.02} />
    <RBox p={[0, -0.02, -1.5]} s={[6, 0.04, 4]} c="#8f95a6" rad={0.01} />
  </group>
);

/* ---------------- Composition d'un plan fixe ---------------- */
export type SceneId = "bureau" | "cafe" | "train";
const SCENES: Record<SceneId, { bg: string; table: string; pose: LeoPose; card: { tag: string; title: string; sub?: string }; word: string; label: string }> = {
  bureau: { bg: "#efe8e0", table: "#d6b48e", pose: { mouth: 0.75, smile: 0.5, gesture: "explique", brow: 0.3 },
    card: { tag: "ASTUCE", title: "Reformulez la demande", sub: "avant de parler de prix" }, word: "CLIENT", label: "Bureau à domicile · un client vous écrit" },
  cafe: { bg: "#e6d3c3", table: "#f2ede6", pose: { mouth: 0.0, smile: 0.9, gesture: "accueil", brow: 0.5 },
    card: { tag: "ÉTAPE 2", title: "Découpez en 5 plans" }, word: "MONTAGE", label: "Café · vous montez une vidéo avec l'IA" },
  train: { bg: "#e3e6ee", table: "#e8e2d6", pose: { mouth: 0.45, smile: 0.3, gesture: "explique", brow: -0.3 },
    card: { tag: "CHECKLIST", title: "Vos 3 premiers clients", sub: "commencez par votre entourage pro" }, word: "PROSPECTER", label: "Train · vous préparez votre liste" },
};

export const PovV2: React.FC<{ scene: SceneId }> = ({ scene }) => {
  const S = SCENES[scene];
  const cam = { pos: [0, 1.22, 0] as V3, look: [0, 0.97, -1.4] as V3 };
  const note = useNoteTex();
  const layer = (children: React.ReactNode, style?: React.CSSProperties) => (
    <div style={{ position: "absolute", inset: 0, ...style }}>
      <ThreeCanvas width={1080} height={1920} dpr={DPR} shadows="soft" gl={{ alpha: true, antialias: true }} camera={{ fov: 66, position: cam.pos, near: 0.02, far: 40 }}>
        <Env />
        <Cam {...cam} />
        <Lights key2={scene === "train" ? "#ffffff" : "#fff1df"} />
        {children}
      </ThreeCanvas>
    </div>
  );
  return (
    <AbsoluteFill style={{ fontFamily, background: S.bg }}>
      {layer(<>{scene === "bureau" && <HomeOffice />}{scene === "cafe" && <Cafe />}{scene === "train" && <Train />}</>, { filter: "blur(10px) saturate(1.08)" })}
      {layer(
        <>
          <RBox p={[0, 0.73, -0.9]} s={[scene === "train" ? 1.0 : 1.9, 0.04, scene === "train" ? 1.0 : 1.3]} c={S.table} rad={0.015} rough={0.55} />
          <Leo pose={S.pose} p={[-0.03, 0.75, -1.62]} ry={0.05} />
          {scene === "bureau" && <>
            <PhoneInHand />
            <Hand wrist={[-0.15, 0.772, -0.58]} fingerDir={[0.3, -0.06, -0.95]} palmNormal={[0, -1, 0]} side={-1} skin={SKIN} curls={[0.25, 0.3, 0.38, 0.45]} />
            <Forearm wrist={[-0.15, 0.772, -0.58]} elbow={[-0.36, 0.62, 0.05]} skin={SKIN} sleeve={SLEEVE} />
            <Cup p={[0.32, 0.75, -0.98]} c={BR.brand} />
          </>}
          {scene === "cafe" && <>
            <Laptop />
            <Hand wrist={[-0.085, 0.79, -0.53]} fingerDir={[0.15, -0.25, -0.96]} palmNormal={[0.05, -0.96, 0.25]} side={-1} skin={SKIN} curls={[0.55, 0.6, 0.65, 0.7]} />
            <Forearm wrist={[-0.085, 0.79, -0.53]} elbow={[-0.26, 0.66, -0.05]} skin={SKIN} sleeve={SLEEVE} />
            <Hand wrist={[0.12, 0.79, -0.53]} fingerDir={[-0.15, -0.25, -0.96]} palmNormal={[-0.05, -0.96, 0.25]} side={1} skin={SKIN} curls={[0.3, 0.65, 0.65, 0.7]} />
            <Forearm wrist={[0.12, 0.79, -0.53]} elbow={[0.3, 0.66, -0.05]} skin={SKIN} sleeve={SLEEVE} />
            <Cup p={[-0.36, 0.75, -0.6]} c="#ffffff" />
            <Cup p={[0.25, 0.75, -1.2]} c={BR.brand} />
          </>}
          {scene === "train" && <>
            <group position={[-0.08, 0.755, -0.62]} rotation={[0, 0.12, 0]}>
              <RBox p={[0, 0, 0]} s={[0.22, 0.012, 0.29]} c="#fffdf8" rad={0.004} />
              <mesh position={[0, 0.0065, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[0.21, 0.28]} /><meshStandardMaterial map={note} roughness={0.9} /></mesh>
            </group>
            <Hand wrist={[-0.21, 0.775, -0.5]} fingerDir={[0.55, -0.08, -0.83]} palmNormal={[0, -1, 0]} side={-1} skin={SKIN} curls={[0.2, 0.3, 0.4, 0.45]} />
            <Forearm wrist={[-0.21, 0.775, -0.5]} elbow={[-0.38, 0.62, 0.05]} skin={SKIN} sleeve={SLEEVE} />
            <Cup p={[0.2, 0.75, -0.55]} c="#ffffff" lid />
            <Hand wrist={[0.285, 0.83, -0.52]} fingerDir={[-0.3, 0, -0.95]} palmNormal={[-1, 0, 0.1]} side={1} skin={SKIN} curls={[1.0, 1.05, 1.1, 1.1]} thumb={{ open: 0.2, curl: 0.4 }} />
            <Forearm wrist={[0.285, 0.83, -0.52]} elbow={[0.4, 0.66, -0.02]} skin={SKIN} sleeve={SLEEVE} />
          </>}
        </>,
      )}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 42%, transparent 58%, rgba(25,27,29,0.22) 100%)" }} />

      <div style={{ position: "absolute", top: 120, left: 80, right: 80, display: "flex", justifyContent: "center" }}>
        <div style={{ background: "rgba(255,255,255,0.96)", borderRadius: 30, boxShadow: "0 16px 40px rgba(51,31,124,0.22)", padding: "22px 34px", border: `1px solid ${BR.line}` }}>
          <div style={{ display: "inline-block", fontSize: 26, fontWeight: 800, color: "#fff", background: BR.brand, borderRadius: 999, padding: "4px 16px", letterSpacing: 1.5 }}>{S.card.tag}</div>
          <div style={{ fontSize: 56, fontWeight: 800, color: BR.ink, lineHeight: 1.12, marginTop: 8 }}>{S.card.title}</div>
          {S.card.sub && <div style={{ fontSize: 34, fontWeight: 700, color: BR.muted, marginTop: 4 }}>{S.card.sub}</div>}
        </div>
      </div>
      <div style={{ position: "absolute", top: 1000, width: "100%", textAlign: "center", fontSize: 112, fontWeight: 900, color: "#fff", WebkitTextStroke: `13px ${BR.ink}`, paintOrder: "stroke fill", letterSpacing: -1 }}>
        {S.word}
      </div>
      <div style={{ position: "absolute", bottom: 46, left: 0, right: 0, textAlign: "center" }}>
        <span style={{ fontSize: 30, fontWeight: 800, color: "#fff", background: "rgba(25,27,29,0.75)", borderRadius: 999, padding: "10px 26px" }}>{S.label}</span>
      </div>
    </AbsoluteFill>
  );
};
