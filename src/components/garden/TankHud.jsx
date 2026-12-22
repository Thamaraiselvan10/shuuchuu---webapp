import React, { useEffect, useRef, useState } from 'react';
import { Sparkles } from '../icons';
import { COUNT_MS, countUp, essenceText, nextUnlockText, pourState } from '../../utils/gardenTank';

/*
 * Shuuchuu essence tank widgets (GAME-8, G-D). Prefix: gd-. Two sizes of one glass vial: the full one in the side panel and a
 * compact one in the corner of the scene. The liquid is CSS (gradient, shine, wavy top, rising bubbles) in the same cyan glow as the
 * 3D tank; reduced motion makes it still. When essence arrives the number counts up and the liquid rises; the Pour button shows when
 * the tank can be poured (full, or 80 % with plants waiting). Essence is a garden measure, never coins.
 */

/** The shown number follows `value` with a short count-up (instantly with reduced motion). */
const useCountUp = (value, reduced) => {
    const [shown, setShown] = useState(value);
    const from = useRef(value);
    const raf = useRef(0);
    useEffect(() => {
        cancelAnimationFrame(raf.current);
        if (reduced || value === from.current) { from.current = value; setShown(value); return undefined; }
        const start = performance.now();
        const a = from.current;
        const step = (now) => {
            const el = now - start;
            setShown(countUp(a, value, el));
            if (el < COUNT_MS) raf.current = requestAnimationFrame(step);
            else from.current = value;
        };
        raf.current = requestAnimationFrame(step);
        return () => { cancelAnimationFrame(raf.current); from.current = value; };
    }, [value, reduced]);
    return shown;
};

const BUBBLES = [
    { l: 22, d: 0, s: 5, t: 3.4 }, { l: 48, d: 1.1, s: 4, t: 4.1 }, { l: 66, d: 0.5, s: 6, t: 3.8 },
    { l: 36, d: 2.0, s: 3, t: 3.1 }, { l: 74, d: 2.6, s: 4, t: 4.4 },
];

export const Vial = ({ ratio = 0, className = '' }) => (
    <span className={`gd-vial ${className} ${ratio > 0.005 ? 'has-liquid' : ''}`} aria-hidden="true">
        <span className="gd-vial-liq" style={{ height: `${Math.max(0, Math.min(1, ratio)) * 100}%` }}>
            <span className="gd-vial-wave" />
            {BUBBLES.map((b, i) => <i key={i} className="gd-vial-bubble" style={{ left: `${b.l}%`, width: b.s, height: b.s, animationDelay: `${b.d}s`, animationDuration: `${b.t}s` }} />)}
        </span>
        <span className="gd-vial-shine" />
        <span className="gd-vial-cap" />
    </span>
);

export const TankHud = ({ tank, reduced, pouring, onPour, compact = false }) => {
    const amount = Math.round(tank.amount || 0);
    const shown = useCountUp(amount, reduced);
    const ps = pourState({ amount, level: tank.level, waiting: tank.waiting });
    const real = tank.capacity ? Math.max(0, Math.min(1, amount / tank.capacity)) : 0;
    const ratio = pouring ? 0 : real; // the vial empties while the pour runs
    const label = `Shuuchuu essence ${amount} of ${tank.capacity}`;

    if (compact) {
        return (
            <div className={`gd-tank-mini ${ps.can ? 'is-ready' : ''}`} role="group" aria-label={label}>
                <Vial ratio={ratio} className={`is-mini ${pouring ? 'is-pouring' : ''}`} />
                <span className="gd-tank-mini-text">
                    <strong>{essenceText(shown, tank.capacity)}</strong>
                    <em>Essence</em>
                </span>
                {ps.can && <button type="button" className="gd-tank-mini-pour" onClick={onPour} disabled={pouring} aria-label="Pour into the shrine" title="Pour into the shrine"><Sparkles size={13} /></button>}
            </div>
        );
    }
    return (
        <div className={`gd-tank ${ps.can ? 'is-ready' : ''}`}>
            <Vial ratio={ratio} className={pouring ? 'is-pouring' : ''} />
            <div className="gd-tank-text">
                <em className="gd-tank-kicker">Shuuchuu essence</em>
                <strong className="gd-tank-num" aria-label={label}>{essenceText(shown, tank.capacity)}</strong>
                <span className="gd-tank-level">Garden level {tank.level}</span>
                <span className="gd-tank-next">{nextUnlockText(tank.level)}</span>
            </div>
            {(ps.can || pouring) && (
                <button type="button" className="tk-btn tk-btn-primary gd-pour" onClick={onPour} disabled={pouring}>
                    <Sparkles size={14} /> {pouring ? 'Pouring...' : ps.label}
                </button>
            )}
            {!ps.can && !pouring && <p className="gd-tank-hint">{ps.hint}</p>}
        </div>
    );
};
