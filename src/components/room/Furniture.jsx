import React from 'react';
import { DoubleSide, Vector2 } from 'three';
import { SPECIES_BY_ID } from '../../data/gardenItems';
import { parseVaseId, rareColor } from '../../utils/gardenPick';
import { Cyl as PCyl, Flower } from '../garden/Plants';

/*
 * Low-poly furniture for the cozy room (GAME-1, D-24), drawn from simple shapes so it works
 * offline with no model files. Each model faces +z and is centered on its footprint at y = 0.
 * To switch to a CC0 model pack later, replace a case here; game logic does not change.
 */

export const PALETTE = {
    wood: '#b9875a', woodDark: '#7b5134', woodLight: '#d9b58c', cream: '#efe4d0', sage: '#8fb08a', leaf: '#4f8a55',
    leafDark: '#3c6e44', terracotta: '#c9714c', mustard: '#dba543', blue: '#6c8fba', plum: '#8a5a83', ink: '#2d3142',
    white: '#f6f2ea', orange: '#e8925a', grey: '#9aa0ab',
};

const Mat = ({ c, r = 0.85, e, ei = 0, o }) => (
    <meshStandardMaterial color={c} roughness={r} emissive={e || '#000000'} emissiveIntensity={ei} transparent={o !== undefined} opacity={o ?? 1} />
);
const Box = ({ p, s, c, r, rot, e, ei }) => (
    <mesh position={p} rotation={rot} castShadow receiveShadow>
        <boxGeometry args={s} />
        <Mat c={c} r={r} e={e} ei={ei} />
    </mesh>
);
const Cyl = ({ p, rt, rb, h, c, seg = 18, r, e, ei, rot }) => (
    <mesh position={p} rotation={rot} castShadow receiveShadow>
        <cylinderGeometry args={[rt, rb ?? rt, h, seg]} />
        <Mat c={c} r={r} e={e} ei={ei} />
    </mesh>
);
const Ball = ({ p, rad, c, sc, seg = 16, r, rot }) => (
    <mesh position={p} rotation={rot} scale={sc} castShadow receiveShadow>
        <sphereGeometry args={[rad, seg, Math.max(8, seg - 4)]} />
        <Mat c={c} r={r} />
    </mesh>
);
const legs = (w, d, h, c, t = 0.05) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz], i) => (
    <Box key={i} p={[sx * (w / 2 - t), h / 2, sz * (d / 2 - t)]} s={[t, h, t]} c={c} />
));

/* ---------- Models ---------- */

export const Cactus = () => (
    <group>
        <Cyl p={[0, 0.12, 0]} rt={0.17} rb={0.13} h={0.24} c={PALETTE.terracotta} />
        <Cyl p={[0, 0.25, 0]} rt={0.16} h={0.03} c="#6b4a35" />
        <Cyl p={[0, 0.45, 0]} rt={0.09} h={0.4} c={PALETTE.leaf} seg={10} />
        <Ball p={[0, 0.65, 0]} rad={0.09} c={PALETTE.leaf} seg={10} />
        <Cyl p={[0.12, 0.48, 0]} rt={0.045} h={0.16} c={PALETTE.leaf} seg={8} />
        <Ball p={[0.12, 0.56, 0]} rad={0.045} c={PALETTE.leaf} seg={8} />
        <Ball p={[0, 0.75, 0]} rad={0.03} c="#f08fb0" seg={8} />
    </group>
);

export const Monstera = () => {
    const leaves = [[0, 0.95, 0, 0], [0.22, 0.8, 0.08, 0.9], [-0.22, 0.85, 0.05, -0.9], [0.1, 0.72, -0.2, 2.4], [-0.12, 0.7, 0.2, -2.2], [0.05, 1.08, 0.1, 0.4]];
    return (
        <group>
            <Cyl p={[0, 0.18, 0]} rt={0.22} rb={0.17} h={0.36} c={PALETTE.cream} />
            <Cyl p={[0, 0.37, 0]} rt={0.2} h={0.03} c="#6b4a35" />
            <Cyl p={[0, 0.55, 0]} rt={0.02} h={0.4} c={PALETTE.leafDark} seg={6} />
            {leaves.map(([x, y, z, a], i) => (
                <mesh key={i} position={[x, y, z]} rotation={[-0.5, a, 0.3]} scale={[1, 0.18, 0.75]} castShadow>
                    <sphereGeometry args={[0.24, 10, 8]} />
                    <Mat c={i % 2 ? PALETTE.leaf : PALETTE.leafDark} r={0.7} />
                </mesh>
            ))}
        </group>
    );
};

const SideTable = () => (
    <group>
        <Cyl p={[0, 0.5, 0]} rt={0.3} h={0.05} c={PALETTE.woodLight} />
        <Cyl p={[0, 0.25, 0]} rt={0.04} h={0.5} c={PALETTE.woodDark} seg={8} />
        <Cyl p={[0, 0.02, 0]} rt={0.18} h={0.04} c={PALETTE.woodDark} />
        <Cyl p={[0.08, 0.58, 0.02]} rt={0.06} h={0.11} c={PALETTE.white} seg={12} />
        <Cyl p={[0.08, 0.632, 0.02]} rt={0.05} h={0.01} c="#6b3f22" seg={12} />
        <Box p={[-0.1, 0.54, -0.06]} s={[0.22, 0.03, 0.16]} c={PALETTE.blue} />
    </group>
);

const Rug = () => (
    <group>
        <Cyl p={[0, 0.012, 0]} rt={0.95} h={0.02} c={PALETTE.terracotta} seg={40} r={1} />
        <Cyl p={[0, 0.016, 0]} rt={0.68} h={0.02} c={PALETTE.cream} seg={40} r={1} />
        <Cyl p={[0, 0.02, 0]} rt={0.4} h={0.02} c={PALETTE.mustard} seg={32} r={1} />
    </group>
);

const Chair = () => (
    <group>
        {legs(0.45, 0.45, 0.45, PALETTE.woodDark)}
        <Box p={[0, 0.47, 0]} s={[0.48, 0.05, 0.48]} c={PALETTE.wood} />
        <Box p={[0, 0.78, -0.22]} s={[0.48, 0.12, 0.04]} c={PALETTE.wood} />
        <Box p={[-0.2, 0.65, -0.22]} s={[0.04, 0.3, 0.04]} c={PALETTE.woodDark} />
        <Box p={[0.2, 0.65, -0.22]} s={[0.04, 0.3, 0.04]} c={PALETTE.woodDark} />
        <Box p={[0, 0.51, 0.02]} s={[0.38, 0.04, 0.38]} c={PALETTE.sage} />
    </group>
);

export const Lamp = ({ glow }) => (
    <group>
        <Cyl p={[0, 0.02, 0]} rt={0.18} h={0.04} c={PALETTE.ink} />
        <Cyl p={[0, 0.7, 0]} rt={0.022} h={1.35} c={PALETTE.ink} seg={8} />
        <Cyl p={[0, 1.42, 0]} rt={0.14} rb={0.26} h={0.28} c="#f4e1b8" e="#ffc773" ei={glow ? 0.9 : 0.25} />
        {glow && <pointLight position={[0, 1.25, 0]} color="#ffc27a" intensity={6} distance={4.5} decay={2} />}
    </group>
);

export const Painting = () => (
    <group position={[0, 1.65, 0]}>
        <Box p={[0, 0, 0.02]} s={[0.82, 0.62, 0.04]} c={PALETTE.woodDark} />
        <Box p={[0, 0.1, 0.045]} s={[0.72, 0.32, 0.01]} c="#f0a46a" />
        <Box p={[0, -0.16, 0.045]} s={[0.72, 0.2, 0.01]} c="#5f7fa8" />
        <Cyl p={[0, 0.0, 0.052]} rt={0.1} h={0.01} c="#ffe1a1" rot={[Math.PI / 2, 0, 0]} />
        <Box p={[0.2, -0.09, 0.052]} s={[0.25, 0.02, 0.005]} c="#ffd9a0" />
    </group>
);

const Armchair = () => (
    <group>
        <Box p={[0, 0.22, 0.02]} s={[0.82, 0.3, 0.74]} c={PALETTE.blue} />
        <Box p={[0, 0.4, 0.06]} s={[0.56, 0.1, 0.62]} c="#83a3c9" />
        <Box p={[0, 0.62, -0.28]} s={[0.82, 0.62, 0.18]} c={PALETTE.blue} />
        <Box p={[-0.37, 0.47, 0.02]} s={[0.12, 0.24, 0.74]} c={PALETTE.blue} />
        <Box p={[0.37, 0.47, 0.02]} s={[0.12, 0.24, 0.74]} c={PALETTE.blue} />
        <Box p={[0.12, 0.56, -0.12]} s={[0.26, 0.24, 0.08]} c={PALETTE.mustard} rot={[0, 0.2, 0.1]} />
        {legs(0.72, 0.64, 0.08, PALETTE.woodDark, 0.06)}
    </group>
);

const BOOK_COLORS = [PALETTE.terracotta, PALETTE.blue, PALETTE.mustard, PALETTE.sage, PALETTE.plum, PALETTE.cream, '#5b6c8f'];
export const Bookshelf = () => {
    const shelves = [0.06, 0.48, 0.9, 1.32];
    return (
        <group>
            <Box p={[-0.88, 0.8, 0]} s={[0.05, 1.6, 0.4]} c={PALETTE.woodDark} />
            <Box p={[0.88, 0.8, 0]} s={[0.05, 1.6, 0.4]} c={PALETTE.woodDark} />
            <Box p={[0, 0.8, -0.18]} s={[1.76, 1.6, 0.03]} c={PALETTE.wood} />
            {[...shelves, 1.6].map((y, i) => <Box key={i} p={[0, y, 0]} s={[1.76, 0.04, 0.4]} c={PALETTE.woodDark} />)}
            {shelves.map((y, si) => Array.from({ length: 9 }).map((_, bi) => {
                if ((si * 7 + bi * 3) % 11 === 0) return null;
                const h = 0.26 + ((si + bi) % 3) * 0.04;
                return <Box key={`${si}-${bi}`} p={[-0.76 + bi * 0.19, y + 0.02 + h / 2, 0.02]} s={[0.15, h, 0.28]} c={BOOK_COLORS[(si * 3 + bi) % BOOK_COLORS.length]} />;
            }))}
        </group>
    );
};

export const Desk = () => (
    <group>
        <Box p={[0, 0.74, 0]} s={[1.7, 0.05, 0.7]} c={PALETTE.woodLight} />
        {legs(1.6, 0.6, 0.72, PALETTE.ink, 0.05)}
        <Box p={[0.55, 0.55, 0]} s={[0.4, 0.34, 0.6]} c={PALETTE.wood} />
        <Box p={[-0.1, 1.06, -0.18]} s={[0.66, 0.38, 0.03]} c={PALETTE.ink} />
        <Box p={[-0.1, 1.06, -0.163]} s={[0.6, 0.32, 0.005]} c="#9ec4e8" e="#9ec4e8" ei={0.35} />
        <Box p={[-0.1, 0.84, -0.2]} s={[0.06, 0.16, 0.06]} c={PALETTE.ink} />
        <Box p={[-0.1, 0.775, 0.12]} s={[0.5, 0.02, 0.16]} c={PALETTE.grey} />
        <Cyl p={[0.6, 0.82, -0.12]} rt={0.07} h={0.12} c={PALETTE.terracotta} seg={10} />
        <Ball p={[0.6, 0.93, -0.12]} rad={0.09} c={PALETTE.leaf} seg={10} />
    </group>
);

export const Cat = () => (
    <group>
        <Cyl p={[0, 0.04, 0]} rt={0.36} h={0.08} c={PALETTE.plum} seg={24} />
        <Ball p={[0, 0.2, 0]} rad={0.2} c={PALETTE.orange} sc={[1.25, 0.75, 1]} />
        <Ball p={[0.2, 0.24, 0.12]} rad={0.12} c={PALETTE.orange} />
        <mesh position={[0.25, 0.36, 0.1]} rotation={[0, 0, -0.3]} castShadow><coneGeometry args={[0.045, 0.09, 4]} /><Mat c={PALETTE.orange} /></mesh>
        <mesh position={[0.17, 0.36, 0.2]} rotation={[0.3, 0, 0]} castShadow><coneGeometry args={[0.045, 0.09, 4]} /><Mat c={PALETTE.orange} /></mesh>
        <mesh position={[0, 0.12, 0.12]} rotation={[Math.PI / 2, 0, 0.4]} castShadow><torusGeometry args={[0.2, 0.04, 8, 16, Math.PI * 1.1]} /><Mat c="#d77d45" /></mesh>
        <Box p={[0.29, 0.25, 0.17]} s={[0.04, 0.01, 0.01]} c={PALETTE.ink} />
    </group>
);

export const WindowSeat = () => (
    <group>
        <Box p={[0, 0.22, 0]} s={[1.8, 0.44, 0.7]} c={PALETTE.cream} />
        <Box p={[0, 0.47, 0.02]} s={[1.7, 0.08, 0.62]} c={PALETTE.mustard} />
        <Box p={[-0.6, 0.66, -0.2]} s={[0.36, 0.3, 0.12]} c={PALETTE.sage} rot={[-0.2, 0.1, 0.05]} />
        <Box p={[-0.2, 0.64, -0.22]} s={[0.32, 0.26, 0.12]} c={PALETTE.terracotta} rot={[-0.2, -0.1, -0.05]} />
        <Box p={[0.5, 0.53, 0.1]} s={[0.36, 0.05, 0.26]} c={PALETTE.blue} rot={[0, 0.3, 0]} />
    </group>
);

export const Bed = () => (
    <group>
        <Box p={[0, 0.17, 0]} s={[1.8, 0.34, 2.8]} c={PALETTE.wood} />
        <Box p={[0, 0.6, -1.38]} s={[1.8, 0.9, 0.08]} c={PALETTE.woodDark} />
        <Box p={[0, 0.42, 0.02]} s={[1.68, 0.16, 2.62]} c={PALETTE.white} />
        <Box p={[0, 0.53, 0.42]} s={[1.72, 0.08, 1.84]} c={PALETTE.sage} />
        <Box p={[0, 0.58, -0.25]} s={[1.72, 0.06, 0.3]} c="#a9c4a4" />
        <Box p={[-0.42, 0.6, -1.05]} s={[0.68, 0.16, 0.36]} c={PALETTE.cream} rot={[-0.15, 0, 0]} />
        <Box p={[0.42, 0.6, -1.05]} s={[0.68, 0.16, 0.36]} c={PALETTE.cream} rot={[-0.15, 0, 0]} />
    </group>
);

/* ---------- Garden vase (GAME-6): a flower picked in the garden, standing in a ceramic vase ---------- */

const VASE_GLAZE = ['#efe4d0', '#a9c4a4', '#9fb9d6', '#e0a384', '#e8c66f'];
const glazeFor = (species) => VASE_GLAZE[[...species].reduce((n, ch) => n + ch.charCodeAt(0), 0) % VASE_GLAZE.length];
// Belly, shoulder, neck, lip: a soft rounded profile turned on a lathe.
const VASE_PROFILE = [[0, 0], [0.15, 0], [0.19, 0.03], [0.255, 0.16], [0.25, 0.27], [0.18, 0.4], [0.105, 0.49], [0.1, 0.54], [0.125, 0.585], [0.105, 0.585]].map(([x, y]) => new Vector2(x, y));
const MOUTH_Y = 0.57;
// Head positions above the vase mouth ([dx, dy, dz]) for a loose, rounded bunch.
const HEADS = [[-0.17, 0.4, 0.03], [0.16, 0.34, -0.03], [0.01, 0.58, 0.01], [-0.05, 0.3, -0.14], [0.07, 0.27, 0.14]];
const HEAD_SCALE = { disc: 0.4, daisy: 0.6, cup: 0.66, ball: 0.62, cluster: 0.62 };

const Stem = ({ to, c }) => {
    const len = Math.hypot(to[0], to[1], to[2]);
    const rot = [Math.atan2(to[2], to[1]), 0, -Math.atan2(to[0], to[1])];
    return <PCyl p={[to[0] / 2, MOUTH_Y + to[1] / 2, to[2] / 2]} rt={0.013} rb={0.017} h={len} c={c} seg={6} rot={rot} />;
};

export const Vase = ({ itemId }) => {
    const v = parseVaseId(itemId);
    const base = v && SPECIES_BY_ID[v.species];
    if (!base) return null;
    const rare = v.variant === 'rare';
    const sp = rare ? { ...base, petal: rareColor(base.petal), center: rareColor(base.center) } : base;
    const glaze = glazeFor(base.id);
    const spike = sp.bloom === 'spike';
    const heads = spike ? HEADS.slice(0, 3) : sp.bloom === 'disc' ? HEADS.slice(0, 3) : HEADS;
    const sc = HEAD_SCALE[sp.bloom] || 0.6;
    return (
        <group>
            <mesh castShadow receiveShadow>
                <latheGeometry args={[VASE_PROFILE, 24]} />
                <meshStandardMaterial color={glaze} roughness={0.55} side={DoubleSide} />
            </mesh>
            <Cyl p={[0, 0.21, 0]} rt={0.262} h={0.035} c={rare ? '#e0a526' : PALETTE.woodLight} seg={24} r={0.5} />
            <Cyl p={[0, MOUTH_Y - 0.06, 0]} rt={0.1} h={0.01} c="#7fb4c8" seg={16} r={0.3} />
            {spike ? heads.map(([dx, dy, dz], i) => (
                <group key={i} position={[dx * 0.8, MOUTH_Y - 0.02, dz * 0.8]} rotation={[dz * 0.9, 0, -dx * 0.9]} scale={0.8 + i * 0.05}>
                    <Flower sp={sp} h={0.62 + dy * 0.3} />
                </group>
            )) : heads.map(([dx, dy, dz], i) => (
                <group key={i}>
                    <Stem to={[dx, dy, dz]} c={sp.stem} />
                    <group position={[dx, MOUTH_Y + dy, dz]} rotation={[Math.atan2(dz, dy) * 0.6, 0, -Math.atan2(dx, dy) * 0.6]} scale={sc}>
                        <Flower sp={sp} h={0} />
                    </group>
                </group>
            ))}
            <Ball p={[-0.1, MOUTH_Y + 0.06, 0.04]} rad={0.07} c={PALETTE.leaf} sc={[1.5, 0.28, 0.8]} rot={[0, 0, 0.5]} />
            <Ball p={[0.1, MOUTH_Y + 0.05, -0.02]} rad={0.07} c={PALETTE.leafDark} sc={[1.5, 0.28, 0.8]} rot={[0, 0, -0.5]} />
        </group>
    );
};

const MODELS = {
    'room-cactus': Cactus, 'room-plant': Monstera, 'room-sidetable': SideTable, 'room-rug': Rug, 'room-chair': Chair,
    'room-lamp': Lamp, 'room-painting': Painting, 'room-armchair': Armchair, 'room-bookshelf': Bookshelf, 'room-desk': Desk,
    'room-cat': Cat, 'room-window': WindowSeat, 'room-bed': Bed,
};

export const FurnitureModel = ({ itemId, glow }) => {
    if (itemId.startsWith('vase:')) return <Vase itemId={itemId} />;
    const M = MODELS[itemId];
    return M ? <M glow={glow} /> : null;
};
