import React, { useEffect, useRef, useState } from 'react';
import { lineFor } from '../../utils/focusLines';

/*
 * FocusLine (FOCUS-5): one quiet line under the Focus title (and in the mini timer).
 * No typing animation. It changes at most every 5 minutes while running, with a 400 ms
 * crossfade (instant under reduced motion), and holds still while the pointer is over it.
 */

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const FocusLine = ({
    enabled = true, mode, sessionType, duration, timeLeft, taskTitle = '', seed = '',
    lastParkedAt = 0, short = false, className = '', style,
}) => {
    const target = enabled
        ? lineFor({ mode, sessionType, duration, timeLeft, lastParkedAt, now: Date.now() }, { seed, taskTitle, short })
        : '';

    const [shown, setShown] = useState(target);
    const [faded, setFaded] = useState(false);
    const hover = useRef(false);
    const [hoverTick, setHoverTick] = useState(0);
    const timers = useRef([]);

    useEffect(() => {
        if (target === shown) return undefined;
        if (hover.current && target) return undefined; // never change under the pointer
        if (reduced() || !shown || !target) { setShown(target); return undefined; }
        setFaded(true);
        const a = setTimeout(() => { setShown(target); setFaded(false); }, 200);
        timers.current.push(a);
        return () => { clearTimeout(a); setFaded(false); };
    }, [target, shown, hoverTick]);

    useEffect(() => () => timers.current.forEach(clearTimeout), []);

    if (!shown) return null;
    return (
        <p
            className={`fx-line ${faded ? 'is-faded' : ''} ${className}`}
            style={style}
            aria-live="off"
            onMouseEnter={() => { hover.current = true; }}
            onMouseLeave={() => { hover.current = false; setHoverTick((n) => n + 1); }}
        >
            {shown}
        </p>
    );
};

export default FocusLine;
