// WEB-ONLY. "Your year" for touch: the same four-row ribbon as the desktop YearRibbon (same rules from profileInsights),
// wide enough to read and scrolled sideways inside its own box. Tap a day to see it, then open it in Calendar.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import { CalendarDays } from '../../../../components/icons';
import { level, monthMarks, fmtHours } from '../../../../utils/profileInsights';

const ROWS = [['focus', 'Focus'], ['tasks', 'Tasks'], ['habits', 'Habits'], ['diary', 'Diary']];
const CELL = 7;
const ROW_H = 16;
const ROW_GAP = 4;
const OPACITY = [0, 0.32, 0.55, 0.8, 1];
const H = ROWS.length * ROW_H + (ROWS.length - 1) * ROW_GAP;

const dayText = (d) => {
    const parts = [];
    if (d.focus) parts.push(`${fmtHours(d.focus)} focused`);
    if (d.tasks) parts.push(`${d.tasks} task${d.tasks === 1 ? '' : 's'}`);
    if (d.habits) parts.push(`${d.habits} habit check-in${d.habits === 1 ? '' : 's'}`);
    if (d.diary) parts.push('wrote in the Diary');
    return parts.length ? parts.join(', ') : 'Nothing tracked';
};

export default function YearStrip({ days, onOpenDay }) {
    const scroller = useRef(null);
    const [sel, setSel] = useState(null);
    const marks = useMemo(() => monthMarks(days), [days]);
    const activeCount = days.filter(d => d.active).length;
    const W = days.length * CELL;
    const d = sel != null ? days[sel] : null;

    useEffect(() => { const el = scroller.current; if (el) el.scrollLeft = el.scrollWidth; }, [days.length]);

    const pick = (e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const i = Math.floor(((e.clientX - r.left) / r.width) * days.length);
        setSel(Math.min(days.length - 1, Math.max(0, i)));
    };

    return (
        <section className="mx-pf-section" aria-label="Your year">
            <div className="mx-pf-head">
                <h2>Your year</h2>
                <span>{activeCount === 0 ? 'It fills in as you use Shuuchuu.' : `${activeCount} active day${activeCount === 1 ? '' : 's'} in the last 12 months`}</span>
            </div>
            <div className="mx-pf-year">
                <div className="mx-pf-year-labels" style={{ height: H }} aria-hidden="true">
                    {ROWS.map(([k, label], r) => <span key={k} style={{ top: r * (ROW_H + ROW_GAP), height: ROW_H }}>{label}</span>)}
                </div>
                <div className="mx-pf-year-scroll" ref={scroller} tabIndex={0} aria-label="Your year, scroll sideways">
                    <div className="mx-pf-year-plot" style={{ width: W }}>
                        <div className="mx-pf-months" aria-hidden="true">
                            {marks.map(m => <span key={`${m.label}-${m.index}`} style={{ left: m.index * CELL }}>{m.label}</span>)}
                        </div>
                        <div className="mx-pf-year-hit" onClick={pick} role="img"
                            aria-label={`${activeCount} active days in the last year. Focus, tasks, habits and diary shown as four rows.`}>
                            <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
                                {ROWS.map(([src], r) => days.map((day, i) => {
                                    const lv = level(src, day[src]);
                                    return <rect key={`${src}-${i}`} className={`pf-cell pf-s-${src} ${lv ? '' : 'is-off'}`} x={i * CELL} y={r * (ROW_H + ROW_GAP)} width={CELL - 1.2} height={ROW_H} rx="1.5" fillOpacity={lv ? OPACITY[lv] : undefined} />;
                                }))}
                            </svg>
                            {sel != null && <span className="mx-pf-year-line" style={{ left: sel * CELL, width: CELL - 1.2 }} />}
                        </div>
                    </div>
                </div>
            </div>
            <ul className="pf-legend mx-pf-legend" aria-hidden="true">
                {ROWS.map(([k, label]) => <li key={k}><i className={`pf-key pf-s-${k}`} />{label}</li>)}
                <li className="pf-legend-note">Darker means more that day.</li>
            </ul>
            <div className="mx-pf-day" aria-live="polite">
                {d ? (
                    <>
                        <div className="mx-pf-day-text">
                            <strong>{format(d.date, 'EEE, d MMM yyyy')}</strong>
                            <span>{dayText(d)}</span>
                        </div>
                        <button type="button" className="mx-btn mx-btn-soft" onClick={() => onOpenDay(d.key)}><CalendarDays size={16} /> Open day</button>
                    </>
                ) : (
                    <span className="mx-pf-day-hint">Tap a day to see what happened, then open it in Calendar.</span>
                )}
            </div>
        </section>
    );
}
