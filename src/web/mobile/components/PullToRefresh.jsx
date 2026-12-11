// WEB-ONLY. Pull to refresh for a screen scroller (Screen wires it when `onRefresh` is given).
//   <PullToRefresh scrollRef contentRef onRefresh={async () => {}} />
// Only when scrollTop is 0; 64px threshold; haptic tick when armed; spinner stays until the promise settles.
import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw } from '../../../components/icons';
import { haptic } from '../lib/haptics';

const THRESHOLD = 64;

export default function PullToRefresh({ scrollRef, contentRef, onRefresh }) {
    const [pull, setPull] = useState(0);
    const [busy, setBusy] = useState(false);
    const cb = useRef(onRefresh);
    cb.current = onRefresh;
    const busyRef = useRef(false);

    useEffect(() => {
        const el = scrollRef.current;
        if (!el) return undefined;
        let y0 = null; let armed = false; let cur = 0;
        const apply = (v) => { cur = v; setPull(v); if (contentRef?.current) contentRef.current.style.transform = v ? `translateY(${v}px)` : ''; };
        const start = (e) => { if (busyRef.current || el.scrollTop > 0) { y0 = null; return; } y0 = e.touches[0].clientY; armed = false; };
        const move = (e) => {
            if (y0 == null) return;
            const dy = e.touches[0].clientY - y0;
            if (dy <= 0) { if (cur) apply(0); return; }
            if (el.scrollTop > 0) { y0 = null; return; }
            if (e.cancelable) e.preventDefault();
            const v = Math.min(110, dy * 0.5);
            apply(v);
            if (v >= THRESHOLD && !armed) { armed = true; haptic('tick'); } else if (v < THRESHOLD) armed = false;
        };
        const end = async () => {
            if (y0 == null) return;
            y0 = null;
            if (cur >= THRESHOLD && !busyRef.current) {
                busyRef.current = true; setBusy(true);
                if (contentRef?.current) { contentRef.current.style.transition = 'transform 200ms ease'; }
                apply(48);
                try { await cb.current?.(); } catch { /* the screen shows its own error */ }
                busyRef.current = false; setBusy(false);
            }
            if (contentRef?.current) contentRef.current.style.transition = 'transform 220ms ease';
            apply(0);
            setTimeout(() => { if (contentRef?.current) contentRef.current.style.transition = ''; }, 260);
        };
        el.addEventListener('touchstart', start, { passive: true });
        el.addEventListener('touchmove', move, { passive: false });
        el.addEventListener('touchend', end, { passive: true });
        el.addEventListener('touchcancel', end, { passive: true });
        return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end); };
    }, [scrollRef, contentRef]);

    return (
        <div className={`mx-ptr${busy ? ' is-busy' : ''}`} style={{ opacity: Math.min(1, pull / 40), transform: `translateY(${Math.min(pull, 60) - 36}px)` }} aria-hidden={!busy} role={busy ? 'status' : undefined}>
            <RefreshCw size={20} style={busy ? undefined : { transform: `rotate(${pull * 4}deg)` }} className={busy ? 'mx-spin' : ''} />
        </div>
    );
}
