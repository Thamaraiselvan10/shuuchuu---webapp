import React, { useMemo } from 'react';
import * as THREE from 'three';
import { GameCanvas } from '../game/scene/GameCanvas';
import { CameraRig, camPosition, isCameraDrag } from '../game/scene/CameraRig';
import { PhaseLights } from '../game/scene/Lights';
import { GridGhost } from '../game/scene/GridGhost';
import { FurnitureModel, PALETTE } from './Furniture';
import { roomItem } from '../../data/roomItems';
import { DIVIDER_X, ROOM_DEPTH, WINDOW_SLOTS, centerOf, roomWidth, sizeOf } from '../../utils/roomGrid';

/*
 * The cozy room scene (GAME-1, D-24). Low-poly, fixed angled camera with a little rotate and
 * zoom, and frameloop="demand": nothing is drawn while nothing changes, so an idle room
 * costs no GPU or battery. The window light follows the time of day.
 */

const H = 3; // wall height
const LIGHT = {
    morning: { sky: '#ffd7a8', sun: '#ffd2a1', sunI: 2.2, amb: 0.55, hemi: ['#fff1de', '#b99a7a'] },
    day: { sky: '#cfe6ff', sun: '#fff6e8', sunI: 2.6, amb: 0.65, hemi: ['#f4f7ff', '#b49a80'] },
    evening: { sky: '#4b4a8a', sun: '#9aa0ff', sunI: 0.6, amb: 0.5, hemi: ['#b3a9d6', '#5a463a'] },
};

/** Procedural wood-plank floor texture (offline, no image files). */
const usePlanks = (width) => useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const g = c.getContext('2d');
    const tones = ['#c08d60', '#b7845a', '#c69669', '#b07c52'];
    for (let i = 0; i < 8; i++) {
        g.fillStyle = tones[i % tones.length];
        g.fillRect(0, i * 64, 512, 64);
        g.fillStyle = 'rgba(80, 50, 30, 0.35)';
        g.fillRect(0, i * 64, 512, 2);
        const off = (i * 173) % 512;
        g.fillRect(off, i * 64, 2, 64);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(width / 2, ROOM_DEPTH / 2);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
}, [width]);

const Wall = ({ p, s, c = '#eadfcd' }) => (
    <mesh position={p} receiveShadow castShadow>
        <boxGeometry args={s} />
        <meshStandardMaterial color={c} roughness={0.95} />
    </mesh>
);

const Shell = ({ width, phase, onPointer }) => {
    const planks = usePlanks(width);
    const L = LIGHT[phase] || LIGHT.day;
    const [w0, w1] = [WINDOW_SLOTS[0], WINDOW_SLOTS[WINDOW_SLOTS.length - 1] + 1];
    const handlers = onPointer ? { onPointerMove: onPointer.move, onClick: onPointer.click } : {};
    return (
        <group>
            {/* Floor */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[width / 2, 0, ROOM_DEPTH / 2]} receiveShadow {...handlers}>
                <planeGeometry args={[width, ROOM_DEPTH]} />
                <meshStandardMaterial map={planks} roughness={0.8} />
            </mesh>
            {/* Back wall (z = 0) */}
            <group {...handlers}>
                <Wall p={[width / 2, H / 2, -0.06]} s={[width + 0.12, H, 0.12]} />
            </group>
            <Wall p={[width / 2, 0.06, 0.02]} s={[width, 0.12, 0.04]} c={PALETTE.woodDark} />
            {/* Left wall (x = 0) with a window opening */}
            <group {...handlers}>
                <Wall p={[-0.06, H / 2, w0 / 2]} s={[0.12, H, w0]} />
                <Wall p={[-0.06, H / 2, (w1 + ROOM_DEPTH) / 2]} s={[0.12, H, ROOM_DEPTH - w1]} />
                <Wall p={[-0.06, 0.5, (w0 + w1) / 2]} s={[0.12, 1, w1 - w0]} />
                <Wall p={[-0.06, 2.6, (w0 + w1) / 2]} s={[0.12, 0.8, w1 - w0]} />
            </group>
            <Wall p={[0.02, 0.06, ROOM_DEPTH / 2]} s={[0.04, 0.12, ROOM_DEPTH]} c={PALETTE.woodDark} />
            {/* Window: glowing sky + frame + sill */}
            <mesh position={[-0.1, 1.6, (w0 + w1) / 2]} rotation={[0, Math.PI / 2, 0]}>
                <planeGeometry args={[w1 - w0, 1.2]} />
                <meshBasicMaterial color={L.sky} />
            </mesh>
            <Wall p={[-0.02, 1.6, (w0 + w1) / 2]} s={[0.05, 1.2, 0.05]} c={PALETTE.white} />
            <Wall p={[-0.02, 1.6, (w0 + w1) / 2]} s={[0.05, 0.05, w1 - w0]} c={PALETTE.white} />
            <Wall p={[0.06, 0.98, (w0 + w1) / 2]} s={[0.2, 0.05, w1 - w0 + 0.1]} c={PALETTE.white} />
            {/* Second room: divider with an opening at z = 2..4 */}
            {width > DIVIDER_X + 1 && (
                <group>
                    {/* Full wall near the back, a low half wall in front, so the camera still sees both rooms. */}
                    <Wall p={[DIVIDER_X + 0.5, H / 2, 1]} s={[0.16, H, 2]} c="#e3d6c1" />
                    <Wall p={[DIVIDER_X + 0.5, 0.45, 5]} s={[0.16, 0.9, 2]} c="#e3d6c1" />
                    <Wall p={[DIVIDER_X + 0.5, 0.92, 5]} s={[0.24, 0.05, 2.04]} c={PALETTE.woodDark} />
                </group>
            )}
            <PhaseLights L={L} sunPos={[-6, 7, (w0 + w1) / 2 + 1]} />
        </group>
    );
};

/** Where an item stands in world space. */
const transformOf = (item, x, z, rot) => {
    if (item.layer === 'wall') {
        return rot === 1
            ? { position: [0.02, 0, z + 0.5], rotation: [0, Math.PI / 2, 0] }
            : { position: [x + 0.5, 0, 0.02], rotation: [0, 0, 0] };
    }
    return { position: centerOf(item, x, z, rot), rotation: [0, -rot * Math.PI / 2, 0] };
};

const Footprint = ({ item, x, z, rot, color, opacity = 0.35 }) => {
    if (item.layer === 'wall') {
        const t = transformOf(item, x, z, rot);
        return (
            <mesh position={[t.position[0], 1.65, t.position[2]]} rotation={t.rotation}>
                <planeGeometry args={[0.95, 0.75]} />
                <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} />
            </mesh>
        );
    }
    const { w, d } = sizeOf(item, rot);
    return <GridGhost x={x} z={z} w={w} d={d} color={color} opacity={opacity} />;
};

export const RoomScene = ({ captureRef, rows, expanded, phase, mode, ghost, selectedId, onFloorMove, onFloorClick, onPick, accent }) => {
    const width = roomWidth(expanded);
    const target = useMemo(() => [width / 2, 0.6, ROOM_DEPTH / 2], [width]);
    const camPos = useMemo(() => camPosition(target, expanded ? 17 : 13.5), [target, expanded]);
    const placing = mode === 'placing';
    const glow = phase === 'evening';

    return (
        <GameCanvas
            captureRef={captureRef}
            camera={{ position: camPos }}
            background={phase === 'evening' ? '#1d1b2e' : phase === 'morning' ? '#f6e6d6' : '#e6eef6'}
            onPointerMissed={() => !placing && onPick(null)}
        >
            <CameraRig persistKey="room" target={target} homePos={camPos} resetKey={!placing} bounds={{ minX: -1, maxX: width + 1, minZ: -1, maxZ: ROOM_DEPTH + 1 }} />
            <Shell width={width} phase={phase} onPointer={placing ? { move: (e) => onFloorMove(e.point), click: (e) => { if (!isCameraDrag(e)) onFloorClick(); } } : null} />
            {rows.filter(r => Number(r.placed) && roomItem(r.item_id) && r.id !== ghost?.rowId).map(r => {
                const item = roomItem(r.item_id);
                const t = transformOf(item, r.x, r.z, r.rot);
                const selected = selectedId === r.id;
                return (
                    <group key={r.id}>
                        <group position={t.position} rotation={t.rotation}
                            onClick={(e) => { if (placing || isCameraDrag(e)) return; e.stopPropagation(); onPick(r.id); }}
                            onPointerOver={(e) => { if (!placing) { e.stopPropagation(); document.body.style.cursor = 'pointer'; } }}
                            onPointerOut={() => { document.body.style.cursor = ''; }}>
                            <FurnitureModel itemId={r.item_id} glow={glow} />
                        </group>
                        {selected && <Footprint item={item} x={r.x} z={r.z} rot={r.rot} color={accent} opacity={0.45} />}
                    </group>
                );
            })}
            {ghost && roomItem(ghost.itemId) && (() => {
                const item = roomItem(ghost.itemId);
                const t = transformOf(item, ghost.x, ghost.z, ghost.rot);
                return (
                    <group>
                        <group position={[t.position[0], t.position[1] + (item.layer === 'wall' ? 0 : 0.04), t.position[2]]} rotation={t.rotation}>
                            <FurnitureModel itemId={ghost.itemId} glow={glow} />
                        </group>
                        <Footprint item={item} x={ghost.x} z={ghost.z} rot={ghost.rot} color={ghost.ok ? '#3ecf8e' : '#ef5b5b'} opacity={0.5} />
                    </group>
                );
            })()}
        </GameCanvas>
    );
};
