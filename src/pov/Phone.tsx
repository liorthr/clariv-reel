import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { RBox, roundRect, wrap, type V3 } from "./kit";
import { Hand, Forearm } from "./Hand";
import { BR, SKIN, SLEEVE } from "./PovV2";

/**
 * Téléphone tenu par le spectateur (main droite). L'écran est dessiné en 2D :
 * - « accueil » : écran verrouillé aux couleurs Clariv ;
 * - « message » : conversation, chaque réplique de l'interlocuteur = message vocal (onde + transcription) ;
 * - « appel » : appel vidéo, avatar stylisé (aucun visage réaliste), anneau qui pulse quand il parle.
 */
export type Contact = { name: string; business: string; color: string };
export type Screen =
  | { mode: "accueil" }
  | { mode: "message"; msgs: { text: string; dur: number; progress: number }[] }
  | { mode: "appel"; level: number; seconds: number; caption?: string };

const W = 540, H = 1120;
const font = (w: number, s: number) => `${w} ${s}px Inter, sans-serif`;

const drawStatus = (g: CanvasRenderingContext2D, dark: boolean) => {
  g.fillStyle = dark ? "#fff" : BR.ink;
  g.font = font(800, 26); g.fillText("14:32", 40, 52);
  g.fillRect(430, 34, 46, 22); g.fillRect(478, 40, 4, 10);
  [0, 1, 2, 3].forEach((i) => g.fillRect(380 + i * 10, 52 - (i + 1) * 5, 7, (i + 1) * 5));
};

const bars = (seed: number, n: number) => Array.from({ length: n }, (_, i) => 0.25 + 0.75 * Math.abs(Math.sin(i * 1.7 + seed) * Math.cos(i * 0.6 + seed * 0.3)));

function drawScreen(g: CanvasRenderingContext2D, s: Screen, c: Contact) {
  if (s.mode === "accueil") {
    const gr = g.createLinearGradient(0, 0, W, H);
    gr.addColorStop(0, BR.brand); gr.addColorStop(1, BR.deep);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    drawStatus(g, true);
    g.fillStyle = "#fff"; g.textAlign = "center";
    g.font = font(800, 140); g.fillText("14:32", W / 2, 330);
    g.font = font(700, 34); g.fillText("mardi 3 décembre", W / 2, 390);
    g.textAlign = "left";
    return;
  }
  if (s.mode === "message") {
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, W, H);
    drawStatus(g, false);
    g.fillStyle = BR.soft; g.fillRect(0, 70, W, 130);
    g.fillStyle = c.color; g.beginPath(); g.arc(78, 135, 40, 0, 7); g.fill();
    g.fillStyle = "#fff"; g.font = font(800, 40); g.textAlign = "center"; g.fillText(c.name[0], 78, 149); g.textAlign = "left";
    g.fillStyle = BR.ink; g.font = font(800, 36); g.fillText(c.name, 138, 128);
    g.fillStyle = BR.muted; g.font = font(700, 26); g.fillText(c.business, 138, 164);
    let y = 240;
    const shown = s.msgs.slice(-2); // les deux derniers messages tiennent à l'écran
    shown.forEach((m, k) => {
      const txtLines = (() => { g.font = font(700, 38); const words = m.text.split(" "); let line = "", n = 1; for (const w of words) { const t = line ? line + " " + w : w; if (g.measureText(t).width > 420 && line) { n++; line = w; } else line = t; } return n; })();
      const h = 130 + txtLines * 48;
      g.fillStyle = BR.soft; roundRect(g, 26, y, 470, h, 34); g.fill();
      // message vocal : bouton lecture + onde qui se remplit + durée
      g.fillStyle = c.color; g.beginPath(); g.arc(84, y + 58, 30, 0, 7); g.fill();
      g.fillStyle = "#fff";
      if (m.progress > 0 && m.progress < 1) { g.fillRect(74, y + 44, 7, 28); g.fillRect(88, y + 44, 7, 28); }
      else { g.beginPath(); g.moveTo(75, y + 42); g.lineTo(99, y + 58); g.lineTo(75, y + 74); g.closePath(); g.fill(); }
      bars(k + m.text.length, 26).forEach((b, i) => {
        const on = i / 26 < m.progress;
        g.fillStyle = on ? c.color : "#c9cbd3";
        const bh = 8 + b * 44;
        roundRect(g, 132 + i * 11, y + 58 - bh / 2, 7, bh, 3.5); g.fill();
      });
      g.fillStyle = BR.muted; g.font = font(700, 24);
      const sec = Math.max(1, Math.round(m.dur));
      g.fillText(`0:${String(sec).padStart(2, "0")}`, 430, y + 66);
      g.fillStyle = BR.ink; g.font = font(700, 38);
      wrap(g, m.text, 50, y + 142, 420, 48);
      y += h + 26;
    });
    g.strokeStyle = BR.line; g.lineWidth = 3; roundRect(g, 24, 1000, 492, 84, 42); g.stroke();
    g.fillStyle = "#a3a4ad"; g.font = font(700, 28); g.fillText("Écrire une réponse…", 60, 1052);
    return;
  }
  // appel vidéo
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, "#f6efe9"); gr.addColorStop(1, "#e7ddd5");
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // arrière-plan suggéré (salon de coiffure : miroir, étagère)
  g.fillStyle = "#d9cbc0"; roundRect(g, 60, 150, 170, 280, 20); g.fill();
  g.fillStyle = "#c9b6a8"; g.fillRect(320, 260, 200, 14);
  ["#cd3a51", "#5b3fd0", "#198268"].forEach((col, i) => { g.fillStyle = col; roundRect(g, 340 + i * 50, 205, 34, 55, 8); g.fill(); });
  // avatar stylisé : buste + tête ronde + cheveux, sans traits réalistes
  const cx = W / 2, cy = 600;
  const ring = 0.5 + 0.5 * s.level;
  g.strokeStyle = c.color; g.globalAlpha = 0.25 + 0.5 * s.level; g.lineWidth = 10 + 14 * s.level;
  g.beginPath(); g.arc(cx, cy, 175 + 18 * ring, 0, 7); g.stroke(); g.globalAlpha = 1;
  g.fillStyle = c.color; g.beginPath(); g.ellipse(cx, cy + 330, 230, 190, 0, Math.PI, 0); g.fill();
  g.fillStyle = "#3b2620"; g.beginPath(); g.ellipse(cx, cy - 10, 150, 165, 0, 0, 7); g.fill();
  g.fillStyle = "#e9b48e"; g.beginPath(); g.ellipse(cx, cy + 15, 112, 128, 0, 0, 7); g.fill();
  g.fillStyle = "#3b2620"; g.beginPath(); g.ellipse(cx - 20, cy - 90, 120, 60, -0.3, 0, 7); g.fill();
  g.fillStyle = "#2a1c18"; [-1, 1].forEach((sd) => { g.beginPath(); g.ellipse(cx + sd * 40, cy + 10, 11, 14, 0, 0, 7); g.fill(); });
  g.strokeStyle = "#b5563f"; g.lineWidth = 7; g.lineCap = "round";
  g.beginPath(); g.ellipse(cx, cy + 62, 30, 10 + 22 * s.level, 0, 0.1, Math.PI - 0.1); g.stroke();
  drawStatus(g, false);
  g.fillStyle = "rgba(25,27,29,0.55)"; roundRect(g, 30, 80, 300, 70, 35); g.fill();
  g.fillStyle = "#fff"; g.font = font(800, 30); g.fillText(`${c.name} · ${Math.floor(s.seconds / 60)}:${String(Math.floor(s.seconds % 60)).padStart(2, "0")}`, 56, 126);
  // vignette « moi » (pull du spectateur)
  g.fillStyle = "#cfd3dc"; roundRect(g, 360, 760, 150, 200, 22); g.fill();
  g.fillStyle = SLEEVE; g.beginPath(); g.ellipse(435, 960, 70, 70, 0, Math.PI, 0); g.fill();
  g.fillStyle = SKIN; g.beginPath(); g.arc(435, 850, 40, 0, 7); g.fill();
  g.fillStyle = "#e53e3e"; g.beginPath(); g.arc(W / 2, 1040, 46, 0, 7); g.fill();
  g.strokeStyle = "#fff"; g.lineWidth = 9; g.beginPath(); g.arc(W / 2, 1052, 22, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
}

const useScreenTex = (s: Screen, c: Contact) => {
  const key = JSON.stringify(s);
  const tex = useMemo(() => {
    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    drawScreen(cv.getContext("2d")!, s, c);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }, [key, c.name]);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
};

export const PhoneInHand: React.FC<{ p: V3; r: V3; screen: Screen; contact: Contact; scale?: number }> = ({ p, r, screen, contact, scale = 1 }) => {
  const tex = useScreenTex(screen, contact);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ toneMapped: false }), []);
  mat.map = tex; mat.needsUpdate = true;
  const PW = 0.074, PH = 0.155;
  return (
    <group position={p} rotation={r} scale={scale}>
      <RBox p={[0, 0, 0]} s={[PW, PH, 0.009]} c="#2a2b33" rad={0.009} rough={0.3} />
      <mesh position={[0, 0, 0.0047]} material={mat}><planeGeometry args={[PW - 0.006, PH - 0.007]} /></mesh>
      <Hand wrist={[0.047, -0.035, -0.026]} fingerDir={[-1, 0.18, 0]} palmNormal={[0, 0, 1]} side={1} skin={SKIN} curls={[1.15, 1.2, 1.2, 1.15]} spread={0.02} hideThumb />
      <mesh position={[0.046, -0.066, 0.006]} rotation={[0, 0, 0.75]} castShadow><capsuleGeometry args={[0.0115, 0.04, 6, 16]} /><meshPhysicalMaterial color={SKIN} roughness={0.55} sheen={0.4} /></mesh>
      <mesh position={[0.032, -0.047, 0.012]} rotation={[0, 0, 0.75]}><sphereGeometry args={[0.0082, 12, 8]} /><meshPhysicalMaterial color="#f3c9bd" roughness={0.25} clearcoat={0.6} /></mesh>
      <Forearm wrist={[0.05, -0.075, -0.03]} elbow={[0.16, -0.42, 0.24]} skin={SKIN} sleeve={SLEEVE} />
    </group>
  );
};
