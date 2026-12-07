// WEB-ONLY. Device class: 'phone' | 'tablet' | 'desktop'. See src/web/mobile/README.md.
//   phone   width < 600, or a coarse pointer on a phone-sized screen (landscape phone)
//   tablet  width 600-1023, or width >= 1024 with a coarse pointer (iPad landscape, Android tablet)
//   desktop everything else (touch laptops with a mouse count as desktop)
// The value only changes when the class changes (opening the keyboard never flips it).
import { useEffect, useState } from 'react';

export const DEVICE_EVENT = 'shuuchuu:deviceclass';
const VALID = ['phone', 'tablet', 'desktop'];

/** Dev/test override: ?device=phone in the real query string (before the #), or localStorage['shuuchuu_device']. */
function readOverride() {
    try {
        const q = new URLSearchParams(window.location.search).get('device');
        if (VALID.includes(q)) return q;
        const l = window.localStorage.getItem('shuuchuu_device');
        if (VALID.includes(l)) return l;
    } catch { /* storage unavailable */ }
    return null;
}

const mq = (q) => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(q).matches : false);

/** Pure: reads window. */
export function getDeviceClass() {
    if (typeof window === 'undefined') return 'desktop';
    const o = readOverride();
    if (o) return o;
    // Layout viewport width: stable under pinch zoom (visualViewport.width is not).
    const width = document.documentElement.clientWidth || window.innerWidth;
    const coarse = mq('(pointer: coarse)');
    // screen.* (not innerHeight): the on-screen keyboard shrinks innerHeight but never the screen.
    const smallScreen = Math.min(window.screen?.width || Infinity, window.screen?.height || Infinity) <= 500;
    if (width < 600 || (coarse && smallScreen && width < 1024)) return 'phone';
    if (width < 1024 || coarse) return 'tablet';
    return 'desktop';
}

let current = null;
const listeners = new Set();
let started = false;
let timer = null;

function apply(cls) {
    if (typeof document === 'undefined') return;
    document.body && (document.body.dataset.device = cls);
}

function recompute() {
    const next = getDeviceClass();
    if (next === current) return;
    current = next;
    apply(next);
    listeners.forEach((fn) => fn(next));
    try { window.dispatchEvent(new CustomEvent(DEVICE_EVENT, { detail: next })); } catch { /* old browser */ }
}

function start() {
    if (started || typeof window === 'undefined') return;
    started = true;
    current = getDeviceClass();
    apply(current);
    const soon = () => { clearTimeout(timer); timer = setTimeout(recompute, 120); };
    window.addEventListener('resize', soon);
    window.addEventListener('orientationchange', soon);
    ['(max-width: 599px)', '(min-width: 600px) and (max-width: 1023px)', '(pointer: coarse)', '(max-height: 500px)'].forEach((q) => {
        const m = window.matchMedia?.(q);
        if (m?.addEventListener) m.addEventListener('change', soon);
    });
    window.addEventListener('storage', soon);
}

// Set data-device before the first paint of anything that imports this module.
if (typeof window !== 'undefined') start();

export function useDeviceClass() {
    const [cls, setCls] = useState(() => { start(); return current || getDeviceClass(); });
    useEffect(() => {
        start();
        const fn = (v) => setCls(v);
        listeners.add(fn);
        if (current && current !== cls) setCls(current);
        return () => { listeners.delete(fn); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    // The More screen (/?more=1) only exists on phones: leaving the phone shell on it would show an empty page.
    useEffect(() => {
        if (cls !== 'phone' && /^#\/\?(.*&)?more(=|&|$)/.test(window.location.hash)) window.location.replace('#/');
    }, [cls]);
    return cls;
}

export const useIsPhone = () => useDeviceClass() === 'phone';
export const useIsTablet = () => useDeviceClass() === 'tablet';
