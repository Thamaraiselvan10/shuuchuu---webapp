import React, { useState } from 'react';
import {
    Plus, Play, X, Check, Clock, Hourglass, ChevronDown, Maximize2, Zap, CalendarClock,
    Sunrise, Layers, Target, PartyPopper, RotateCcw,
} from 'lucide-react';
import CategoryIcon from '../CategoryIcon';
import TaskNoteBadge from './TaskNoteBadge';
import {
    describeDue, formatMinutes, formatClock, PRIORITY_LABEL,
} from '../../utils/taskInsights';

const NUDGE_ICON = {
    'start-now': Zap,
    'start-by': Clock,
    'due-soon': Clock,
    'was-due': CalendarClock,
    'over-budget': Hourglass,
    'energy-first': Sunrise,
    'full-day': Layers,
};

const headline = ({ open, total }) => {
    if (total === 0) return 'Pick what matters today';
    if (open.length === 0) return 'All done for today';
    if (open.length === 1) return '1 more to finish';
    return `${open.length} more to finish`;
};

const ProgressBar = ({ done, total }) => {
    if (total > 0 && total <= 10) {
        return (
            <div className="tk-segments" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
                {Array.from({ length: total }, (_, i) => (
                    <span key={i} className={`tk-segment ${i < done ? 'is-filled' : ''}`} style={{ transitionDelay: `${i * 40}ms` }} />
                ))}
            </div>
        );
    }
    const pct = total ? Math.round((done / total) * 100) : 0;
    return (
        <div className="tk-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
            <span className="tk-track-fill" style={{ width: `${pct}%` }} />
        </div>
    );
};

const FocusRow = ({ task, now, category, isLeaving, onComplete, onStartFocus, onRemove }) => {
    const due = describeDue(task, now);
    const est = Number(task.estimated_minutes) || 0;
    const priority = Number(task.priority) || 0;

    return (
        <li className={`tk-row p${priority} ${isLeaving ? 'is-leaving' : ''} ${task.status === 'progress' ? 'is-active' : ''}`}>
            <button
                type="button"
                className="tk-check"
                onClick={() => onComplete(task)}
                aria-label={`Mark "${task.title}" done`}
                title="Mark done"
            >
                <Check size={13} strokeWidth={3} />
            </button>

            <div className="tk-row-main">
                <div className="tk-row-title">{task.title}</div>
                <div className="tk-row-meta">
                    {task.status === 'progress' && <span className="tk-meta tk-meta-active">In progress</span>}
                    {priority === 2 && <span className="tk-meta tk-meta-high">{PRIORITY_LABEL[2]} priority</span>}
                    {category && (
                        <span className="tk-meta">
                            <CategoryIcon value={category.icon} category={category} size={18} /> {category.name}
                        </span>
                    )}
                    {est > 0 && (
                        <span className="tk-meta" title="Estimated time">
                            <Hourglass size={12} /> {formatMinutes(est)}
                        </span>
                    )}
                    <TaskNoteBadge taskId={task.id} className="tk-meta tk-note-badge" />
                    {due && (
                        <span className={`tk-meta tk-due-${due.tone}`}>
                            <Clock size={12} /> {due.text}
                        </span>
                    )}
                </div>
            </div>

            <div className="tk-row-actions">
                <button type="button" className="tk-focus-btn" onClick={() => onStartFocus(task)} title="Start a focus session on this task">
                    <Play size={12} fill="currentColor" /> Focus
                </button>
                <button type="button" className="tk-icon-btn tk-row-remove" onClick={() => onRemove(task)} aria-label={`Remove "${task.title}" from today`} title="Remove from today">
                    <X size={15} />
                </button>
            </div>
        </li>
    );
};

const TodayFocusPanel = ({
    now,
    progress,
    nudges,
    carryOver,
    categoriesByName,
    doneToday,
    hasAnyTasks,
    highlight,
    doneOpen,
    onToggleDone,
    onComplete,
    onStartFocus,
    onRemove,
    onOpenPicker,
    onCreateTask,
    onOpenWindow,
    onCarryAdd,
    onCarryDismiss,
    onNudgeAction,
    onNudgeDismiss,
}) => {
    const [leaving, setLeaving] = useState(() => new Set());
    const { open, done, total } = progress;

    // Let the check animation play before the row leaves the list.
    const handleComplete = (task) => {
        setLeaving((prev) => new Set(prev).add(task.id));
        setTimeout(async () => {
            try {
                await onComplete(task);
            } finally {
                setLeaving((prev) => {
                    const next = new Set(prev);
                    next.delete(task.id);
                    return next;
                });
            }
        }, 360);
    };

    const allDone = total > 0 && open.length === 0;

    return (
        <section data-tour="today-focus" className={`tk-card tk-focus ${highlight ? 'is-highlighted' : ''}`} aria-labelledby="tk-focus-title">
            <header className="tk-focus-head">
                <div>
                    <div className="tk-eyebrow">Today's Focus</div>
                    <h2 id="tk-focus-title" className="tk-focus-title">{headline(progress)}</h2>
                </div>
                <div className="tk-focus-head-right">
                    {total > 0 && (
                        <div className="tk-count" aria-label={`${done} of ${total} done`}>
                            <span className="tk-count-num">{done}</span>
                            <span className="tk-count-of">/ {total}</span>
                            <span className="tk-count-label">done</span>
                        </div>
                    )}
                    {total > 0 && (
                        <button type="button" className="tk-icon-btn" onClick={onOpenWindow} title="Open as a board" aria-label="Open today's focus as a board">
                            <Maximize2 size={15} />
                        </button>
                    )}
                </div>
            </header>

            {total > 0 && <ProgressBar done={done} total={total} />}

            {carryOver.length > 0 && (
                <div className="tk-carry" role="status">
                    <span className="tk-carry-icon"><RotateCcw size={15} /></span>
                    <p>
                        {carryOver.length === 1
                            ? '1 task from your last focus list wasn\'t finished. Add it to today?'
                            : `${carryOver.length} tasks from your last focus list weren't finished. Add them to today?`}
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
                                {n.action === 'focus' && (
                                    <button type="button" className="tk-btn tk-btn-soft" onClick={() => onNudgeAction(n)}>
                                        <Play size={11} fill="currentColor" /> Start
                                    </button>
                                )}
                                {n.action === 'reschedule' && (
                                    <button type="button" className="tk-btn tk-btn-soft" onClick={() => onNudgeAction(n)}>New date</button>
                                )}
                                <button type="button" className="tk-icon-btn tk-nudge-close" onClick={() => onNudgeDismiss(n)} aria-label="Dismiss suggestion" title="Dismiss for today">
                                    <X size={14} />
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}

            {total === 0 && (
                <div className="tk-empty">
                    <span className="tk-empty-icon"><Target size={22} /></span>
                    <h3>What will you do today?</h3>
                    <p>Pick a few tasks from your lists. A short list is easier to finish.</p>
                    {hasAnyTasks ? (
                        <button type="button" className="tk-btn tk-btn-primary" onClick={onOpenPicker}>
                            <Plus size={15} /> Choose today's tasks
                        </button>
                    ) : (
                        <button type="button" className="tk-btn tk-btn-primary" onClick={onCreateTask}>
                            <Plus size={15} /> Create your first task
                        </button>
                    )}
                </div>
            )}

            {allDone && (
                <div className="tk-empty tk-alldone">
                    <span className="tk-empty-icon"><PartyPopper size={22} /></span>
                    <h3>You finished everything you picked.</h3>
                    <p>Take a real break, or add one more if you still have energy.</p>
                    <button type="button" className="tk-btn tk-btn-soft" onClick={onOpenPicker}>
                        <Plus size={15} /> Add one more
                    </button>
                </div>
            )}

            {open.length > 0 && (
                <>
                    <ul className="tk-list">
                        {open.map((task) => (
                            <FocusRow
                                key={task.id}
                                task={task}
                                now={now}
                                category={categoriesByName[task.category]}
                                isLeaving={leaving.has(task.id)}
                                onComplete={handleComplete}
                                onStartFocus={onStartFocus}
                                onRemove={onRemove}
                            />
                        ))}
                    </ul>
                    <button type="button" className="tk-add-row" onClick={onOpenPicker}>
                        <Plus size={15} /> Add from your lists
                    </button>
                </>
            )}

            {doneToday.length > 0 && (
                <div className="tk-done">
                    <button type="button" className="tk-done-toggle" onClick={onToggleDone} aria-expanded={doneOpen}>
                        <ChevronDown size={15} className={`tk-chevron ${doneOpen ? 'is-open' : ''}`} />
                        Done today
                        <span className="tk-pill">{doneToday.length}</span>
                    </button>
                    {doneOpen && (
                        <ul className="tk-done-list">
                            {doneToday.map((c) => {
                                const cat = categoriesByName[c.category];
                                return (
                                    <li key={c.id}>
                                        <span className="tk-done-check"><Check size={11} strokeWidth={3} /></span>
                                        <span className="tk-done-title">{c.title}</span>
                                        {cat && <CategoryIcon className="tk-done-cat" value={cat.icon} category={cat} size={18} />}
                                        <time className="tk-done-time" dateTime={c.completed_at}>{formatClock(new Date(c.completed_at))}</time>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            )}
        </section>
    );
};

export default TodayFocusPanel;
