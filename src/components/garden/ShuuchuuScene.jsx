import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { GameCanvas } from '../game/scene/GameCanvas';
import { PhaseLights } from '../game/scene/Lights';
import { isCameraDrag } from '../game/scene/CameraRig';
import { Outside } from '../corners/Outside';
import { GOLDEN_HOUR, skyOf } from '../../data/cornerDecor';
import { SPECIES_BY_ID } from '../../data/gardenSpecies';
import { FIELD_PITCH, FIELD_SIZE, fieldCentre, footprintWorld, occupiedTiles, tileId, tileWorld } from '../../utils/gardenFields';
import {
    FOV, NEUTRAL_LOOK, clampLook, easeInOut, glideMs, glideT, mixPose, poseFor,
} from '../../utils/gardenCamera';
import { butterflyPlants, driftAt, fireflyCount, isDaySky, leafTrees } from '../../utils/gardenRelax';
import { DecorItem } from './models/Decor';
import { Butterflies, FallingLeaves, Fireflies } from './models/Life';
import { GardenPlant } from './models/PlantModels';
import { DissolvingPlant, PlantGhost, Splash } from './models/Effects';
import { TankAndShrine } from './models/Tank';
import {
    SLAB, SOIL_COLOR, STREAM_X, TANK_POS, TOP_Y, WELL_POS, buildBridge, buildDecor, buildHedges, buildScenery, buildSign, buildStream, buildStump, buildWell, flagstones, streamCentre, stumpSpot,
} from './models/landGeo';
import { mulberry32, hashStr } from '../../utils/cornerOutside';

/*
 * Shuuchuu Garden scene (GAME-8, G-B). Brief: docs/phase-one/briefs/shuuchuu-garden.md section 2.
 * A 3 x 3 map of 5 x 5 tile fields in a garden bed (hedges, stone paths, a stream, a well, a few trees) inside the natural
 * outside of Shuuchuu Corners (rolling land, mixed trees, hills, fog, a sky that follows the time of day). Renders on demand:
 * nothing is drawn while nothing changes, and the canvas is not mounted while a focus session runs (GameShell).
 *
 * Props the page (and G-C tools) use:
 *   fields, tilesByField { [fieldId]: tile rows }, plants [{ row, v }] (live plants with view()), lockedIds Set<fieldId> (wild fields the level has not unlocked: they get a sign)
 *   mode 'field' | 'map', field { fx, fz }   the camera glides when these change (jumps with reduced motion)
 *   hover, selected                          a tile object { id, fieldId, fx, fz, x, z, w?, d?, plantId? } or null, drawn as a soft mark
 *   onHoverTile(tile | null), onClickTile(tile, event)   pointer events per tile (and per plant, which answers with its anchor tile)
 *   pulses { [plantId]: Date.now() }         starts the squash + water drops on that plant (G-C: call after watering or a tool)
 *   sparkles { [plantId]: Date.now() }       short burst of sparks on that plant (sunshine, growing full)
 * G-C (tools):
 *   onPressTile(tile, event)                 left button down on a tile or plant (a sweep starts here; the page ends it on pointer up)
 *   sweep                                    true while a tool other than Hands is active: a left drag then sweeps instead of turning the camera
 *   hoverColor, marks [{ tile, color }]      the hover mark colour and extra marks (the tiles of a sweep)
 *   ghost { species, tile, ok }              the Seeds tool's translucent plant at the hovered tile (tile has w, d)
 *   dissolving [{ id, species, fieldId, x, z, startedAt }]   plants that just returned: they fade and their drops drift to TANK_POS
 *   splash { at, x, z }                      a pour at the well or stream     onRefill('well' | 'stream', point)  the can is refilled by a click there
 *   badgeEls ref to a Map<fieldId, element>  the page's map badges; the scene moves them over the fields as the camera moves
 *   apiRef                                   { zoom(factor), resetLook() }
 * G-D (essence):
 *   tankFill 0..1, sloshAt, pourAt, canPour, liquidOn, onTank()   the glass tank and the Garden Shrine beside the home field (models/Tank.jsx)
 *   wobbles { [tileId]: Date.now() }, hits { [tileId]: n }       a stump wobbles when a clear lands and shrinks as it is worn down
 *   The evening (sky 'sunset') uses the garden's own golden hour, not the Corners sunset.
 * G-E (relax and decor):
 *   items [{ id, item_id, field_id, x, z }]   placed decor (lantern, bench, bird bath, sprinkler); they answer hover, press and click like plants (tile.itemId, tile.itemRowId)
 *   life        true while ambient motion may run (visible tab, no focus session, no reduced motion): fireflies at dusk and night, butterflies over
 *               full flowers by day, leaves from full trees. They share one ~20 fps loop (AmbientLoop); with life false nothing ambient draws.
 *   drift { box } | null   Sit and watch: the camera slowly drifts over the open fields (rules in utils/gardenRelax.js driftAt, about 25 fps)
 */

const OUTSIDE_SHAPE = { id: 'shuuchuu-garden', view: 'left', slabs: [{ id: 'bed', x: -SLAB, z: -SLAB, w: 2 * SLAB, d: 2 * SLAB, y: 0 }], walls: [] };

const footprintOf = (p) => SPECIES_BY_ID[p.species]?.footprint || { w: 1, d: 1 };

/** Low-rate frame requests so the wind, the creatures and the glow can move while the scene is otherwise idle. ms 0 = off (an idle garden draws nothing). */
const AmbientLoop = ({ ms }) => {
    const invalidate = useThree(s => s.invalidate);
    useEffect(() => {
        if (!ms) return undefined;
        const t = setInterval(() => { if (!document.hidden) invalidate(); }, ms);
        return () => clearInterval(t);
    }, [ms, invalidate]);
    return null;
};

/* ---------- Camera: straight-on field view, map view, glide ---------- */

const GardenCamera = ({ mode, fx, fz, reduced, apiRef, sweep, drift }) => {
    const { camera, gl, size, invalidate } = useThree();
    const aspect = size.width / Math.max(1, size.height);
    const look = useRef({ ...NEUTRAL_LOOK });
    const pose = useRef(null);
    const raf = useRef(0);
    const live = useRef({ mode, fx, fz, aspect });
    live.current = { mode, fx, fz, aspect };
    const sweepRef = useRef(sweep);
    sweepRef.current = sweep;
    const drifting = Boolean(drift);
    const driftRef = useRef(drift);
    driftRef.current = drift;

    const apply = useCallback((p) => {
        pose.current = p;
        camera.position.set(...p.position);
        camera.lookAt(...p.target);
        camera.updateMatrixWorld();
        invalidate();
    }, [camera, invalidate]);
    const goal = useCallback((lk) => poseFor({ ...live.current, fov: FOV, look: lk || look.current }), []);

    // Glide to the selected view (the look goes back to straight on first).
    useEffect(() => {
        if (drifting) return undefined; // Sit and watch drives the camera (below); when it ends this glides back to the field
        look.current = { ...NEUTRAL_LOOK };
        const to = goal();
        cancelAnimationFrame(raf.current);
        const ms = glideMs(reduced);
        if (!pose.current || ms === 0) { apply(to); return undefined; }
        const from = pose.current;
        const t0 = performance.now();
        const step = (now) => {
            const el = now - t0;
            apply(mixPose(from, to, glideT(el, ms)));
            if (el < ms) raf.current = requestAnimationFrame(step);
        };
        raf.current = requestAnimationFrame(step);
        return () => cancelAnimationFrame(raf.current);
    }, [mode, fx, fz, reduced, apply, goal, drifting]);

    // Sit and watch: a slow drift over the open fields, eased in over 3 s, redrawn about 25 times a second (the scene is otherwise still).
    useEffect(() => {
        if (!drifting) return undefined;
        cancelAnimationFrame(raf.current);
        const from = pose.current;
        const t0 = performance.now();
        const step = () => {
            const t = (performance.now() - t0) / 1000;
            const d = driftAt(t, driftRef.current?.box);
            const to = poseFor({ mode: 'field', fx: d.fx, fz: d.fz, fov: FOV, aspect: live.current.aspect, look: d.look });
            const k = reduced ? 1 : easeInOut(Math.min(1, t / 3));
            apply(k < 1 && from ? mixPose(from, to, k) : to);
        };
        step();
        const timer = setInterval(step, 40);
        return () => clearInterval(timer);
    }, [drifting, reduced, apply]);

    // A resize changes what fits: re-frame at once.
    useEffect(() => { if (pose.current) apply(goal()); }, [aspect, apply, goal]);

    // A small allowance to look around: drag turns a little, the wheel zooms a little.
    useEffect(() => {
        const el = gl.domElement;
        let drag = null;
        const setLook = (lk) => { cancelAnimationFrame(raf.current); look.current = clampLook(lk); apply(goal()); };
        const down = (e) => { if (e.button !== 0 && e.button !== 2) return; if (e.button === 0 && sweepRef.current) return; drag = { x: e.clientX, y: e.clientY, az: look.current.az, polar: look.current.polar }; };
        const move = (e) => {
            if (!drag) return;
            const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
            if (Math.hypot(dx, dy) < 4) return;
            setLook({ ...look.current, az: drag.az - dx * 0.004, polar: drag.polar - dy * 0.003 });
        };
        const up = () => { drag = null; };
        const wheel = (e) => { e.preventDefault(); setLook({ ...look.current, zoom: look.current.zoom * Math.exp(e.deltaY * 0.0012) }); };
        const noMenu = (e) => e.preventDefault();
        el.addEventListener('pointerdown', down);
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        el.addEventListener('wheel', wheel, { passive: false });
        el.addEventListener('contextmenu', noMenu);
        if (apiRef) {
            apiRef.current = {
                zoom: (f) => setLook({ ...look.current, zoom: look.current.zoom * f }),
                resetLook: () => setLook({ ...NEUTRAL_LOOK }),
                /** Client pixel of a tile centre (and height above the soil), for tests and anything that points at a tile. */
                project: (fx, fz, x, z, y = TOP_Y) => {
                    const w = tileWorld(fx, fz, x, z);
                    const v = new THREE.Vector3(w.x, y, w.z).project(camera);
                    const r = gl.domElement.getBoundingClientRect();
                    return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height };
                },
            };
        }
        return () => {
            el.removeEventListener('pointerdown', down);
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
            el.removeEventListener('wheel', wheel);
            el.removeEventListener('contextmenu', noMenu);
            if (apiRef) apiRef.current = null;
        };
    }, [gl, apply, goal, apiRef]);
    return null;
};

/** Moves the page's map badges over the fields. It runs on every rendered frame, so it follows the glide and then stops. */
const BadgeProjector = ({ fields, elsRef, on, tick }) => {
    const v = useMemo(() => new THREE.Vector3(), []);
    const invalidate = useThree(s => s.invalidate);
    useFrame(({ camera, size }) => {
        const els = elsRef?.current;
        if (!els || !on) return;
        for (const f of fields) {
            const el = els.get(f.id);
            if (!el) continue;
            const c = fieldCentre(f.fx, f.fz);
            v.set(c.x, 0.4, c.z).project(camera);
            el.style.transform = `translate(${((v.x * 0.5 + 0.5) * size.width).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * size.height).toFixed(1)}px) translate(-50%, -50%)`;
        }
    });
    useEffect(() => { invalidate(); }, [on, tick, invalidate]);
    return null;
};

/* ---------- The land ---------- */

const baseGeo = new THREE.BoxGeometry(0.96, 0.16, 0.96);

const Geo = ({ geo, children, ...rest }) => {
    useEffect(() => () => geo?.dispose(), [geo]);
    if (!geo) return null;
    return <mesh geometry={geo} {...rest}>{children}</mesh>;
};
const noRay = () => null;
const pointerHand = (on) => { const c = document.querySelector('.gd-stage canvas'); if (c) c.style.cursor = on ? 'pointer' : ''; };
const VertexMat = () => <meshStandardMaterial vertexColors flatShading roughness={1} />;

const FieldLand = ({ field, tiles, plants, locked, onHoverTile, onClickTile, onPressTile, wobbles, hits, reduced }) => {
    const c = fieldCentre(field.fx, field.fz);
    const ref = useRef();
    const invalidate = useThree(s => s.invalidate);
    const list = useMemo(() => {
        const a = new Array(FIELD_SIZE * FIELD_SIZE).fill(null);
        for (const t of tiles) a[t.z * FIELD_SIZE + t.x] = t;
        return a;
    }, [tiles]);
    const soilKey = list.map(t => (t ? t.soil[0] : '-')).join('');
    const occupied = useMemo(() => occupiedTiles(plants.filter(p => p.field_id === field.id), footprintOf), [plants, field.id]);
    const occKey = [...occupied].sort().join('|');
    const wild = field.state !== 'open';

    useLayoutEffect(() => {
        const m = new THREE.Matrix4();
        for (let z = 0; z < FIELD_SIZE; z++) for (let x = 0; x < FIELD_SIZE; x++) ref.current.setMatrixAt(z * FIELD_SIZE + x, m.makeTranslation(x - 2, 0, z - 2));
        ref.current.instanceMatrix.needsUpdate = true;
        ref.current.computeBoundingSphere();
    }, []);
    useLayoutEffect(() => {
        const col = new THREE.Color();
        list.forEach((t, i) => {
            const rnd = mulberry32(hashStr(`tilecolor:${field.id}:${i}`))();
            col.set(SOIL_COLOR[t?.soil] || SOIL_COLOR.wild).multiplyScalar(0.94 + rnd * 0.1);
            ref.current.setColorAt(i, col);
        });
        ref.current.instanceColor.needsUpdate = true;
        invalidate();
    }, [soilKey, list, field.id, invalidate]);

    const decor = useMemo(() => buildDecor(field.id, tiles, occupied), [field.id, soilKey, occKey]); // eslint-disable-line react-hooks/exhaustive-deps
    const hedges = useMemo(() => buildHedges(field.id, wild), [field.id, wild]);
    const sign = useMemo(() => (locked ? buildSign() : null), [locked]);

    const tileAt = (i) => {
        const x = i % FIELD_SIZE, z = Math.floor(i / FIELD_SIZE);
        return { id: tileId(field.id, x, z), fieldId: field.id, fx: field.fx, fz: field.fz, x, z, soil: list[i]?.soil, wild_kind: list[i]?.wild_kind };
    };

    return (
        <group position={[c.x, 0, c.z]}>
            <instancedMesh
                ref={ref} args={[baseGeo, undefined, FIELD_SIZE * FIELD_SIZE]} receiveShadow
                onPointerMove={(e) => { e.stopPropagation(); if (e.instanceId != null) onHoverTile(tileAt(e.instanceId)); }}
                onPointerOut={() => onHoverTile(null)}
                onPointerDown={(e) => { if (e.button !== 0 || e.instanceId == null) return; e.stopPropagation(); onPressTile?.(tileAt(e.instanceId), e); }}
                onClick={(e) => { if (isCameraDrag(e) || e.instanceId == null) return; e.stopPropagation(); onClickTile(tileAt(e.instanceId), e); }}
            >
                <meshStandardMaterial flatShading roughness={1} />
            </instancedMesh>
            <Geo geo={decor} position={[0, 0, 0]} raycast={noRay} receiveShadow castShadow><VertexMat /></Geo>
            <Geo geo={hedges} raycast={noRay} castShadow receiveShadow><VertexMat /></Geo>
            {tiles.filter(t => t.soil === 'wild' && t.wild_kind === 'stump').map(t => (
                <Stump key={t.id} fieldId={field.id} tile={t} wobbleAt={wobbles?.[t.id] || 0} hits={hits?.[t.id] || 0} reduced={reduced} />
            ))}
            {sign && <Geo geo={sign} position={[-1.55, 0, 2.95]} scale={1.15} raycast={noRay} castShadow><VertexMat /></Geo>}
        </group>
    );
};

/** One wild stump. Wobbles for 0.5 s after a clear lands and gets a little smaller with every hit. */
const Stump = ({ fieldId, tile, wobbleAt, hits, reduced }) => {
    const geo = useMemo(() => buildStump(`${fieldId}:${tile.x}:${tile.z}`), [fieldId, tile.x, tile.z]);
    const spot = useMemo(() => stumpSpot(fieldId, tile.x, tile.z), [fieldId, tile.x, tile.z]);
    const ref = useRef();
    const invalidate = useThree(s => s.invalidate);
    const size = 1 - 0.14 * Math.min(2, hits || 0);
    useEffect(() => () => geo?.dispose(), [geo]);
    useLayoutEffect(() => { if (ref.current) { ref.current.scale.setScalar(size); ref.current.rotation.z = 0; } invalidate(); }, [size, invalidate]);
    useFrame((state) => {
        if (!ref.current || !wobbleAt || reduced) return;
        const k = (Date.now() - wobbleAt) / 520;
        if (k < 0 || k >= 1) { ref.current.rotation.z = 0; ref.current.rotation.x = 0; return; }
        const a = Math.sin(k * 26) * 0.2 * (1 - k) * (1 - k);
        ref.current.rotation.z = a;
        ref.current.rotation.x = a * 0.6;
        state.invalidate();
    });
    return <group ref={ref} position={[spot.x, 0, spot.z]} rotation={[0, spot.ry, 0]}><Geo geo={geo} raycast={noRay} castShadow receiveShadow><VertexMat /></Geo></group>;
};

/** A soft square mark on a tile (or a 2 x 2 for a tree). */
const TileMark = ({ tile, color, opacity }) => {
    const w = tile?.w || 1, d = tile?.d || 1;
    const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.PlaneGeometry(w * 0.96, d * 0.96)), [w, d]);
    if (!tile) return null;
    const p = footprintWorld(tile.fx, tile.fz, tile.x, tile.z, { w, d });
    return (
        <group position={[p.x, TOP_Y + 0.02, p.z]} rotation={[-Math.PI / 2, 0, 0]}>
            <mesh><planeGeometry args={[w * 0.96, d * 0.96]} /><meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} /></mesh>
            <lineSegments geometry={edges}><lineBasicMaterial color={color} transparent opacity={Math.min(1, opacity * 3)} /></lineSegments>
        </group>
    );
};

/* ---------- The bed between the fields ---------- */

const Bed = ({ grass }) => (
    <group>
        <mesh position={[0, -0.35, 0]} receiveShadow>
            <boxGeometry args={[2 * SLAB, 0.7, 2 * SLAB]} />
            <meshStandardMaterial color={grass} flatShading roughness={1} />
        </mesh>
        <mesh position={[0, -0.7, 0]}>
            <boxGeometry args={[2 * SLAB - 0.2, 0.7, 2 * SLAB - 0.2]} />
            <meshStandardMaterial color="#7a5a40" flatShading roughness={1} />
        </mesh>
    </group>
);

const Flagstones = () => {
    const ref = useRef();
    const stones = useMemo(() => flagstones(), []);
    useLayoutEffect(() => {
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
        stones.forEach((st, i) => {
            m.compose(p.set(st.x, 0.03, st.z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), st.ry), s.set(st.w, 0.06, st.d));
            ref.current.setMatrixAt(i, m);
            ref.current.setColorAt(i, col.set('#c4bfb2').multiplyScalar(0.88 + st.k * 0.2));
        });
        ref.current.instanceMatrix.needsUpdate = true;
        ref.current.instanceColor.needsUpdate = true;
    }, [stones]);
    return (
        <instancedMesh ref={ref} args={[undefined, undefined, stones.length]} receiveShadow frustumCulled={false} raycast={noRay}>
            <boxGeometry args={[1, 1, 1]} /><meshStandardMaterial flatShading roughness={1} />
        </instancedMesh>
    );
};

const Plaza = () => (
    <group position={[WELL_POS.x, 0, WELL_POS.z]}>
        <mesh position={[0, 0.03, 0]} receiveShadow><cylinderGeometry args={[1.0, 1.05, 0.06, 14]} /><meshStandardMaterial color="#cfc8b6" flatShading roughness={1} /></mesh>
        <mesh position={[0, 0.062, 0]}><cylinderGeometry args={[0.72, 0.72, 0.02, 14]} /><meshStandardMaterial color="#b9b2a0" flatShading roughness={1} /></mesh>
    </group>
);

const WATER = '#6fb8e0';
/** Static water: a soft blue that stays blue at dusk and at night (a little self light, no reflections to compute). */
const WaterMat = () => <meshStandardMaterial color={WATER} emissive="#2f78b0" emissiveIntensity={0.55} roughness={0.35} transparent opacity={0.92} />;
const Stream = ({ onRefill }) => {
    const water = useMemo(() => buildStream(0.9, 0.035), []);
    const bed = useMemo(() => buildStream(1.15, 0.015), []);
    const bridge = useMemo(() => buildBridge(), []);
    const E = SLAB - 1.3;
    useEffect(() => () => { water.dispose(); bed.dispose(); bridge?.dispose(); }, [water, bed, bridge]);
    return (
        <group>
            <mesh geometry={bed} raycast={noRay}><meshStandardMaterial color="#8c7a5a" flatShading roughness={1} /></mesh>
            <mesh geometry={water} onClick={(e) => { if (isCameraDrag(e)) return; e.stopPropagation(); onRefill?.('stream', e.point); }} onPointerOver={() => pointerHand(true)} onPointerOut={() => pointerHand(false)}><WaterMat /></mesh>
            {[-E, E].map(z => (
                <group key={z} position={[streamCentre(z), 0, z]}>
                    <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={noRay}><circleGeometry args={[1.15, 18]} /><meshStandardMaterial color="#8c7a5a" flatShading roughness={1} /></mesh>
                    <mesh position={[0, 0.037, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={noRay}><circleGeometry args={[0.95, 18]} /><WaterMat /></mesh>
                </group>
            ))}
            {[-FIELD_PITCH / 2, FIELD_PITCH / 2].map(z => <Geo key={z} geo={bridge} position={[STREAM_X, 0, z]} raycast={noRay} castShadow receiveShadow><VertexMat /></Geo>)}
        </group>
    );
};

const Furniture = ({ onRefill }) => {
    const well = useMemo(() => buildWell(), []);
    const scenery = useMemo(() => buildScenery(), []);
    return (
        <group>
            <Geo geo={well} position={[WELL_POS.x, 0.04, WELL_POS.z]} raycast={noRay} castShadow receiveShadow><VertexMat /></Geo>
            <mesh
                position={[WELL_POS.x, 0.6, WELL_POS.z]} visible={false}
                onClick={(e) => { if (isCameraDrag(e)) return; e.stopPropagation(); onRefill?.('well', { x: WELL_POS.x, z: WELL_POS.z + 0.9 }); }}
                onPointerOver={() => pointerHand(true)} onPointerOut={() => pointerHand(false)}
            ><cylinderGeometry args={[1.05, 1.05, 1.2, 12]} /><meshBasicMaterial /></mesh>
            <Geo geo={scenery} raycast={noRay} castShadow receiveShadow><VertexMat /></Geo>
        </group>
    );
};

/* ---------- The scene ---------- */

export const ShuuchuuScene = ({
    captureRef, skyId = 'day', accent = '#4988c4', fields, tilesByField, plants, mode, field, hover, selected,
    onHoverTile, onClickTile, onPressTile, pulses = {}, sparkles = {}, sway, reduced, badgeEls, badgeOn, badgeTick, apiRef, lockedIds,
    sweep = false, hoverColor, marks = [], ghost = null, dissolving = [], splash = null, onRefill,
    tankFill = 0, sloshAt = 0, pourAt = 0, canPour = false, liquidOn = false, onTank, wobbles, hits,
    items = [], life = false, drift = null,
}) => {
    const sky = skyId === 'sunset' ? GOLDEN_HOUR : skyOf(skyId);
    const L = sky.light;
    const grass = '#8dbb68';
    const plantRows = useMemo(() => plants.map(p => p.row), [plants]);
    const openFields = useMemo(() => fields.filter(f => f.state === 'open'), [fields]);
    const lit = skyId === 'night' ? 1 : skyId === 'sunset' ? 0.55 : 0;
    const flies = life ? fireflyCount(skyId) : 0;
    const flyers = useMemo(() => (life ? butterflyPlants(plants, skyId) : []).map(r => {
        const f = fields.find(x => x.id === r.field_id);
        const w = f ? tileWorld(f.fx, f.fz, r.x, r.z) : null;
        return w ? { id: r.id, x: w.x, z: w.z, top: TOP_Y + 0.7 } : null;
    }).filter(Boolean), [life, plants, skyId, fields]);
    const leafy = useMemo(() => (life ? leafTrees(plants) : []).map(r => {
        const f = fields.find(x => x.id === r.field_id);
        const w = f ? footprintWorld(f.fx, f.fz, r.x, r.z, { w: 2, d: 2 }) : null;
        return w ? { id: r.id, species: r.species, x: w.x, z: w.z } : null;
    }).filter(Boolean), [life, plants, fields]);
    const creatures = flies > 0 || flyers.length > 0 || leafy.length > 0;
    const loopMs = life && creatures ? 50 : sway ? 110 : 0;
    let lamps = 0;

    return (
        <GameCanvas captureRef={captureRef} camera={{ position: [0, 24, 14], fov: FOV, far: 800 }} background={sky.fog} camPill={false} onPointerMissed={() => onHoverTile(null)}>
            <GardenCamera mode={mode} fx={field.fx} fz={field.fz} reduced={reduced} apiRef={apiRef} sweep={sweep} drift={drift} />
            <AmbientLoop ms={loopMs} />
            <PhaseLights L={{ ...L, amb: L.amb }} sunPos={[-8, 15, 9]} shadowSize={2048} shadowRange={16} />
            <Outside shape={OUTSIDE_SHAPE} ground="meadow" sky={skyId} skyDef={sky} seed="shuuchuu-garden" />
            <TankAndShrine fill={tankFill} sloshAt={sloshAt} pourAt={pourAt} animate={liquidOn} reduced={reduced} canPour={canPour} onClick={onTank} />
            <Bed grass={grass} />
            <Flagstones />
            <Plaza />
            <Stream onRefill={onRefill} />
            <Furniture onRefill={onRefill} />

            {fields.map(f => (
                <FieldLand
                    key={f.id} field={f} tiles={tilesByField[f.id] || []} plants={plantRows}
                    locked={lockedIds ? lockedIds.has(f.id) : false} onHoverTile={onHoverTile} onClickTile={onClickTile} onPressTile={onPressTile}
                    wobbles={wobbles} hits={hits} reduced={reduced}
                />
            ))}

            {plants.map(({ row, v }) => {
                const sp = SPECIES_BY_ID[row.species];
                const fp = sp?.footprint || { w: 1, d: 1 };
                const f = fields.find(x => x.id === row.field_id);
                if (!f) return null;
                const pos = fp.w > 1 ? footprintWorld(f.fx, f.fz, row.x, row.z, fp) : tileWorld(f.fx, f.fz, row.x, row.z);
                const tile = { id: tileId(f.id, row.x, row.z), fieldId: f.id, fx: f.fx, fz: f.fz, x: row.x, z: row.z, w: fp.w, d: fp.d, plantId: row.id };
                return (
                    <group
                        key={row.id} position={[pos.x, TOP_Y, pos.z]}
                        onPointerMove={(e) => { e.stopPropagation(); onHoverTile(tile); }}
                        onPointerOut={() => onHoverTile(null)}
                        onPointerDown={(e) => { if (e.button !== 0) return; e.stopPropagation(); onPressTile?.(tile, e); }}
                        onClick={(e) => { if (isCameraDrag(e)) return; e.stopPropagation(); onClickTile(tile, e); }}
                    >
                        <GardenPlant
                            species={row.species} stage={v.stage} fraction={v.fraction} thirsty={v.thirsty} sway={sway}
                            x={row.x} z={row.z} pulseAt={pulses[row.id] || 0} sparkleAt={sparkles[row.id] || 0} animate
                        />
                    </group>
                );
            })}

            {items.map(it => {
                const f = fields.find(x => x.id === it.field_id);
                if (!f) return null;
                const p = tileWorld(f.fx, f.fz, it.x, it.z);
                const tile = { id: tileId(f.id, it.x, it.z), fieldId: f.id, fx: f.fx, fz: f.fz, x: it.x, z: it.z, itemId: it.item_id, itemRowId: it.id };
                const lamp = it.item_id === 'lantern' && lit > 0 && lamps++ < 3;
                return (
                    <DecorItem
                        key={it.id} itemId={it.item_id} pos={[p.x, TOP_Y, p.z]} ry={it.item_id === 'bench' ? (hashStr(it.id) % 4) * (Math.PI / 2) : 0}
                        lit={it.item_id === 'lantern' ? lit : 0} withLight={Boolean(lamp)} day={isDaySky(skyId)} animate={life} seed={hashStr(it.id) % 97}
                        tile={tile} onHoverTile={onHoverTile} onClickTile={onClickTile} onPressTile={onPressTile} isCameraDrag={isCameraDrag}
                    />
                );
            })}

            {flies > 0 && <Fireflies count={flies} openFields={openFields} animate={life} />}
            {flyers.length > 0 && <Butterflies items={flyers} animate={life} />}
            {leafy.length > 0 && <FallingLeaves trees={leafy} animate={life} />}

            {dissolving.map(d => {
                const f = fields.find(x => x.id === d.fieldId);
                const fp = SPECIES_BY_ID[d.species]?.footprint || { w: 1, d: 1 };
                if (!f) return null;
                const p = fp.w > 1 ? footprintWorld(f.fx, f.fz, d.x, d.z, fp) : tileWorld(f.fx, f.fz, d.x, d.z);
                return <DissolvingPlant key={d.id} species={d.species} pos={[p.x, TOP_Y, p.z]} target={[TANK_POS.x, TANK_POS.y, TANK_POS.z]} startedAt={d.startedAt} reduced={reduced} />;
            })}
            {ghost && (() => {
                const fp = SPECIES_BY_ID[ghost.species]?.footprint || { w: 1, d: 1 };
                const f = fields.find(x => x.id === ghost.tile.fieldId);
                if (!f) return null;
                const p = footprintWorld(f.fx, f.fz, ghost.tile.x, ghost.tile.z, fp);
                return <group position={[p.x, TOP_Y, p.z]}><PlantGhost key={`${ghost.species}:${ghost.ok}`} species={ghost.species} ok={ghost.ok} /></group>;
            })()}
            {splash && !reduced && <Splash key={splash.at} at={splash.at} x={splash.x} z={splash.z} />}

            {marks.map(m => <TileMark key={m.tile.id} tile={m.tile} color={m.color} opacity={0.34} />)}
            {selected && <TileMark tile={selected} color="#ffffff" opacity={0.2} />}
            {hover && <TileMark tile={hover} color={hoverColor || accent} opacity={0.3} />}
            <BadgeProjector fields={fields} elsRef={badgeEls} on={badgeOn} tick={badgeTick} />
        </GameCanvas>
    );
};
