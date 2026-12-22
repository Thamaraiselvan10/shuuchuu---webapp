import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { box, cone, cyl, join, part, shade } from './kit';

/*
 * Shuuchuu Garden decor models (GAME-8, G-E). Code-made low-poly, vertex-coloured and merged (one draw call per item), same style as
 * landGeo.js. Four things stand on a cleared tile: a lantern (glows at dusk and at night), a bench, a bird bath (birds visit by day) and
 * the sprinkler. Local origin is the middle of the tile on the ground; the page puts the group at the tile's world position.
 */

const STONE = '#b9b5a8';
const WOOD = '#9a6b43';
const IRON = '#3d3a36';
const BRASS = '#c49a3f';
const noRay = () => null;

export const buildBench = () => {
    const l = [];
    l.push(part(box(0.9, 0.06, 0.34), WOOD, { y: 0.34 }));
    l.push(part(box(0.9, 0.3, 0.05), shade(WOOD, 0.9), { y: 0.56, z: -0.15, rx: -0.12 }));
    for (const sx of [-0.38, 0.38]) {
        l.push(part(box(0.06, 0.34, 0.3), shade(WOOD, 0.72), { x: sx, y: 0.17 }));
        l.push(part(box(0.05, 0.3, 0.05), shade(WOOD, 0.72), { x: sx, y: 0.5, z: -0.15 }));
    }
    return join(l);
};

export const buildLantern = () => {
    const l = [];
    l.push(part(cyl(0.12, 0.15, 0.08, 7), STONE, { y: 0.04 }));
    l.push(part(cyl(0.028, 0.034, 0.7, 6), IRON, { y: 0.43 }));
    l.push(part(box(0.2, 0.03, 0.2), IRON, { y: 0.79 }));
    l.push(part(cone(0.17, 0.14, 4), IRON, { y: 1.04, ry: Math.PI / 4 }));
    for (const [x, z] of [[-0.085, -0.085], [0.085, -0.085], [-0.085, 0.085], [0.085, 0.085]]) l.push(part(box(0.02, 0.2, 0.02), IRON, { x, y: 0.9, z }));
    return join(l);
};
export const buildLanternGlass = () => join([part(box(0.15, 0.19, 0.15), '#ffffff', { y: 0.9 })]);

export const buildBirdbath = () => {
    const l = [];
    l.push(part(cyl(0.2, 0.24, 0.07, 8), STONE, { y: 0.035 }));
    l.push(part(cyl(0.085, 0.12, 0.5, 8), shade(STONE, 0.95), { y: 0.32 }));
    l.push(part(cyl(0.34, 0.18, 0.14, 10), shade(STONE, 1.04), { y: 0.64 }));
    return join(l);
};
export const buildBirdbathWater = () => join([part(cyl(0.285, 0.285, 0.02, 10), '#ffffff', { y: 0.715 })]);

export const buildSprinkler = () => {
    const l = [];
    l.push(part(cyl(0.1, 0.12, 0.05, 8), '#8a8f95', { y: 0.025 }));
    l.push(part(cyl(0.024, 0.028, 0.26, 6), BRASS, { y: 0.17 }));
    l.push(part(cyl(0.065, 0.05, 0.07, 8), BRASS, { y: 0.33 }));
    for (const a of [0, Math.PI * 2 / 3, Math.PI * 4 / 3]) l.push(part(cyl(0.014, 0.014, 0.14, 5), shade(BRASS, 0.85), { x: Math.cos(a) * 0.08, y: 0.36, z: Math.sin(a) * 0.08, rz: Math.PI / 2, ry: -a }));
    return join(l);
};

/** The small blue tint of a bird bath's water: it keeps some light at night. */
const WATER = '#78c0e8';

const BirdBody = ({ color }) => (
    <group>
        <mesh position={[0, 0.05, 0]} scale={[1, 0.8, 1.35]} raycast={noRay}><icosahedronGeometry args={[0.06, 0]} /><meshStandardMaterial color={color} flatShading roughness={1} /></mesh>
        <mesh position={[0, 0.1, 0.07]} raycast={noRay}><icosahedronGeometry args={[0.04, 0]} /><meshStandardMaterial color={shade(color, 1.1)} flatShading roughness={1} /></mesh>
        <mesh position={[0, 0.095, 0.115]} rotation={[Math.PI / 2, 0, 0]} raycast={noRay}><coneGeometry args={[0.014, 0.04, 4]} /><meshStandardMaterial color="#e8a33a" flatShading roughness={1} /></mesh>
        <mesh position={[0, 0.06, -0.1]} rotation={[0.5, 0, 0]} scale={[1, 0.3, 1]} raycast={noRay}><boxGeometry args={[0.05, 0.06, 0.1]} /><meshStandardMaterial color={shade(color, 0.8)} flatShading roughness={1} /></mesh>
    </group>
);

/** Two small birds that come and go on a bird bath by day (a slow loop of visits; a gentle head bob). */
const BathBirds = ({ animate, seed }) => {
    const a = useRef(), b = useRef();
    useFrame((state) => {
        const t = state.clock.elapsedTime + seed;
        const vis = (ph) => Math.sin(t * 0.07 + ph) > -0.15;
        if (a.current) { a.current.visible = vis(0); a.current.position.y = 0.71 + (animate ? Math.max(0, Math.sin(t * 5)) * 0.012 : 0); a.current.rotation.x = animate ? Math.sin(t * 2.2) * 0.25 : 0; }
        if (b.current) { b.current.visible = vis(2.3); b.current.rotation.x = animate ? Math.sin(t * 1.7 + 1) * 0.25 : 0; }
    });
    return (
        <>
            <group ref={a} position={[0.2, 0.71, 0.04]} rotation={[0, -1.2, 0]}><BirdBody color="#7f94b8" /></group>
            <group ref={b} position={[-0.16, 0.71, -0.1]} rotation={[0, 2.2, 0]}><BirdBody color="#c27a52" /></group>
        </>
    );
};

const GEO = { bench: buildBench, lantern: buildLantern, birdbath: buildBirdbath, sprinkler: buildSprinkler };

/**
 * One placed item. lit: how much the lantern glows (0 by day, 0.5 at dusk, 1 at night). ry: a gentle fixed turn per tile.
 * hover/click: the same tile handlers the plants use (the page decides what a click means).
 */
export const DecorItem = ({ itemId, pos, ry = 0, lit = 0, day = false, animate = false, seed = 0, tile, onHoverTile, onClickTile, onPressTile, isCameraDrag, withLight = false }) => {
    const body = useMemo(() => GEO[itemId]?.(), [itemId]);
    const glass = useMemo(() => (itemId === 'lantern' ? buildLanternGlass() : itemId === 'birdbath' ? buildBirdbathWater() : null), [itemId]);
    useEffect(() => () => { body?.dispose(); glass?.dispose(); }, [body, glass]);
    if (!body) return null;
    const lantern = itemId === 'lantern';
    return (
        <group
            position={pos} rotation={[0, ry, 0]}
            onPointerMove={(e) => { e.stopPropagation(); onHoverTile?.(tile); }}
            onPointerOut={() => onHoverTile?.(null)}
            onPointerDown={(e) => { if (e.button !== 0) return; e.stopPropagation(); onPressTile?.(tile, e); }}
            onClick={(e) => { if (isCameraDrag?.(e)) return; e.stopPropagation(); onClickTile?.(tile, e); }}
        >
            <mesh geometry={body} castShadow receiveShadow><meshStandardMaterial vertexColors flatShading roughness={1} /></mesh>
            {lantern && glass && (
                <mesh geometry={glass} raycast={noRay}>
                    <meshStandardMaterial color="#ffe7a6" emissive="#ffc766" emissiveIntensity={0.15 + lit * 2.4} roughness={0.4} transparent opacity={0.95} />
                </mesh>
            )}
            {lantern && lit > 0.05 && (
                <>
                    <mesh position={[0, 0.9, 0]} raycast={noRay}>
                        <sphereGeometry args={[0.42, 10, 8]} />
                        <meshBasicMaterial color="#ffd27a" transparent opacity={0.1 + lit * 0.12} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
                    </mesh>
                    <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={noRay}>
                        <circleGeometry args={[1.05, 20]} />
                        <meshBasicMaterial color="#ffcf80" transparent opacity={0.05 + lit * 0.12} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
                    </mesh>
                    {withLight && <pointLight position={[0, 0.9, 0]} color="#ffc873" intensity={0.5 + lit * 1.1} distance={3.4} decay={2} />}
                </>
            )}
            {itemId === 'birdbath' && glass && (
                <mesh geometry={glass} raycast={noRay}><meshStandardMaterial color={WATER} emissive="#2f78b0" emissiveIntensity={0.5} roughness={0.3} transparent opacity={0.92} /></mesh>
            )}
            {itemId === 'birdbath' && day && <BathBirds animate={animate} seed={seed} />}
        </group>
    );
};
