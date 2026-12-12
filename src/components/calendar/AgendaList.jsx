import React from 'react';
import { format, isToday, isTomorrow } from 'date-fns';
import { PartyPopper, CalendarDays as CalIcon } from '../icons';
import { dayKey, fmtRange } from '../../utils/calendarInsights';
import ItemGlyph from './ItemGlyph';
import SproutIcon from '../SproutIcon';

/** Agenda: the next days as a simple list. Good for a quick scan. */
const rowLabel = (it) => it.kind === 'due' ? 'Due' : it.kind === 'target' ? 'Goal' : it.kind === 'milestone' ? 'Step' : it.allDay ? 'All day' : fmtRange(it.start, it.end);

const AgendaList = ({ days, timedByDay, allDayByDay, holidaysByDay, onItemClick, onPickDay }) => {
    const rows = days.map(d => {
        const k = dayKey(d);
        const all = [...(allDayByDay.get(k) || []), ...(timedByDay.get(k) || [])];
        const habits = all.find(i => i.kind === 'habits');
        return { d, k, items: all.filter(i => i.kind !== 'habits'), habits: isToday(d) ? habits : null, holiday: holidaysByDay.get(k) };
    });
    const visible = rows.filter(r => r.items.length || r.habits || isToday(r.d));
    if (!rows.some(r => r.items.length)) {
        return (
            <div className="gl-empty">
                <span className="gl-empty-icon"><CalIcon size={32} /></span>
                <h3>A clear stretch</h3>
                <p>Nothing planned in the next two weeks. Drag something from "To plan" into a day, or add an event.</p>
            </div>
        );
    }
    return (
        <div className="cl-agenda">
            {visible.map(r => (
                <section key={r.k} className={`cl-ag-day ${isToday(r.d) ? 'is-today' : ''}`}>
                    <button type="button" className="cl-ag-date" onClick={() => onPickDay(r.d)}>
                        <strong>{isToday(r.d) ? 'Today' : isTomorrow(r.d) ? 'Tomorrow' : format(r.d, 'EEEE')}</strong>
                        <span>{format(r.d, 'MMM d')}</span>
                        {r.holiday && <em><PartyPopper size={12} /> {r.holiday}</em>}
                    </button>
                    <ul>
                        {r.items.map(it => (
                            <li key={it.id}>
                                <button type="button" className={`cl-ag-item gl-c-${it.color || 'blue'} ${it.done ? 'is-done' : ''} ${it.late ? 'is-late' : ''}`} onClick={(e) => onItemClick(it, e.currentTarget.getBoundingClientRect())}>
                                    <span className="cl-ag-time">{rowLabel(it)}</span>
                                    <span className="cl-ag-dot" />
                                    <span className="cl-ag-title"><ItemGlyph item={it} size={13} /> {it.label || it.title}</span>
                                    {it.sub && <span className="cl-ag-sub">{it.sub}</span>}
                                </button>
                            </li>
                        ))}
                        {r.habits && (
                            <li>
                                <button type="button" className="cl-ag-item cl-ag-habits" onClick={(e) => onItemClick(r.habits, e.currentTarget.getBoundingClientRect())}>
                                    <span className="cl-ag-time" />
                                    <SproutIcon size={13} />
                                    <span className="cl-ag-title">{r.habits.label}</span>
                                </button>
                            </li>
                        )}
                        {r.items.length === 0 && !r.habits && <li className="cl-ag-empty">Nothing planned.</li>}
                    </ul>
                </section>
            ))}
        </div>
    );
};

export default AgendaList;
