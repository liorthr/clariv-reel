import React, { useMemo } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { type V3 } from "./kit";

/**
 * Main stylisée réutilisable (spectateur et mentor). Construite paume vers le bas, doigts vers -z,
 * puis orientée par deux vecteurs : direction des doigts et normale de la paume.
 * curls : flexion [index, majeur, annulaire, auriculaire] en radians ; thumb : flexion du pouce.
 */
export type HandProps = {
  wrist: V3; fingerDir: V3; palmNormal: V3; side: 1 | -1;
  curls?: [number, number, number, number]; spread?: number; thumb?: { open: number; curl: number };
  skin: string; scale?: number; nail?: string; hideThumb?: boolean;
};

const SEG = (len: number, r: number, mat: THREE.Material, key: string, pos: THREE.Vector3, dir: THREE.Vector3) => {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  const mid = pos.clone().addScaledVector(dir.clone().normalize(), len / 2);
  return (
    <mesh key={key} position={mid} quaternion={q} material={mat} castShadow receiveShadow>
      <capsuleGeometry args={[r, len, 6, 16]} />
    </mesh>
  );
};

export const skinMat = (c: string) =>
  new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.55, sheen: 0.4, sheenColor: new THREE.Color("#ffd9c4"), sheenRoughness: 0.6, emissive: new THREE.Color("#5a1e10"), emissiveIntensity: 0.06 });

export const Hand: React.FC<HandProps> = ({ wrist, fingerDir, palmNormal, side, curls = [0.25, 0.3, 0.35, 0.4], spread = 0.06, thumb = { open: 0.5, curl: 0.3 }, skin, scale = 1, nail = "#f3c9bd", hideThumb }) => {
  const mat = useMemo(() => skinMat(skin), [skin]);
  const nailMat = useMemo(() => new THREE.MeshPhysicalMaterial({ color: nail, roughness: 0.25, clearcoat: 0.6 }), [nail]);
  const quat = useMemo(() => {
    const z = new THREE.Vector3(...fingerDir).normalize().negate();
    const y0 = new THREE.Vector3(...palmNormal).normalize().negate();
    const x = new THREE.Vector3().crossVectors(y0, z).normalize();
    const y = new THREE.Vector3().crossVectors(z, x).normalize();
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  }, [fingerDir.join(), palmNormal.join()]);
  const palmGeo = useMemo(() => new RoundedBoxGeometry(0.084, 0.028, 0.092, 4, 0.013), []);

  const parts: React.ReactNode[] = [];
  const xs = [-0.0285, -0.0095, 0.0095, 0.0275];
  const L: [number, number][] = [[0.03, 0.03], [0.034, 0.033], [0.032, 0.03], [0.024, 0.023]];
  const R = [0.0092, 0.0095, 0.0091, 0.008];
  xs.forEach((x0, i) => {
    const x = x0 * side;
    const c = curls[i];
    const fan = (i - 1.5) * spread * side;
    const base = new THREE.Vector3(x, 0.001, -0.088);
    const d1 = new THREE.Vector3(Math.sin(fan), -Math.sin(c), -Math.cos(c)).normalize();
    const p2 = base.clone().addScaledVector(d1, L[i][0]);
    const c2 = c * 1.35 + 0.05;
    const d2 = new THREE.Vector3(Math.sin(fan), -Math.sin(c2), -Math.cos(c2)).normalize();
    const tip = p2.clone().addScaledVector(d2, L[i][1]);
    parts.push(SEG(L[i][0], R[i], mat, `f${i}a`, base, d1));
    parts.push(SEG(L[i][1], R[i] * 0.94, mat, `f${i}b`, p2, d2));
    // ongle : sur le dessus du bout du doigt
    const up = new THREE.Vector3(0, Math.cos(c2), -Math.sin(c2)).normalize();
    const np = tip.clone().addScaledVector(d2, -0.008).addScaledVector(up, R[i] * 0.8);
    parts.push(
      <mesh key={`n${i}`} position={np} quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), d2)} material={nailMat}>
        <sphereGeometry args={[R[i] * 0.78, 12, 8]} />
      </mesh>,
    );
    // jointure
    parts.push(<mesh key={`k${i}`} position={[x, 0.006, -0.084]} material={mat}><sphereGeometry args={[R[i] * 1.12, 12, 10]} /></mesh>);
  });
  // pouce : part du bas de la paume, côté intérieur
  const tb = new THREE.Vector3(-0.038 * side, -0.008, -0.022);
  const td1 = new THREE.Vector3(-0.55 * side * (0.5 + thumb.open), -0.25, -0.8).normalize();
  const tp2 = tb.clone().addScaledVector(td1, 0.032);
  const tc = thumb.curl;
  const td2 = new THREE.Vector3(td1.x * (1 - tc) + 0.4 * side * tc, td1.y - 0.2 * tc, td1.z).normalize();
  if (!hideThumb) {
  parts.push(SEG(0.032, 0.0118, mat, "t1", tb, td1));
  parts.push(SEG(0.027, 0.0108, mat, "t2", tp2, td2));
  const ttip = tp2.clone().addScaledVector(td2, 0.027);
  parts.push(<mesh key="tn" position={ttip.clone().addScaledVector(td2, -0.007).add(new THREE.Vector3(0, 0.008, 0))} material={nailMat}><sphereGeometry args={[0.0085, 12, 8]} /></mesh>);
  }
  // éminence du pouce
  parts.push(<mesh key="th" position={[-0.026 * side, -0.01, -0.03]} scale={[1, 0.7, 1.4]} material={mat}><sphereGeometry args={[0.022, 16, 12]} /></mesh>);

  return (
    <group position={wrist} quaternion={quat} scale={scale}>
      <mesh position={[0, 0, -0.046]} geometry={palmGeo} material={mat} castShadow receiveShadow />
      {parts}
    </group>
  );
};

/** Avant-bras + manche en côte (pull du spectateur ou manche du mentor). */
export const Forearm: React.FC<{ wrist: V3; elbow: V3; skin: string; sleeve: string; bare?: number; r?: number }> = ({ wrist, elbow, skin, sleeve, bare = 0.32, r = 0.034 }) => {
  const w = new THREE.Vector3(...wrist), e = new THREE.Vector3(...elbow);
  const d = e.clone().sub(w);
  const len = d.length();
  const dir = d.clone().normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  const cuff = w.clone().addScaledVector(dir, len * bare);
  const sm = useMemo(() => skinMat(skin), [skin]);
  const fabric = useMemo(() => new THREE.MeshPhysicalMaterial({ color: sleeve, roughness: 0.95, sheen: 1, sheenColor: new THREE.Color("#ffffff").lerp(new THREE.Color(sleeve), 0.6), sheenRoughness: 0.8 }), [sleeve]);
  const skinLen = len * bare;
  return (
    <group>
      <mesh position={w.clone().addScaledVector(dir, skinLen / 2)} quaternion={q} material={sm} castShadow>
        <capsuleGeometry args={[r * 0.88, skinLen, 6, 16]} />
      </mesh>
      <mesh position={cuff.clone().addScaledVector(dir, (len - skinLen) / 2)} quaternion={q} material={fabric} castShadow>
        <capsuleGeometry args={[r * 1.45, len - skinLen, 6, 20]} />
      </mesh>
      <mesh position={cuff.clone().addScaledVector(dir, 0.012)} quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir)} material={fabric} castShadow>
        <torusGeometry args={[r * 1.32, r * 0.42, 12, 28]} />
      </mesh>
    </group>
  );
};
