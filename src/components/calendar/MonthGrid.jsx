import React, { useState } from 'react';
import { format, isSameMonth, isToday } from 'date-fns';
import { CheckCircle2, Moon, PartyPopper, Sparkles } from '../icons';
import { WEEK, dayKey, fmtTime } from '../../utils/calendarInsights';
import ItemGlyph from './ItemGlyph';
import MorePopover from './MorePopover';
import SproutIcon from '../SproutIcon';

const MAX_ITEMS = 3;
const DOW_MON = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const dowLabels = () => (WEEK.weekStartsOn === 0 ? ['Sun', ...DOW_MON.slice(0, 6)] : DOW_MON);

/**
 * Month overview. Each cell: date, a quiet holiday / fresh-start mark, up to 3 items
 * (habits are one chip with the sprout and "done/total"), "+N more", and a thin load bar.
 * Click a day to open it; drop a task on a day to plan it into that day's first free slot.
 */
const MonthGrid = ({ days, anchor, timedByDay, allDayByDay, loadByDay, holidaysByDay, freshByDay, restByDay, onPickDay, onItemClick, onDropExternal }) => {
    const [more, setMore] = useState(null); // { rect, title, items }
    return (
        <div className="cl-month">
            <div className="cl-month-head">{dowLabels().map(d => <span key={d}>{d}</span>)}</div>
            <div className="cl-month-grid" style={{ gridTemplateRows: `repeat(${days.length / 7}, minmax(108px, 1fr))` }}>
                {days.map(d => {
                    const k = dayKey(d);
                    const all = [...(allDayByDay.get(k) || []), ...(timedByDay.get(k) || [])];
                    // The habits chip is a small badge in the day's top right corner, not a row among the items.
                    const habit = all.find(i => i.kind === 'habits');
                    const items = all.filter(i => i.kind !== 'habits');
                    const taskItems = items.filter(i => i.kind === 'task' || i.kind === 'due');
                    // Show 3, or all 4 when only one would be hidden (a "+1 more" row saves nothing).
                    const shown = items.length > MAX_ITEMS + 1 ? items.slice(0, MAX_ITEMS) : items;
                    const hidden = items.slice(shown.length);
                    const load = loadByDay.get(k);
                    const holiday = holidaysByDay.get(k);
                    const fresh = freshByDay.get(k);
                    const rest = (restByDay.get(k) || []).some(r => r.all_day);
                    return (
                        <div
                            key={k}
                            className={`cl-mcell ${isSameMonth(d, anchor) ? '' : 'is-out'} ${isToday(d) ? 'is-today' : ''} ${rest ? 'is-rest' : ''} ${d.getDay() % 6 === 0 ? 'is-weekend' : ''}`}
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
                                {holiday ? <span className="cl-mcell-mark" title={holiday}><PartyPopper size={10} /> {holiday}</span>
                                    : rest ? <span className="cl-mcell-mark"><Moon size={10} /> Rest</span>
                                        : fresh ? <span className="cl-mcell-mark is-fresh" title={fresh}><Sparkles size={10} /> {fresh}</span> : null}
                                {(habit || taskItems.length > 0) && (
                                    <span className="cl-mbadges">
                                        {taskItems.length > 0 && (
                                            <button
                                                type="button" className="cl-mhabit cl-mtask"
                                                onClick={(e) => { e.stopPropagation(); setMore({ rect: e.currentTarget.getBoundingClientRect(), title: `Tasks, ${format(d, 'EEE, MMM d')}`, items: taskItems }); }}
                                                title={`${taskItems.length} ${taskItems.length === 1 ? 'task' : 'tasks'}`} aria-label={`${taskItems.length} tasks`}
                                            >
                                                <CheckCircle2 size={11} /> {taskItems.length}
                                            </button>
                                        )}
                                        {habit && (
                                            <button
                                                type="button" className={`cl-mhabit gl-c-${habit.color || 'teal'}`}
                                                onClick={(e) => { e.stopPropagation(); onItemClick(habit, e.currentTarget.getBoundingClientRect()); }}
                                                title={habit.tooltip || `Habits done / scheduled: ${habit.short}`} aria-label={`Habits ${habit.short}`}
                                            >
                                                <SproutIcon size={11} /> {habit.short}
                                            </button>
                                        )}
                                    </span>
                                )}
                            </div>
                            <div className="cl-mcell-items">
                                {shown.map(it => (
                                    <button
                                        key={it.id}
                                        type="button"
                                        className={`cl-mitem cl-k-${it.kind} gl-c-${it.color || 'blue'} ${it.allDay ? 'is-allday' : ''} ${it.done ? 'is-done' : ''} ${it.late ? 'is-late' : ''}`}
                                        onClick={(e) => { e.stopPropagation(); onItemClick(it, e.currentTarget.getBoundingClientRect()); }}
                                        title={it.tooltip || it.title}
                                    >
                                        {!it.allDay && <span className="cl-mitem-time">{fmtTime(it.start)}</span>}
                                        <ItemGlyph item={it} />
                                        <span className="cl-mitem-text">{it.short || it.label || it.title}</span>
                                    </button>
                                ))}
                                {hidden.length > 0 && (
                                    <button
                                        type="button"
                                        className="cl-more"
                                        onClick={(e) => { e.stopPropagation(); setMore({ rect: e.currentTarget.getBoundingClientRect(), title: format(d, 'EEE, MMM d'), items }); }}
                                    >
                                        +{hidden.length} more
                                    </button>
                                )}
                            </div>
                            <div className="cl-mcell-foot">
                                {load && load.planned > 0 && (
                                    <span className={`cl-mload ${load.over ? 'is-over' : ''}`} title="How full this day is (planned time against your working hours)"><span style={{ width: `${Math.min(100, load.ratio * 100)}%` }} /></span>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
            <div className="cl-month-legend" aria-label="Legend">
                <span><SproutIcon size={13} /> Habits done / scheduled</span>
                <span className="is-due"><ItemGlyph item={{ kind: 'due' }} size={13} /> Task due</span>
                <span><i className="cl-lg-dot" /> Timed event or task</span>
                <span><i className="cl-lg-bar" /> Day load</span>
            </div>
            {more && <MorePopover rect={more.rect} title={more.title} items={more.items} onItemClick={onItemClick} onClose={() => setMore(null)} />}
        </div>
    );
};

export default MonthGrid;
