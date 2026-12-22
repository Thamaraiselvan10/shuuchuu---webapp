import React, { useEffect, useLayoutEffect, useSyncExternalStore } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { CornerModel } from './models';
import { cornerItem } from '../../data/cornerItems';

/*
 * Item pictures for the item sheet (GAME-7). One hidden render-on-demand canvas draws each item once, one at a time, and
 * the result is kept in memory as a data URL. Cards ask with useThumb(); the editor mounts <ThumbRenderer /> once.
 * An idle sheet costs nothing: the canvas only draws while a picture is missing.
 */

const cache = new Map();   // "id#variant" -> data URL ('' = could not draw, the card keeps its colour swatch)
const queue = [];
const subs = new Set();
let version = 0;
const emit = () => { version += 1; subs.forEach(f => f()); };
const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };
const keyOf = (id, variant = 0) => `${id}#${variant}`;

export const requestThumb = (id, variant = 0) => {
    const k = keyOf(id, variant);
    if (cache.has(k) || queue.some(q => q.k === k)) return;
    queue.push({ k, id, variant });
    emit();
};

/** The picture (data URL) of an item, or null while it is still being drawn. */
export const useThumb = (id, variant = 0) => {
    useSyncExternalStore(subscribe, () => version);
    useEffect(() => { requestThumb(id, variant); }, [id, variant]);
    return cache.get(keyOf(id, variant)) || null;
};

const Snap = ({ job, onDone }) => {
    const { gl, scene, camera, invalidate } = useThree();
    useLayoutEffect(() => {
        const item = cornerItem(job.id);
        let raf = 0;
        let n = 0;
        if (!item) { onDone(''); return undefined; }
        const w = item.w, d = item.d, h = item.kind === 'rug' ? 0.15 : item.h;
        const cy = item.kind === 'wall' ? 0 : h / 2;
        const R = Math.max(0.15, Math.hypot(w, d, h) / 2);
        const dist = (R / Math.sin((30 / 2) * Math.PI / 180)) * 1.02;
        if (item.kind === 'wall') camera.position.set(dist * 0.25, cy + dist * 0.12, dist * 0.95);
        else camera.position.set(dist * 0.58, cy + dist * 0.46, dist * 0.68);
        camera.lookAt(0, cy, 0);
        camera.updateProjectionMatrix();
        const tick = () => {
            n += 1;
            if (n < 3) { invalidate(); raf = requestAnimationFrame(tick); return; }
            try { gl.render(scene, camera); onDone(gl.domElement.toDataURL('image/png')); } catch { onDone(''); }
        };
        invalidate();
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [job.k]);
    return <group><CornerModel itemId={job.id} variant={job.variant} glow={false} /></group>;
};

export const ThumbRenderer = () => {
    useSyncExternalStore(subscribe, () => version);
    const job = queue[0];
    const done = (k, url) => {
        if (queue[0]?.k !== k) return;
        cache.set(k, url);
        queue.shift();
        emit();
    };
    return (
        <div className="cc-thumbs" aria-hidden="true">
            <Canvas frameloop="demand" dpr={2} camera={{ fov: 30, near: 0.05, far: 60 }} gl={{ preserveDrawingBuffer: true, alpha: true, antialias: true }}>
                <hemisphereLight args={['#ffffff', '#b8a590', 1.15]} />
                <directionalLight position={[3, 5, 4]} intensity={2.3} />
                {job && <Snap key={job.k} job={job} onDone={(url) => done(job.k, url)} />}
            </Canvas>
        </div>
    );
};
