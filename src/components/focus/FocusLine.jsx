import React, { useEffect, useRef, useState } from 'react';
import { Sprout, Waves, Mountain, Flag, ParkingCircle, Pause, Coffee, Sunrise } from 'lucide-react';
import { lineFor, momentFor } from '../../utils/focusLines';

/*
 * FocusLine (FOCUS-5, FOCUS-6): one quiet line. On the Focus page it is a soft glass card under the dial
 * (`card`), in the mini timer a plain line. No typing animation. It changes at most every 5 minutes while
 * running, with a 200 ms crossfade (instant under reduced motion), and holds still while the pointer is over it.
 */

const MOMENT_ICONS = { setup: Sunrise, start: Sprout, middle: Waves, deep: Mountain, end: Flag, parked: ParkingCircle, paused: Pause, break: Coffee };

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const FocusLine = ({
    enabled = true, mode, sessionType, duration, timeLeft, taskTitle = '', seed = '',
    lastParkedAt = 0, short = false, card = false, className = '', style,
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

    // FOCUS-6: the card variant sits under the dial. It keeps its size (and just fades) when there is nothing to say.
    if (card) {
        if (!enabled) return null;
        const moment = momentFor({ mode, sessionType, duration, timeLeft, lastParkedAt, now: Date.now() });
        const Icon = MOMENT_ICONS[moment] || Sprout;
        return (
            <div className={`fx-linecard ${shown ? '' : 'is-empty'}`} onMouseEnter={() => { hover.current = true; }}
                onMouseLeave={() => { hover.current = false; setHoverTick((n) => n + 1); }}>
                <Icon size={18} strokeWidth={1.75} className="fx-linecard-icon" aria-hidden="true" />
                <p className={`fx-linecard-text ${faded ? 'is-faded' : ''}`} aria-live="off">{shown}</p>
            </div>
        );
    }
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
