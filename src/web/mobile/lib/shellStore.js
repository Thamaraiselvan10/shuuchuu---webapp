// WEB-ONLY. Per-frame chrome flags (does this screen want the tab bar?). Screen writes them, MobileRoot reads the top frame's.
import { useSyncExternalStore } from 'react';

const frames = new Map();
const subs = new Set();
const emit = () => subs.forEach((f) => f());

export function setFrameChrome(id, patch) {
    if (id == null) return;
    const prev = frames.get(id);
    const next = { ...(prev || {}), ...patch };
    if (prev && Object.keys(next).every((k) => prev[k] === next[k])) return;
    frames.set(id, next);
    emit();
}
export function clearFrameChrome(id) { if (frames.delete(id)) emit(); }

const EMPTY = Object.freeze({});
export function useFrameChrome(id) {
    return useSyncExternalStore(
        (fn) => { subs.add(fn); return () => subs.delete(fn); },
        () => frames.get(id) || EMPTY,
        () => EMPTY,
    );
}
