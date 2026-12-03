import React, { useMemo } from "react";
import * as THREE from "three";
import { type V3 } from "./kit";
import { Hand, skinMat } from "./Hand";

/**
 * Léo, mentor Clariv (mascotte unique). Hoodie violet Clariv avec logo « C », casque audio blanc autour du cou.
 * Repère local : y = 0 au niveau du plateau de table ; il regarde vers +z (la caméra = le spectateur).
 */
export const LEO = { skin: "#eab68f", hair: "#2b1d17", hoodie: "#5b3fd0", hoodieDeep: "#4a31b3", phones: "#f4f3f8", phonesDark: "#1d1d24", iris: "#5a3a22" };

export type LeoPose = {
  mouth: number; // 0 fermé → 1 grand ouvert
  smile?: number; // 0 neutre → 1 sourire
  blink?: number; // 0 ouvert → 1 fermé
  brow?: number; // -1 froncé → 1 surpris
  gesture: "explique" | "accueil" | "repos";
  /** Mélange continu des gestes (animation) : poids [repos, explique, accueil]. Prioritaire sur `gesture`. */
  mix?: [number, number, number];
  headTilt?: number;
  nod?: number; // hochement (rad, + = vers le bas)
  yaw?: number; // tête tournée (rad)
  lean?: number; // buste penché vers l'avant (rad)
};

type ArmPose = { el: V3; wr: V3; fd: V3; pn: V3; curls: [number, number, number, number]; spread: number; thumbOpen: number };
const ARM: Record<"repos" | "explique" | "accueil", ArmPose> = {
  repos: { el: [0.29, 0.02, 0.1], wr: [0.17, 0.03, 0.3], fd: [-0.55, -0.12, 0.83], pn: [0, -1, 0], curls: [0.35, 0.45, 0.5, 0.55], spread: 0.06, thumbOpen: 0.5 },
  explique: { el: [0.31, 0.04, 0.12], wr: [0.24, 0.12, 0.3], fd: [-0.35, 0.25, 0.9], pn: [-0.25, 0.92, 0.1], curls: [0.18, 0.22, 0.28, 0.34], spread: 0.035, thumbOpen: 0.8 },
  accueil: { el: [0.31, 0.04, 0.12], wr: [0.33, 0.2, 0.3], fd: [0.25, 0.9, 0.3], pn: [-0.1, -0.25, 0.96], curls: [0.08, 0.1, 0.14, 0.2], spread: 0.035, thumbOpen: 0.8 },
};
const blendArm = (w: [number, number, number]): ArmPose => {
  const ks = ["repos", "explique", "accueil"] as const;
  const s = w[0] + w[1] + w[2] || 1;
  const lin = (f: (a: ArmPose) => number[]) => f(ARM.repos).map((_, i) => ks.reduce((acc, k, j) => acc + (w[j] / s) * f(ARM[k])[i], 0));
  const nrm = (v: number[]) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l] as V3; };
  return {
    el: lin((a) => a.el) as V3, wr: lin((a) => a.wr) as V3, fd: nrm(lin((a) => a.fd)), pn: nrm(lin((a) => a.pn)),
    curls: lin((a) => a.curls) as [number, number, number, number], spread: lin((a) => [a.spread])[0], thumbOpen: lin((a) => [a.thumbOpen])[0],
  };
};

const fabricMat = (c: string) =>
  new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.92, sheen: 1, sheenColor: new THREE.Color("#c9bcff"), sheenRoughness: 0.75 });
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const Limb: React.FC<{ a: V3; b: V3; r: number; mat: THREE.Material; r2?: number }> = ({ a, b, r, mat }) => {
  const va = V(...a), vb = V(...b);
  const d = vb.clone().sub(va);
  return (
    <mesh position={va.clone().add(vb).multiplyScalar(0.5)} quaternion={new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())} material={mat} castShadow receiveShadow>
      <capsuleGeometry args={[r, d.length(), 8, 20]} />
    </mesh>
  );
};

const Eye: React.FC<{ x: number; y: number; blink: number; skin: THREE.Material }> = ({ x, y, blink, skin }) => {
  const white = useMemo(() => new THREE.MeshPhysicalMaterial({ color: "#fbfaf7", roughness: 0.15, clearcoat: 1 }), []);
  const iris = useMemo(() => new THREE.MeshPhysicalMaterial({ color: LEO.iris, roughness: 0.2, clearcoat: 1 }), []);
  const pupil = useMemo(() => new THREE.MeshBasicMaterial({ color: "#0c0a0a" }), []);
  const hi = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ffffff" }), []);
  return (
    <group position={[x, y, 0.138]}>
      <mesh material={white} scale={[1, 1.2, 0.55]}><sphereGeometry args={[0.03, 24, 18]} /></mesh>
      <mesh material={iris} position={[0, -0.002, 0.014]} scale={[1, 1.1, 0.45]}><sphereGeometry args={[0.02, 24, 18]} /></mesh>
      <mesh material={pupil} position={[0, -0.002, 0.0225]} scale={[1, 1.1, 0.3]}><sphereGeometry args={[0.011, 16, 12]} /></mesh>
      <mesh material={hi} position={[0.007, 0.009, 0.026]}><sphereGeometry args={[0.0048, 10, 8]} /></mesh>
      <mesh material={hi} position={[-0.007, -0.008, 0.025]}><sphereGeometry args={[0.0024, 8, 6]} /></mesh>
      {/* paupière supérieure : descend pour le clignement */}
      <mesh material={skin} position={[0, 0.002, 0.001]} rotation={[-0.15 + (1 - blink) * -1.75, 0, 0]} scale={[1.06, 1.26, 0.6]}>
        <sphereGeometry args={[0.0305, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
    </group>
  );
};

export const Leo: React.FC<{ pose: LeoPose; p: V3; ry?: number }> = ({ pose, p, ry = 0 }) => {
  const skin = useMemo(() => skinMat(LEO.skin), []);
  const hoodie = useMemo(() => fabricMat(LEO.hoodie), []);
  const hoodieDeep = useMemo(() => fabricMat(LEO.hoodieDeep), []);
  const hair = useMemo(() => new THREE.MeshPhysicalMaterial({ color: LEO.hair, roughness: 0.6, sheen: 0.6, sheenColor: new THREE.Color("#7a5a48") }), []);
  const white = useMemo(() => new THREE.MeshPhysicalMaterial({ color: LEO.phones, roughness: 0.3, clearcoat: 0.8 }), []);
  const dark = useMemo(() => new THREE.MeshPhysicalMaterial({ color: LEO.phonesDark, roughness: 0.45 }), []);
  const mouthMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#4a1a24", roughness: 0.8 }), []);
  const tongue = useMemo(() => new THREE.MeshStandardMaterial({ color: "#e06a76", roughness: 0.6 }), []);
  const teeth = useMemo(() => new THREE.MeshStandardMaterial({ color: "#fbfbf7", roughness: 0.4 }), []);
  const cheek = useMemo(() => new THREE.MeshStandardMaterial({ color: "#ee8a7e", roughness: 0.9, transparent: true, opacity: 0.55 }), []);
  const logo = useMemo(() => new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.7 }), []);
  const torso = useMemo(() => {
    const pts = [[0.0, -0.32], [0.16, -0.3], [0.185, -0.12], [0.205, 0.06], [0.205, 0.17], [0.175, 0.245], [0.11, 0.295], [0.05, 0.31], [0.0, 0.312]].map(([r, y]) => new THREE.Vector2(r, y));
    return new THREE.LatheGeometry(pts, 48);
  }, []);

  const { mouth, smile = 0.4, blink = 0, brow = 0, headTilt = 0, nod = 0, yaw = 0, lean = 0 } = pose;
  const hy = 0.565;
  // bras
  const shL: V3 = [-0.2, 0.22, 0], shR: V3 = [0.2, 0.22, 0];
  const elL: V3 = [-0.29, 0.02, 0.1], wrL: V3 = [-0.17, 0.03, 0.3];
  const gest = pose.gesture;
  const arm = blendArm(pose.mix ?? (gest === "repos" ? [1, 0, 0] : gest === "explique" ? [0, 1, 0] : [0, 0, 1]));
  const elR = arm.el, wrR = arm.wr;

  return (
    <group position={p} rotation={[0, ry, 0]}>
     <group rotation={[lean, 0, 0]}>
      {/* buste en hoodie */}
      <mesh geometry={torso} material={hoodie} scale={[1.12, 1, 0.74]} castShadow receiveShadow />
      {/* capuche posée dans le dos */}
      <mesh material={hoodieDeep} position={[0, 0.31, -0.06]} rotation={[Math.PI / 2 + 0.5, 0, 0]} castShadow><torusGeometry args={[0.105, 0.05, 16, 40]} /></mesh>
      <mesh material={hoodie} position={[0, 0.33, -0.13]} scale={[1.1, 0.8, 0.7]} castShadow><sphereGeometry args={[0.12, 24, 16]} /></mesh>
      {/* cordons + embouts */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <Limb a={[s * 0.035, 0.27, 0.115]} b={[s * 0.045, 0.1, 0.14]} r={0.0065} mat={logo} />
          <mesh material={dark} position={[s * 0.045, 0.085, 0.14]}><capsuleGeometry args={[0.009, 0.018, 4, 10]} /></mesh>
        </group>
      ))}
      {/* logo Clariv (C + œil) sur la poitrine */}
      <group position={[-0.105, 0.14, 0.145]} rotation={[0, -0.35, 0]}>
        <mesh material={logo} rotation={[0, 0, Math.PI * 0.3]}><torusGeometry args={[0.024, 0.0065, 10, 30, Math.PI * 1.4]} /></mesh>
        <mesh material={logo} position={[0.004, 0, 0.002]}><sphereGeometry args={[0.0075, 12, 10]} /></mesh>
      </group>
      {/* cou */}
      <mesh material={skin} position={[0, 0.36, 0]}><cylinderGeometry args={[0.064, 0.07, 0.12, 24]} /></mesh>

      {/* casque audio autour du cou : arceau sombre, oreillettes blanches */}
      <mesh material={dark} position={[0, 0.395, -0.01]} rotation={[Math.PI / 2 - 0.38, 0, 0]}><torusGeometry args={[0.118, 0.012, 12, 48, Math.PI * 1.35]} /></mesh>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.118, 0.37, 0.065]} rotation={[0.3, 0, s * 0.55]}>
          <mesh material={white} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.052, 0.052, 0.038, 32]} /></mesh>
          <mesh material={dark} position={[-s * 0.021, 0, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.042, 0.042, 0.012, 32]} /></mesh>
          <mesh material={hoodie} position={[s * 0.02, 0, 0]} rotation={[0, s * Math.PI / 2, 0]}><torusGeometry args={[0.034, 0.005, 8, 32]} /></mesh>
        </group>
      ))}

      {/* bras */}
      <Limb a={shL} b={elL} r={0.058} mat={hoodie} />
      <Limb a={elL} b={wrL} r={0.054} mat={hoodie} />
      <Limb a={shR} b={elR} r={0.058} mat={hoodie} />
      <Limb a={elR} b={wrR} r={0.054} mat={hoodie} />
      {[[elL, wrL], [elR, wrR]].map(([e, w], i) => {
        const d = V(...w).sub(V(...e)).normalize();
        const c = V(...w).addScaledVector(d, -0.03);
        return <mesh key={i} material={hoodieDeep} position={c} quaternion={new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d)}><torusGeometry args={[0.046, 0.016, 10, 28]} /></mesh>;
      })}
      <Hand wrist={wrL} fingerDir={[0.55, -0.12, 0.83]} palmNormal={[0, -1, 0]} side={-1} skin={LEO.skin} scale={1.25} curls={[0.35, 0.45, 0.5, 0.55]} />
      <Hand wrist={wrR} fingerDir={arm.fd} palmNormal={arm.pn} side={1} skin={LEO.skin} scale={1.25} curls={arm.curls} spread={arm.spread} thumb={{ open: arm.thumbOpen, curl: 0.1 }} />

      {/* tête */}
      <group position={[0, hy, 0]} rotation={[nod, yaw, headTilt]}>
        <mesh material={skin} scale={[1.02, 1.04, 0.96]} castShadow><sphereGeometry args={[0.17, 64, 48]} /></mesh>
        
        {[-1, 1].map((s) => (
          <group key={s}>
            <mesh material={skin} position={[s * 0.168, -0.01, -0.01]} scale={[0.45, 1, 0.8]}><sphereGeometry args={[0.04, 20, 16]} /></mesh>
            <Eye x={s * 0.06} y={0.012} blink={blink} skin={skin} />
            {/* sourcil */}
            <mesh material={hair} position={[s * 0.06, 0.066 + brow * 0.012, 0.15]} rotation={[0.15, 0, Math.PI / 2 - s * (0.06 + brow * 0.08)]} scale={[1, 1, 0.6]}>
              <capsuleGeometry args={[0.0085, 0.04, 6, 12]} />
            </mesh>
            <mesh material={cheek} position={[s * 0.1, -0.045, 0.128]} scale={[1, 0.6, 0.3]}><sphereGeometry args={[0.025, 16, 12]} /></mesh>
          </group>
        ))}
        {/* nez */}
        <mesh material={skin} position={[0, -0.022, 0.168]} scale={[1.15, 0.9, 1]}><sphereGeometry args={[0.019, 20, 16]} /></mesh>
        {/* bouche */}
        {mouth > 0.06 ? (
          <group position={[0, -0.066, 0.15]}>
            <mesh material={mouthMat} rotation={[Math.PI, 0, 0]} scale={[1.35 + smile * 0.25, 0.35 + 0.75 * mouth, 0.45]}><sphereGeometry args={[0.03, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
            <mesh material={teeth} position={[0, -0.003, 0.004]} scale={[1.5, 0.22, 0.3]}><sphereGeometry args={[0.022, 16, 10]} /></mesh>
            <mesh material={tongue} position={[0, -0.012 - 0.012 * mouth, 0.006]} scale={[1.3, 0.45, 0.35]}><sphereGeometry args={[0.018, 16, 10]} /></mesh>
          </group>
        ) : (
          <mesh material={mouthMat} position={[0, -0.062 - smile * 0.004, 0.152]} rotation={[0.15, 0, Math.PI + 0.45 - smile * 0.1]}>
            <torusGeometry args={[0.032, 0.0055, 8, 32, Math.PI - 0.9 + smile * 0.2]} />
          </mesh>
        )}
        {/* cheveux : calotte lisse + mèche avant sculptée */}
        <mesh material={hair} position={[0, 0.012, -0.012]} rotation={[-0.55, 0, 0]} scale={[1.05, 1.06, 1.06]}>
          <sphereGeometry args={[0.175, 40, 24, 0, Math.PI * 2, 0, 1.3]} />
        </mesh>
        {[[-0.07, 0.135, 0.09, 0.4, 0.07], [0.0, 0.155, 0.1, 0.0, 0.075], [0.07, 0.14, 0.085, -0.45, 0.065], [0.035, 0.172, 0.04, -0.2, 0.07]].map(([x, y, z, rz, r], i) => (
          <mesh key={i} material={hair} position={[x, y, z]} rotation={[0.35, 0, rz]} scale={[1.25, 0.62, 0.95]}><sphereGeometry args={[r, 24, 18]} /></mesh>
        ))}
        {[-1, 1].map((s) => <mesh key={s} material={hair} position={[s * 0.158, 0.035, 0.02]} scale={[0.35, 0.8, 0.6]}><sphereGeometry args={[0.05, 16, 12]} /></mesh>)}
      </group>
     </group>
    </group>
  );
};
