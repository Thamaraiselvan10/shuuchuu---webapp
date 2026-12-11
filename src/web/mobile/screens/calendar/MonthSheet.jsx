// WEB-ONLY. Month overview as a sheet: a dot grid (the dense desktop MonthGrid does not fit a phone). Tap a day to open it,
// swipe or use the arrows to change month. Shows holiday / rest / day-load marks like MonthGrid.
import React, { useMemo, useRef } from 'react';
import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, isToday, startOfMonth, startOfWeek } from 'date-fns';
import { ChevronLeft, ChevronRight } from '../../../../components/icons';
import { Sheet } from '../../components/Sheet';
import { WEEK, dayKey } from '../../../../utils/calendarInsights';
import { dotsFor } from './WeekStrip';

export const monthDays = (cursor) => eachDayOfInterval({ start: startOfWeek(startOfMonth(cursor), WEEK), end: endOfWeek(endOfMonth(cursor), WEEK) });

export default function MonthSheet({ open, onClose, cursor, setCursor, anchor, model, onPick }) {
    const days = useMemo(() => monthDays(cursor), [cursor]);
    const start = useRef(null);
    const dow = days.slice(0, 7).map((d) => format(d, 'EEEEE'));
    const down = (e) => { start.current = { x: e.clientX, y: e.clientY }; };
    const up = (e) => {
        const s = start.current; start.current = null;
        if (!s) return;
        const dx = e.clientX - s.x; const dy = e.clientY - s.y;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) setCursor((c) => addMonths(c, dx < 0 ? 1 : -1));
    };
    return (
        <Sheet open={open} onClose={onClose} title="Month" detents={['auto']}>
            <div className="mx-cal-month" onPointerDown={down} onPointerUp={up}>
                <div className="mx-cal-month-nav">
                    <button type="button" className="mx-iconbtn" aria-label="Previous month" onClick={() => setCursor((c) => addMonths(c, -1))}><ChevronLeft size={22} /></button>
                    <strong>{format(cursor, 'MMMM yyyy')}</strong>
                    <button type="button" className="mx-iconbtn" aria-label="Next month" onClick={() => setCursor((c) => addMonths(c, 1))}><ChevronRight size={22} /></button>
                </div>
                <div className="mx-cal-month-dow">{dow.map((d, i) => <span key={i}>{d}</span>)}</div>
                <div className="mx-cal-month-grid">
                    {days.map((d) => {
                        const k = dayKey(d);
                        const { dots, more } = dotsFor(model, d, 3);
                        const holiday = model.holidaysByDay.get(k);
                        const rest = (model.restByDay.get(k) || []).some((r) => r.all_day);
                        const load = model.loadByDay.get(k);
                        return (
                            <button
                                key={k} type="button"
                                className={`mx-cal-md${isSameMonth(d, cursor) ? '' : ' is-out'}${isToday(d) ? ' is-today' : ''}${isSameDay(d, anchor) ? ' is-sel' : ''}${rest ? ' is-rest' : ''}${holiday ? ' is-holiday' : ''}`}
                                onClick={() => onPick(d)} aria-label={`${format(d, 'EEEE, MMMM d')}${holiday ? `, ${holiday}` : ''}${rest ? ', rest day' : ''}`}
                            >
                                <span className="mx-cal-md-num">{format(d, 'd')}</span>
                                <span className="mx-cal-sd-dots" aria-hidden="true">
                                    {dots.map((x, i) => <i key={i} className={`gl-c-${x.c}${x.done ? ' is-done' : ''}`} />)}
                                    {more && <b />}
                                </span>
                                {load && load.planned > 0 && <span className={`mx-cal-md-load${load.over ? ' is-over' : ''}`} aria-hidden="true"><span style={{ width: `${Math.min(100, load.ratio * 100)}%` }} /></span>}
                            </button>
                        );
                    })}
                </div>
                <div className="mx-cal-month-foot">
                    <button type="button" className="mx-btn mx-btn-ghost" onClick={() => setCursor(new Date())}>This month</button>
                </div>
            </div>
        </Sheet>
    );
}
