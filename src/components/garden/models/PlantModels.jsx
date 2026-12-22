import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { SPECIES_BY_ID } from '../../../data/gardenSpecies';
import { Flower, Cyl } from '../Plants';

/*
 * Shuuchuu Garden plant models (GAME-8, G-B): all 19 species at every stage (seed, sprout, young, mature, full), drawn from
 * simple flat-shaded low-poly shapes so nothing is loaded and everything works offline. Each model stands at y = 0 of its
 * tile (the page puts it on the tile top); a 2 x 2 tree is centred on the shared corner of its four tiles. Flowers reuse the
 * bloom shapes of the old garden (Plants.jsx); shrubs and trees are new.
 *
 * <GardenPlant species stage fraction thirsty sway pulseAt sparkleAt x z animate />
 *   pulseAt:  Date.now() of the last care (water, tool). The plant squashes and drops fall: this is how G-C plays an animation.
 *   sparkleAt: Date.now() of a short burst of sparks (sunshine, growing up); 0 = none.
 *   thirsty:  the droop and the small drop icon (from view().thirsty).
 * The canvas renders on demand, so every animation here asks for its own frames and stops asking when it is done.
 */

const SOIL = '#6b4a34';
const FRESH = '#6fae52';
const DRY = '#8da45a';
const LEAF_DARK = '#468a44';

const Mat = ({ c, o = 1, e, ei = 0, r = 0.9 }) => (
    <meshStandardMaterial color={c} flatShading roughness={r} transparent={o < 1} opacity={o} emissive={e || '#000000'} emissiveIntensity={ei} />
);
/** A low-poly blob (icosahedron). */
const Blob = ({ p = [0, 0, 0], r, c, sc, o, d = 1, e, ei, shadow }) => (
    <mesh position={p} scale={sc} castShadow={shadow}>
        <icosahedronGeometry args={[r, d]} />
        <Mat c={c} o={o} e={e} ei={ei} />
    </mesh>
);
const Cone = ({ p, r, h, c, seg = 7, rot, shadow }) => (
    <mesh position={p} rotation={rot} castShadow={shadow}>
        <coneGeometry args={[r, h, seg]} />
        <Mat c={c} />
    </mesh>
);
const Trunk = ({ h, r, c, y = 0 }) => (
    <mesh position={[0, y + h / 2, 0]} castShadow>
        <cylinderGeometry args={[r * 0.7, r, h, 6]} />
        <Mat c={c} />
    </mesh>
);
const Mound = ({ r = 0.2, o = 1 }) => (
    <group>
        <Blob p={[0, 0.03, 0]} r={r} c={SOIL} sc={[1, 0.3, 1]} d={1} o={o} />
        <Blob p={[0, 0.08, 0]} r={0.035} c="#d9c8a0" d={0} o={o} />
    </group>
);
const Leaf = ({ p, rot, s = 1, c }) => (
    <mesh position={p} rotation={rot} scale={[0.1 * s, 0.025 * s, 0.2 * s]}>
        <icosahedronGeometry args={[1, 1]} />
        <Mat c={c} />
    </mesh>
);

/** 0..1 progress inside a stage, so a plant keeps growing a little between stages. */
const RANGES = { seed: [0, 0.1], sprout: [0.1, 0.35], young: [0.35, 0.65], mature: [0.65, 1] };
export const within = (stage, fraction) => {
    const r = RANGES[stage];
    if (!r) return 1;
    return Math.max(0, Math.min(1, ((Number(fraction) || 0) - r[0]) / (r[1] - r[0])));
};
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------- Flowers ---------- */

const FLOWER_H = { sunflower: 1.15, daisy: 0.5, tulip: 0.6, marigold: 0.55, cosmos: 0.9, poppy: 0.7, lavender: 0.65, hydrangea: 0.6, moonflower: 0.85, peony: 0.62 };

const Leaves = ({ n, h, c, size = 1 }) => Array.from({ length: n }).map((_, i) => {
    const a = (i / n) * Math.PI * 2 + i * 0.7;
    const y = 0.06 + (h * 0.75) * (i / Math.max(1, n - 1));
    const out = 0.09 + 0.05 * size;
    return <Leaf key={i} p={[Math.sin(a) * out, y, Math.cos(a) * out]} rot={[-0.5, a, 0]} s={size * (1 - (i / n) * 0.25)} c={c} />;
});

const FlowerModel = ({ sp, id, stage, fraction, thirsty }) => {
    const look = sp.look;
    const maxH = FLOWER_H[id] || 0.6;
    const grow = Math.max(0, Math.min(1, fraction));
    const h = maxH * (0.3 + 0.7 * grow);
    const leafC = thirsty ? DRY : '#58a050';
    const stemC = thirsty ? DRY : look.stem;
    const big = id === 'hydrangea' || id === 'sunflower' || id === 'peony';
    return (
        <group>
            {stage === 'seed' && <Mound />}
            {stage === 'sprout' && (
                <group>
                    <Mound r={0.16} />
                    <Cyl p={[0, 0.12, 0]} rt={0.012} h={0.2 + 0.08 * within('sprout', fraction)} c={stemC} />
                    <Leaf p={[0.06, 0.2, 0]} rot={[0, 0, -0.9]} s={0.9} c={leafC} />
                    <Leaf p={[-0.06, 0.2, 0]} rot={[0, 0, 0.9]} s={0.9} c={leafC} />
                </group>
            )}
            {(stage === 'young' || stage === 'mature' || stage === 'full') && (
                <group>
                    {look.bloom !== 'spike' && <Cyl p={[0, h / 2, 0]} rt={0.016} rb={0.024} h={h} c={stemC} />}
                    <Leaves n={stage === 'young' ? 4 : 6} h={h} c={thirsty ? DRY : (id === 'hydrangea' ? LEAF_DARK : leafC)} size={big ? 1.5 : 1} />
                    {stage === 'young' && look.bloom === 'spike' && <Cyl p={[0, h * 0.4, 0]} rt={0.012} h={h * 0.8} c={stemC} />}
                    {stage === 'mature' && (
                        <group position={[0, h, 0]}>
                            {look.bloom === 'spike'
                                ? Array.from({ length: 3 }).map((_, i) => <Blob key={i} p={[(i - 1) * 0.07, -0.05 - (i === 1 ? 0 : 0.06), 0]} r={0.04} c={look.stem} sc={[1, 2, 1]} d={0} />)
                                : <>
                                    <Blob p={[0, 0.04, 0]} r={0.075} c={look.bloom === 'disc' ? LEAF_DARK : look.petal} sc={[1, 1.25, 1]} d={0} />
                                    <Blob p={[0, -0.01, 0]} r={0.065} c={LEAF_DARK} sc={[1, 0.6, 1]} d={0} />
                                </>}
                        </group>
                    )}
                    {stage === 'full' && <Flower sp={look} h={h} />}
                    {stage === 'full' && look.glow && <Blob p={[0, h + 0.04, 0]} r={0.26} c={look.glow} o={0.22} e={look.glow} ei={0.8} d={1} />}
                </group>
            )}
        </group>
    );
};

/* ---------- Shrubs ---------- */

const ShrubModel = ({ sp, stage, fraction, thirsty }) => {
    const look = sp.look;
    const leaf = thirsty ? DRY : look.leaf;
    const dark = thirsty ? '#7e9450' : LEAF_DARK;
    const s = { seed: 0, sprout: 0.26, young: 0.52, mature: 0.8, full: 1 }[stage] * (stage === 'full' ? 1 : 0.9 + 0.1 * within(stage, fraction));
    const stem = look.stem;
    const blobs = [[0, 0.3, 0, 0.3, leaf], [0.26, 0.24, 0.06, 0.24, dark], [-0.25, 0.24, -0.05, 0.25, leaf], [0.05, 0.26, 0.24, 0.23, dark], [-0.04, 0.4, -0.12, 0.22, leaf]];
    return (
        <group>
            {stage === 'seed' && <Mound />}
            {stage === 'sprout' && (
                <group>
                    <Mound r={0.17} />
                    <Cyl p={[0, 0.14, 0]} rt={0.012} rb={0.018} h={0.24} c={stem} />
                    <Leaf p={[0.06, 0.24, 0]} rot={[0, 0, -0.9]} s={0.9} c={leaf} />
                    <Leaf p={[-0.06, 0.27, 0]} rot={[0, 0, 0.9]} s={0.9} c={leaf} />
                    <Leaf p={[0, 0.3, 0.05]} rot={[-0.9, 0, 0]} s={0.8} c={leaf} />
                </group>
            )}
            {stage !== 'seed' && stage !== 'sprout' && (
                <group scale={s}>
                    <Cyl p={[0, 0.1, 0]} rt={0.03} rb={0.045} h={0.2} c={stem} />
                    {blobs.map(([x, y, z, r, c], i) => <Blob key={i} p={[x, y, z]} r={r} c={c} sc={[1, 0.85, 1]} shadow={i === 0} />)}
                    {stage === 'mature' && [[0.12, 0.5, 0.1], [-0.2, 0.42, 0.1], [0.28, 0.34, 0.16], [0, 0.52, -0.1]].map(([x, y, z], i) => <Blob key={i} p={[x, y, z]} r={0.035} c={look.petal} d={0} />)}
                    {stage === 'full' && look.bloom === 'berry' && Array.from({ length: 14 }).map((_, i) => {
                        const a = i * 2.4;
                        const rr = 0.18 + (i % 4) * 0.07;
                        return <Blob key={i} p={[Math.sin(a) * rr, 0.22 + (i % 5) * 0.07, Math.cos(a) * rr]} r={0.05} c={i % 3 ? look.petal : '#6f7fe0'} d={0} />;
                    })}
                    {stage === 'full' && look.bloom === 'rose' && Array.from({ length: 8 }).map((_, i) => {
                        const a = i * 2.1;
                        const rr = 0.14 + (i % 3) * 0.1;
                        const p = [Math.sin(a) * rr, 0.32 + (i % 4) * 0.07, Math.cos(a) * rr];
                        return (
                            <group key={i} position={p}>
                                <Blob r={0.075} c={look.petal} sc={[1, 0.8, 1]} d={1} />
                                <Blob p={[0, 0.035, 0]} r={0.045} c={look.petal} d={0} e="#ffffff" ei={0.12} />
                            </group>
                        );
                    })}
                    {stage === 'full' && look.bloom === 'cup' && Array.from({ length: 6 }).map((_, i) => {
                        const a = i * 1.9;
                        const rr = 0.16 + (i % 3) * 0.1;
                        return (
                            <group key={i} position={[Math.sin(a) * rr, 0.34 + (i % 3) * 0.08, Math.cos(a) * rr]} rotation={[-0.5, a, 0]}>
                                <Blob r={0.1} c={look.petal} sc={[1, 0.42, 1]} d={1} />
                                <Blob p={[0, 0.03, 0.02]} r={0.03} c="#f4d23a" d={0} />
                            </group>
                        );
                    })}
                </group>
            )}
        </group>
    );
};

/* ---------- Trees (2 x 2 tiles) ---------- */

/** Leaf colours before a tree is full: blossom and autumn trees are still green. */
const preFull = (look, stage) => ((look.leaf === '#f3b6c8' || look.leaf === '#d9602a') && stage !== 'full' ? FRESH : look.leaf);

const Crown = ({ look, leaf, size, stage, dry }) => {
    const c2 = dry ? '#7e9450' : leaf;
    const c1 = dry ? DRY : leaf;
    if (look.crown === 'cone') {
        const tiers = [[0.78, 0.9, 0.55], [0.6, 0.85, 1.0], [0.42, 0.8, 1.42], [0.25, 0.7, 1.8]];
        return (
            <group scale={size}>
                {tiers.map(([r, h, y], i) => <Cone key={i} p={[0, y + 0.3, 0]} r={r} h={h} c={i % 2 ? c2 : c1} shadow={i === 0} />)}
            </group>
        );
    }
    const blobs = [[0, 1.55, 0, 0.78], [0.55, 1.28, 0.1, 0.55], [-0.52, 1.32, -0.12, 0.55], [0.1, 1.28, 0.55, 0.5], [-0.05, 1.95, -0.05, 0.45], [0.1, 1.3, -0.55, 0.5]];
    return (
        <group scale={size}>
            {blobs.map(([x, y, z, r], i) => <Blob key={i} p={[x, look.crown === 'droop' ? y - 0.1 : y, z]} r={r} c={i % 2 ? c2 : c1} sc={[1, look.crown === 'droop' ? 0.78 : 0.92, 1]} shadow={i === 0} />)}
            {look.crown === 'droop' && Array.from({ length: 14 }).map((_, i) => {
                const a = (i / 14) * Math.PI * 2;
                const rr = 0.62 + (i % 3) * 0.14;
                const len = 0.85 + (i % 4) * 0.18;
                return <Cone key={i} p={[Math.sin(a) * rr, 1.35 - len / 2, Math.cos(a) * rr]} r={0.07} h={len} c={i % 2 ? c2 : c1} seg={4} rot={[Math.PI, 0, 0]} />;
            })}
            {stage === 'full' && look.fruit && [[0.4, 1.25, 0.62], [-0.5, 1.4, 0.4], [0.62, 1.5, -0.2], [-0.3, 1.1, -0.6], [0.05, 1.05, 0.8], [-0.7, 1.15, -0.15], [0.3, 1.8, 0.35]].map(([x, y, z], i) => (
                <Blob key={i} p={[x, y, z]} r={0.1} c={look.fruit} sc={[1, 1.2, 1]} d={0} e={look.fruit} ei={0.12} />
            ))}
            {stage === 'full' && look.fall && look.crown !== 'droop' && [[0.3, 2.05, 0.3], [-0.4, 1.8, 0.5], [0.7, 1.55, 0.2], [-0.7, 1.5, -0.1], [0.1, 1.75, -0.6], [-0.2, 2.15, -0.2], [0.55, 1.95, -0.4]].map(([x, y, z], i) => (
                <Blob key={i} p={[x, y, z]} r={0.13} c={look.fall} d={0} sc={[1, 0.6, 1]} />
            ))}
        </group>
    );
};

const TreeModel = ({ sp, stage, fraction, thirsty }) => {
    const look = sp.look;
    const leaf = thirsty ? DRY : preFull(look, stage);
    const k = within(stage, fraction);
    const size = { young: lerp(0.4, 0.55, k), mature: lerp(0.62, 0.88, k), full: 1 }[stage] || 1;
    const trunkH = look.crown === 'cone' ? 0.8 : { young: 0.55, mature: 0.95, full: 1.15 }[stage] || 1;
    return (
        <group>
            {stage === 'seed' && <Mound r={0.32} />}
            {stage === 'sprout' && (
                <group>
                    <Mound r={0.3} />
                    <Cyl p={[0, 0.25, 0]} rt={0.02} rb={0.035} h={0.4 + 0.12 * within('sprout', fraction)} c={look.trunk} />
                    <Leaf p={[0.1, 0.5, 0]} rot={[0, 0, -0.9]} s={1.3} c={thirsty ? DRY : FRESH} />
                    <Leaf p={[-0.1, 0.52, 0]} rot={[0, 0, 0.9]} s={1.3} c={thirsty ? DRY : FRESH} />
                    <Leaf p={[0, 0.58, 0.08]} rot={[-0.9, 0, 0]} s={1.1} c={thirsty ? DRY : FRESH} />
                </group>
            )}
            {(stage === 'young' || stage === 'mature' || stage === 'full') && (
                <group>
                    <Trunk h={trunkH * (stage === 'young' ? 1 : 1.05)} r={stage === 'young' ? 0.09 : stage === 'mature' ? 0.14 : 0.18} c={look.trunk} />
                    <Crown look={look} leaf={leaf} size={size} stage={stage} dry={thirsty} />
                    {stage === 'full' && look.leaf === '#f3b6c8' && Array.from({ length: 9 }).map((_, i) => (
                        <Blob key={i} p={[Math.sin(i * 2.4) * (0.5 + (i % 3) * 0.35), 0.05 + (i % 2) * 0.01, Math.cos(i * 2.4) * (0.5 + (i % 3) * 0.35)]} r={0.05} c="#f8d4df" d={0} sc={[1, 0.3, 1]} />
                    ))}
                </group>
            )}
        </group>
    );
};

/* ---------- The plant on the map ---------- */

const KIND_SIZE = {
    flower: { shadow: 0.28, icon: 0.78, top: 1.0, droop: 0.3 },
    shrub: { shadow: 0.42, icon: 0.95, top: 0.9, droop: 0.06 },
    tree: { shadow: 0.95, icon: 2.5, top: 2.5, droop: 0.03 },
};

const Droplet = () => (
    <group>
        <mesh position={[0, 0.035, 0]}><sphereGeometry args={[0.055, 10, 8]} /><meshBasicMaterial color="#7cc4f2" transparent opacity={0.92} /></mesh>
        <mesh position={[0, 0.1, 0]}><coneGeometry args={[0.04, 0.09, 8]} /><meshBasicMaterial color="#7cc4f2" transparent opacity={0.92} /></mesh>
    </group>
);

/** The static body of a plant at a stage (also used for the placement ghost in G-C). */
export const PlantBody = ({ species, stage, fraction, thirsty }) => {
    const sp = SPECIES_BY_ID[species];
    if (!sp) return null;
    if (sp.kind === 'tree') return <TreeModel sp={sp} stage={stage} fraction={fraction} thirsty={thirsty} />;
    if (sp.kind === 'shrub') return <ShrubModel sp={sp} stage={stage} fraction={fraction} thirsty={thirsty} />;
    return <FlowerModel sp={sp} id={sp.id} stage={stage} fraction={fraction} thirsty={thirsty} />;
};

export const GardenPlant = ({ species, stage, fraction, thirsty, sway, pulseAt = 0, sparkleAt = 0, x = 0, z = 0, animate = true }) => {
    const sp = SPECIES_BY_ID[species];
    const kind = sp?.kind || 'flower';
    const K = KIND_SIZE[kind];
    const body = useRef();
    const drops = useRef();
    const icon = useRef();
    const stars = useRef();
    const phase = (x * 1.7 + z * 2.3) % 6.28;
    const droop = thirsty ? K.droop : 0;
    const windAmp = kind === 'tree' ? 0.012 : kind === 'shrub' ? 0.02 : 0.035;

    useFrame((state) => {
        const t = state.clock.elapsedTime;
        const now = Date.now();
        let keep = false;
        if (body.current) {
            const wind = sway ? Math.sin(t * 1.5 + phase) * windAmp + Math.sin(t * 0.7 + phase * 2) * windAmp * 0.6 : 0;
            body.current.rotation.z = droop + wind;
            body.current.rotation.x = sway ? Math.cos(t * 1.2 + phase) * windAmp * 0.6 : 0;
            const k = (now - pulseAt) / 520;
            if (animate && k >= 0 && k < 1) {
                const s = 1 + 0.16 * Math.sin(k * Math.PI);
                body.current.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
                keep = true;
            } else body.current.scale.set(1, 1, 1);
            if (drops.current) {
                const on = animate && k >= 0 && k < 1;
                drops.current.visible = on;
                if (on) drops.current.position.y = K.top - k * K.top * 0.7;
            }
        }
        if (icon.current) icon.current.position.y = K.icon + Math.sin(t * 2 + phase) * (sway ? 0.03 : 0);
        if (stars.current) {
            const k = (now - sparkleAt) / 2600;
            stars.current.visible = sparkleAt > 0 && animate && k >= 0 && k < 1;
            if (stars.current.visible) {
                stars.current.position.y = 0.3 + k * 0.7;
                stars.current.rotation.y = k * 5;
                stars.current.scale.setScalar(Math.max(0.01, 1 - k * 0.6));
                keep = true;
            }
        }
        if (keep) state.invalidate();
    });

    return (
        <group>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}><circleGeometry args={[K.shadow, 14]} /><meshBasicMaterial color="#000000" transparent opacity={0.14} depthWrite={false} /></mesh>
            <group ref={body}>
                <PlantBody species={species} stage={stage} fraction={fraction} thirsty={thirsty} />
            </group>
            {thirsty && <group ref={icon} position={[0, K.icon, 0]} scale={kind === 'tree' ? 1.5 : 1}><Droplet /></group>}
            <group ref={drops} visible={false}>
                {[[-0.12, 0], [0.1, 0.06], [0, -0.1], [0.12, -0.08]].map(([dx, dz], i) => (
                    <mesh key={i} position={[dx * (kind === 'tree' ? 3 : 1), i * 0.07, dz * (kind === 'tree' ? 3 : 1)]}><sphereGeometry args={[0.03, 6, 5]} /><meshBasicMaterial color="#8fd0f6" transparent opacity={0.85} /></mesh>
                ))}
            </group>
            <group ref={stars} visible={false}>
                {[0, 1, 2, 3, 4, 5].map(i => {
                    const a = (i / 6) * Math.PI * 2;
                    const rr = kind === 'tree' ? 0.8 : 0.3;
                    return <mesh key={i} position={[Math.sin(a) * rr, (i % 3) * 0.12, Math.cos(a) * rr]}><octahedronGeometry args={[0.05, 0]} /><meshBasicMaterial color="#ffe08a" /></mesh>;
                })}
            </group>
        </group>
    );
};
