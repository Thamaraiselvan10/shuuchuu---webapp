import React from 'react';
import { format, isToday, isTomorrow } from 'date-fns';
import { PartyPopper, CalendarDays as CalIcon } from 'lucide-react';
import { dayKey, fmtRange } from '../../utils/calendarInsights';
import ItemGlyph from './ItemGlyph';

/** Agenda: the next days as a simple list. Good for a quick scan. */
const AgendaList = ({ days, timedByDay, allDayByDay, holidaysByDay, onItemClick, onPickDay }) => {
    const rows = days.map(d => {
        const k = dayKey(d);
        return { d, k, allDay: allDayByDay.get(k) || [], timed: timedByDay.get(k) || [], holiday: holidaysByDay.get(k) };
    });
    const anything = rows.some(r => r.allDay.length || r.timed.length);
    if (!anything) {
        return (
            <div className="gl-empty">
                <span className="gl-empty-icon"><CalIcon size={32} /></span>
                <h3>A clear stretch</h3>
                <p>Nothing planned in the next two weeks. Plan your week, or drag something from "To plan" into a day.</p>
            </div>
        );
    }
    return (
        <div className="cl-agenda">
            {rows.filter(r => r.allDay.length || r.timed.length || isToday(r.d)).map(r => (
                <section key={r.k} className={`cl-ag-day ${isToday(r.d) ? 'is-today' : ''}`}>
                    <button type="button" className="cl-ag-date" onClick={() => onPickDay(r.d)}>
                        <strong>{isToday(r.d) ? 'Today' : isTomorrow(r.d) ? 'Tomorrow' : format(r.d, 'EEEE')}</strong>
                        <span>{format(r.d, 'MMM d')}</span>
                        {r.holiday && <em><PartyPopper size={12} /> {r.holiday}</em>}
                    </button>
                    <ul>
                        {[...r.allDay, ...r.timed].map(it => (
                            <li key={it.id}>
                                <button type="button" className={`cl-ag-item gl-c-${it.color || 'blue'} ${it.done ? 'is-done' : ''} ${it.late ? 'is-late' : ''}`} onClick={(e) => onItemClick(it, e.currentTarget.getBoundingClientRect())}>
                                    <span className="cl-ag-time">{it.allDay ? 'All day' : fmtRange(it.start, it.end)}</span>
                                    <span className="cl-ag-dot" />
                                    <span className="cl-ag-title"><ItemGlyph item={it} size={13} /> {it.label || it.title}</span>
                                    {it.sub && <span className="cl-ag-sub">{it.sub}</span>}
                                </button>
                            </li>
                        ))}
                        {r.allDay.length + r.timed.length === 0 && <li className="cl-ag-empty">Nothing planned.</li>}
                    </ul>
                </section>
            ))}
        </div>
    );
};

export default AgendaList;
