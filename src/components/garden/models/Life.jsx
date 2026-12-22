import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { SPECIES_BY_ID } from '../../../data/gardenSpecies';
import { FIREFLY_MAX, leafColor } from '../../../utils/gardenRelax';
import { fieldCentre } from '../../../utils/gardenFields';
import { hashStr, mulberry32 } from '../../../utils/cornerOutside';

/*
 * Shuuchuu Garden relax layer (GAME-8, G-E): fireflies at dusk and night, butterflies over full flowers by day, a few leaves falling from
 * full trees. Code-made and cheap: fireflies and leaves are instanced meshes (a few hundred triangles in all), butterflies are at most six
 * tiny groups. Nothing here asks for frames by itself: the scene's ambient loop (ShuuchuuScene AmbientLoop, about 20 fps, only while the
 * page is visible, not reduced-motion and not in a focus session) does, so an idle garden draws nothing. None of it is pickable.
 */

const noRay = () => null;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), E = new THREE.Euler();

/* ---------- Fireflies ---------- */

/**
 * count: how many glow now (0..FIREFLY_MAX; the rest are hidden). openFields: garden_fields rows that are open (most fireflies drift
 * over those, a few over the wild bed).
 */
export const Fireflies = ({ count, openFields, animate }) => {
    const core = useRef(), halo = useRef();
    const seeds = useMemo(() => {
        const r = mulberry32(hashStr('shuuchuu-fireflies'));
        const centres = openFields.length ? openFields.map(f => fieldCentre(f.fx, f.fz)) : [{ x: 0, z: 0 }];
        return Array.from({ length: FIREFLY_MAX }, (_, i) => {
            const near = i < FIREFLY_MAX * 0.72;
            const c = centres[Math.floor(r() * centres.length)];
            return {
                x: near ? c.x + (r() - 0.5) * 7.6 : (r() - 0.5) * 22, z: near ? c.z + (r() - 0.5) * 7.6 : (r() - 0.5) * 22,
                y: 0.3 + r() * 1.5, p1: r() * 6.28, p2: r() * 6.28, p3: r() * 6.28, p4: r() * 6.28, sp: 0.6 + r() * 0.7, hue: r(),
            };
        });
    }, [openFields]);
    const col = useMemo(() => new THREE.Color(), []);

    const place = (t) => {
        const c = core.current, h = halo.current;
        if (!c || !h) return;
        const n = Math.min(count, FIREFLY_MAX);
        c.count = n; h.count = n;
        for (let i = 0; i < n; i++) {
            const s = seeds[i];
            const tt = animate ? t * s.sp : 0;
            const blink = animate ? Math.max(0, Math.sin(t * 1.1 * s.sp + s.p4)) ** 2 : 0.7;
            P.set(s.x + Math.sin(tt * 0.31 + s.p1) * 0.7, s.y + Math.sin(tt * 0.5 + s.p2) * 0.2, s.z + Math.cos(tt * 0.27 + s.p3) * 0.7);
            const k = 0.25 + 0.75 * blink;
            M.compose(P, Q, S.setScalar(k));
            c.setMatrixAt(i, M);
            M.compose(P, Q, S.setScalar(k * 3.2));
            h.setMatrixAt(i, M);
        }
        c.instanceMatrix.needsUpdate = true; h.instanceMatrix.needsUpdate = true;
    };
    useLayoutEffect(() => {
        seeds.forEach((s, i) => { col.setHSL(0.16 + s.hue * 0.07, 0.9, 0.7); core.current?.setColorAt(i, col); halo.current?.setColorAt(i, col); });
        if (core.current?.instanceColor) core.current.instanceColor.needsUpdate = true;
        if (halo.current?.instanceColor) halo.current.instanceColor.needsUpdate = true;
        place(0);
    }, [seeds, count]); // eslint-disable-line react-hooks/exhaustive-deps
    useFrame((state) => place(state.clock.elapsedTime));
    if (count <= 0) return null;
    return (
        <group>
            <instancedMesh ref={core} args={[undefined, undefined, FIREFLY_MAX]} frustumCulled={false} raycast={noRay}>
                <icosahedronGeometry args={[0.034, 0]} />
                <meshBasicMaterial color="#ffffff" toneMapped={false} />
            </instancedMesh>
            <instancedMesh ref={halo} args={[undefined, undefined, FIREFLY_MAX]} frustumCulled={false} raycast={noRay}>
                <icosahedronGeometry args={[0.034, 0]} />
                <meshBasicMaterial color="#ffffff" transparent opacity={0.16} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
            </instancedMesh>
        </group>
    );
};

/* ---------- Butterflies ---------- */

const WING_COLORS = ['#f6a8c0', '#f4c430', '#9fc4f0', '#f7efe0', '#e98a4c', '#c4a6e8'];

const Butterfly = ({ at, seed, color, top, animate }) => {
    const g = useRef(), l = useRef(), r = useRef();
    const ph = useMemo(() => (hashStr(seed) % 628) / 100, [seed]);
    useFrame((state) => {
        const t = animate ? state.clock.elapsedTime : 0;
        if (!g.current) return;
        const a = t * 0.7 + ph;
        g.current.position.set(at.x + Math.cos(a) * 0.5, top + 0.22 + Math.sin(t * 1.6 + ph) * 0.1, at.z + Math.sin(a * 1.3) * 0.42);
        g.current.rotation.y = -a + Math.PI / 2;
        const flap = animate ? Math.sin(t * 13 + ph) * 0.85 : 0.5;
        if (l.current) l.current.rotation.z = 0.2 + flap;
        if (r.current) r.current.rotation.z = -0.2 - flap;
    });
    return (
        <group ref={g} raycast={noRay}>
            <mesh rotation={[Math.PI / 2, 0, 0]} raycast={noRay}><capsuleGeometry args={[0.012, 0.07, 2, 4]} /><meshBasicMaterial color="#3a3030" /></mesh>
            <group ref={l}><mesh position={[0.05, 0, 0]} raycast={noRay}><planeGeometry args={[0.1, 0.08]} /><meshBasicMaterial color={color} side={THREE.DoubleSide} /></mesh></group>
            <group ref={r}><mesh position={[-0.05, 0, 0]} raycast={noRay}><planeGeometry args={[0.1, 0.08]} /><meshBasicMaterial color={color} side={THREE.DoubleSide} /></mesh></group>
        </group>
    );
};

/** items: [{ id, x, z (world), top (height of the bloom) }] (at most six). */
export const Butterflies = ({ items, animate }) => (
    <group>
        {items.map(it => <Butterfly key={it.id} at={it} seed={it.id} top={it.top} color={WING_COLORS[hashStr(it.id) % WING_COLORS.length]} animate={animate} />)}
    </group>
);

/* ---------- Falling leaves ---------- */

const LEAVES_PER_TREE = 4;
const MAX_LEAVES = 16;

/** trees: [{ id, species, x, z (world centre of the 2 x 2) }] (at most four). */
export const FallingLeaves = ({ trees, animate }) => {
    const ref = useRef();
    const n = Math.min(MAX_LEAVES, trees.length * LEAVES_PER_TREE);
    const leaves = useMemo(() => trees.flatMap(tr => Array.from({ length: LEAVES_PER_TREE }, (_, i) => {
        const r = mulberry32(hashStr(`leaf:${tr.id}:${i}`));
        return { tree: tr, ox: (r() - 0.5) * 1.2, oz: (r() - 0.5) * 1.2, ph: r() * 10, period: 7 + r() * 5, spin: 1 + r() * 2.5, drift: 0.4 + r() * 0.6 };
    })).slice(0, MAX_LEAVES), [trees]);
    useLayoutEffect(() => {
        const c = new THREE.Color();
        leaves.forEach((lf, i) => ref.current?.setColorAt(i, c.set(leafColor(lf.tree.species)).multiplyScalar(0.92 + (i % 3) * 0.06)));
        if (ref.current?.instanceColor) ref.current.instanceColor.needsUpdate = true;
    }, [leaves]);
    useFrame((state) => {
        const m = ref.current;
        if (!m) return;
        const t = animate ? state.clock.elapsedTime : 0;
        m.count = leaves.length;
        leaves.forEach((lf, i) => {
            const k = animate ? (((t + lf.ph) / lf.period) % 1) : 0.4;
            const top = SPECIES_BY_ID[lf.tree.species]?.kind === 'tree' ? 1.9 : 1;
            P.set(lf.tree.x + lf.ox + Math.sin(k * 7 + lf.ph) * 0.3 + k * lf.drift, 0.12 + top * (1 - k), lf.tree.z + lf.oz + Math.cos(k * 5 + lf.ph) * 0.2);
            Q.setFromEuler(E.set(t * lf.spin + lf.ph, t * lf.spin * 0.7, k * 3));
            S.setScalar(Math.sin(Math.PI * k) ** 0.5);
            M.compose(P, Q, S);
            m.setMatrixAt(i, M);
        });
        m.instanceMatrix.needsUpdate = true;
    });
    if (!n) return null;
    return (
        <instancedMesh ref={ref} args={[undefined, undefined, MAX_LEAVES]} frustumCulled={false} raycast={noRay}>
            <planeGeometry args={[0.13, 0.09]} />
            <meshStandardMaterial side={THREE.DoubleSide} flatShading roughness={1} />
        </instancedMesh>
    );
};
