import React, { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { GameCanvas } from '../game/scene/GameCanvas';
import { CameraRig, camPosition } from '../game/scene/CameraRig';
import { PhaseLights } from '../game/scene/Lights';
import { GridGhost } from '../game/scene/GridGhost';
import { Plant, SeedlingGhost } from './Plants';
import { BLOCK, ISLAND_RADIUS, boundsOf } from '../../utils/gardenGrid';

/*
 * The cozy garden scene (GAME-2, D-24). A small grassy island, a tilled plot, faded land for
 * sale with signposts, and plants. Fixed angled camera like the room, frameloop="demand" so an
 * idle garden costs no GPU. Wind sway asks for frames at a low rate, only while `sway` is on
 * (tab visible, not reduced motion). The light follows the real time of day.
 */

const LIGHT = {
    morning: { bg: '#f3e3d2', grass: '#9cc77a', sun: '#ffd2a1', sunI: 2.1, amb: 0.6, hemi: ['#fff1de', '#a68a62'] },
    day: { bg: '#d6e9fb', grass: '#8fc46f', sun: '#fff6e8', sunI: 2.5, amb: 0.7, hemi: ['#f4f7ff', '#a89a70'] },
    evening: { bg: '#2b2a4a', grass: '#6f9a6a', sun: '#ffb27a', sunI: 0.9, amb: 0.55, hemi: ['#b3a9d6', '#5a4a3a'] },
};

const ISLE = (2 * ISLAND_RADIUS + 1) * BLOCK + 4; // tiles across, with a soft margin
const ISLE_C = BLOCK / 2; // island centre x/z (middle of the start block)

/** Low-rate frame requests so the wind can move while the scene is otherwise idle. */
const WindLoop = ({ on }) => {
    const invalidate = useThree(s => s.invalidate);
    useEffect(() => {
        if (!on) return undefined;
        const t = setInterval(() => { if (!document.hidden) invalidate(); }, 90);
        return () => clearInterval(t);
    }, [on, invalidate]);
    return null;
};

const Tree = ({ p, s = 1 }) => (
    <group position={p} scale={s}>
        <mesh position={[0, 0.35, 0]}><cylinderGeometry args={[0.1, 0.14, 0.7, 6]} /><meshStandardMaterial color="#7b5134" roughness={0.9} /></mesh>
        <mesh position={[0, 1.0, 0]} castShadow><coneGeometry args={[0.55, 1.0, 7]} /><meshStandardMaterial color="#4a8a50" roughness={0.9} /></mesh>
        <mesh position={[0, 1.55, 0]} castShadow><coneGeometry args={[0.4, 0.8, 7]} /><meshStandardMaterial color="#58a060" roughness={0.9} /></mesh>
    </group>
);

const Rock = ({ p, s = 1 }) => (
    <mesh position={p} scale={[s, s * 0.6, s]} castShadow>
        <dodecahedronGeometry args={[0.28, 0]} /><meshStandardMaterial color="#a7a49a" roughness={0.95} />
    </mesh>
);

const Island = ({ grass }) => (
    <group>
        <mesh position={[ISLE_C, -0.22, ISLE_C]} receiveShadow>
            <boxGeometry args={[ISLE, 0.44, ISLE]} />
            <meshStandardMaterial color={grass} roughness={0.95} />
        </mesh>
        <mesh position={[ISLE_C, -0.9, ISLE_C]}>
            <boxGeometry args={[ISLE - 1.2, 1.0, ISLE - 1.2]} />
            <meshStandardMaterial color="#8a6a4c" roughness={1} />
        </mesh>
        {/* scenery on the rim, clear of any land that can be bought */}
        {[[-9.6, -9.6, 1.1], [13.2, -9.6, 0.9], [-9.6, 13.2, 1], [13.2, 13.2, 1.2], [13.4, 2.2, 0.8], [-9.8, 2.6, 0.9]].map(([x, z, s], i) => <Tree key={i} p={[x, 0, z]} s={s} />)}
        {[[-9.2, 6.4], [12.6, -4.6], [3.8, 13.0], [6.0, -9.8]].map(([x, z], i) => <Rock key={i} p={[x, 0.06, z]} s={0.9 + (i % 2) * 0.4} />)}
    </group>
);

const Signpost = ({ site, price, selected, accent, onPick }) => {
    // Stand at the edge of the for-sale block that faces the land you already own.
    const cx = site.bx * BLOCK + BLOCK / 2;
    const cz = site.bz * BLOCK + BLOCK / 2;
    const dx = site.from.bx - site.bx;
    const dz = site.from.bz - site.bz;
    const px = cx + dx * (BLOCK / 2 - 0.35);
    const pz = cz + dz * (BLOCK / 2 - 0.35);
    const rot = dx !== 0 ? Math.PI / 2 : 0;
    return (
        <group
            position={[px, 0, pz]} rotation={[0, rot, 0]}
            onClick={(e) => { if (e.delta > 6) return; e.stopPropagation(); onPick(site); }}
            onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer'; }}
            onPointerOut={() => { document.body.style.cursor = ''; }}
        >
            <mesh position={[0, 0.55, 0]} castShadow><boxGeometry args={[0.1, 1.1, 0.1]} /><meshStandardMaterial color="#7b5134" roughness={0.9} /></mesh>
            <mesh position={[0, 0.98, 0.04]} castShadow><boxGeometry args={[0.9, 0.42, 0.06]} /><meshStandardMaterial color={selected ? '#f1d28a' : '#d9b58c'} roughness={0.85} /></mesh>
            <mesh position={[0, 0.98, 0.075]}><circleGeometry args={[0.13, 14]} /><meshStandardMaterial color="#e8b23a" roughness={0.4} metalness={0.3} /></mesh>
            {price != null && <mesh position={[-0.28, 0.98, 0.075]}><boxGeometry args={[0.14, 0.04, 0.005]} /><meshBasicMaterial color="#7b5134" /></mesh>}
            {selected && <mesh position={[0, 0.98, 0.02]}><boxGeometry args={[1.0, 0.52, 0.03]} /><meshBasicMaterial color={accent} /></mesh>}
        </group>
    );
};

/** A for-sale block: a faded lawn square so you can see what the land will be. */
const ForSale = ({ site, selected, accent }) => (
    <group>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[site.bx * BLOCK + BLOCK / 2, 0.015, site.bz * BLOCK + BLOCK / 2]}>
            <planeGeometry args={[BLOCK - 0.2, BLOCK - 0.2]} />
            <meshBasicMaterial color={selected ? accent : '#f4ead2'} transparent opacity={selected ? 0.4 : 0.22} depthWrite={false} />
        </mesh>
        {[[0.1, 0.1], [BLOCK - 0.1, 0.1], [0.1, BLOCK - 0.1], [BLOCK - 0.1, BLOCK - 0.1]].map(([ox, oz], i) => (
            <mesh key={i} position={[site.bx * BLOCK + ox, 0.14, site.bz * BLOCK + oz]}><boxGeometry args={[0.08, 0.28, 0.08]} /><meshStandardMaterial color="#b99a74" roughness={0.9} /></mesh>
        ))}
    </group>
);

const Tile = ({ x, z, wet, hot, onHover, onDown, onClick }) => (
    <mesh
        position={[x + 0.5, 0.06, z + 0.5]} receiveShadow
        onPointerMove={(e) => { e.stopPropagation(); onHover({ x, z }); }}
        onPointerOver={(e) => { e.stopPropagation(); onHover({ x, z }); }}
        onPointerDown={(e) => { e.stopPropagation(); onDown(x, z, e); }}
        onClick={(e) => { if (e.delta > 6) return; e.stopPropagation(); onClick(x, z, e); }}
    >
        <boxGeometry args={[0.94, 0.12, 0.94]} />
        <meshStandardMaterial color={hot ? '#8a6244' : wet ? '#4d3525' : '#6f4e36'} roughness={1} />
    </mesh>
);

export const GardenScene = ({
    captureRef, phase, accent, tiles, blocks, sites, siteSel, sitePrice, plants, tool, hover, ghost, sparkleIds, pulses, sway,
    onHover, onTileDown, onTileClick, onPickSite,
}) => {
    const L = LIGHT[phase] || LIGHT.day;
    const b = useMemo(() => boundsOf(blocks), [blocks]);
    const target = useMemo(() => [(b.minX + b.maxX + 1) / 2, 0.3, (b.minZ + b.maxZ + 1) / 2], [b]);
    const span = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) + 1;
    const camPos = useMemo(() => camPosition(target, 12 + span * 0.9), [target, span]);
    const tileList = useMemo(() => [...tiles].map(k => k.split(',').map(Number)), [tiles]);
    const plantAt = useMemo(() => { const m = new Map(); plants.forEach(p => m.set(`${p.row.x},${p.row.z}`, p)); return m; }, [plants]);

    return (
        <GameCanvas captureRef={captureRef} camera={{ position: camPos }} background={L.bg} onPointerMissed={() => onHover(null)}>
            <CameraRig target={target} enabled={tool !== 'water'} limits={{ minDistance: 8, maxDistance: 36 }} />
            <WindLoop on={sway} />
            <PhaseLights L={L} sunPos={[target[0] - 8, 13, target[2] + 7]} shadowSize={1024} shadowRange={18} />
            <Island grass={L.grass} />

            {tileList.map(([x, z]) => {
                const p = plantAt.get(`${x},${z}`);
                return (
                    <Tile key={`${x},${z}`} x={x} z={z} wet={p && p.v.sinceWater < 5 * 3600000} hot={hover && hover.x === x && hover.z === z}
                        onHover={onHover} onDown={onTileDown} onClick={onTileClick} />
                );
            })}

            {plants.map(({ row, v }) => (
                <group key={row.id} position={[row.x + 0.5, 0, row.z + 0.5]}
                    onPointerMove={(e) => { e.stopPropagation(); onHover({ x: row.x, z: row.z }); }}
                    onPointerOver={(e) => { e.stopPropagation(); onHover({ x: row.x, z: row.z }); }}
                    onPointerDown={(e) => { e.stopPropagation(); onTileDown(row.x, row.z, e); }}
                    onClick={(e) => { if (e.delta > 6) return; e.stopPropagation(); onTileClick(row.x, row.z, e); }}>
                    <Plant species={row.species} stage={v.stage} fraction={v.fraction} thirsty={v.thirsty} sway={sway}
                        x={row.x} z={row.z} pulseAt={pulses[row.id] || 0} sparkle={sparkleIds.has(row.id)} animate />
                </group>
            ))}

            {ghost && (
                <group>
                    <group position={[ghost.x + 0.5, 0.01, ghost.z + 0.5]}><SeedlingGhost species={ghost.species} /></group>
                    <GridGhost x={ghost.x} z={ghost.z} color={ghost.ok ? '#3ecf8e' : '#ef5b5b'} opacity={0.5} y={0.14} />
                </group>
            )}

            {sites.map(s => {
                const sel = siteSel && siteSel.bx === s.bx && siteSel.bz === s.bz;
                return (
                    <group key={`${s.bx},${s.bz}`}>
                        <ForSale site={s} selected={sel} accent={accent} />
                        <Signpost site={s} price={sitePrice} selected={sel} accent={accent} onPick={onPickSite} />
                    </group>
                );
            })}
        </GameCanvas>
    );
};
