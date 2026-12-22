import React from 'react';
import { PALETTE } from '../../room/Furniture';

/*
 * Small building blocks for the Shuuchuu Corners models (GAME-7): flat-shaded low-poly boxes, cylinders, balls, cones and rings.
 * Colours come from the item's variant { a, b, c }; PALETTE is the shared warm set.
 */

export { PALETTE };
export const INK = PALETTE.ink;

export const Mat = ({ c, r = 0.85, e, ei = 0, o }) => (
    <meshStandardMaterial color={c} roughness={r} flatShading emissive={e || '#000000'} emissiveIntensity={ei} transparent={o !== undefined} opacity={o ?? 1} />
);

/** Box. p position, s size [w,h,d]. */
export const B = ({ p = [0, 0, 0], s, c, r, rot, e, ei, o }) => (
    <mesh position={p} rotation={rot} castShadow receiveShadow>
        <boxGeometry args={s} />
        <Mat c={c} r={r} e={e} ei={ei} o={o} />
    </mesh>
);

/** Cylinder. r top radius, rb bottom radius (default r), h height. sc scales the whole mesh (ovals). */
export const Y = ({ p = [0, 0, 0], r, rb, h, c, seg = 12, rot, sc, e, ei, o, rough }) => (
    <mesh position={p} rotation={rot} scale={sc} castShadow receiveShadow>
        <cylinderGeometry args={[r, rb ?? r, h, seg]} />
        <Mat c={c} r={rough} e={e} ei={ei} o={o} />
    </mesh>
);

/** Ball (a low-poly sphere). sc squashes it. */
export const S = ({ p = [0, 0, 0], r, c, sc, seg = 8, rot, e, ei, o, rough }) => (
    <mesh position={p} rotation={rot} scale={sc} castShadow receiveShadow>
        <sphereGeometry args={[r, seg, Math.max(5, seg - 2)]} />
        <Mat c={c} r={rough} e={e} ei={ei} o={o} />
    </mesh>
);

/** Cone. */
export const K = ({ p = [0, 0, 0], r, h, c, seg = 7, rot, e, ei }) => (
    <mesh position={p} rotation={rot} castShadow receiveShadow>
        <coneGeometry args={[r, h, seg]} />
        <Mat c={c} e={e} ei={ei} />
    </mesh>
);

/** Ring (torus). r radius, t tube, arc in radians. */
export const T = ({ p = [0, 0, 0], r, t = 0.02, c, arc = Math.PI * 2, rot, seg = 14 }) => (
    <mesh position={p} rotation={rot} castShadow>
        <torusGeometry args={[r, t, 6, seg, arc]} />
        <Mat c={c} />
    </mesh>
);

/** Four legs under a w x d top, height h. */
export const Legs = ({ w, d, h, c, t = 0.05 }) => (
    <>{[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz], i) => <B key={i} p={[sx * (w / 2 - t), h / 2, sz * (d / 2 - t)]} s={[t, h, t]} c={c} />)}</>
);

/** A warm point light that only exists while the world glows (night worlds). */
export const Glow = ({ on, p = [0, 0.3, 0], color = '#ffc27a', i = 4, dist = 4 }) => (on ? <pointLight position={p} color={color} intensity={i} distance={dist} decay={2} /> : null);

/** A pot: terracotta-style planter. */
export const Pot = ({ c, r = 0.2, h = 0.3, soil = '#6b4a35' }) => (
    <group>
        <Y p={[0, h / 2, 0]} r={r} rb={r * 0.72} h={h} c={c} />
        <Y p={[0, h, 0]} r={r * 1.06} h={h * 0.12} c={c} />
        <Y p={[0, h * 0.97, 0]} r={r * 0.92} h={0.02} c={soil} />
    </group>
);

/** A leaf blade: a flattened ball. */
export const Leaf = ({ p, rot, len = 0.3, wid = 0.1, c }) => (
    <mesh position={p} rotation={rot} scale={[wid, 0.025, len]} castShadow>
        <sphereGeometry args={[1, 7, 5]} />
        <Mat c={c} r={0.75} />
    </mesh>
);
