import React, { useContext, useMemo, useRef, useState } from 'react';
import { addDays, format } from 'date-fns';
import { ArrowRight, Clock, Flag, MoreHorizontal, Plus } from '../icons';
import CategoryIcon from '../CategoryIcon';
import { dayKey, formatMinutes } from '../../utils/taskInsights';
import { sortTasks, taskDay } from '../../utils/taskPlan';
import { fmtDuration, fmtTime, hmToMinutes } from '../../utils/calendarInsights';
import { SortContext } from './TaskLists';

/*
 * TASK-20: Planned later as day columns (a planner week): the next 7 days side by side, then "Later".
 * Each column: the day, planned time and what is left of the working hours (Settings > Calendar),
 * its tasks (timed first, by time) and "+ Add" for that day. Drag a card to another day to move it,
 * keeping its time; the Plan menu does the same from the keyboard.
 */

const DAYS = 7;
const minutesOf = (t) => Number(t.planned_minutes) || Number(t.estimated_minutes) || 0;

const orderColumn = (tasks, sortBy) => {
    const timed = tasks.filter(t => t.planned_start).sort((a, b) => new Date(a.planned_start) - new Date(b.planned_start));
    return [...timed, ...sortTasks(tasks.filter(t => !t.planned_start), sortBy)];
};

const Card = ({ task, category, showDay, onOpen, onComplete, onMore }) => {
    const p = Number(task.priority) || 0;
    const mins = minutesOf(task);
    const time = task.planned_start ? fmtTime(new Date(task.planned_start)) : null;
    const dayLabel = showDay ? format(new Date(`${taskDay(task)}T12:00:00`), 'EEE d MMM') : null;
    return (
        <li
            className="tk-pc"
            draggable
            onDragStart={(e) => { e.dataTransfer.setData('text/x-task-id', task.id); e.dataTransfer.effectAllowed = 'move'; }}
            onContextMenu={(e) => onMore(e, task)}
            onClick={(e) => { if (!e.target.closest('button')) onOpen(task); }}
        >
            <button type="button" className="tk-check tk-pc-check" onClick={() => onComplete(task)} aria-label={`Mark "${task.title}" done`} />
            <span className="tk-pc-main">
                <button type="button" className="tk-pc-title" onClick={() => onOpen(task)} title={task.title}>{task.title}</button>
                {(time || dayLabel || mins > 0 || category || p === 2) && (
                    <span className="tk-pc-meta">
                        {dayLabel && <span>{dayLabel}</span>}
                        {time && <span className="tk-pc-time"><Clock size={11} /> {time}</span>}
                        {mins > 0 && <span>{formatMinutes(mins)}</span>}
                        {p === 2 && <span className="tk-pc-high"><Flag size={10} strokeWidth={2.5} /> High</span>}
                        {category && <span className="tk-pc-cat"><CategoryIcon value={category.icon} category={category} size={12} /> {category.name}</span>}
                    </span>
                )}
            </span>
            <button
                type="button" className="tk-icon-btn tk-pc-more" aria-label={`More actions for "${task.title}"`} title="More"
                onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onMore({ preventDefault: () => {}, rect: r, clientX: r.left, clientY: r.bottom + 4 }, task); }}
            >
                <MoreHorizontal size={15} />
            </button>
        </li>
    );
};

const QuickAdd = ({ label, onAdd }) => {
    const [open, setOpen] = useState(false);
    const [text, setText] = useState('');
    const ref = useRef(null);
    const submit = async () => {
        const v = text.trim();
        if (!v) { setOpen(false); return; }
        await onAdd(v);
        setText('');
        ref.current?.focus();
    };
    if (!open) {
        return (
            <button type="button" className="tk-pcol-add" onClick={() => setOpen(true)} aria-label={`Add a task for ${label}`}>
                <Plus size={14} strokeWidth={2.5} /> Add
            </button>
        );
    }
    return (
        <input
            ref={ref}
            autoFocus
            className="tk-pcol-input"
            value={text}
            placeholder="Task name, then Enter"
            aria-label={`New task for ${label}`}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
                if (e.key === 'Enter') { e.preventDefault(); submit(); }
                if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setText(''); setOpen(false); }
            }}
            onBlur={() => { if (!text.trim()) setOpen(false); }}
        />
    );
};

const PlannedBoard = ({ days, now, categoriesByName, rowProps, workStart = '09:00', workEnd = '18:00', onAdd, onMove, onViewSchedule }) => {
    const sortBy = useContext(SortContext);
    const [over, setOver] = useState(null);
    const workday = Math.max(0, hmToMinutes(workEnd) - hmToMinutes(workStart)); // working hours, Settings > Calendar

    const { columns, later } = useMemo(() => {
        const byKey = new Map(days.map(d => [d.key, d.tasks]));
        const cols = Array.from({ length: DAYS }, (_, i) => {
            const d = addDays(now, i + 1);
            const key = dayKey(d);
            return { key, date: d, tasks: orderColumn(byKey.get(key) || [], sortBy) };
        });
        const last = cols[cols.length - 1].key;
        const rest = days.filter(d => d.key > last).flatMap(d => orderColumn(d.tasks, sortBy));
        return { columns: cols, later: rest };
    }, [days, now, sortBy]);

    const total = columns.reduce((n, c) => n + c.tasks.length, 0) + later.length;

    const dropProps = (key) => ({
        onDragOver: (e) => { if (key && e.dataTransfer.types.includes('text/x-task-id')) { e.preventDefault(); setOver(key); } },
        onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(o => (o === key ? null : o)); },
        onDrop: (e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData('text/x-task-id'); if (id && key) onMove(id, key); },
    });

    const cardProps = (t) => ({ task: t, category: categoriesByName[t.category], onOpen: rowProps.onOpen, onComplete: rowProps.onComplete, onMore: rowProps.onMore });

    return (
        <section className="tk-board-wrap" aria-label="Planned later, by day">
            <div className="tk-board-head">
                <h2 className="tk-group-head">Next 7 days <span className="tk-pill">{total}</span></h2>
                <button type="button" className="tk-li-link tk-board-link" onClick={onViewSchedule}>
                    View schedule <ArrowRight size={14} />
                </button>
            </div>
            <div className="tk-board" role="list">
                {columns.map((c, i) => {
                    const planned = c.tasks.reduce((n, t) => n + minutesOf(t), 0);
                    const ratio = workday ? Math.min(1, planned / workday) : 0;
                    const overBy = planned - workday;
                    const free = Math.max(0, workday - planned); // what is left of the working day
                    const label = i === 0 ? 'tomorrow' : format(c.date, 'EEEE d MMMM');
                    return (
                        <section
                            key={c.key} role="listitem"
                            className={`tk-pcol ${over === c.key ? 'is-over' : ''}`}
                            aria-label={`${format(c.date, 'EEEE d MMMM')}, ${c.tasks.length} ${c.tasks.length === 1 ? 'task' : 'tasks'}`}
                            {...dropProps(c.key)}
                        >
                            <header className="tk-pcol-head">
                                <span className="tk-pcol-day">
                                    <span className="tk-pcol-dow">{i === 0 ? 'Tomorrow' : format(c.date, 'EEE')}</span>
                                    <span className="tk-pcol-date">{format(c.date, 'd MMM')}</span>
                                </span>
                                <span className={`tk-pcol-load ${overBy > 0 ? 'is-full' : ''}`}>
                                    {overBy > 0 ? `${fmtDuration(planned)} planned · over by ${fmtDuration(overBy)}` : `${fmtDuration(planned)} planned · ${fmtDuration(free)} free`}
                                </span>
                                <span className="tk-pcol-bar" aria-hidden="true"><span style={{ width: `${ratio * 100}%` }} /></span>
                            </header>
                            {c.tasks.length > 0
                                ? <ul className="tk-pcol-list">{c.tasks.map(t => <Card key={t.id} {...cardProps(t)} />)}</ul>
                                : <p className="tk-pcol-empty">Nothing yet</p>}
                            <QuickAdd label={label} onAdd={(title) => onAdd(title, c.key)} />
                        </section>
                    );
                })}
                {later.length > 0 && (
                    <section role="listitem" className="tk-pcol is-later" aria-label={`Later, ${later.length} tasks`}>
                        <header className="tk-pcol-head">
                            <span className="tk-pcol-day"><span className="tk-pcol-dow">Later</span></span>
                            <span className="tk-pcol-load">After {format(columns[columns.length - 1].date, 'd MMM')}</span>
                        </header>
                        <ul className="tk-pcol-list">{later.map(t => <Card key={t.id} showDay {...cardProps(t)} />)}</ul>
                    </section>
                )}
            </div>
        </section>
    );
};

export default PlannedBoard;
