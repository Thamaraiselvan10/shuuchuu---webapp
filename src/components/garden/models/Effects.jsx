import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { SPECIES_BY_ID } from '../../../data/gardenSpecies';
import { mulberry32, hashStr } from '../../../utils/cornerOutside';
import { PlantBody } from './PlantModels';

/*
 * Shuuchuu Garden effects (GAME-8, G-C). Code-made, no assets. The canvas renders on demand, so every effect asks for frames
 * while it runs (state.invalidate()) and stops asking when it is done.
 *   PlantGhost       a translucent plant for the Seeds tool (red-tinted when it does not fit). Key it on `ok`.
 *   DissolvingPlant  a returning plant fades; petals and leaves lift and turn into glowing drops that drift toward the tank spot.
 *   Splash           the pour when the can is refilled at the well or the stream.
 */

const noRay = () => null;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const easeOut = (t) => 1 - (1 - t) ** 3;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2);

/** Give every mesh below `root` its own translucent material (so one plant never changes another) and take it out of the picking. */
const makeSoft = (root, { opacity = 1, tint = null } = {}) => {
    const mats = [];
    root.traverse((o) => {
        if (!o.isMesh) return;
        o.raycast = noRay;
        const m = o.material.clone();
        m.transparent = true;
        m.opacity = opacity;
        if (tint) { m.color = new THREE.Color(tint); if (m.emissive) { m.emissive.set(tint); m.emissiveIntensity = 0.28; } }
        m.userData.base = opacity;
        o.material = m;
        mats.push(m);
    });
    return mats;
};

export const PlantGhost = ({ species, ok }) => {
    const ref = useRef();
    useLayoutEffect(() => {
        const mats = makeSoft(ref.current, { opacity: ok ? 0.72 : 0.55, tint: ok ? null : '#e5604d' });
        return () => mats.forEach(m => m.dispose());
    }, []);
    return (
        <group ref={ref}>
            <PlantBody species={species} stage="mature" fraction={0.6} thirsty={false} />
        </group>
    );
};

const KIND_TOP = { flower: 0.8, shrub: 0.7, tree: 2.1 };
const KIND_DROPS = { flower: 10, shrub: 14, tree: 24 };
export const DISSOLVE_MS = 3200;

/** pos: world [x, y, z] of the plant's base; target: world [x, y, z] the drops drift toward. */
export const DissolvingPlant = ({ species, pos, target, startedAt, reduced, ms = DISSOLVE_MS }) => {
    const sp = SPECIES_BY_ID[species];
    const kind = sp?.kind || 'flower';
    const body = useRef();
    const dropsRef = useRef();
    const mats = useRef([]);
    const span = reduced ? 900 : ms;
    const drops = useMemo(() => {
        const rnd = mulberry32(hashStr(`dissolve:${species}:${startedAt}`));
        const r = kind === 'tree' ? 0.9 : kind === 'shrub' ? 0.35 : 0.18;
        return Array.from({ length: KIND_DROPS[kind] }, () => ({
            x: (rnd() - 0.5) * 2 * r, z: (rnd() - 0.5) * 2 * r, y: 0.1 + rnd() * KIND_TOP[kind],
            lift: 0.5 + rnd() * 0.9, delay: rnd() * 0.22, sway: rnd() * 6.28, size: 0.045 + rnd() * 0.04,
        }));
    }, [species, startedAt, kind]);
    const rel = [target[0] - pos[0], target[1] - pos[1], target[2] - pos[2]];
    const invalidate = useThree(s => s.invalidate);

    useLayoutEffect(() => {
        mats.current = makeSoft(body.current, { opacity: 1 });
        invalidate();
        return () => mats.current.forEach(m => m.dispose());
    }, [invalidate]);

    useFrame((state) => {
        const k = (Date.now() - startedAt) / span;
        if (!body.current || !dropsRef.current) return;
        if (k >= 1) { body.current.visible = false; dropsRef.current.visible = false; return; }
        const fade = clamp01((k - 0.06) / 0.4);
        body.current.visible = fade < 1;
        body.current.position.y = easeOut(fade) * 0.3;
        body.current.scale.setScalar(1 - 0.22 * fade);
        for (const m of mats.current) m.opacity = 1 - easeInOut(fade);
        dropsRef.current.children.forEach((mesh, i) => {
            const d = drops[i];
            const kk = clamp01((k - d.delay) / (1 - d.delay));
            const appear = clamp01(kk / 0.12);
            const lift = easeOut(clamp01(kk / 0.4));
            let x = d.x + Math.sin(kk * 6 + d.sway) * 0.06;
            let y = d.y + lift * d.lift;
            let z = d.z + Math.cos(kk * 5 + d.sway) * 0.06;
            if (!reduced && kk > 0.35) {
                const q = easeInOut(clamp01((kk - 0.35) / 0.65));
                const ax = d.x + 0, ay = d.y + d.lift, az = d.z;
                x = ax + (rel[0] - ax) * q;
                z = az + (rel[2] - az) * q;
                y = ay + (rel[1] - ay) * q + Math.sin(q * Math.PI) * 0.9;
            }
            mesh.position.set(x, y, z);
            const s = d.size * (0.6 + 0.4 * appear) * (reduced || kk < 0.85 ? 1 : 1 - (kk - 0.85) * 5);
            mesh.scale.setScalar(Math.max(0.001, s) / 0.05);
            mesh.material.opacity = appear * (kk > 0.9 ? 1 - (kk - 0.9) * 10 : 1);
            mesh.visible = kk > 0;
        });
        state.invalidate();
    });

    return (
        <group position={pos}>
            <group ref={body}><PlantBody species={species} stage="full" fraction={1} thirsty={false} /></group>
            <group ref={dropsRef}>
                {drops.map((d, i) => (
                    <mesh key={i} raycast={noRay}>
                        <sphereGeometry args={[0.05, 8, 6]} />
                        <meshBasicMaterial color={i % 3 === 0 ? '#e8fbff' : '#8fe3ff'} transparent opacity={0} depthWrite={false} toneMapped={false} />
                    </mesh>
                ))}
            </group>
        </group>
    );
};

/** A short pour: drops arc up and out from a point and fall back. `at` is Date.now() when it started (0 = idle). */
export const Splash = ({ at, x, z, ms = 1000 }) => {
    const ref = useRef();
    const bits = useMemo(() => {
        const rnd = mulberry32(hashStr(`splash:${at}`));
        return Array.from({ length: 12 }, () => {
            const a = rnd() * 6.28;
            return { vx: Math.cos(a) * (0.35 + rnd() * 0.6), vz: Math.sin(a) * (0.35 + rnd() * 0.6), vy: 1.6 + rnd() * 1.4, size: 0.04 + rnd() * 0.035 };
        });
    }, [at]);
    const invalidate = useThree(s => s.invalidate);
    useLayoutEffect(() => { invalidate(); }, [at, invalidate]);
    useFrame((state) => {
        if (!ref.current) return;
        const k = (Date.now() - at) / ms;
        const on = at > 0 && k >= 0 && k < 1;
        ref.current.visible = on;
        if (!on) return;
        const t = k * 0.9;
        ref.current.children.forEach((mesh, i) => {
            const b = bits[i];
            mesh.position.set(b.vx * t, 0.1 + b.vy * t - 4.2 * t * t, b.vz * t);
            mesh.material.opacity = 0.9 * (1 - k * k);
        });
        state.invalidate();
    });
    if (!at) return null;
    return (
        <group ref={ref} position={[x, 0.2, z]} visible={false}>
            {bits.map((b, i) => (
                <mesh key={i} raycast={noRay} scale={b.size / 0.05}>
                    <sphereGeometry args={[0.05, 8, 6]} />
                    <meshBasicMaterial color="#8fd0f6" transparent opacity={0.9} depthWrite={false} />
                </mesh>
            ))}
        </group>
    );
};
