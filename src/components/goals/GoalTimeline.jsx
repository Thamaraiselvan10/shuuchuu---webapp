import React, { useMemo } from 'react';
import { addMonths, startOfMonth, format, parseISO, isValid, differenceInCalendarDays } from 'date-fns';
import { colorOf, goalStatus } from '../../utils/goalInsights';
import { Emoji } from '../icons/Emoji';

const toDate = (v) => {
    if (!v) return null;
    const d = parseISO(v);
    return isValid(d) ? d : null;
};

/**
 * Timeline view: one lane per goal on a months axis, from start to target
 * date, milestones as diamonds, and a "today" line. Long goals need to be
 * seen against time, not just as cards.
 */
const GoalTimeline = ({ goals, milestones, onOpen }) => {
    const today = new Date();

    const { start, end, months } = useMemo(() => {
        let min = addMonths(today, -1);
        let max = addMonths(today, 5);
        goals.forEach(g => {
            const s = toDate(g.start_date) || toDate(g.created_at);
            const e = toDate(g.deadline);
            if (s && s < min) min = s;
            if (e && e > max) max = e;
        });
        milestones.forEach(m => {
            const d = toDate(m.deadline);
            if (d && d > max) max = d;
        });
        const s = startOfMonth(min);
        const e = startOfMonth(addMonths(max, 1));
        const list = [];
        for (let d = s; d < e; d = addMonths(d, 1)) list.push(d);
        return { start: s, end: e, months: list };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [goals, milestones]);

    const span = Math.max(1, differenceInCalendarDays(end, start));
    const pct = (d) => `${Math.min(100, Math.max(0, (differenceInCalendarDays(d, start) / span) * 100))}%`;

    if (goals.length === 0) return null;

    return (
        <div className="gl-tl" role="list">
            <div className="gl-tl-row gl-tl-head">
                <div className="gl-tl-label" />
                <div className="gl-tl-track">
                    {months.map(m => (
                        <span key={m.toISOString()} className="gl-tl-month" style={{ left: pct(m) }}>
                            {format(m, months.length > 14 ? 'MMM yy' : 'MMM')}
                        </span>
                    ))}
                </div>
            </div>

            {goals.map(g => {
                const s = toDate(g.start_date) || toDate(g.created_at) || today;
                const e = toDate(g.deadline);
                const own = milestones.filter(m => m.goal_id === g.id && toDate(m.deadline));
                const status = goalStatus(g);
                const late = e && e < today && status !== 'achieved';
                return (
                    <div
                        key={g.id}
                        role="listitem"
                        className={`gl-tl-row gl-c-${colorOf(g)}`}
                        onClick={() => onOpen(g)}
                        onKeyDown={(ev) => { if (ev.key === 'Enter') onOpen(g); }}
                        tabIndex={0}
                    >
                        <div className="gl-tl-label">
                            <span aria-hidden="true"><Emoji e={status === 'achieved' ? '🏆' : (g.emoji || '🎯')} /></span>
                            <span className="gl-tl-title" title={g.title}>{g.title}</span>
                        </div>
                        <div className="gl-tl-track">
                            {months.map(m => <span key={m.toISOString()} className="gl-tl-grid" style={{ left: pct(m) }} />)}
                            <span
                                className={`gl-tl-bar ${e ? '' : 'is-open'} ${late ? 'is-late' : ''}`}
                                style={{ left: pct(s), width: `calc(${pct(e || end)} - ${pct(s)})` }}
                                title={e ? `${format(s, 'MMM d')} → ${format(e, 'MMM d, yyyy')}` : 'No target date'}
                            />
                            {own.map(m => (
                                <span
                                    key={m.id}
                                    className={`gl-tl-ms ${m.status === 'completed' ? 'is-done' : ''}`}
                                    style={{ left: pct(toDate(m.deadline)) }}
                                    title={`${m.title} · ${format(toDate(m.deadline), 'MMM d')}`}
                                />
                            ))}
                        </div>
                    </div>
                );
            })}

            <div className="gl-tl-today-wrap" aria-hidden="true">
                <div className="gl-tl-label" />
                <div className="gl-tl-track">
                    <span className="gl-tl-today" style={{ left: pct(today) }}><em>Today</em></span>
                </div>
            </div>
        </div>
    );
};

export default GoalTimeline;
