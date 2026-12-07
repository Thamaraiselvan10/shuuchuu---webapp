// WEB-ONLY. Scroll state of a screen scroller, rAF-throttled and passive (no re-render while scrolling unless a flag flips):
//   scrolled   scrollTop > 2 (app bar gets its hairline)
//   collapsed  the large title has scrolled under the bar (compact title fades in)
//   direction  'up' | 'down' (FAB hides on down). Near the top it is always 'up'.
import { useEffect, useRef, useState } from 'react';

export function useScrollCollapse(scrollRef, { largeRef = null, onScroll = null } = {}) {
    const [state, setState] = useState({ scrolled: false, collapsed: false, direction: 'up' });
    const last = useRef(0);
    const cbRef = useRef(onScroll);
    cbRef.current = onScroll;
    useEffect(() => {
        const el = scrollRef?.current;
        if (!el) return undefined;
        let raf = 0;
        const run = () => {
            raf = 0;
            const top = el.scrollTop;
            const delta = top - last.current;
            const largeH = largeRef?.current ? largeRef.current.offsetHeight : 0;
            const collapsed = largeRef ? top > Math.max(8, largeH - 10) : top > 24;
            setState((s) => {
                let direction = s.direction;
                if (top < 24) direction = 'up';
                else if (delta > 8) direction = 'down';
                else if (delta < -8) direction = 'up';
                const scrolled = top > 2;
                return s.scrolled === scrolled && s.collapsed === collapsed && s.direction === direction ? s : { scrolled, collapsed, direction };
            });
            if (Math.abs(delta) > 8) last.current = top;
            cbRef.current?.(top);
        };
        const onScrollEvt = () => { if (!raf) raf = requestAnimationFrame(run); };
        el.addEventListener('scroll', onScrollEvt, { passive: true });
        run();
        return () => { el.removeEventListener('scroll', onScrollEvt); cancelAnimationFrame(raf); };
    }, [scrollRef, largeRef]);
    return state;
}
