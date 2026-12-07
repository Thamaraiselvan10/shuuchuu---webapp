// WEB-ONLY. The week strip: seven day buttons with activity dots. Swipe sideways to change the week, tap a day to open it.
import React, { useRef, useState } from 'react';
import { format, isSameDay, isToday } from 'date-fns';
import { dayKey } from '../../../../utils/calendarInsights';
import { weekOf } from './useCalendarModel';

const DOT_COLORS = { due: 'coral' };

export function dotsFor(model, d, max = 3) {
    const k = dayKey(d);
    const items = [...(model.allDayByDay.get(k) || []), ...(model.timedByDay.get(k) || [])];
    const seen = [];
    for (const it of items) {
        const c = it.late ? 'amber' : (DOT_COLORS[it.kind] || it.color || 'blue');
        if (seen.length < max) seen.push({ c, done: Boolean(it.done) });
    }
    return { dots: seen, more: items.length > max, count: items.length };
}

export default function WeekStrip({ anchor, rangeKeys, model, onPick, onStep }) {
    const days = weekOf(anchor);
    const start = useRef(null);
    const swiped = useRef(false);
    const [dir, setDir] = useState(0);

    const down = (e) => { start.current = { x: e.clientX, y: e.clientY }; swiped.current = false; };
    const up = (e) => {
        const s = start.current;
        start.current = null;
        if (!s) return;
        const dx = e.clientX - s.x;
        const dy = e.clientY - s.y;
        if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.5) {
            swiped.current = true;
            setDir(dx < 0 ? 1 : -1);
            onStep(dx < 0 ? 1 : -1);
        }
    };

    return (
        <div className="mx-cal-strip" onPointerDown={down} onPointerUp={up} onPointerCancel={() => { start.current = null; }}>
            <div key={dayKey(days[0])} className={`mx-cal-strip-row${dir ? (dir > 0 ? ' in-next' : ' in-prev') : ''}`} role="group" aria-label={`Week of ${format(days[0], 'MMMM d')}`}>
                {days.map((d) => {
                    const { dots, more } = dotsFor(model, d);
                    const rest = (model.restByDay.get(dayKey(d)) || []).some((r) => r.all_day);
                    return (
                        <button
                            key={dayKey(d)} type="button"
                            className={`mx-cal-sd${isSameDay(d, anchor) ? ' is-sel' : ''}${rangeKeys.has(dayKey(d)) ? ' in-range' : ''}${isToday(d) ? ' is-today' : ''}${rest ? ' is-rest' : ''}${d.getDay() % 6 === 0 ? ' is-weekend' : ''}`}
                            onClick={() => { if (!swiped.current) onPick(d); }}
                            aria-label={format(d, 'EEEE, MMMM d')} aria-pressed={isSameDay(d, anchor)}
                        >
                            <span className="mx-cal-sd-dow">{format(d, 'EEEEE')}</span>
                            <span className="mx-cal-sd-num">{format(d, 'd')}</span>
                            <span className="mx-cal-sd-dots" aria-hidden="true">
                                {dots.map((x, i) => <i key={i} className={`gl-c-${x.c}${x.done ? ' is-done' : ''}`} />)}
                                {more && <b />}
                            </span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
