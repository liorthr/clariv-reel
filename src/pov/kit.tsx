import React, { useMemo } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/** Primitives 3D « douces » du style POV : formes arrondies, matières mates. */
export type V3 = [number, number, number];

export const mat = (c: string, rough = 0.75, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: 0, ...extra });

export const RBox: React.FC<{ p: V3; s: V3; c: string; r?: V3; rad?: number; rough?: number; e?: number; map?: THREE.Texture; cast?: boolean }> = ({ p, s, c, r = [0, 0, 0], rad = 0.02, rough = 0.75, e = 0, map, cast = true }) => {
  const geo = useMemo(() => new RoundedBoxGeometry(s[0], s[1], s[2], 4, Math.min(rad, Math.min(...s) / 2 - 1e-4)), [s[0], s[1], s[2], rad]);
  return (
    <mesh position={p} rotation={r} geometry={geo} castShadow={cast} receiveShadow>
      <meshStandardMaterial color={c} roughness={rough} emissive={e ? c : "#000"} emissiveIntensity={e} map={map ?? null} />
    </mesh>
  );
};

export const Sph: React.FC<{ p: V3; r: number; c: string; s?: V3; rough?: number; rot?: V3; e?: number }> = ({ p, r, c, s = [1, 1, 1], rough = 0.7, rot = [0, 0, 0], e = 0 }) => (
  <mesh position={p} scale={s} rotation={rot} castShadow receiveShadow>
    <sphereGeometry args={[r, 32, 24]} />
    <meshStandardMaterial color={c} roughness={rough} emissive={e ? c : "#000"} emissiveIntensity={e} />
  </mesh>
);

export const Cyl: React.FC<{ p: V3; r: number; h: number; c: string; rot?: V3; r2?: number; rough?: number; e?: number }> = ({ p, r, h, c, rot = [0, 0, 0], r2, rough = 0.7, e = 0 }) => (
  <mesh position={p} rotation={rot} castShadow receiveShadow>
    <cylinderGeometry args={[r2 ?? r, r, h, 32]} />
    <meshStandardMaterial color={c} roughness={rough} emissive={e ? c : "#000"} emissiveIntensity={e} />
  </mesh>
);

/** Capsule tendue entre deux points (bras, doigts, avant-bras). */
export const Caps: React.FC<{ a: V3; b: V3; r: number; c: string; rough?: number }> = ({ a, b, r, c, rough = 0.7 }) => {
  const { pos, quat, len } = useMemo(() => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
    const d = vb.clone().sub(va);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    return { pos: va.clone().add(vb).multiplyScalar(0.5), quat: q, len: d.length() };
  }, [a.join(), b.join()]);
  return (
    <mesh position={pos} quaternion={quat} castShadow receiveShadow>
      <capsuleGeometry args={[r, Math.max(0.0001, len), 8, 20]} />
      <meshStandardMaterial color={c} roughness={rough} />
    </mesh>
  );
};

export const Torus: React.FC<{ p: V3; R: number; t: number; c: string; rot?: V3; arc?: number; rough?: number; metal?: number }> = ({ p, R, t, c, rot = [0, 0, 0], arc = Math.PI * 2, rough = 0.5, metal = 0 }) => (
  <mesh position={p} rotation={rot} castShadow>
    <torusGeometry args={[R, t, 16, 48, arc]} />
    <meshStandardMaterial color={c} roughness={rough} metalness={metal} />
  </mesh>
);

/** Texture dessinée en 2D (écran de téléphone, d'ordinateur, tableau). */
export const useCanvasTex = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, deps: unknown[]) =>
  useMemo(() => {
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    draw(cv.getContext("2d")!);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, deps);

export const roundRect = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
};

export const wrap = (g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number) => {
  let line = "", yy = y;
  for (const w of text.split(" ")) {
    const t = line ? line + " " + w : w;
    if (g.measureText(t).width > maxW && line) { g.fillText(line, x, yy); line = w; yy += lh; } else line = t;
  }
  if (line) g.fillText(line, x, yy);
  return yy;
};
