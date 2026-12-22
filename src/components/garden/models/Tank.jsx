import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { isCameraDrag } from '../../game/scene/CameraRig';
import { LIQUID_FRAME_MS, easeFill, pourFill, pourPhase, sloshAmp } from '../../../utils/gardenTank';
import { SHRINE_POS, TANK_BASE, TANK_H, buildShrine, buildTankBody } from './landGeo';

/*
 * The Shuuchuu essence tank and the Garden Shrine (GAME-8, G-D). Code-made, no assets.
 *   - A glass vessel on a wooden plinth with brass bands and a cap, and a pipe running to the shrine.
 *   - The liquid is one custom shader: a glowing cyan-teal body with a slow inner swirl, a shiny moving highlight, little bubbles
 *     rising, a bright rim and a brighter surface; a soft halo sprite and a faint point light make it glow. Height = fill.
 *   - It sloshes when essence arrives (sloshAt) and empties into the shrine when you pour (pourAt).
 * Render on demand: while `animate` is true a 50 ms timer asks for frames (about 20 fps, nothing else needs more); otherwise the liquid is
 * a still, glowing picture and the scene draws nothing until something else changes. A pour asks for every frame while it runs.
 * Reduced motion: no timer, no slosh, no flow; the fill jumps to its level.
 */

const noRay = () => null;
const GLASS_R = 0.5;
const LIQ_R = 0.44;
const LIQ_Y = 0.22;                  // where the liquid starts above the ground
const LIQ_MAX = TANK_H - 0.06;       // its height when the tank is full

const VERT = /* glsl */`
uniform float uHeight; uniform float uSlosh; uniform float uTime;
varying vec3 vObj; varying vec3 vN; varying vec3 vView; varying float vTop;
void main() {
  vec3 p = position;
  float yy = p.y + 0.5;
  vec3 q = vec3(p.x, yy * uHeight, p.z);
  if (yy > 0.99) q.y += uSlosh * (p.x * sin(uTime * 3.1) + p.z * cos(uTime * 2.3)) * 1.3;
  vObj = vec3(p.x, yy * uHeight, p.z);
  vTop = step(0.5, normal.y);
  vN = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(q, 1.0);
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */`
uniform float uTime; uniform float uHeight; uniform float uGlow;
varying vec3 vObj; varying vec3 vN; varying vec3 vView; varying float vTop;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float bubbles(vec2 uv, float t, float seed) {
  uv.y -= t * (0.28 + 0.2 * hash(vec2(floor(uv.x), seed)));
  vec2 id = floor(uv); vec2 f = fract(uv);
  float h = hash(id + seed);
  vec2 c = vec2(0.3 + 0.4 * hash(id + seed + 7.0), 0.3 + 0.4 * hash(id + seed + 13.0));
  float r = 0.1 + 0.07 * hash(id + seed + 3.0);
  float d = length(f - c);
  float ring = smoothstep(r, r * 0.7, d) - smoothstep(r * 0.7, r * 0.35, d) * 0.55;
  return ring * step(0.5, h);
}
void main() {
  float ang = atan(vObj.z, vObj.x);
  float rr = length(vObj.xz) / ${LIQ_R.toFixed(2)};
  float depth = clamp(vObj.y / max(uHeight, 0.05), 0.0, 1.0);
  float a = ang + uTime * 0.22 + vObj.y * 1.6 - rr * 0.8;
  vec2 sw = vec2(cos(a), sin(a)) * (0.4 + rr);
  float n = noise(sw * 3.2 + vec2(uTime * 0.12, vObj.y * 2.0)) * 0.6 + noise(sw * 7.0 - uTime * 0.18) * 0.4;
  vec3 deep = vec3(0.04, 0.55, 0.68);
  vec3 mid = vec3(0.1, 0.85, 0.95);
  vec3 lite = vec3(0.7, 1.0, 1.0);
  vec3 col = mix(deep, mid, 0.3 + 0.55 * depth + 0.35 * n);
  col = mix(col, lite, smoothstep(0.62, 0.95, n) * 0.5);
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(vView);
  float fres = pow(1.0 - abs(dot(N, V)), 2.2);
  col += lite * fres * 0.45;
  // shiny: a soft sheen from a high window light, plus a thin highlight that drifts round the vessel
  vec3 R = reflect(-V, N);
  float spec = pow(max(dot(R, normalize(vec3(-0.4, 0.8, 0.5))), 0.0), 18.0);
  float sweep = smoothstep(0.93, 1.0, sin(ang * 2.0 - uTime * 0.7)) * (1.0 - depth * 0.55);
  col += vec3(1.0) * (spec * 0.75 + sweep * 0.55);
  // bubbles rising through it
  vec2 buv = vec2(ang / 6.2832 * 14.0, vObj.y * 5.5);
  float bub = bubbles(buv, uTime, 1.0) + bubbles(buv * 1.7 + 4.0, uTime * 1.3, 5.0) * 0.7;
  col += lite * bub * 0.9;
  if (vTop > 0.5) {
    // the surface: brighter, with a slow ripple
    float rip = noise(vObj.xz * 6.0 + uTime * 0.35);
    col = mix(col, vec3(0.16, 0.95, 1.0), 0.5 + 0.3 * rip);
    col += vec3(0.3) * smoothstep(0.78, 1.0, rip);
  }
  col *= 1.0 + uGlow * 0.6;
  gl_FragColor = vec4(min(col, vec3(1.6)), 0.93);
}`;

const haloTexture = (() => {
    let tex = null;
    return () => {
        if (tex) return tex;
        const c = document.createElement('canvas');
        c.width = c.height = 128;
        const g = c.getContext('2d');
        const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
        grad.addColorStop(0, 'rgba(160,255,255,0.95)');
        grad.addColorStop(0.35, 'rgba(80,225,245,0.38)');
        grad.addColorStop(1, 'rgba(60,200,235,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 128, 128);
        tex = new THREE.CanvasTexture(c);
        return tex;
    };
})();

// The pipe path for the pour, relative to the tank: out of the tap, along the ground, up into the basin
const REL_SHRINE = { x: SHRINE_POS.x - TANK_BASE.x, z: SHRINE_POS.z - TANK_BASE.z };
const PATH = [[0, 0.34, 0.52], [0, 0.34, REL_SHRINE.z - 0.5], [0, 0.5, REL_SHRINE.z - 0.25], [0, 0.95, REL_SHRINE.z]];
const along = (s) => {
    const k = Math.max(0, Math.min(1, s)) * (PATH.length - 1);
    const i = Math.min(PATH.length - 2, Math.floor(k));
    const f = k - i;
    return PATH[i].map((v, j) => v + (PATH[i + 1][j] - v) * f);
};
const DROPS = 14;

/**
 * Props: fill (0..1, how full the tank is), sloshAt (Date.now() when essence arrived), pourAt (Date.now() when a pour started, else 0),
 * animate (the liquid may move), reduced, canPour (the tank glows and pulses a little), onClick().
 */
export const TankAndShrine = ({ fill = 0, sloshAt = 0, pourAt = 0, animate = false, reduced = false, canPour = false, onClick }) => {
    const body = useMemo(() => buildTankBody(), []);
    const shrine = useMemo(() => buildShrine(), []);
    const invalidate = useThree(s => s.invalidate);
    const liquid = useRef();
    const halo = useRef();
    const lamp = useRef();
    const orb = useRef();
    const basin = useRef();
    const drops = useRef();
    const pipeGlow = useRef();
    const shown = useRef(fill);
    const last = useRef({ t: performance.now(), draw: 0 });
    const live = useRef({});
    live.current = { fill, sloshAt, pourAt, animate, reduced, canPour };

    const uniforms = useMemo(() => ({ uTime: { value: 3.2 }, uHeight: { value: 0.3 }, uSlosh: { value: 0 }, uGlow: { value: 0 } }), []);
    const haloMap = useMemo(() => haloTexture(), []);
    useEffect(() => () => { body?.dispose(); shrine?.dispose(); }, [body, shrine]);

    // About 20 frames a second while the liquid animates; nothing at all otherwise
    useEffect(() => {
        if (!animate) { invalidate(); return undefined; }
        const t = setInterval(() => { if (!document.hidden) invalidate(); }, LIQUID_FRAME_MS);
        return () => clearInterval(t);
    }, [animate, invalidate]);
    useLayoutEffect(() => { if (reduced) shown.current = fill; invalidate(); }, [fill, reduced, sloshAt, pourAt, canPour, invalidate]);

    useFrame((state) => {
        const L = live.current;
        const nowMs = Date.now();
        const tNow = performance.now();
        const dt = Math.min(0.25, (tNow - last.current.t) / 1000);
        last.current.t = tNow;
        const ph = L.pourAt ? pourPhase(nowMs - L.pourAt) : null;
        const pouring = !!ph && !ph.done && !L.reduced;
        const target = ph && !L.reduced ? pourFill(L.fill, ph) : L.fill;
        const was = shown.current;
        shown.current = L.reduced || pouring ? target : easeFill(shown.current, target, dt);
        const moving = Math.abs(shown.current - target) > 0.0005;
        const f = shown.current;
        const slosh = L.reduced ? 0 : sloshAmp(nowMs - L.sloshAt) + (pouring ? 0.05 : 0);
        const u = uniforms;
        if (L.animate || pouring) u.uTime.value = tNow / 1000;
        u.uSlosh.value = slosh;
        const h = Math.max(0.0001, f * LIQ_MAX);
        u.uHeight.value = h;
        u.uGlow.value = (ph ? ph.glow * 0.3 : 0) + (L.canPour ? 0.18 + (L.animate ? 0.12 * Math.sin(tNow / 450) : 0) : 0);
        if (liquid.current) liquid.current.visible = f > 0.004;
        if (halo.current) { halo.current.material.opacity = 0.12 + 0.5 * f + (L.canPour ? 0.12 : 0); halo.current.position.y = LIQ_Y + h * 0.5 + 0.1; }
        if (lamp.current) { lamp.current.intensity = 0.15 + 2.2 * f; lamp.current.position.y = LIQ_Y + h * 0.6; }
        // the shrine: a soft glow always, a big one while you pour
        const g = ph ? ph.glow : 0;
        const bob = L.animate ? Math.sin(tNow / 900) * 0.035 : 0;
        if (orb.current) { orb.current.position.y = 1.28 + bob + g * 0.12; orb.current.material.emissiveIntensity = 0.9 + g * 2.4; orb.current.scale.setScalar(1 + g * 0.5); orb.current.rotation.y = L.animate ? tNow / 1600 : 0; }
        if (basin.current) basin.current.material.opacity = 0.35 + g * 0.6;
        if (drops.current) {
            drops.current.visible = pouring && ph.streamOn;
            if (drops.current.visible) {
                drops.current.children.forEach((m, i) => {
                    const s = ph.flow * 1.5 - (i / DROPS) * 0.5;
                    const p = along(s);
                    m.position.set(p[0] + Math.sin(i * 2.1) * 0.015, p[1] + 0.02, p[2]);
                    m.visible = s > 0 && s < 1;
                });
            }
        }
        if (pipeGlow.current) { pipeGlow.current.visible = pouring && ph.streamOn; pipeGlow.current.material.opacity = 0.75; }
        if (pouring || moving || slosh > 0.001 || was !== f) state.invalidate();
    });

    const open = (e) => { if (isCameraDrag(e)) return; e.stopPropagation(); onClick?.(); };
    const hand = (on) => () => { const c = document.querySelector('.gd-stage canvas'); if (c) c.style.cursor = on ? 'pointer' : ''; };

    return (
        <group>
            {/* the tank */}
            <group position={[TANK_BASE.x, 0.04, TANK_BASE.z]}>
                <mesh geometry={body} raycast={noRay} castShadow receiveShadow><meshStandardMaterial vertexColors flatShading roughness={0.6} metalness={0.15} /></mesh>
                <mesh ref={liquid} position={[0, LIQ_Y, 0]} raycast={noRay} frustumCulled={false} renderOrder={2}>
                    <cylinderGeometry args={[LIQ_R, LIQ_R, 1, 36, 1, false]} />
                    <shaderMaterial uniforms={uniforms} vertexShader={VERT} fragmentShader={FRAG} transparent depthWrite={false} toneMapped={false} />
                </mesh>
                <mesh position={[0, 0.19 + TANK_H / 2, 0]} raycast={noRay} renderOrder={3}>
                    <cylinderGeometry args={[GLASS_R, GLASS_R, TANK_H, 32, 1, true]} />
                    <meshStandardMaterial color="#d6f3f6" transparent opacity={0.17} roughness={0.08} metalness={0.1} depthWrite={false} side={THREE.DoubleSide} />
                </mesh>
                {[[0.9, 0.34], [2.5, 0.12]].map(([a0, len], i) => (
                    <mesh key={i} position={[0, 0.19 + TANK_H / 2, 0]} raycast={noRay} renderOrder={4}>
                        <cylinderGeometry args={[GLASS_R + 0.004, GLASS_R + 0.004, TANK_H * (i ? 0.5 : 0.82), 8, 1, true, a0, len]} />
                        <meshBasicMaterial color="#ffffff" transparent opacity={0.34} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
                    </mesh>
                ))}
                <sprite ref={halo} position={[0, 0.7, 0.1]} scale={[2.6, 2.6, 1]} raycast={noRay} renderOrder={1}>
                    <spriteMaterial map={haloMap} color="#8ff3ff" transparent opacity={0.3} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} fog={false} />
                </sprite>
                <pointLight ref={lamp} color="#7fe8ff" intensity={0.5} distance={3.4} decay={1.6} position={[0, 0.7, 0.1]} />
                {/* click target over the whole vessel */}
                <mesh position={[0, 0.8, 0]} visible={false} onClick={open} onPointerOver={hand(true)} onPointerOut={hand(false)}>
                    <cylinderGeometry args={[0.66, 0.66, 1.7, 12]} /><meshBasicMaterial />
                </mesh>
                {/* the pour: glowing drops along the pipe */}
                <group ref={drops} visible={false}>
                    {Array.from({ length: DROPS }, (_, i) => (
                        <mesh key={i} raycast={noRay} scale={0.75 + (i % 3) * 0.2}>
                            <sphereGeometry args={[0.055, 8, 6]} />
                            <meshBasicMaterial color={i % 3 === 0 ? '#e9ffff' : '#7ff0ff'} toneMapped={false} />
                        </mesh>
                    ))}
                </group>
                <mesh ref={pipeGlow} position={[0, 0.34, 0.5 + (REL_SHRINE.z - 0.5 - 0.52) / 2 + 0.02]} rotation={[Math.PI / 2, 0, 0]} visible={false} raycast={noRay}>
                    <cylinderGeometry args={[0.07, 0.07, REL_SHRINE.z - 0.5 - 0.52, 8]} />
                    <meshBasicMaterial color="#7ff0ff" transparent opacity={0.7} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
                </mesh>
            </group>

            {/* the Garden Shrine */}
            <group position={[SHRINE_POS.x, 0.04, SHRINE_POS.z]}>
                <mesh geometry={shrine} raycast={noRay} castShadow receiveShadow><meshStandardMaterial vertexColors flatShading roughness={1} /></mesh>
                <mesh ref={basin} position={[0, 0.925, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={noRay}>
                    <circleGeometry args={[0.44, 20]} />
                    <meshBasicMaterial color="#7ff0ff" transparent opacity={0.35} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
                </mesh>
                <mesh ref={orb} position={[0, 1.28, 0]} raycast={noRay}>
                    <octahedronGeometry args={[0.15, 0]} />
                    <meshStandardMaterial color="#bff8ff" emissive="#59e6f7" emissiveIntensity={0.9} roughness={0.25} flatShading toneMapped={false} />
                </mesh>
            </group>
        </group>
    );
};
