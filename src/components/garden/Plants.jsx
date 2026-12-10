import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { SPECIES_BY_ID } from '../../data/gardenItems';

/*
 * Low-poly plants for the cozy garden (GAME-2, D-24), drawn from simple shapes so they work
 * offline with no model files. A plant is stage-aware: seed, sprout, leafy, bud, bloom.
 * Each model is centred on its tile at y = 0. Wind sway and the little water/bloom animations
 * run through useFrame and ask for frames themselves (the canvas renders on demand).
 */

const LEAF = '#58a050';
const LEAF_DARK = '#468a44';
const LEAF_DRY = '#8da45a';
const SOIL = '#6b4a34';

const MAX_H = { sunflower: 1.15, daisy: 0.5, tulip: 0.6, marigold: 0.55, cosmos: 0.9, poppy: 0.7, lavender: 0.65, hydrangea: 0.6 };

const Mat = ({ c, o = 1, e, ei = 0, r = 0.85 }) => (
    <meshStandardMaterial color={c} roughness={r} transparent={o < 1} opacity={o} emissive={e || '#000000'} emissiveIntensity={ei} />
);
const Ball = ({ p, rad, c, sc, o, seg = 10, e, ei }) => (
    <mesh position={p} scale={sc}>
        <sphereGeometry args={[rad, seg, Math.max(6, seg - 3)]} />
        <Mat c={c} o={o} e={e} ei={ei} />
    </mesh>
);
export const Cyl = ({ p, rt, rb, h, c, o, seg = 6, rot }) => (
    <mesh position={p} rotation={rot}>
        <cylinderGeometry args={[rt, rb ?? rt, h, seg]} />
        <Mat c={c} o={o} />
    </mesh>
);

const Leaf = ({ p, rot, s = 1, c, o }) => (
    <mesh position={p} rotation={rot} scale={[0.1 * s, 0.025 * s, 0.2 * s]}>
        <sphereGeometry args={[1, 8, 6]} />
        <Mat c={c} o={o} />
    </mesh>
);

/** Leaves spiral up the stem. */
const Leaves = ({ n, h, c, o, size = 1 }) => Array.from({ length: n }).map((_, i) => {
    const a = (i / n) * Math.PI * 2 + i * 0.7;
    const y = 0.08 + (h * 0.75) * (i / Math.max(1, n - 1));
    const out = 0.1 + 0.05 * size;
    return <Leaf key={i} p={[Math.sin(a) * out, y, Math.cos(a) * out]} rot={[-0.5, a, 0]} s={size * (1 - (i / n) * 0.25)} c={c} o={o} />;
});

const Petals = ({ n, r, len, wid, c, tilt = 0, o, y = 0 }) => Array.from({ length: n }).map((_, i) => {
    const a = (i / n) * Math.PI * 2;
    return (
        <mesh key={i} position={[Math.sin(a) * r, y, Math.cos(a) * r]} rotation={[tilt, a, 0]} scale={[wid, 0.02, len]}>
            <sphereGeometry args={[1, 8, 5]} />
            <Mat c={c} o={o} />
        </mesh>
    );
});

export const Flower = ({ sp, h, o }) => {
    const top = h;
    switch (sp.bloom) {
        case 'disc': // sunflower: big face tilted a little toward the camera
            return (
                <group position={[0, top, 0]} rotation={[-0.55, 0, 0]}>
                    <Cyl p={[0, 0, 0]} rt={0.17} h={0.05} c={sp.center} seg={14} rot={[Math.PI / 2, 0, 0]} o={o} />
                    <group position={[0, 0, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
                        <Petals n={12} r={0.2} len={0.09} wid={0.045} c={sp.petal} o={o} />
                    </group>
                </group>
            );
        case 'daisy':
            return (
                <group position={[0, top, 0]} rotation={[-0.35, 0, 0]}>
                    <group rotation={[Math.PI / 2, 0, 0]}>
                        <Petals n={9} r={0.1} len={0.08} wid={0.035} c={sp.petal} o={o} />
                    </group>
                    <Ball p={[0, 0, 0.02]} rad={0.055} c={sp.center} sc={[1, 1, 0.6]} o={o} />
                </group>
            );
        case 'cup':
            return (
                <group position={[0, top, 0]}>
                    <Ball p={[0, 0, 0]} rad={0.12} c={sp.petal} sc={[1, 1.2, 1]} o={o} />
                    <Ball p={[0.05, 0.03, 0]} rad={0.1} c={sp.petal} sc={[0.8, 1.2, 1]} o={o} />
                    <Ball p={[-0.05, 0.03, 0.02]} rad={0.1} c={sp.petal} sc={[0.8, 1.2, 1]} o={o} />
                    <Ball p={[0, 0.07, 0]} rad={0.04} c={sp.center} o={o} />
                </group>
            );
        case 'ball':
            return (
                <group position={[0, top, 0]}>
                    <Ball p={[0, 0, 0]} rad={0.15} c={sp.petal} sc={[1, 0.8, 1]} o={o} seg={12} />
                    <Ball p={[0, 0.06, 0]} rad={0.1} c={sp.center} o={o} />
                    <Ball p={[0, 0.1, 0]} rad={0.06} c={sp.petal} o={o} />
                </group>
            );
        case 'spike': // lavender: a few stems with stacked purple buds
            return (
                <group>
                    {[[0, 0, 1], [-0.08, 0.02, 0.8], [0.08, -0.02, 0.85]].map(([dx, dz, k], i) => (
                        <group key={i} position={[dx, 0, dz]}>
                            <Cyl p={[0, top * 0.5 * (1 - k) + 0.02, 0]} rt={0.012} h={top * k} c={sp.stem} o={o} />
                            {Array.from({ length: 5 }).map((__, j) => (
                                <Ball key={j} p={[(j % 2 ? 0.025 : -0.025), top * k * 0.55 + j * 0.055 * k, 0]} rad={0.04 * (1 - j * 0.1)} c={j % 2 ? sp.petal : sp.center} o={o} seg={8} />
                            ))}
                        </group>
                    ))}
                </group>
            );
        case 'cluster': // hydrangea: a rounded head of small blossoms
            return (
                <group position={[0, top, 0]}>
                    {Array.from({ length: 11 }).map((_, i) => {
                        const a = i * 2.4;
                        const rr = 0.04 + (i % 3) * 0.05;
                        return <Ball key={i} p={[Math.sin(a) * rr * 1.6, 0.05 + (i % 4) * 0.035 - rr * 0.4, Math.cos(a) * rr * 1.6]} rad={0.075} c={i % 2 ? sp.petal : sp.center} o={o} seg={8} />;
                    })}
                </group>
            );
        default:
            return null;
    }
};

const Droplet = () => (
    <group>
        <mesh position={[0, 0.035, 0]}><sphereGeometry args={[0.055, 10, 8]} /><meshBasicMaterial color="#7cc4f2" transparent opacity={0.92} /></mesh>
        <mesh position={[0, 0.1, 0]}><coneGeometry args={[0.04, 0.09, 8]} /><meshBasicMaterial color="#7cc4f2" transparent opacity={0.92} /></mesh>
    </group>
);

/** Static body of a plant at a stage. fraction (0..1) scales the height within a stage. */
export const PlantBody = ({ species, stage, fraction, thirsty, ghost }) => {
    const sp = SPECIES_BY_ID[species];
    if (!sp) return null;
    const o = ghost ? 0.55 : 1;
    const leafC = thirsty ? LEAF_DRY : LEAF;
    const maxH = MAX_H[species] || 0.6;
    const grow = Math.max(0, Math.min(1, fraction));
    const h = maxH * (0.3 + 0.7 * grow);
    const stemC = thirsty ? LEAF_DRY : sp.stem;
    return (
        <group>
            {/* soft ground shadow */}
            {!ghost && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.125, 0]}><circleGeometry args={[0.28, 14]} /><meshBasicMaterial color="#000000" transparent opacity={0.14} depthWrite={false} /></mesh>}
            {stage === 'seed' && (
                <group>
                    <Ball p={[0, 0.13, 0]} rad={0.2} c={SOIL} sc={[1, 0.28, 1]} o={o} seg={10} />
                    <Ball p={[0, 0.17, 0]} rad={0.03} c="#d9c8a0" o={o} seg={6} />
                </group>
            )}
            {stage === 'sprout' && (
                <group position={[0, 0.12, 0]}>
                    <Ball p={[0, 0.01, 0]} rad={0.16} c={SOIL} sc={[1, 0.25, 1]} o={o} seg={10} />
                    <Cyl p={[0, 0.1, 0]} rt={0.012} h={0.2} c={stemC} o={o} />
                    <Leaf p={[0.06, 0.2, 0]} rot={[0, 0, -0.9]} s={0.9} c={leafC} o={o} />
                    <Leaf p={[-0.06, 0.2, 0]} rot={[0, 0, 0.9]} s={0.9} c={leafC} o={o} />
                </group>
            )}
            {(stage === 'leafy' || stage === 'bud' || stage === 'bloom') && (
                <group position={[0, 0.12, 0]}>
                    {sp.bloom !== 'spike' && <Cyl p={[0, h / 2, 0]} rt={0.016} rb={0.024} h={h} c={stemC} o={o} />}
                    <Leaves n={stage === 'leafy' ? 4 : 6} h={h} c={thirsty ? LEAF_DRY : (sp.id === 'hydrangea' ? LEAF_DARK : leafC)} o={o} size={sp.id === 'hydrangea' || sp.id === 'sunflower' ? 1.5 : 1} />
                    {stage === 'leafy' && sp.bloom === 'spike' && <Cyl p={[0, h * 0.4, 0]} rt={0.012} h={h * 0.8} c={stemC} o={o} />}
                    {stage === 'bud' && (
                        <group position={[0, h, 0]}>
                            {sp.bloom === 'spike'
                                ? Array.from({ length: 3 }).map((_, i) => <Ball key={i} p={[(i - 1) * 0.07, -0.05 - (i === 1 ? 0 : 0.06), 0]} rad={0.035} c={sp.stem} sc={[1, 2, 1]} o={o} seg={6} />)
                                : <>
                                    <Ball p={[0, 0.04, 0]} rad={0.07} c={sp.bloom === 'disc' ? LEAF_DARK : sp.petal} sc={[1, 1.25, 1]} o={o} seg={8} />
                                    <Ball p={[0, -0.01, 0]} rad={0.06} c={LEAF_DARK} sc={[1, 0.6, 1]} o={o} seg={8} />
                                </>}
                        </group>
                    )}
                    {stage === 'bloom' && <Flower sp={sp} h={sp.bloom === 'spike' ? h : h} o={o} />}
                </group>
            )}
        </group>
    );
};

/**
 * A plant on a tile: stage body + sway + little animations.
 * pulseAt = Date.now() when watered. sway = gentle wind (off for reduced motion).
 */
export const Plant = ({ species, stage, fraction, thirsty, sway, pulseAt = 0, sparkle, x = 0, z = 0, animate = true }) => {
    const root = useRef();
    const body = useRef();
    const drops = useRef();
    const icon = useRef();
    const stars = useRef();
    const born = useRef(Date.now());
    const phase = (x * 1.7 + z * 2.3) % 6.28;
    const droop = thirsty ? 0.3 : 0;

    useFrame((state) => {
        const t = state.clock.elapsedTime;
        const now = Date.now();
        let keep = false;
        if (body.current) {
            const wind = sway ? Math.sin(t * 1.5 + phase) * 0.035 + Math.sin(t * 0.7 + phase * 2) * 0.02 : 0;
            body.current.rotation.z = droop + wind;
            body.current.rotation.x = sway ? Math.cos(t * 1.2 + phase) * 0.02 : 0;
            const k = (now - pulseAt) / 520;
            if (animate && k >= 0 && k < 1) {
                const s = 1 + 0.16 * Math.sin(k * Math.PI);
                body.current.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
                keep = true;
            } else body.current.scale.set(1, 1, 1);
            if (drops.current) {
                const on = animate && k >= 0 && k < 1;
                drops.current.visible = on;
                if (on) drops.current.position.y = 1.0 - k * 0.7;
            }
        }
        if (icon.current) icon.current.position.y = 0.75 + Math.sin(t * 2 + phase) * (sway ? 0.03 : 0);
        if (stars.current) {
            const k = (now - born.current) / 2600;
            stars.current.visible = Boolean(sparkle) && animate && k < 1;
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
        <group ref={root} position={[0, 0, 0]}>
            <group ref={body}>
                <PlantBody species={species} stage={stage} fraction={fraction} thirsty={thirsty} />
            </group>
            {thirsty && <group ref={icon} position={[0, 0.75, 0]}><Droplet /></group>}
            <group ref={drops} visible={false}>
                {[[-0.12, 0], [0.1, 0.06], [0, -0.1], [0.12, -0.08]].map(([dx, dz], i) => (
                    <mesh key={i} position={[dx, i * 0.07, dz]}><sphereGeometry args={[0.03, 6, 5]} /><meshBasicMaterial color="#8fd0f6" transparent opacity={0.85} /></mesh>
                ))}
            </group>
            <group ref={stars} visible={false}>
                {[0, 1, 2, 3, 4, 5].map(i => {
                    const a = (i / 6) * Math.PI * 2;
                    return <mesh key={i} position={[Math.sin(a) * 0.3, (i % 3) * 0.12, Math.cos(a) * 0.3]}><octahedronGeometry args={[0.05, 0]} /><meshBasicMaterial color="#ffe08a" /></mesh>;
                })}
            </group>
        </group>
    );
};

/** A translucent seedling used as the placement ghost. */
export const SeedlingGhost = ({ species }) => <PlantBody species={species} stage="sprout" fraction={0.2} ghost />;
