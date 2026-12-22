import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useThree } from '@react-three/fiber';
import { GameCanvas } from '../game/scene/GameCanvas';
import { CameraRig, camPosition, isCameraDrag, useRigApi } from '../game/scene/CameraRig';
import { PhaseLights } from '../game/scene/Lights';
import { CornerModel } from './models';
import { Outside } from './Outside';
import { FLOOR_TILE, WALL_TILE, patternTexture } from './decorTextures';
import { cornerShape, shapeAzimuth, shapeBounds, SHAPE_BY_ID } from '../../data/cornerShapes';
import { cornerWorld, WORLD_BY_ID } from '../../data/cornerWorlds';
import { resolveDecor, skyOf, skyLook } from '../../data/cornerDecor';
import { cornerItem } from '../../data/cornerItems';
import { ringAngle, ringRadius } from '../../utils/cornerRules';

/*
 * Shuuchuu Corners scene (GAME-7): a room (floors, walls, stairs, rails, world materials and decor patterns, the natural outside,
 * warm lights) and the props standing in it. Render on demand through GameCanvas, so an idle room costs no GPU.
 *
 * <CornerScene shape world decor rows selectedId hoverId ghost onScenePointer onPointerMissed captureRef persistKey interactive />
 *   shape, world   id string or the data object
 *   decor          the room's stored decor (JSON text or object, see data/cornerDecor.js); the world's own look when empty
 *   rows           room_props rows { id, item_id, variant, x, y, z, rot, scale, mirror, wall } (every prop is drawn at scale 1)
 *   selectedId     prop id drawn with a highlight under it; hoverId a softer one
 *   ghost          { itemId, variant, x, y, z, rot, scale, mirror, ok } a not-yet-placed piece (drawn with a green or red footprint)
 *   onScenePointer ({ type: 'move'|'down'|'up'|'click', target: 'floor'|'wall'|'prop', point: {x,y,z}, propId, hits, slabId, wallId, event })
 *                  fires once per surface under the pointer (the floor behind a prop fires too). `hits` lists the prop ids under
 *                  the pointer, nearest first (feed it to utils/cornerRules.cycleSelect). 'click' is not sent after a camera drag.
 *   camLockRef     a ref; .current.setEnabled(false) freezes the camera (a prop drag), true gives it back; .current.getAzimuth() is the
 *                  camera's angle round the room (0 = on +z looking toward -z), for arrow-key nudges seen from the camera
 *   onHandle       (phase 'start'|'move'|'end', kind 'ring', { angle } | null) for the in-scene handles of the selected prop;
 *                  angle and dist are the pointer's yaw and distance (metres) round the prop's middle on its floor plane
 *   captureRef     a ref; ctx.current() returns a PNG data URL of the current frame
 *   interactive    false = no pointer events (thumbnails)
 */

/* ---------- small helpers ---------- */

const resolveShape = (s) => (typeof s === 'string' ? cornerShape(s) : (s || SHAPE_BY_ID.corner));
const resolveWorld = (w) => (typeof w === 'string' ? cornerWorld(w) : (w || WORLD_BY_ID['plant-studio']));

/* ---------- Shell: floors, walls, stairs, rails ---------- */

const Box = ({ p, s, c, r = 0.9, shadow = true, onPointer }) => (
    <mesh position={p} castShadow={shadow} receiveShadow {...(onPointer || {})}>
        <boxGeometry args={s} />
        <meshStandardMaterial color={c} roughness={r} flatShading />
    </mesh>
);

const surfaceEvents = (emit, target, extra) => (emit ? {
    onPointerMove: (e) => emit('move', target, e, extra),
    onPointerDown: (e) => emit('down', target, e, extra),
    onPointerUp: (e) => emit('up', target, e, extra),
    onClick: (e) => { if (!isCameraDrag(e)) emit('click', target, e, extra); },
} : null);

const Slab = ({ slab, world, tex, emit }) => {
    const thick = slab.solid ? Math.max(0.12, slab.y) : slab.posts ? 0.22 : 0.14;
    const map = useMemo(() => { const t = tex.clone(); t.needsUpdate = true; t.repeat.set(slab.w / FLOOR_TILE, slab.d / FLOOR_TILE); return t; }, [tex, slab.w, slab.d]);
    useEffect(() => () => map.dispose(), [map]);
    const cx = slab.x + slab.w / 2, cz = slab.z + slab.d / 2;
    const ev = surfaceEvents(emit, 'floor', { slabId: slab.id });
    return (
        <group>
            <Box p={[cx, slab.y - thick / 2 - 0.004, cz]} s={[slab.w, thick, slab.d]} c={slab.solid ? world.wall2 : world.trim} />
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, slab.y, cz]} receiveShadow {...(ev || {})}>
                <planeGeometry args={[slab.w, slab.d]} />
                <meshStandardMaterial map={map} roughness={0.8} />
            </mesh>
            {slab.posts && [[0.2, 0.2], [slab.w - 0.2, 0.2], [0.2, slab.d - 0.2], [slab.w - 0.2, slab.d - 0.2]].map(([dx, dz], i) => (
                <Box key={i} p={[slab.x + dx, (slab.y - thick) / 2, slab.z + dz]} s={[0.16, slab.y - thick, 0.16]} c={world.trim} />
            ))}
        </group>
    );
};

/** A flat patterned cover on a wall's room side (a plane just in front of the wall). tex: a cached pattern texture. */
const WallFace = ({ run, tex, y0, h, ev }) => {
    const dx = run.x2 - run.x1, dz = run.z2 - run.z1;
    const len = Math.hypot(dx, dz);
    const map = useMemo(() => { const t = tex.clone(); t.needsUpdate = true; t.repeat.set(len / WALL_TILE, h / WALL_TILE); return t; }, [tex, len, h]);
    useEffect(() => () => map.dispose(), [map]);
    return (
        <mesh position={[(run.x1 + run.x2) / 2 + run.nx * 0.006, run.y + y0 + h / 2, (run.z1 + run.z2) / 2 + run.nz * 0.006]} rotation={[0, Math.atan2(run.nx, run.nz), 0]} receiveShadow {...(ev || {})}>
            <planeGeometry args={[len, h]} />
            <meshStandardMaterial map={map} roughness={0.95} />
        </mesh>
    );
};

const WAINSCOT_H = 0.95;

const Wall = ({ run, world, decor, emit }) => {
    const dx = run.x2 - run.x1, dz = run.z2 - run.z1;
    const alongX = Math.abs(dx) >= Math.abs(dz);
    const len = Math.hypot(dx, dz);
    const mx = (run.x1 + run.x2) / 2 - run.nx * 0.06, mz = (run.z1 + run.z2) / 2 - run.nz * 0.06;
    const size = alongX ? [len, run.h, 0.12] : [0.12, run.h, len];
    const low = run.h < 2;
    const ev = surfaceEvents(emit, 'wall', { wallId: run.id });
    const w = decor.wall;
    const pat = w.pattern;
    const upper = useMemo(() => patternTexture('wall', pat === 'wainscot' ? 'plain' : pat, w.color, w.color2), [pat, w.color, w.color2]);
    const lower = useMemo(() => (pat === 'wainscot' ? patternTexture('wall', 'wainscot', w.color, w.color2) : null), [pat, w.color, w.color2]);
    const inner = (len2, h, off, c, t = 0.01) => (alongX
        ? <Box p={[(run.x1 + run.x2) / 2, run.y + off, run.z1 + run.nz * (t / 2)]} s={[len2, h, t]} c={c} shadow={false} />
        : <Box p={[run.x1 + run.nx * (t / 2), run.y + off, (run.z1 + run.z2) / 2]} s={[t, h, len2]} c={c} shadow={false} />);
    return (
        <group>
            <mesh position={[mx, run.y + run.h / 2, mz]} castShadow receiveShadow {...(ev || {})}>
                <boxGeometry args={size} />
                <meshStandardMaterial color={low ? w.color2 : w.color} roughness={0.95} flatShading />
            </mesh>
            {!low && lower && <WallFace run={run} tex={lower} y0={0} h={WAINSCOT_H} ev={ev} />}
            {!low && <WallFace run={run} tex={upper} y0={lower ? WAINSCOT_H : 0} h={run.h - (lower ? WAINSCOT_H : 0)} ev={ev} />}
            {inner(len, 0.12, 0.06, world.trim, 0.03)}
            {!low && lower && inner(len, 0.05, WAINSCOT_H, world.trim, 0.025)}
            <Box p={[mx, run.y + run.h + 0.02, mz]} s={alongX ? [len + 0.12, 0.05, 0.16] : [0.16, 0.05, len + 0.12]} c={world.trim} />
        </group>
    );
};

const DIRS = { '+x': [1, 0], '-x': [-1, 0], '+z': [0, 1], '-z': [0, -1] };
const Stairs = ({ st, world }) => {
    const [ux, uz] = DIRS[st.dir] || DIRS['-x'];
    const rise = st.toY - st.fromY;
    const n = Math.max(2, Math.round(Math.abs(rise) / 0.2));
    const L = ux ? st.w : st.d, W = ux ? st.d : st.w;
    const lowX = ux > 0 ? st.x : ux < 0 ? st.x + st.w : st.x + st.w / 2;
    const lowZ = uz > 0 ? st.z : uz < 0 ? st.z + st.d : st.z + st.d / 2;
    return (
        <group>
            {Array.from({ length: n }).map((_, i) => {
                const start = (i * L) / n, len = L - start, h = ((i + 1) * rise) / n;
                const mid = start + len / 2;
                const cx = lowX + ux * mid, cz = lowZ + uz * mid;
                return <Box key={i} p={[cx, st.fromY + h / 2, cz]} s={ux ? [len, h, W] : [W, h, len]} c={i % 2 ? world.floor2 : world.floor} />;
            })}
        </group>
    );
};

const Rail = ({ rail, world }) => {
    const dx = rail.x2 - rail.x1, dz = rail.z2 - rail.z1;
    const len = Math.hypot(dx, dz);
    const n = Math.max(1, Math.round(len / 0.9));
    const alongX = Math.abs(dx) >= Math.abs(dz);
    return (
        <group>
            <Box p={[(rail.x1 + rail.x2) / 2, rail.y + rail.h, (rail.z1 + rail.z2) / 2]} s={alongX ? [len + 0.08, 0.06, 0.08] : [0.08, 0.06, len + 0.08]} c={world.trim} />
            <Box p={[(rail.x1 + rail.x2) / 2, rail.y + rail.h * 0.45, (rail.z1 + rail.z2) / 2]} s={alongX ? [len, 0.03, 0.03] : [0.03, 0.03, len]} c={world.trim} />
            {Array.from({ length: n + 1 }).map((_, i) => (
                <Box key={i} p={[rail.x1 + (dx * i) / n, rail.y + rail.h / 2, rail.z1 + (dz * i) / n]} s={[0.06, rail.h, 0.06]} c={world.trim} />
            ))}
        </group>
    );
};

/* ---------- Footprints and props ---------- */

const Footprint = ({ item, scale = 1, color, opacity = 0.4 }) => {
    if (item.kind === 'wall') {
        return (
            <mesh position={[0, 0, -0.005]}>
                <planeGeometry args={[item.w * scale + 0.1, item.h * scale + 0.1]} />
                <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} side={THREE.DoubleSide} />
            </mesh>
        );
    }
    return (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
            <planeGeometry args={[item.w * scale + 0.12, item.d * scale + 0.12]} />
            <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} />
        </mesh>
    );
};

const hitsOf = (e) => {
    const ids = [];
    for (const i of e.intersections || []) {
        let o = i.object;
        while (o) { if (o.userData && o.userData.propId) { if (!ids.includes(o.userData.propId)) ids.push(o.userData.propId); break; } o = o.parent; }
    }
    return ids;
};

const Prop = ({ row, item, glow, selected, hover, accent, emit }) => {
    const sc = 1; // the size never changes (Step D): every prop is drawn at its catalog size
    const handlers = emit ? {
        onPointerOver: (e) => { e.stopPropagation(); emit('over', 'prop', e, { propId: row.id }); document.body.style.cursor = 'pointer'; },
        onPointerOut: () => { emit('out', 'prop', null, { propId: row.id }); document.body.style.cursor = ''; },
        onPointerMove: (e) => emit('move', 'prop', e, { propId: row.id }),
        onPointerDown: (e) => emit('down', 'prop', e, { propId: row.id }),
        onPointerUp: (e) => emit('up', 'prop', e, { propId: row.id }),
        onClick: (e) => { if (!isCameraDrag(e)) emit('click', 'prop', e, { propId: row.id }); },
    } : {};
    return (
        <group position={[Number(row.x) || 0, Number(row.y) || 0, Number(row.z) || 0]} rotation={[0, Number(row.rot) || 0, 0]} userData={{ propId: row.id }}>
            {(selected || hover) && <Footprint item={item} scale={sc} color={accent} opacity={selected ? 0.5 : 0.25} />}
            <group scale={[Number(row.mirror) ? -sc : sc, sc, sc]} {...handlers}>
                <CornerModel itemId={row.item_id} variant={row.variant} glow={glow} />
            </group>
        </group>
    );
};

/** A see-through copy of a model for the ghost (GAME-7): its materials are cloned once and made translucent, shadows off. */
const GhostModel = ({ itemId, variant, glow }) => {
    const ref = useRef(null);
    useLayoutEffect(() => {
        ref.current?.traverse((o) => {
            if (!o.isMesh || !o.material) return;
            o.castShadow = false;
            const fix = (m) => {
                if (m.userData?.ghosted) return m;
                const c = m.clone();
                c.transparent = true; c.opacity = 0.55; c.depthWrite = false; c.userData = { ...c.userData, ghosted: true };
                return c;
            };
            o.material = Array.isArray(o.material) ? o.material.map(fix) : fix(o.material);
        });
    });
    useEffect(() => () => {
        ref.current?.traverse((o) => {
            if (!o.isMesh || !o.material) return;
            (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m.userData?.ghosted) m.dispose(); });
        });
    }, []);
    return <group ref={ref}><CornerModel itemId={itemId} variant={variant} glow={glow} /></group>;
};

/** The handles of the selected floor, rug or stack prop (GAME-7): a flat ring to turn it. The pointer is
 *  followed on the plane of the prop's floor with window pointer events, so mouse, pen and touch work the same and a drag can leave the ring. */
const Handles = ({ row, item, accent, onHandle }) => {
    const { camera, gl } = useThree();
    const sc = 1;
    const R = ringRadius(item, sc);
    const begin = (kind) => (e) => {
        e.stopPropagation();
        const cx = Number(row.x) || 0, cz = Number(row.z) || 0;
        const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(Number(row.y) || 0));
        const ray = new THREE.Raycaster(), v = new THREE.Vector2(), hit = new THREE.Vector3();
        const at = (ev) => {
            const rect = gl.domElement.getBoundingClientRect();
            v.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
            ray.setFromCamera(v, camera);
            if (!ray.ray.intersectPlane(plane, hit)) return null;
            return { angle: ringAngle(cx, cz, hit.x, hit.z), dist: Math.hypot(hit.x - cx, hit.z - cz) };
        };
        const first = at(e.nativeEvent);
        if (!first) return;
        const pid = e.nativeEvent.pointerId;
        onHandle('start', kind, first);
        const move = (ev) => { if (ev.pointerId !== pid) return; const p = at(ev); if (p) onHandle('move', kind, p); };
        const end = (ev) => {
            if (ev.pointerId !== pid) return;
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', end);
            window.removeEventListener('pointercancel', end);
            onHandle('end', kind, null);
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', end);
        window.addEventListener('pointercancel', end);
    };
    // Where the handles are on screen (canvas pixels), for the smoke test: data-cc-ring on the canvas.
    useEffect(() => {
        const el = gl.domElement;
        const spot = (lx, lz) => {
            const c = Math.cos(Number(row.rot) || 0), sn = Math.sin(Number(row.rot) || 0);
            const p = new THREE.Vector3((Number(row.x) || 0) + lx * c + lz * sn, (Number(row.y) || 0) + 0.04, (Number(row.z) || 0) - lx * sn + lz * c).project(camera);
            return `${Math.round(((p.x + 1) / 2) * el.clientWidth)},${Math.round(((1 - p.y) / 2) * el.clientHeight)}`;
        };
        el.dataset.ccRing = spot(R, 0);
        return () => { delete el.dataset.ccRing; };
    });
    const over = (cursor) => ({
        onPointerOver: (e) => { e.stopPropagation(); document.body.style.cursor = cursor; },
        onPointerOut: () => { document.body.style.cursor = ''; },
        onClick: (e) => e.stopPropagation(),
    });
    const flat = { transparent: true, depthWrite: false, depthTest: false };
    return (
        <group position={[Number(row.x) || 0, (Number(row.y) || 0) + 0.04, Number(row.z) || 0]} rotation={[0, Number(row.rot) || 0, 0]} renderOrder={20}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={19}>
                <ringGeometry args={[R - 0.06, R + 0.06, 64]} />
                <meshBasicMaterial color="#ffffff" opacity={0.55} {...flat} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={20}>
                <ringGeometry args={[R - 0.03, R + 0.03, 64]} />
                <meshBasicMaterial color={accent} opacity={0.9} {...flat} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={19} onPointerDown={begin('ring')} {...over('grab')}>
                <ringGeometry args={[R - 0.2, R + 0.2, 64]} />
                <meshBasicMaterial color={accent} opacity={0.14} {...flat} />
            </mesh>
        </group>
    );
};

/** Hands the camera rig's on/off switch to the page (a prop drag turns the camera off while it lasts). */
const RigExpose = ({ exposeRef }) => {
    const api = useRigApi();
    const { camera } = useThree();
    useEffect(() => {
        if (!exposeRef) return undefined;
        const dir = new THREE.Vector3();
        exposeRef.current = {
            setEnabled: (on) => api?.current?.setEnabled?.(on),
            getAzimuth: () => { camera.getWorldDirection(dir); return Math.atan2(-dir.x, -dir.z); },
        };
        return () => { exposeRef.current = null; };
    }, [api, camera, exposeRef]);
    return null;
};

/* ---------- The room ---------- */

const Room = ({ shape, world, decor, lite, emit, seed }) => {
    const tex = useMemo(() => patternTexture('floor', decor.floor.pattern, decor.floor.color, decor.floor.color2), [decor.floor.pattern, decor.floor.color, decor.floor.color2]);
    return (
        <group>
            <Outside shape={shape} ground={decor.ground} sky={decor.sky} seed={seed} lite={lite} />
            {shape.slabs.map(s => <Slab key={s.id} slab={s} world={world} tex={tex} emit={emit} />)}
            {shape.walls.map(w => <Wall key={w.id} run={w} world={world} decor={decor} emit={emit} />)}
            {shape.stairs.map(s => <Stairs key={s.id} st={s} world={world} />)}
            {shape.rails.map(r => <Rail key={r.id} rail={r} world={world} />)}
        </group>
    );
};

/** Where the camera looks and from how far, so the whole room (tall ones too) is in view. */
const cameraFor = (shape) => {
    const b = shapeBounds(shape);
    const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
    const span = Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
    const ty = Math.max(0.8, Math.min(3.4, b.wallH * 0.3 + b.maxY * 0.3));
    return { b, target: [cx, ty, cz], r: span * 1.45 + 4 + b.maxY * 1.5, az: shapeAzimuth(shape) };
};

const CAMERA_FAR = 700;

export const CornerScene = ({ shape: shapeIn, world: worldIn, decor: decorIn = null, rows = [], selectedId = null, hoverId = null, ghost = null, onScenePointer, onPointerMissed, captureRef, camLockRef, onHandle, persistKey, interactive = true }) => {
    const shape = resolveShape(shapeIn);
    const world = resolveWorld(worldIn);
    const decor = useMemo(() => resolveDecor(world, decorIn), [world, decorIn]);
    const sky = skyOf(decor.sky);
    const { b, target, r, az } = useMemo(() => cameraFor(shape), [shape]);
    const homePos = useMemo(() => camPosition(target, r, 0.95, az), [target, r, az]);
    const limits = useMemo(() => ({ minDistance: Math.max(4, r * 0.4), maxDistance: r * 1.8 }), [r]);
    const bounds = useMemo(() => ({ minX: b.minX - 1, maxX: b.maxX + 1, minZ: b.minZ - 1, maxZ: b.maxZ + 1 }), [b]);
    const cx = target[0], cz = target[2];
    const span = Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
    const { lights: L, glow } = skyLook(world, decor.sky);

    const emit = useMemo(() => (interactive && onScenePointer ? (type, target2, e, extra = {}) => {
        const p = e?.point;
        onScenePointer({ type, target: target2, point: p ? { x: p.x, y: p.y, z: p.z } : null, hits: e ? hitsOf(e) : [], event: e, ...extra });
    } : null), [interactive, onScenePointer]);

    return (
        <GameCanvas captureRef={captureRef} captureMime="image/png" camera={{ position: homePos, far: CAMERA_FAR }} background={sky.horizon} onPointerMissed={onPointerMissed}>
            <RigExpose exposeRef={camLockRef} />
            <CameraRig target={target} homePos={homePos} limits={limits} bounds={bounds} persistKey={persistKey || `corner-${shape.id}`} />
            <PhaseLights L={L} sunPos={[cx + (shape.view === 'right' ? 6 : -6), 10 + b.maxY, cz + 3]} shadowSize={2048} shadowRange={span + 4 + b.maxY} />
            <Room shape={shape} world={world} decor={decor} emit={emit} seed={persistKey || shape.id} />
            {rows.map(row => {
                const item = cornerItem(row.item_id);
                if (!item) return null;
                return <Prop key={row.id} row={row} item={item} glow={glow} selected={selectedId === row.id} hover={hoverId === row.id && selectedId !== row.id} accent={world.accent} emit={emit} />;
            })}
            {interactive && onHandle && selectedId && (() => {
                const row = rows.find(r => r.id === selectedId);
                const item = row && cornerItem(row.item_id);
                return item && item.kind !== 'wall' ? <Handles row={row} item={item} accent={world.accent} onHandle={onHandle} /> : null;
            })()}
            {ghost && cornerItem(ghost.itemId) && (
                <group position={[ghost.x || 0, ghost.y || 0, ghost.z || 0]} rotation={[0, ghost.rot || 0, 0]}>
                    <Footprint item={cornerItem(ghost.itemId)} color={ghost.ok === false ? '#ef5b5b' : '#3ecf8e'} opacity={0.5} />
                    <group scale={[ghost.mirror ? -1 : 1, 1, 1]}>
                        <GhostModel itemId={ghost.itemId} variant={ghost.variant || 0} glow={glow} />
                    </group>
                </group>
            )}
        </GameCanvas>
    );
};

/* ---------- Shape and world pictures ---------- */

/*
 * A small still picture of a shape in a world's colours (shape-picker and world-picker cards). Drawing 14 live canvases at
 * once would run out of WebGL contexts, so ONE preview canvas at a time draws a picture, the picture is kept as an image
 * and the canvas goes away. Pictures are cached by shape, world and decor.
 */
const previewCache = new Map();
const previewQueue = [];
let previewBusy = false;
const pump = () => {
    if (previewBusy) return;
    const job = previewQueue.shift();
    if (!job) return;
    previewBusy = true;
    job.start(() => { previewBusy = false; pump(); });
};

const PreviewSnap = ({ target, onDone }) => {
    const { gl, scene, camera, invalidate } = useThree();
    useLayoutEffect(() => {
        let raf = 0, n = 0, done = false;
        camera.lookAt(...target);
        camera.updateProjectionMatrix();
        const tick = () => {
            n += 1;
            if (n < 4) { invalidate(); raf = requestAnimationFrame(tick); return; }
            if (done) return;
            done = true;
            try { gl.render(scene, camera); onDone(gl.domElement.toDataURL('image/jpeg', 0.82)); } catch { onDone(''); }
        };
        invalidate();
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return null;
};

/**
 * <div style={{ width: 200, height: 140 }}><ShapePreview shape="loft" world="winter-cabin" decor={...} /></div> Fills its parent.
 */
export const ShapePreview = ({ shape: shapeIn, world: worldIn, decor: decorIn = null }) => {
    const shape = resolveShape(shapeIn);
    const world = resolveWorld(worldIn);
    const decor = useMemo(() => resolveDecor(world, decorIn), [world, decorIn]);
    const key = `${shape.id}|${world.id}|${decor.wall.pattern}${decor.wall.color}|${decor.floor.pattern}${decor.floor.color}|${decor.ground}|${decor.sky}`;
    const [url, setUrl] = useState(() => previewCache.get(key) || null);
    const [active, setActive] = useState(false);
    const { b, target, r, az } = useMemo(() => cameraFor(shape), [shape]);
    const pos = useMemo(() => camPosition(target, r * 1.02, 0.95, az), [target, r, az]);
    const sky = skyOf(decor.sky);
    const LL = skyLook(world, decor.sky).lights;

    const releaseRef = useRef(null);
    useEffect(() => {
        const hit = previewCache.get(key);
        if (hit) { setUrl(hit); return undefined; }
        setUrl(null);
        let dead = false;
        const job = { start: (done) => { releaseRef.current = done; if (dead) { releaseRef.current = null; done(); } else setActive(true); } };
        previewQueue.push(job);
        pump();
        return () => {
            dead = true;
            const i = previewQueue.indexOf(job);
            if (i >= 0) previewQueue.splice(i, 1);
            if (releaseRef.current) { const d = releaseRef.current; releaseRef.current = null; setActive(false); d(); }
        };
    }, [key]);

    const finish = (dataUrl) => {
        if (dataUrl) previewCache.set(key, dataUrl);
        setUrl(dataUrl || null);
        setActive(false);
        const d = releaseRef.current;
        releaseRef.current = null;
        if (d) setTimeout(d, 0); // the canvas is gone before the next picture starts
    };

    return (
        <div style={{ width: '100%', height: '100%', background: sky.horizon }} aria-hidden="true">
            {url ? <img src={url} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : null}
            {!url && active && (
                <Canvas frameloop="demand" dpr={1} camera={{ fov: 34, near: 0.1, far: CAMERA_FAR, position: pos }} gl={{ preserveDrawingBuffer: true }}>
                    <color attach="background" args={[sky.horizon]} />
                    <hemisphereLight args={[LL.hemi[0], LL.hemi[1], LL.amb + (LL.sunI <= 1 ? 1.4 : 0.25)]} />
                    <directionalLight position={[target[0] + (shape.view === 'right' ? 6 : -6), 10 + b.maxY, target[2] + 3]} color={LL.sun} intensity={LL.sunI <= 1 ? 1.8 : LL.sunI * 0.8} />
                    <Room shape={shape} world={world} decor={decor} lite seed="preview" />
                    <PreviewSnap target={target} onDone={finish} />
                </Canvas>
            )}
        </div>
    );
};
