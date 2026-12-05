import React from 'react';
import { format, isSameMonth, isToday } from 'date-fns';
import { WEEK, dayKey, fmtTime } from '../../utils/calendarInsights';

const MAX_ITEMS = 3;
const DOW_MON = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const dowLabels = () => (WEEK.weekStartsOn === 0 ? ['Sun', ...DOW_MON.slice(0, 6)] : DOW_MON);

/**
 * Month overview. Each cell: date, holiday or fresh-start mark, up to 3 items,
 * habit dots, and a thin load bar. Click a day to open it; drop a task on a
 * day to plan it into that day's first free slot.
 */
const MonthGrid = ({ days, anchor, timedByDay, allDayByDay, habitDotsByDay, loadByDay, holidaysByDay, freshByDay, restByDay, onPickDay, onItemClick, onDropExternal }) => (
    <div className="cl-month">
        <div className="cl-month-head">{dowLabels().map(d => <span key={d}>{d}</span>)}</div>
        <div className="cl-month-grid" style={{ gridTemplateRows: `repeat(${days.length / 7}, minmax(108px, 1fr))` }}>
            {days.map(d => {
                const k = dayKey(d);
                const items = [...(allDayByDay.get(k) || []), ...(timedByDay.get(k) || [])];
                const extra = items.length - MAX_ITEMS;
                const load = loadByDay.get(k);
                const dots = habitDotsByDay.get(k) || [];
                const holiday = holidaysByDay.get(k);
                const fresh = freshByDay.get(k);
                const rest = (restByDay.get(k) || []).some(r => r.all_day);
                return (
                    <div
                        key={k}
                        className={`cl-mcell ${isSameMonth(d, anchor) ? '' : 'is-out'} ${isToday(d) ? 'is-today' : ''} ${rest ? 'is-rest' : ''}`}
                        onClick={() => onPickDay(d)}
                        onDragOver={(e) => { if (e.dataTransfer.types.includes('application/x-shuuchuu')) { e.preventDefault(); e.currentTarget.classList.add('is-drop'); } }}
                        onDragLeave={(e) => e.currentTarget.classList.remove('is-drop')}
                        onDrop={(e) => {
                            e.currentTarget.classList.remove('is-drop');
                            const raw = e.dataTransfer.getData('application/x-shuuchuu');
                            if (raw) { e.preventDefault(); onDropExternal(JSON.parse(raw), d, { fitInDay: true }); }
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => { if (e.key === 'Enter') onPickDay(d); }}
                        aria-label={format(d, 'EEEE, MMMM d')}
                    >
                        <div className="cl-mcell-top">
                            <span className="cl-mcell-num">{format(d, 'd')}</span>
                            {holiday ? <span className="cl-mcell-mark" title={holiday}>🎉 {holiday}</span>
                                : rest ? <span className="cl-mcell-mark">🌙 Rest</span>
                                    : fresh ? <span className="cl-mcell-mark is-fresh">✨ {fresh}</span> : null}
                        </div>
                        <div className="cl-mcell-items">
                            {items.slice(0, MAX_ITEMS).map(it => (
                                <button
                                    key={it.id}
                                    type="button"
                                    className={`cl-mitem cl-k-${it.kind} gl-c-${it.color || 'blue'} ${it.allDay ? 'is-allday' : ''} ${it.done ? 'is-done' : ''} ${it.late ? 'is-late' : ''}`}
                                    onClick={(e) => { e.stopPropagation(); onItemClick(it, e.currentTarget.getBoundingClientRect()); }}
                                    title={it.title}
                                >
                                    {!it.allDay && <span className="cl-mitem-time">{fmtTime(it.start)}</span>}
                                    {it.emoji && <span aria-hidden="true">{it.emoji}</span>}
                                    <span className="cl-mitem-text">{it.label || it.title}</span>
                                </button>
                            ))}
                            {extra > 0 && <span className="cl-more">+{extra} more</span>}
                        </div>
                        <div className="cl-mcell-foot">
                            {dots.length > 0 && (
                                <span className="cl-dots" title={`Habits: ${dots.filter(x => x.done).length} of ${dots.length} done`}>
                                    {dots.slice(0, 6).map(dt => <span key={dt.id} className={`gl-c-${dt.color} ${dt.done ? 'is-on' : ''}`} />)}
                                </span>
                            )}
                            {load && load.planned > 0 && (
                                <span className={`cl-mload ${load.over ? 'is-over' : ''}`}><span style={{ width: `${Math.min(100, load.ratio * 100)}%` }} /></span>
                            )}
                        </div>
                    </div>
                );
            })}
        </div>
    </div>
);

export default MonthGrid;
