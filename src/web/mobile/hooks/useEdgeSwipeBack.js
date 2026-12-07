// WEB-ONLY. Swipe from the left edge (< 24px) to go back, 1:1 with the finger. Props go on an edge strip element that
// StackView renders only while the stack has more than one page. Commit at 35% of the width or a quick flick.
import { useCallback, useRef } from 'react';

const EDGE_PX = 24;

export function useEdgeSwipeBack({ enabled, getFrames, onCommit }) {
    const st = useRef(null);

    const finish = useCallback((commit) => {
        const s = st.current;
        st.current = null;
        if (!s || !s.active) return;
        const { top, under } = s;
        const w = s.width;
        const ease = 'transform 210ms cubic-bezier(0.32, 0.72, 0, 1)';
        if (top) { top.style.transition = ease; top.style.transform = commit ? `translateX(${w}px)` : 'translateX(0)'; }
        if (under) { under.style.transition = ease; under.style.transform = commit ? 'translateX(0)' : 'translateX(-22%)'; under.style.setProperty('--mx-dim', commit ? '0' : '1'); }
        const done = () => {
            if (commit) {
                // The router pop that follows must not animate again; StackView clears the inline styles once it has swapped frames.
                onCommit?.(() => {
                    [top, under].forEach((el) => { if (el) { el.style.transition = ''; el.style.transform = ''; el.style.visibility = ''; el.style.removeProperty('--mx-dim'); } });
                });
            } else {
                [top, under].forEach((el) => { if (el) { el.style.transition = ''; el.style.transform = ''; el.style.visibility = ''; el.style.removeProperty('--mx-dim'); } });
            }
        };
        setTimeout(done, 215);
    }, [onCommit]);

    const onPointerDown = useCallback((e) => {
        if (!enabled || e.pointerType === 'mouse') return;
        if (e.clientX > EDGE_PX + 8) return;
        const frames = getFrames();
        if (!frames.top || !frames.under) return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        st.current = { x: e.clientX, y: e.clientY, t: performance.now(), lastX: e.clientX, lastT: performance.now(), v: 0, active: false, width: window.innerWidth, ...frames, id: e.pointerId };
    }, [enabled, getFrames]);

    const onPointerMove = useCallback((e) => {
        const s = st.current;
        if (!s || e.pointerId !== s.id) return;
        const dx = e.clientX - s.x;
        const dy = e.clientY - s.y;
        if (!s.active) {
            if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) { st.current = null; return; }
            if (dx < 6) return;
            s.active = true;
            s.under.style.visibility = 'visible';
            s.top.style.transition = 'none';
            s.under.style.transition = 'none';
        }
        const x = Math.max(0, dx);
        const p = Math.min(1, x / s.width);
        s.top.style.transform = `translateX(${x}px)`;
        s.under.style.transform = `translateX(${-22 + 22 * p}%)`;
        s.under.style.setProperty('--mx-dim', String(1 - p));
        const now = performance.now();
        const dt = now - s.lastT;
        if (dt > 0) s.v = (e.clientX - s.lastX) / dt;
        s.lastX = e.clientX; s.lastT = now; s.x2 = x;
    }, []);

    const onPointerUp = useCallback(() => {
        const s = st.current;
        if (!s) return;
        if (!s.active) { st.current = null; return; }
        finish((s.x2 || 0) > s.width * 0.35 || s.v > 0.5);
    }, [finish]);

    return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp };
}
