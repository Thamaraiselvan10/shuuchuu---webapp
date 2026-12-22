import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { groundOf, skyOf, mixHex } from '../../data/cornerDecor';
import { shapeBounds } from '../../data/cornerShapes';
import {
    FOG, GROUND_Y, SEA_Y, fbm, hashStr, mulberry32, noise2, outsideFrame, planOutside, smoothstep, terrainHeight,
} from '../../utils/cornerOutside';

/*
 * The natural view round a Shuuchuu Corners room (GAME-7 Step D). Everything is made in code, once, and drawn with instanced meshes:
 * rolling land with vertex-colour noise, pines, round trees, birches, palms, bushes, rocks, grass tufts, flowers, distant hills and
 * mountains, a gradient sky dome with sun or moon, stars and soft clouds, and soft fog. Nothing here animates, so the scene still
 * renders on demand. The plan (what stands where) is pure and lives in utils/cornerOutside.js.
 * <Outside shape ground sky seed lite /> ground and sky are ids from data/cornerDecor.js.
 */

const V3 = THREE.Vector3, Q = THREE.Quaternion, E = THREE.Euler, M4 = THREE.Matrix4;
const tmpC = new THREE.Color();

/* ---------- vertex-coloured parts ---------- */

const part = (geo, color, m = {}) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    g.applyMatrix4(new M4().compose(new V3(m.x || 0, m.y || 0, m.z || 0), new Q().setFromEuler(new E(m.rx || 0, m.ry || 0, m.rz || 0)), new V3(m.sx ?? 1, m.sy ?? 1, m.sz ?? 1)));
    const n = g.attributes.position.count, c = new Float32Array(n * 3);
    tmpC.set(color);
    for (let i = 0; i < n; i++) { c[i * 3] = tmpC.r; c[i * 3 + 1] = tmpC.g; c[i * 3 + 2] = tmpC.b; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return g;
};
const join = (list) => mergeGeometries(list, false);
const cyl = (r, rb, h, seg = 6) => new THREE.CylinderGeometry(r, rb, h, seg);
const cone = (r, h, seg = 7) => new THREE.ConeGeometry(r, h, seg);
const ball = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);

const pineGeo = (snow) => {
    const list = [part(cyl(0.1, 0.17, 0.9, 5), '#6b4a35', { y: 0.45 })];
    [[1.1, 1.55, 1.5, '#3e6f56'], [0.88, 1.4, 2.4, '#487c5e'], [0.62, 1.2, 3.2, '#3e6f56'], [0.38, 1.0, 3.95, '#4c8264']].forEach(([r, h, y, c]) => {
        list.push(part(cone(r, h, 7), c, { y }));
        if (snow) list.push(part(cone(r * 0.78, h * 0.74, 7), '#f7fbfd', { y: y + h * 0.13 + 0.03 }));
    });
    return join(list);
};
const roundGeo = () => join([
    part(cyl(0.1, 0.17, 1.6, 5), '#7b5134', { y: 0.8 }),
    part(ball(1.0), '#5f9a4f', { y: 2.4, sy: 0.92 }),
    part(ball(0.72), '#78b15a', { x: 0.72, y: 2.0, z: 0.2 }),
    part(ball(0.66), '#69a653', { x: -0.62, y: 2.1, z: -0.3 }),
    part(ball(0.56), '#82bb62', { x: 0.1, y: 3.0, z: 0.1 }),
]);
const birchGeo = () => join([
    part(cyl(0.07, 0.11, 3.2, 5), '#efe9dc', { y: 1.6 }),
    ...[0.6, 1.2, 1.9, 2.5].map((y, i) => part(new THREE.BoxGeometry(0.16, 0.06, 0.16), '#46463f', { y, ry: i })),
    part(ball(0.6), '#a2c860', { y: 3.3 }),
    part(ball(0.48), '#b4d26c', { x: 0.34, y: 2.8, z: 0.1 }),
    part(ball(0.42), '#90bd56', { x: -0.3, y: 3.6, z: -0.1 }),
]);
const palmGeo = () => {
    const list = [];
    for (let i = 0; i < 5; i++) list.push(part(cyl(0.1 - i * 0.012, 0.12 - i * 0.012, 0.8, 5), '#a08060', { x: i * 0.08, y: 0.4 + i * 0.78, rz: -0.07 }));
    for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        list.push(part(new THREE.BoxGeometry(1.7, 0.05, 0.4), i % 2 ? '#5f9d50' : '#6eab58', { x: 0.4 + Math.cos(a) * 0.8, y: 3.95 - 0.12 * (i % 2), z: Math.sin(a) * 0.8, ry: -a, rz: -0.35 }));
    }
    return join(list);
};
const bushGeo = () => join([
    part(ball(0.6), '#ffffff', { y: 0.42, sy: 0.75 }),
    part(ball(0.46), '#f2f2f2', { x: 0.46, y: 0.33, z: 0.1, sy: 0.8 }),
    part(ball(0.42), '#e8e8e8', { x: -0.42, y: 0.3, z: -0.12, sy: 0.8 }),
]);
const rockGeo = () => part(ball(0.5, 0), '#ffffff', { y: 0.2, sy: 0.7 });
const tuftGeo = () => join([0, 1, 2, 3, 4].map(i => part(cone(0.05, 0.5 + (i % 2) * 0.2, 4), '#ffffff', { x: Math.cos(i * 1.3) * 0.07, z: Math.sin(i * 1.3) * 0.07, y: 0.28, rx: Math.sin(i * 2.1) * 0.35, rz: Math.cos(i * 2.1) * 0.35 })));
const stemGeo = () => part(cyl(0.012, 0.014, 0.36, 4), '#5f9a4f', { y: 0.18 });
const headGeo = () => part(ball(0.075, 0), '#ffffff', { y: 0.38 });
const pebbleGeo = () => part(ball(0.14, 0), '#ffffff', { y: 0.03, sy: 0.5 });
const cloudGeo = () => join([[0, 0, 0, 1.6], [1.5, -0.1, 0.3, 1.2], [-1.5, -0.2, -0.2, 1.1], [0.6, 0.5, -0.2, 1.1], [-0.5, 0.3, 0.5, 0.9]]
    .map(([x, y, z, r]) => part(ball(r), '#ffffff', { x, y, z, sy: 0.55 })));

/* ---------- ground, hills, mountains ---------- */

const buildGround = (frame, ground, seed, lite) => {
    const g = groundOf(ground);
    const half = lite ? 60 : 96, seg = lite ? 48 : 128;
    const geo = new THREE.PlaneGeometry(half * 2, half * 2, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i) + frame.cx, z = pos.getZ(i) + frame.cz;
        pos.setXYZ(i, x, terrainHeight(frame, ground, x, z, seed), z);
    }
    const ng = geo.toNonIndexed();
    ng.deleteAttribute('uv');
    const p = ng.attributes.position;
    const col = new Float32Array(p.count * 3);
    const c1 = new THREE.Color(g.color), c2 = new THREE.Color(g.color2), cp = new THREE.Color(g.patch), c = new THREE.Color();
    const rough = ground === 'cobbles' ? 0.16 : ground === 'snow' ? 0.035 : 0.06;
    for (let t = 0; t < p.count; t += 3) {
        const x = (p.getX(t) + p.getX(t + 1) + p.getX(t + 2)) / 3, z = (p.getZ(t) + p.getZ(t + 1) + p.getZ(t + 2)) / 3;
        const n = fbm(x * 0.07, z * 0.07, seed + 11);
        c.copy(c1).lerp(c2, smoothstep(0.3, 0.7, n));
        if (noise2(x * 0.22, z * 0.22, seed + 5) > 0.7) c.lerp(cp, 0.55);
        const j = 1 + (noise2(x * 3.1, z * 3.1, t) - 0.5) * rough * 2 + (Math.sin(t * 12.9898) * 43758.5453 % 1) * rough * 0.5;
        c.multiplyScalar(j);
        for (let k = 0; k < 3; k++) { col[(t + k) * 3] = c.r; col[(t + k) * 3 + 1] = c.g; col[(t + k) * 3 + 2] = c.b; }
    }
    ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
    ng.computeVertexNormals();
    geo.dispose();
    return ng;
};

/** A ring of hills or mountains round the whole view: a jagged ridge strip, vertex-coloured from foot to crest. */
const buildRidge = (frame, { R, wIn, wOut, hMin, hMax, seed, foot, crest, cap, capAt }) => {
    const N = 120, pos = [], col = [];
    const cF = new THREE.Color(foot), cC = new THREE.Color(crest), cK = new THREE.Color(cap), c = new THREE.Color();
    const row = (i) => {
        const a = (i % N) / N * Math.PI * 2;
        const n = fbm(Math.cos(a) * 2.4 + 20, Math.sin(a) * 2.4 + 20, seed);
        const jag = noise2(i * 1.7, seed, 4) * 0.55 + noise2(i * 0.5, seed, 6) * 0.45;
        const H = hMin + (hMax - hMin) * Math.min(1, Math.max(0, (n - 0.28) * 1.9)) * (0.55 + jag * 0.6);
        const at = (r, y) => [frame.cx + Math.cos(a) * r, y, frame.cz + Math.sin(a) * r];
        return { inner: at(R - wIn, -3), crest: at(R, H), outer: at(R + wOut, -3), H };
    };
    const push = (v, k) => { pos.push(...v); c.copy(cF).lerp(cC, k); col.push(c.r, c.g, c.b); };
    const pushTri = (a, b, d, ka, kb, kd, H) => {
        [[a, ka], [b, kb], [d, kd]].forEach(([v, k]) => {
            if (capAt != null && v[1] > H * capAt) { pos.push(...v); col.push(cK.r, cK.g, cK.b); } else push(v, k);
        });
    };
    for (let i = 0; i < N; i++) {
        const r0 = row(i), r1 = row(i + 1), H = Math.max(r0.H, r1.H);
        // inner slope
        pushTri(r0.inner, r1.inner, r0.crest, 0, 0, 1, H); pushTri(r1.inner, r1.crest, r0.crest, 0, 1, 1, H);
        // outer slope
        pushTri(r0.crest, r1.crest, r0.outer, 1, 1, 0, H); pushTri(r1.crest, r1.outer, r0.outer, 1, 0, 0, H);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    return geo;
};

/* ---------- sky ---------- */

const radialSprite = (size, stops) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(([o, col]) => gr.addColorStop(o, col));
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
};

const buildDome = (sky) => {
    const geo = new THREE.SphereGeometry(300, 28, 18);
    const p = geo.attributes.position, col = new Float32Array(p.count * 3);
    const cT = new THREE.Color(sky.top), cM = new THREE.Color(sky.mid), cH = new THREE.Color(sky.horizon), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
        const t = Math.max(0, p.getY(i) / 300);
        if (t < 0.22) c.copy(cH).lerp(cM, smoothstep(0, 0.22, t)); else c.copy(cM).lerp(cT, smoothstep(0.22, 0.85, t));
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return geo;
};

const skyDir = (az, el, mirror, r) => {
    const a = mirror ? -az : az;
    return [Math.sin(a) * Math.cos(el) * r, Math.sin(el) * r, Math.cos(a) * Math.cos(el) * r];
};

const Sky = ({ sky, frame, lite }) => {
    const dome = useMemo(() => buildDome(sky), [sky]);
    const bodies = useMemo(() => {
        const out = [];
        const sunMoon = sky.sun || sky.moon;
        if (sunMoon) {
            const core = radialSprite(128, sky.sun
                ? [[0, '#ffffff'], [0.38, sky.sun.color], [0.42, sky.sun.color], [0.47, `${sky.sun.color}00`], [1, `${sky.sun.color}00`]]
                : [[0, sky.moon.color], [0.46, sky.moon.color], [0.5, `${sky.moon.color}00`], [1, `${sky.moon.color}00`]]);
            const glow = radialSprite(128, [[0, `${sunMoon.color}cc`], [0.25, `${sunMoon.color}55`], [0.6, `${sunMoon.color}14`], [1, `${sunMoon.color}00`]]);
            out.push({ core, glow, pos: skyDir(sunMoon.az, sunMoon.el, frame.mirror, 260), size: sunMoon.size * 14, moon: !!sky.moon });
        }
        return out;
    }, [sky, frame.mirror]);
    const stars = useMemo(() => {
        if (!sky.stars || lite) return null;
        const rnd = mulberry32(hashStr(`stars:${sky.id}`));
        const pts = [];
        for (let i = 0; i < sky.stars; i++) {
            const a = rnd() * Math.PI * 2, el = 0.06 + Math.asin(rnd()) * (1 - 0.06) * 0.98;
            pts.push(Math.sin(a) * Math.cos(el) * 280, Math.sin(el) * 280, Math.cos(a) * Math.cos(el) * 280);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        return geo;
    }, [sky, lite]);
    const clouds = useMemo(() => {
        if (lite) return null;
        const rnd = mulberry32(hashStr(`clouds:${sky.id}`));
        const geo = cloudGeo();
        const n = 9;
        const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: sky.cloud, emissive: sky.cloud, emissiveIntensity: 0.4, flatShading: true, transparent: true, opacity: 0.92, fog: false }), n);
        const m = new M4();
        for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + rnd() * 0.5, r = 150 + rnd() * 90, s = 9 + rnd() * 9;
            m.compose(new V3(frame.cx + Math.cos(a) * r, 55 + rnd() * 40, frame.cz + Math.sin(a) * r), new Q().setFromEuler(new E(0, rnd() * 6, 0)), new V3(s, s * 0.8, s));
            mesh.setMatrixAt(i, m);
        }
        mesh.frustumCulled = false;
        return mesh;
    }, [sky, frame.cx, frame.cz, lite]);
    useEffect(() => () => { dome.dispose(); bodies.forEach(b => { b.core.dispose(); b.glow.dispose(); }); stars?.dispose(); if (clouds) { clouds.geometry.dispose(); clouds.material.dispose(); } }, [dome, bodies, stars, clouds]);
    return (
        <group position={[frame.cx, 0, frame.cz]}>
            <mesh geometry={dome} renderOrder={-10}><meshBasicMaterial vertexColors side={THREE.BackSide} fog={false} depthWrite={false} /></mesh>
            {stars && <points geometry={stars} renderOrder={-9}><pointsMaterial color="#fff6d8" size={2.1} sizeAttenuation={false} fog={false} depthWrite={false} transparent opacity={0.9} /></points>}
            {bodies.map((b, i) => (
                <group key={i} position={b.pos}>
                    <sprite scale={[b.size * 3.4, b.size * 3.4, 1]} renderOrder={-8}><spriteMaterial map={b.glow} fog={false} depthWrite={false} transparent blending={THREE.AdditiveBlending} /></sprite>
                    <sprite scale={[b.size, b.size, 1]} renderOrder={-7}><spriteMaterial map={b.core} fog={false} depthWrite={false} transparent /></sprite>
                </group>
            ))}
            {clouds && <group position={[-frame.cx, 0, -frame.cz]}><primitive object={clouds} /></group>}
        </group>
    );
};

/* ---------- instanced scenery ---------- */

const GROUND_LOOK = {
    meadow: { tuft: '#8fc065', bush: '#5a984f', rock: '#a3a39d', flowers: ['#e8647c', '#f4c430', '#f6f2ea', '#9b7bd0', '#f08fb0', '#ff9d5c'], pebble: '#a9a59c' },
    snow: { tuft: '#cdd9e0', bush: '#dbe8ea', rock: '#a6aeb8', flowers: ['#f6f2ea'], pebble: '#b9c1c8' },
    sand: { tuft: '#cdbb74', bush: '#a7a45a', rock: '#bdab8a', flowers: ['#f6e7b0', '#f08fb0'], pebble: '#cbbd9e' },
    forest: { tuft: '#6f8f48', bush: '#436f46', rock: '#8c8c82', flowers: ['#f4c430', '#e8647c', '#f6f2ea'], pebble: '#8c8574' },
    cobbles: { tuft: '#8fb06a', bush: '#5a9650', rock: '#9a978f', flowers: ['#e8647c', '#f4c430', '#f6f2ea', '#9b7bd0', '#f08fb0'], pebble: '#b0aba0' },
};

const instanced = (geo, mat, list, { shade, colorOf, scaleOf }) => {
    if (!list.length) return null;
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    const m = new M4();
    list.forEach((o, i) => {
        const sc = scaleOf ? scaleOf(o) : [o.s, o.s, o.s];
        m.compose(new V3(o.x, o.y, o.z), new Q().setFromEuler(new E(o.tilt, o.rot, o.tilt * 0.5, 'YXZ')), new V3(...sc));
        mesh.setMatrixAt(i, m);
        if (colorOf) mesh.setColorAt(i, colorOf(o, i)); else { const b = 0.86 + o.k * 0.26; mesh.setColorAt(i, tmpC.setRGB(b * (1 + (shade ? (o.k - 0.5) * 0.12 : 0)), b, b * (1 - (shade ? (o.k - 0.5) * 0.12 : 0)))); }
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false;
    return mesh;
};

export const Outside = ({ shape, ground: groundId, sky: skyId, skyDef = null, seed = '', lite = false }) => {
    const sky = skyDef || skyOf(skyId), g = groundOf(groundId);
    const bounds = useMemo(() => shapeBounds(shape), [shape]);
    const frame = useMemo(() => outsideFrame(shape, bounds), [shape, bounds]);
    const tint = useMemo(() => mixHex('#ffffff', sky.dusk, sky.tint), [sky]);
    const hasSea = groundId === 'sand';
    const look = GROUND_LOOK[groundId] || GROUND_LOOK.meadow;

    const built = useMemo(() => {
        const gseed = hashStr(groundId) % 1000;
        const plan = planOutside(shape, frame, groundId, seed, lite ? 0.4 : 1);
        const meshes = [], disposables = [];
        const mat = (extra = {}) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, color: tint, ...extra }); disposables.push(m); return m; };
        const mk = (geo) => { disposables.push(geo); return geo; };
        const treeMat = mat();
        const add = (m) => { if (m) meshes.push(m); };
        add(instanced(mk(pineGeo(g.id === 'snow')), treeMat, plan.pine, { shade: true, scaleOf: o => [o.s * (0.85 + o.k * 0.3), o.s, o.s * (0.85 + o.k * 0.3)] }));
        add(instanced(mk(roundGeo()), treeMat, plan.round, { shade: true }));
        add(instanced(mk(birchGeo()), treeMat, plan.birch, { shade: true }));
        add(instanced(mk(palmGeo()), treeMat, plan.palm, { shade: false }));
        add(instanced(mk(bushGeo()), treeMat, plan.bush, { colorOf: (o) => tmpC.set(look.bush).multiplyScalar(0.85 + o.k * 0.3), scaleOf: o => [o.s * 1.2, o.s, o.s * 1.2] }));
        add(instanced(mk(rockGeo()), treeMat, plan.rock, { colorOf: (o) => tmpC.set(look.rock).multiplyScalar(0.8 + o.k * 0.35), scaleOf: o => [o.s * 1.3, o.s * (0.6 + o.k * 0.7), o.s * 1.05] }));
        add(instanced(mk(tuftGeo()), treeMat, plan.tuft, { colorOf: (o) => tmpC.set(look.tuft).multiplyScalar(0.8 + o.k * 0.4), scaleOf: o => [o.s, o.s * (0.8 + o.k * 0.5), o.s] }));
        add(instanced(mk(stemGeo()), treeMat, plan.flower, { colorOf: () => tmpC.set('#ffffff'), scaleOf: o => [o.s, o.s, o.s] }));
        add(instanced(mk(headGeo()), treeMat, plan.flower, { colorOf: (o) => tmpC.set(look.flowers[Math.floor(o.k * look.flowers.length) % look.flowers.length]), scaleOf: o => [o.s, o.s, o.s] }));
        add(instanced(mk(pebbleGeo()), treeMat, plan.pebble, { colorOf: (o) => tmpC.set(look.pebble).multiplyScalar(0.8 + o.k * 0.4), scaleOf: o => [o.s * 1.4, o.s, o.s * 1.2] }));

        const groundGeo = mk(buildGround(frame, groundId, gseed, lite));
        const snowy = groundId === 'snow';
        const ridges = lite ? [] : [
            buildRidge(frame, { R: 92, wIn: 34, wOut: 30, hMin: 4, hMax: 11, seed: 3, foot: mixHex(g.color2, '#6b8f7a', 0.3), crest: mixHex(g.color, '#8fb08a', 0.4), cap: '#f4f8fb', capAt: snowy ? 0.78 : null }),
            buildRidge(frame, { R: 138, wIn: 46, wOut: 40, hMin: 16, hMax: 40, seed: 9, foot: '#7e9aa6', crest: '#aebfcd', cap: '#f4f8fb', capAt: snowy ? 0.55 : 0.8 }),
        ].map(mk);
        return { meshes, groundGeo, ridges, disposables };
    }, [shape, frame, groundId, seed, lite, tint, g, look]);

    useEffect(() => () => { built.disposables.forEach(d => d.dispose()); built.meshes.forEach(m => m.dispose?.()); }, [built]);

    const glowTex = useMemo(() => (sky.glow ? radialSprite(128, [[0, 'rgba(255,196,120,0.75)'], [0.45, 'rgba(255,170,90,0.28)'], [1, 'rgba(255,150,70,0)']]) : null), [sky.glow]);
    useEffect(() => () => glowTex?.dispose(), [glowTex]);
    const span = Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ);

    // Soft fog for depth: set on the scene itself (a <fog> child would attach to the group).
    const { scene, invalidate } = useThree();
    useEffect(() => {
        scene.fog = new THREE.Fog(sky.fog, FOG.near, FOG.far);
        invalidate();
        return () => { scene.fog = null; };
    }, [scene, invalidate, sky]);

    return (
        <group>
            <Sky sky={sky} frame={frame} lite={lite} />
            <mesh geometry={built.groundGeo} receiveShadow><meshStandardMaterial vertexColors flatShading roughness={1} color={tint} /></mesh>
            {hasSea && (
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[frame.cx, SEA_Y, frame.cz]}>
                    <planeGeometry args={[600, 600]} />
                    <meshStandardMaterial color={mixHex('#7fb9d6', tint, 0.45)} roughness={0.35} metalness={0.05} transparent opacity={0.94} />
                </mesh>
            )}
            {built.ridges.map((r, i) => <mesh key={i} geometry={r}><meshStandardMaterial vertexColors flatShading roughness={1} color={tint} /></mesh>)}
            {built.meshes.map((m, i) => <primitive key={i} object={m} />)}
            {glowTex && (
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[frame.cx, GROUND_Y + 0.03, frame.cz]} renderOrder={2}>
                    <planeGeometry args={[span + 16, span + 16]} />
                    <meshBasicMaterial map={glowTex} transparent depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
                </mesh>
            )}
        </group>
    );
};
