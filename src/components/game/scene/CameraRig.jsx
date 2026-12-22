import React, { createContext, useContext, useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { MOUSE, Spherical, TOUCH, Vector3 } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/*
 * Shared camera rig for the games (D-24, GAME-3): an angled view you can turn all the way round
 * (left-drag empty ground, or right-drag), move (right-drag, Shift+drag, two fingers) and zoom
 * (wheel, pinch). The target is clamped to `bounds` so the view never gets lost. Q/E turn 90
 * degrees, R resets, + and - zoom. Renders on demand: controls and tweens call invalidate, so an
 * idle scene costs nothing. The on-screen pill (CameraPill) talks to the rig through `apiRef`.
 */

export const DEFAULT_LIMITS = {
    minDistance: 9, maxDistance: 22, minPolar: 0.55, maxPolar: 1.15, panPad: 3,
};

/** A pointer that moved more than this many pixels between down and click was a camera drag, not a tool click. */
export const CLICK_SLOP = 4;
export const isCameraDrag = (e) => (e?.delta || 0) > CLICK_SLOP;

/** Camera start position for a target, distance, polar and azimuth angle. */
export const camPosition = (target, r, pol = 0.95, az = Math.PI / 4) => [
    target[0] + r * Math.sin(pol) * Math.sin(az),
    target[1] + r * Math.cos(pol),
    target[2] + r * Math.sin(pol) * Math.cos(az),
];

/** The rig's api ref, handed to scene children inside the canvas (the pill is plain DOM, outside it). */
export const RigApiContext = createContext(null);
export const useRigApi = () => useContext(RigApiContext);

const reducedMotion = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const ease = (t) => 1 - (1 - t) ** 3;
const typing = (el) => !!el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable);

/*
 * GAME-4: the saved view. Stored per game in localStorage as game_camera_<key> = { v:1, pos:[x,y,z], target:[x,y,z] }.
 * Device-only on purpose (not syncedStore): the right zoom depends on this PC's screen and window size, so it must not travel.
 * Every access is wrapped; a missing, corrupt or out-of-range save falls back to the default view (and is clamped, never trusted).
 */
const camStoreKey = (k) => `game_camera_${k}`;
const loadCam = (k) => {
    if (!k) return null;
    try {
        const o = JSON.parse(localStorage.getItem(camStoreKey(k)));
        const ok = (a) => Array.isArray(a) && a.length === 3 && a.every(n => typeof n === 'number' && Number.isFinite(n));
        return o && o.v === 1 && ok(o.pos) && ok(o.target) ? o : null;
    } catch { return null; }
};
const saveCam = (k, pos, target) => {
    if (!k) return;
    try {
        const r = (n) => Math.round(n * 1000) / 1000;
        const vals = [...pos, ...target];
        if (!vals.every(Number.isFinite)) return;
        localStorage.setItem(camStoreKey(k), JSON.stringify({ v: 1, pos: pos.map(r), target: target.map(r) }));
    } catch { /* storage blocked or full: the view just will not be remembered */ }
};
/** Clamp a saved view into the current limits and bounds. Returns { pos:Vector3, target:Vector3 } or null. */
export const fitSavedView = (saved, L, b) => {
    if (!saved) return null;
    const t = new Vector3(...saved.target);
    t.x = Math.min(b.x1, Math.max(b.x0, t.x));
    t.z = Math.min(b.z1, Math.max(b.z0, t.z));
    const off = new Vector3(...saved.pos).sub(new Vector3(...saved.target));
    if (off.lengthSq() < 1e-6) return null;
    const sph = new Spherical().setFromVector3(off);
    sph.radius = Math.min(L.maxDistance, Math.max(L.minDistance, sph.radius));
    sph.phi = Math.min(L.maxPolar, Math.max(L.minPolar, sph.phi));
    off.setFromSpherical(sph);
    const pos = t.clone().add(off);
    return Number.isFinite(pos.x + pos.y + pos.z) ? { pos, target: t } : null;
};

/**
 * target: [x,y,z]. homePos: where Reset returns the camera to. bounds: { minX, maxX, minZ, maxZ } the target may move within (default: target +- panPad).
 * keys: set resetKey false when the page uses R for something else.
 * persistKey: 'garden' | 'room' remembers the view between visits and restarts (GAME-4).
 */
export const CameraRig = ({ target, homePos, limits, bounds, enabled = true, resetKey = true, persistKey }) => {
    const { camera, gl, invalidate } = useThree();
    const apiRef = useRigApi();
    const L = { ...DEFAULT_LIMITS, ...limits };
    const home = useRef(null);
    const resetKeyRef = useRef(resetKey);
    resetKeyRef.current = resetKey;
    const bx0 = bounds ? bounds.minX : target[0] - L.panPad;
    const bx1 = bounds ? bounds.maxX : target[0] + L.panPad;
    const bz0 = bounds ? bounds.minZ : target[2] - L.panPad;
    const bz1 = bounds ? bounds.maxZ : target[2] + L.panPad;

    useEffect(() => {
        const c = new OrbitControls(camera, gl.domElement);
        c.target.set(...target);
        c.enablePan = true;
        c.screenSpacePanning = false; // pan along the ground, not up into the sky
        c.panSpeed = 0.9;
        c.enableDamping = false;
        c.enabled = enabled;
        c.minDistance = L.minDistance;
        c.maxDistance = L.maxDistance;
        c.minPolarAngle = L.minPolar;
        c.maxPolarAngle = L.maxPolar;
        c.mouseButtons = { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN }; // Shift+left also pans (built in)
        c.touches = { ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN };
        c.update();
        const lim = { minDistance: L.minDistance, maxDistance: L.maxDistance, minPolar: L.minPolar, maxPolar: L.maxPolar };
        const fit = fitSavedView(loadCam(persistKey), lim, { x0: bx0, x1: bx1, z0: bz0, z1: bz1 });
        if (fit) { c.target.copy(fit.target); camera.position.copy(fit.pos); c.update(); }
        home.current = { pos: homePos ? new Vector3(...homePos) : camera.position.clone(), target: new Vector3(...target) };

        const clamp = () => {
            const t = c.target;
            const nx = Math.min(bx1, Math.max(bx0, t.x));
            const nz = Math.min(bz1, Math.max(bz0, t.z));
            if (nx !== t.x || nz !== t.z) { camera.position.x += nx - t.x; camera.position.z += nz - t.z; t.x = nx; t.z = nz; }
        };
        clamp();
        c.update();
        let saveTimer = 0;
        const saveNow = () => { clearTimeout(saveTimer); saveTimer = 0; saveCam(persistKey, camera.position.toArray(), c.target.toArray()); };
        const saveSoon = () => { if (!persistKey) return; clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 400); };
        const onChange = () => { clamp(); invalidate(); saveSoon(); };
        c.addEventListener('change', onChange);

        // Eased tweens: each frame calls fn(eased 0..1); invalidate only while one is running.
        let raf = 0;
        const animate = (fn, ms = 280) => {
            cancelAnimationFrame(raf);
            if (reducedMotion()) { fn(1); c.update(); invalidate(); saveSoon(); return; }
            const t0 = performance.now();
            const step = (now) => {
                const k = Math.min(1, (now - t0) / ms);
                fn(ease(k));
                c.update();
                invalidate();
                if (k < 1) raf = requestAnimationFrame(step); else saveSoon();
            };
            raf = requestAnimationFrame(step);
        };
        const rotateBy = (angle) => {
            let prev = 0;
            animate((e) => {
                const d = (e - prev) * angle;
                prev = e;
                const off = camera.position.clone().sub(c.target);
                const x = off.x * Math.cos(d) + off.z * Math.sin(d);
                const z = -off.x * Math.sin(d) + off.z * Math.cos(d);
                camera.position.set(c.target.x + x, camera.position.y, c.target.z + z);
            });
        };
        const zoomBy = (factor) => {
            const off = camera.position.clone().sub(c.target);
            const from = off.length();
            const to = Math.min(L.maxDistance, Math.max(L.minDistance, from * factor));
            animate((e) => { camera.position.copy(c.target).add(off.clone().setLength(from + (to - from) * e)); }, 180);
        };
        const reset = () => {
            const p0 = camera.position.clone();
            const t0 = c.target.clone();
            animate((e) => {
                c.target.lerpVectors(t0, home.current.target, e);
                camera.position.lerpVectors(p0, home.current.pos, e);
            }, 380);
        };
        if (apiRef) apiRef.current = { rotate: rotateBy, zoom: zoomBy, reset, setEnabled: (on) => { c.enabled = Boolean(on) && enabled; } }; // GAME-7: a tool drag (moving a prop) switches the camera off for its length

        const onKey = (e) => {
            if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target) || typing(document.activeElement)) return;
            if (!c.enabled) return;
            const k = e.key;
            if (k === 'q' || k === 'Q') rotateBy(Math.PI / 2);
            else if (k === 'e' || k === 'E') rotateBy(-Math.PI / 2);
            else if ((k === 'r' || k === 'R') && resetKeyRef.current) reset();
            else if (k === '+' || k === '=') zoomBy(0.8);
            else if (k === '-' || k === '_') zoomBy(1.25);
        };
        window.addEventListener('keydown', onKey);
        // Right-drag pans, so the browser menu must stay out of the way.
        const noMenu = (e) => e.preventDefault();
        gl.domElement.addEventListener('contextmenu', noMenu);
        return () => {
            cancelAnimationFrame(raf);
            if (persistKey && saveTimer) saveNow(); // flush a pending save so leaving the page keeps the exact view
            window.removeEventListener('keydown', onKey);
            gl.domElement.removeEventListener('contextmenu', noMenu);
            c.removeEventListener('change', onChange);
            if (apiRef) apiRef.current = null;
            c.dispose();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [camera, gl, invalidate, target, homePos, enabled, apiRef, persistKey, bx0, bx1, bz0, bz1, L.minDistance, L.maxDistance, L.minPolar, L.maxPolar]);
    return null;
};
