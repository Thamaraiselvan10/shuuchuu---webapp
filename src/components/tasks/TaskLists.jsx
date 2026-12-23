import React, { createContext, useContext, useState } from 'react';
import {
    CalendarClock, Check, ChevronDown, Clock, Flag, ListChecks, Sun, Hourglass, Layers, MoreHorizontal, PartyPopper, Pin, Play, Plus, RotateCcw, Sunrise, Target, X, Zap,
} from '../icons';
import CategoryIcon from '../CategoryIcon';
import TaskNoteBadge from './TaskNoteBadge';
import { useSubtaskCount } from '../../hooks/useSubtaskCount';
import { subtaskService, refreshSubtaskCounts } from '../../services/subtaskService';
import { sortTasks } from '../../utils/taskPlan';
import { describeDue, formatClock, formatMinutes } from '../../utils/taskInsights';

/*
 * TASK-13: the plain task lists behind the three tabs (Inbox, Today, Planned later). No cards: a quiet heading
 * and rows. One row style everywhere: tick, title, a quiet line (category, due, estimate), and actions that
 * show on hover or focus. Long lists show 8 rows, then "Show N more".
 */

const SHOWN = 8;
const SUBS_SHOWN = 5; // TASK-25: subtasks shown under a row before "N more"

/** TASK-25: open subtasks first (in their own order), finished ones below. */
const openFirst = (items) => [...items.filter(s => !Number(s.is_done)), ...items.filter(s => Number(s.is_done))];

/** TASK-16: the chosen sort order, read by every group so each section follows it. */
export const SortContext = createContext('due');

export const TaskRow = ({ task, category, now, onComplete, onToday, onPlan, onMore, onFocus, onOpen, showToday = true }) => {
    const due = describeDue(task, now);
    const subs = useSubtaskCount(task.id);
    const [subsOpen, setSubsOpen] = useState(false);
    const subItems = subs ? openFirst(subs.items) : [];
    const hiddenSubs = Math.max(0, subItems.length - SUBS_SHOWN);
    const p = Number(task.priority) || 0;
    return (
        <li
            className={`tk-li is-openable ${p === 2 ? 'p2' : p === 1 ? 'p1' : ''}`}
            onContextMenu={(e) => onMore(e, task)}
            onClick={(e) => { if (!e.target.closest('button, a, input, textarea')) onOpen?.(task); }}
        >
            <button type="button" className="tk-check" onClick={() => onComplete(task)} aria-label={`Mark "${task.title}" done`} />
            <span
                className="tk-li-main" role="button" tabIndex={0} aria-label={`Open details: ${task.title}`}
                onClick={() => onOpen?.(task)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.(task); } }}
            >
                <span className="tk-li-title" title={task.title}>{task.title}</span>
                {(category || due || task.estimated_minutes > 0 || task.status === 'progress' || p === 2 || subs) && (
                    <span className="tk-li-meta">
                        {task.status === 'progress' && <span className="tk-meta tk-meta-active">In progress</span>}
                        <span className={`tk-meta tk-meta-p${p}`}><Flag size={11} strokeWidth={2.5} /> {p === 2 ? 'High' : p === 1 ? 'Medium' : 'Low'}</span>
                        {category && <span className="tk-meta"><CategoryIcon value={category.icon} category={category} size={14} /> {category.name}</span>}
                        {due && <span className={`tk-meta ${due.tone === 'past' ? 'tk-due-past' : due.tone === 'soon' ? 'tk-due-soon' : ''}`}>{due.text}</span>}
                        {task.estimated_minutes > 0 && <span className="tk-meta">{formatMinutes(task.estimated_minutes)}</span>}
                        {subs && <span className="tk-meta" title="Subtasks done"><ListChecks size={13} /> {subs.done}/{subs.total}</span>}
                        <TaskNoteBadge taskId={task.id} className="tk-meta tk-note-badge" />
                    </span>
                )}
            </span>
            <span className="tk-li-actions">
                {onFocus && (
                    <button type="button" className="tk-li-btn is-focus" onClick={() => onFocus(task)} aria-label={`Start a focus session on "${task.title}"`} title="Start a focus session">
                        <Play size={12} fill="currentColor" /> Focus
                    </button>
                )}
                <button
                    type="button" className="tk-li-btn" aria-label={`Plan "${task.title}": pick a day`}
                    onClick={(e) => onPlan(e, task)}
                >
                    <CalendarClock size={14} /> Plan
                </button>
                {showToday && (
                    <button type="button" className="tk-icon-btn" onClick={() => onToday(task)} aria-label={`Add "${task.title}" to today`} title="Do it today">
                        <Sun size={15} />
                    </button>
                )}
                <button
                    type="button" className="tk-icon-btn" aria-label={`More actions for "${task.title}"`} title="More"
                    onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onMore({ preventDefault: () => {}, rect: r, clientX: r.left, clientY: r.bottom + 4 }, task); }}
                >
                    <MoreHorizontal size={16} />
                </button>
            </span>
            {subItems.length > 0 && (
                <ul className="tk-li-branch" id={`tk-subs-${task.id}`} aria-label={`Subtasks of ${task.title}`}>
                    {(subsOpen ? subItems : subItems.slice(0, SUBS_SHOWN)).map((s) => (
                        <li key={s.id} className={`tk-li-bitem ${Number(s.is_done) ? 'is-done' : ''}`}>
                            <button
                                type="button" className={`tk-check is-small ${Number(s.is_done) ? 'is-on' : ''}`} aria-pressed={Boolean(Number(s.is_done))}
                                aria-label={`Mark "${s.title}" ${Number(s.is_done) ? 'not done' : 'done'}`}
                                onClick={async () => { await subtaskService.update(s.id, { is_done: Number(s.is_done) ? 0 : 1 }); refreshSubtaskCounts(); }}
                            >{Number(s.is_done) ? <Check size={10} strokeWidth={3} /> : null}</button>
                            <span className="tk-li-btitle">{s.title}</span>
                        </li>
                    ))}
                    {hiddenSubs > 0 && (
                        <li className="tk-li-bitem">
                            <button
                                type="button" className={`tk-li-bmore ${subsOpen ? 'is-open' : ''}`} aria-expanded={subsOpen} aria-controls={`tk-subs-${task.id}`}
                                onClick={() => setSubsOpen(o => !o)}
                            >
                                {subsOpen ? 'Show fewer' : `${hiddenSubs} more`} <ChevronDown size={13} strokeWidth={2.5} />
                            </button>
                        </li>
                    )}
                </ul>
            )}
        </li>
    );
};

/** A heading (optional) and a list of rows, with "Show N more". */
export const TaskGroup = ({ title, hint, tone, tasks, categoriesByName, now, rowProps, showToday }) => {
    const [all, setAll] = useState(false);
    const sortBy = useContext(SortContext);
    if (tasks.length === 0) return null;
    const sorted = sortTasks(tasks, sortBy);
    const rows = all ? sorted : sorted.slice(0, SHOWN);
    return (
        <section className={`tk-group ${tone ? `tone-${tone}` : ''}`}>
            {title && (
                <h2 className="tk-group-head">
                    {title} <span className="tk-pill">{tasks.length}</span>
                    {hint && <span className="tk-group-hint">{hint}</span>}
                </h2>
            )}
            <ul className="tk-lis">
                {rows.map(t => <TaskRow key={t.id} task={t} category={categoriesByName[t.category]} now={now} showToday={showToday} {...rowProps} />)}
            </ul>
            {tasks.length > SHOWN && (
                <button type="button" className="tk-li-link" onClick={() => setAll(v => !v)}>
                    {all ? 'Show fewer' : `Show ${tasks.length - SHOWN} more`}
                </button>
            )}
        </section>
    );
};

/** Quiet empty state: what this place is for, and one thing to do. */
export const TabEmpty = ({ icon: Icon, title, text, action }) => (
    <div className="tk-tab-empty">
        <span className="tk-empty-icon"><Icon size={22} /></span>
        <h3>{title}</h3>
        <p>{text}</p>
        {action}
    </div>
);

/**
 * TASK-21: the empty Inbox, "Clear mind". A code-drawn empty tray with a leaf growing out of it
 * (the leaf takes the accent, like the wordmark's leaf, D-29), one heading, one line, one button.
 */
const InboxClearArt = () => (
    <svg className="tk-clear-art" width="168" height="118" viewBox="0 0 168 118" aria-hidden="true" focusable="false">
        <circle className="tk-clear-glow" cx="84" cy="58" r="44" />
        <g className="tk-clear-sprout">
            <path className="tk-clear-stem" d="M84 74 C84 62 83 52 85 40" />
            <path className="tk-clear-leaf" d="M84.5 52 C74 52 67 45 66 35 C77 35 84 42 84.5 52 Z" />
            <path className="tk-clear-leaf is-b" d="M85 44 C86 33 94 26 105 26 C104 37 96 44 85 44 Z" />
        </g>
        <path className="tk-clear-tray" d="M38 72 H62 L68 82 H100 L106 72 H130 L124 98 C123.4 100.4 121.3 102 118.8 102 H49.2 C46.7 102 44.6 100.4 44 98 Z" />
        <path className="tk-clear-line" d="M30 108 H138" />
        <path className="tk-clear-line is-short" d="M52 114 H78 M90 114 H116" />
    </svg>
);

export const InboxClear = ({ filtered, onCapture }) => (
    <div className="tk-tab-empty tk-clear">
        <InboxClearArt />
        <h3>{filtered ? 'Nothing in the Inbox for this category' : 'Your mind is clear'}</h3>
        <p>{filtered
            ? 'Nothing here is waiting to be sorted. Catch a new thought, and give it this category.'
            : 'Nothing waiting to be sorted. When something pops into your head, catch it here before it slips away.'}</p>
        <button type="button" className="tk-btn tk-btn-primary tk-clear-btn" onClick={onCapture}>
            <Plus size={15} strokeWidth={2.5} /> Capture a thought
        </button>
    </div>
);

/* ---------- Today ---------- */

const NUDGE_ICON = { 'start-now': Zap, 'start-by': Clock, 'due-soon': Clock, 'was-due': CalendarClock, 'over-budget': Hourglass, 'energy-first': Sunrise, 'full-day': Layers };

/**
 * TASK-13: Today in the same plain design as Inbox and Planned later: the picked tasks as rows (with a Focus button),
 * the two gentle notices (carry-over, suggestions), a quiet "Pick from your lists" link, and "Show N done today".
 */
export const TodayList = ({
    progress, nudges, carryOver, categoriesByName, doneToday, now, highlight, hasAnyTasks, rowProps, dueToday = [],
    onStartFocus, onOpenPicker, onCreateTask, onCarryAdd, onCarryDismiss, onNudgeAction, onNudgeDismiss, onReopen,
}) => {
    const [showDone, setShowDone] = useState(false);
    const { open, total } = progress;
    const allDone = total > 0 && open.length === 0 && dueToday.length === 0;
    return (
        <div className={`tk-today ${highlight ? 'is-highlighted' : ''}`} data-tour="today-focus">
            {carryOver.length > 0 && (
                <div className="tk-carry" role="status">
                    <span className="tk-carry-icon"><RotateCcw size={15} /></span>
                    <p>
                        {carryOver.length === 1
                            ? '1 task from your last list wasn\'t finished. Add it to today?'
                            : `${carryOver.length} tasks from your last list weren't finished. Add them to today?`}
                    </p>
                    <div className="tk-carry-actions">
                        <button type="button" className="tk-btn tk-btn-soft" onClick={onCarryAdd}>
                            {carryOver.length === 1 ? 'Add it' : carryOver.length === 2 ? 'Add both' : `Add all ${carryOver.length}`}
                        </button>
                        <button type="button" className="tk-btn tk-btn-ghost" onClick={onCarryDismiss}>Not now</button>
                    </div>
                </div>
            )}

            {nudges.length > 0 && (
                <ul className="tk-nudges" aria-label="Suggestions">
                    {nudges.map((n) => {
                        const Icon = NUDGE_ICON[n.kind] || Clock;
                        return (
                            <li key={n.id} className={`tk-nudge tone-${n.tone}`}>
                                <span className="tk-nudge-icon"><Icon size={15} /></span>
                                <p>{n.text}</p>
                                {n.action === 'focus' && <button type="button" className="tk-btn tk-btn-soft" onClick={() => onNudgeAction(n)}><Play size={11} fill="currentColor" /> Start</button>}
                                {n.action === 'reschedule' && <button type="button" className="tk-btn tk-btn-soft" onClick={() => onNudgeAction(n)}>New date</button>}
                                <button type="button" className="tk-icon-btn tk-nudge-close" onClick={() => onNudgeDismiss(n)} aria-label="Dismiss suggestion" title="Dismiss for today"><X size={14} /></button>
                            </li>
                        );
                    })}
                </ul>
            )}

            {total === 0 && dueToday.length === 0 && (
                <TabEmpty
                    icon={Target}
                    title="What will you do today?"
                    text="Add a task here, or tap the pin on a task in Inbox or Planned later. A short list is easier to finish."
                    action={<button type="button" className="tk-btn tk-btn-primary" onClick={onCreateTask}><Plus size={15} /> {hasAnyTasks ? 'Add a task for today' : 'Create your first task'}</button>}
                />
            )}

            {allDone && (
                <TabEmpty
                    icon={PartyPopper}
                    title="You finished everything you picked."
                    text="Take a real break, or add one more if you still have energy."
                    action={<button type="button" className="tk-btn tk-btn-soft" onClick={onCreateTask}><Plus size={15} /> Add one more</button>}
                />
            )}

            {(open.length > 0 || dueToday.length > 0) && (
                <TaskGroup tasks={[...open, ...dueToday]} categoriesByName={categoriesByName} now={now} showToday={false} rowProps={{ ...rowProps, onFocus: onStartFocus }} />
            )}

            <div className="tk-li-foot">
                {doneToday.length > 0 && (
                    <button type="button" className="tk-li-link is-quiet" onClick={() => setShowDone(v => !v)} aria-expanded={showDone}>
                        {showDone ? 'Hide done' : `Show ${doneToday.length} done today`}
                    </button>
                )}
            </div>

            {showDone && (
                <ul className="tk-lis tk-done-rows">
                    {doneToday.map((c) => {
                        const cat = categoriesByName[c.category];
                        return (
                            <li key={c.id} className="tk-li is-done">
                                <button type="button" className="tk-check is-on" onClick={() => onReopen(c.task_id)} aria-label={`Mark "${c.title}" not done`} title="Mark as not done"><Check size={12} strokeWidth={3.4} /></button>
                                <span className="tk-li-main">
                                    <span className="tk-li-title">{c.title}</span>
                                    <span className="tk-li-meta">
                                        {cat && <span className="tk-meta"><CategoryIcon value={cat.icon} category={cat} size={14} /> {cat.name}</span>}
                                        <time className="tk-meta" dateTime={c.completed_at}>{formatClock(new Date(c.completed_at))}</time>
                                    </span>
                                </span>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
};
