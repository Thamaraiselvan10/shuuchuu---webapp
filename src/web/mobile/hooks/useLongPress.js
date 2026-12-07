// WEB-ONLY. Long-press handlers. Cancels when the finger moves > 8px (so scrolling never triggers it).
//   const lp = useLongPress(() => choose(...), { ms: 450, haptic: true });   <div {...lp}>
// Returns pointer handlers + onContextMenu (so desktop right-click and Android long-press both work).
import { useCallback, useRef } from 'react';
import { haptic } from '../lib/haptics';

export function useLongPress(onLongPress, { ms = 450, haptic: buzz = true, slop = 8, disabled = false } = {}) {
    const timer = useRef(null);
    const start = useRef(null);
    const fired = useRef(false);
    const cb = useRef(onLongPress);
    cb.current = onLongPress;

    const cancel = useCallback(() => { clearTimeout(timer.current); timer.current = null; start.current = null; }, []);

    const onPointerDown = useCallback((e) => {
        if (disabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
        fired.current = false;
        start.current = { x: e.clientX, y: e.clientY };
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
            timer.current = null;
            fired.current = true;
            if (buzz) haptic('commit');
            cb.current?.(e);
        }, ms);
    }, [ms, buzz, disabled]);

    const onPointerMove = useCallback((e) => {
        if (!start.current) return;
        if (Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > slop) cancel();
    }, [slop, cancel]);

    const onContextMenu = useCallback((e) => {
        if (disabled) return;
        // Android fires contextmenu after a long press; we already handle that ourselves, and desktop right-click opens the same menu.
        e.preventDefault();
        if (!fired.current && e.pointerType !== 'touch' && e.nativeEvent?.pointerType !== 'touch') cb.current?.(e);
    }, [disabled]);

    // A click that follows a fired long-press must not also run the tap action.
    const onClickCapture = useCallback((e) => {
        if (fired.current) { e.preventDefault(); e.stopPropagation(); fired.current = false; }
    }, []);

    return { onPointerDown, onPointerMove, onPointerUp: cancel, onPointerCancel: cancel, onPointerLeave: cancel, onContextMenu, onClickCapture };
}
