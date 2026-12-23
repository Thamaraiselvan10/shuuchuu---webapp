import React, { useEffect, useMemo, useState } from 'react';
import {
    ArrowRight, BookOpen, CalendarDays, Check, CheckCircle, ChevronDown, ChevronLeft, ChevronRight, Eye, EyeOff, Flame, Moon,
    PenLine, Play, Plus, RefreshCw, Repeat, Sparkles, Sun, Sunrise, Timer, Users, X,
} from '../icons';
import { PREFS, fmtTime, describeParsed, parseQuickAdd } from '../../utils/calendarInsights';
import { fmtMins, freeMinutes } from '../../utils/dashboardInsights';
import { hourLabelOf } from '../../utils/daySky';
import { SkyScene } from './SkyScene';
import { Emoji } from '../icons/Emoji';

/* ==========================================================================
   Today hero (DASH-4 Living sky): the Now card over the sky, the day strip on the ground band.
   ========================================================================== */

const PHASE_ICON = { morning: Sunrise, day: Sun, evening: Moon };

/** DASH-2: what kind of thing the Now card is showing, in plain words (never leave "Something else" unlabeled). */
const KIND_TAG = {
    task: { label: 'Task', icon: CheckCircle },
    habit: { label: 'Habit', icon: Repeat },
    event: { label: 'Event', icon: CalendarDays },
    timer: { label: 'Focus session', icon: Timer },
    plan: { label: 'Planning', icon: Plus },
    close: { label: 'Evening', icon: Moon },
    closed: { label: 'Evening', icon: Moon },
    clear: { label: 'All clear', icon: Check },
};

/*
 * DASH-4: Living sky. The hero: a code-drawn sky (SkyScene) behind the greeting and the one next step,
 * with the day timeline on the ground band below. Brief: docs/phase-one/briefs/dashboard-living-sky.md (4.5).
 * sky / arc / still / closed come from Dashboard.jsx (utils/daySky, hooks/useAmbientMotion).
 * `strip` is still passed (the timeline data) but the sun now reads `arc`.
 * children = the day timeline; under it one row on the ground band: `capture` (HeroCapture) on the left,
 * `glance` (the three stats) on the right,
 * `suggestion` = today's Wellness read (TodaySuggestion), a chip on the sky's lower right.
 */
export const NowCard = ({ phase, greeting, name, mission, date, candidates, index, onNext, onAction, children, capture = null, glance = null, customize = null, suggestion = null, editing, sky = 'day', arc, still = false, closed = false }) => {
    const c = candidates[index % candidates.length];
    const Icon = PHASE_ICON[phase] || Sun;
    const actionIcon = { focusTask: Play, openFocus: Play, checkHabit: Check, plan: Plus, closeDay: Moon, openCalendar: CalendarDays, reopenDay: RefreshCw }[c.action];
    const ActionIcon = actionIcon || ArrowRight;

    return (
        <section data-tour="today-now" className={`db-now db-hero is-${phase} is-sky-${sky} is-${c.kind}`} aria-label="Right now">
            <div className={`db-hero-sky ${suggestion ? 'has-tip' : ''}`}>
                {/* Inside the sky area, so the hills end exactly where the ground band starts. */}
                <SkyScene sky={sky} arc={arc} still={still} closed={closed} />
                {customize && <div className="db-hero-tools">{customize}</div>}
                <div className="db-hero-copy">
                    <div className="db-hello">
                        <span className="db-hello-line"><Icon size={16} /> {greeting}{name ? `, ${name}` : ''}</span>
                        <span className="db-date">{date}</span>
                        {/* DASH-4 P4: the why as its own quiet card on the sky (label, then the words in heading type). Wraps in full (DASH-2). */}
                        {mission && (
                            <div className="db-why">
                                <span className="db-why-label">Your why</span>
                                {/* Line breaks as typed in Profile (white-space: pre-line); only blank lines at the ends go. */}
                                <p className="db-mission">{mission.replace(/^\s*\n|\n\s*$/g, '')}</p>
                            </div>
                        )}
                    </div>

                    <div className="db-now-body" aria-live="polite">
                        <span className="db-eyebrow">
                            {KIND_TAG[c.kind] && (() => { const T = KIND_TAG[c.kind]; return <span className={`db-kind is-${c.kind}`}><T.icon size={12} /> {T.label}</span>; })()}
                            {c.eyebrow}
                        </span>
                        <h1 className="db-now-title" title={c.title}>{c.title}</h1>
                        <p className="db-now-detail" title={c.detail}>{c.detail}</p>
                        <div className="db-now-actions">
                            {c.action && (
                                <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" onClick={() => onAction(c)} disabled={editing}>
                                    <ActionIcon size={16} /> {c.actionLabel}
                                </button>
                            )}
                            {candidates.length > 1 && (
                                <button type="button" className="db-else" onClick={onNext} disabled={editing} title="See the next thing that could be worth doing now">
                                    Next suggestion <span className="db-else-count">{(index % candidates.length) + 1} of {candidates.length}</span>
                                </button>
                            )}
                        </div>
                    </div>
                </div>
                {suggestion}
            </div>
            <div className="db-hero-ground">
                {children}
                {(capture || glance) && <div className="db-ground-row">{capture}{glance}</div>}
            </div>
        </section>
    );
};

const hourLabel = (m) => hourLabelOf(m, PREFS.hour12); // DASH-4: shared with the sky arc

export const DayStrip = ({ strip, allDay, dueToday, onFree, onOpenCalendar, onOpenTasks }) => {
    const free = freeMinutes(strip);
    const upcoming = strip.items.filter(i => i.kind === 'event' && !i.past).length;
    const caption = [
        free >= 30 ? `${fmtMins(free)} free for focus` : 'No long free stretch left',
        upcoming ? `${upcoming} ${upcoming === 1 ? 'event' : 'events'} ahead` : 'no more events',
    ].join(', ');
    return (
        <div className="db-strip">
            <div className="db-strip-head">
                <span className="db-strip-cap">Your day: {caption}.</span>
                <button type="button" className="db-link" onClick={onOpenCalendar}>Calendar <ArrowRight size={13} /></button>
            </div>
            <div className="db-track" role="list" aria-label="Today's timeline">
                {strip.hours.map(h => (
                    <span key={h.m} className="db-hour" style={{ left: `${h.left}%` }} aria-hidden="true"><i>{hourLabel(h.m)}</i></span>
                ))}
                {strip.free.map(f => (
                    <button
                        key={f.start.toISOString()} type="button" role="listitem"
                        className="db-free" style={{ left: `${f.left}%`, width: `${f.width}%` }}
                        onClick={() => onFree(f)}
                        title={`Free ${fmtTime(f.start)} to ${fmtTime(f.end)}. Click to focus.`}
                        aria-label={`Free from ${fmtTime(f.start)} to ${fmtTime(f.end)}, ${fmtMins(f.minutes)}. Start a focus session.`}
                    >
                        {f.width > 9 && <span>{fmtMins(f.minutes)} free</span>}
                    </button>
                ))}
                {[...strip.items].sort((a, b) => Number(b.kind === 'session') - Number(a.kind === 'session')).map(i => (
                    <span
                        key={i.id} role="listitem"
                        className={`db-block is-${i.kind} ${i.past ? 'is-past' : ''} ${i.kind === 'event' ? `gl-c-${i.color || 'violet'}` : ''}`}
                        style={{ left: `${i.left}%`, width: `${i.width}%` }}
                        title={`${i.kind === 'session' ? 'Focused: ' : i.kind === 'task' ? 'Planned task: ' : ''}${i.title}, ${fmtTime(i.start)} to ${fmtTime(i.end)}`}
                    >
                        {i.width > 7 && i.kind !== 'session' && <span>{i.title}</span>}
                    </span>
                ))}
                {strip.nowPct !== null && <span className="db-nowline" style={{ left: `${strip.nowPct}%` }} aria-label={`Now, ${fmtTime(new Date())}`}><i /></span>}
            </div>
            {(allDay.length > 0 || dueToday.length > 0) && (
                <div className="db-strip-chips">
                    {allDay.length > 0 && (
                        <div className="db-chiprow">
                            <span className="db-chiplabel">All day</span>
                            {allDay.map(e => <span key={e.occKey || e.id} className="db-chip" title={e.title}><CalendarDays size={12} /> {e.title}</span>)}
                        </div>
                    )}
                    {dueToday.length > 0 && (
                        <div className="db-chiprow">
                            <span className="db-chiplabel" title="Tasks due today with no set time, so they are not on the timeline">Due today, any time</span>
                            {dueToday.slice(0, 3).map(t => <span key={t.id} className="db-chip" title={t.title}>{t.title}</span>)}
                            {dueToday.length > 3 && <button type="button" className="db-link" onClick={onOpenTasks}>+{dueToday.length - 3} more</button>}
                        </div>
                    )}
                </div>
            )}
            <div className="db-legend" aria-hidden="true">
                <span><i className="is-event" /> Events</span>
                <span><i className="is-task" /> Planned tasks</span>
                <span><i className="is-session" /> Focused (shaded)</span>
                <span><i className="is-free" /> Free</span>
            </div>
        </div>
    );
};

/* ==========================================================================
   Card shell (with the customize toolbar)
   ========================================================================== */

export const Card = ({ id, title, icon: Icon, action, summary, collapsed, onFold, editing, hidden, first, last, onMove, onToggle, children, className = '' }) => {
    if (hidden && !editing) return null;
    const folded = Boolean(collapsed) && !editing && !hidden;
    return (
        <section
            className={`db-card ${className} ${hidden ? 'is-hidden' : ''} ${editing ? 'is-editing' : ''} ${folded ? 'is-folded' : ''}`} aria-label={title} data-card={id}
            // A folded card is one big target: click anywhere on it to open it (Fitts's law).
            onClick={folded ? () => onFold(id) : undefined}
        >
            <header className={`db-card-head ${onFold && !editing && !hidden ? 'is-foldable' : ''}`} onClick={!folded && onFold && !editing && !hidden ? (e) => { if (e.target === e.currentTarget) onFold(id); } : undefined}>
                {onFold && !editing && !hidden ? (
                    <button type="button" className="db-fold" onClick={(e) => { e.stopPropagation(); onFold(id); }} aria-expanded={!folded} aria-label={`${folded ? 'Show' : 'Hide'} details of ${title}`}>
                        <h2><Icon size={16} /><span className="db-card-title">{title}</span></h2>
                        {folded && summary && <span className="db-summary">{summary}</span>}
                        <ChevronDown size={15} className="db-fold-chev" />
                    </button>
                ) : <h2><Icon size={16} /><span className="db-card-title">{title}</span></h2>}
                {editing ? (
                    <div className="db-tools">
                        <button type="button" onClick={() => onMove(id, -1)} disabled={first} aria-label={`Move ${title} earlier`} title="Move left (earlier)"><ChevronLeft size={15} /></button>
                        <button type="button" onClick={() => onMove(id, 1)} disabled={last} aria-label={`Move ${title} later`} title="Move right (later)"><ChevronRight size={15} /></button>
                        <button type="button" onClick={() => onToggle(id)} aria-label={hidden ? `Show ${title}` : `Hide ${title}`} className={hidden ? 'is-off' : ''}>
                            {hidden ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                    </div>
                ) : (!folded && <span onClick={(e) => e.stopPropagation()}>{action}</span>)}
            </header>
            {hidden ? <p className="db-hidden-note">Hidden from your dashboard.</p> : (!folded && children)}
        </section>
    );
};

/* ==========================================================================
   What matters today
   ========================================================================== */

export const TodayThree = ({ progress, suggestions, moreOpen = 0, doneTasks = [], onReopen, onComplete, onFocus, onPick, onOpenTasks, pickerOpen, setPickerOpen }) => {
    const { open, done, total } = progress;
    const [leaving, setLeaving] = useState(null);
    // Strike it out in place first, so the win is seen, then it settles at the bottom of the list.
    const complete = (t) => { setLeaving(t.id); setTimeout(() => { onComplete(t); setLeaving(null); }, 650); };
    const showPicker = pickerOpen || (open.length === 0 && done === 0);
    const [showDone, setShowDone] = useState(false);

    return (
        <div className="db-three">
            {total > 0 && (
                <div className="db-three-meter" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={`${done} of ${total} done`}>
                    <span className="db-three-bar"><i style={{ width: `${Math.round((done / total) * 100)}%` }} /></span>
                    <em>{done === total ? 'All done' : `${done} of ${total}`}</em>
                </div>
            )}
            {(open.length > 0 || (showDone && doneTasks.length > 0)) && (
                <ul className="db-list">
                    {open.map(t => (
                        <li key={t.id} className={`db-task ${leaving === t.id ? 'is-leaving is-done' : ''}`}>
                            <button type="button" className="tk-check" onClick={() => complete(t)} disabled={leaving === t.id} aria-label={`Mark "${t.title}" done`}><Check size={13} strokeWidth={3} /></button>
                            <span className="db-task-text">
                                <span className="db-task-title" title={t.title}>{t.title}</span>
                                {(t.estimated_minutes > 0 || t.due_at) && (
                                    <span className="db-task-meta">
                                        {t.estimated_minutes > 0 && <span>{fmtMins(t.estimated_minutes)}</span>}
                                        {t.due_at && <span>Due {fmtTime(new Date(t.due_at))}</span>}
                                    </span>
                                )}
                            </span>
                            <button type="button" className="db-icon-btn" onClick={() => onFocus(t)} aria-label={`Start focus on "${t.title}"`} title="Start focus on this"><Play size={14} /></button>
                        </li>
                    ))}
                    {showDone && doneTasks.map(t => (
                        <li key={t.id} className="db-task is-done">
                            <button type="button" className="tk-check is-on" onClick={() => onReopen?.(t)} aria-label={`Undo: "${t.title}" is done. Mark it not done`} title="Mark as not done"><Check size={13} strokeWidth={3} /></button>
                            <span className="db-task-text"><span className="db-task-title" title={t.title}>{t.title}</span></span>
                        </li>
                    ))}
                </ul>
            )}

            {doneTasks.length > 0 && (
                <button type="button" className="db-link db-done-toggle" onClick={() => setShowDone(v => !v)} aria-expanded={showDone}>
                    {showDone ? 'Hide done' : `Show ${doneTasks.length} done`}
                </button>
            )}

            {showPicker ? (
                <div className="db-pick">
                    <p className="db-pick-lead">{open.length === 0 && done === 0 ? 'Pick up to 3 things that would make today count.' : 'Add one more?'}</p>
                    {suggestions.length === 0 ? (
                        <p className="db-empty">No open tasks. <button type="button" className="db-link" onClick={onOpenTasks}>Add some in Tasks</button> or capture one in the field above.</p>
                    ) : (
                        <ul className="db-list">
                            {suggestions.map(t => (
                                <li key={t.id} className="db-suggest">
                                    <button type="button" className="db-suggest-btn" onClick={() => onPick(t)} disabled={open.length >= 5}>
                                        <Plus size={14} /><span>{t.title}</span>
                                        {t.due_at && <em>{new Date(t.due_at) < new Date() ? 'overdue' : `due ${new Date(t.due_at).toDateString() === new Date().toDateString() ? 'today' : new Date(t.due_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`}</em>}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                    <div className="db-pick-foot">
                        {open.length > 0 && <button type="button" className="db-link" onClick={() => setPickerOpen(false)}>Done picking</button>}
                        {moreOpen > 0 && <button type="button" className="db-go" onClick={onOpenTasks}>Open tasks ({moreOpen} more) <ArrowRight size={13} /></button>}
                    </div>
                </div>
            ) : (
                open.length < 3 && suggestions.length > 0 && <button type="button" className="db-link" onClick={() => setPickerOpen(true)}><Plus size={13} /> Add to today</button>
            )}
        </div>
    );
};

/* ==========================================================================
   Habits due today
   ========================================================================== */

const HABITS_VISIBLE = 5;

export const HabitsToday = ({ habits, onCheck, onOpen }) => {
    const [all, setAll] = useState(false);
    const [popId, setPopId] = useState(null); // the habit just checked in: plays the tick animation once
    const check = (h) => {
        if (!h.completedToday) { setPopId(h.id); setTimeout(() => setPopId(p => (p === h.id ? null : p)), 800); }
        onCheck(h);
    };
    if (habits.length === 0) {
        return <p className="db-empty">No habits due today. <button type="button" className="db-link" onClick={onOpen}>Build one in Habits</button></p>;
    }
    const done = habits.filter(h => h.completedToday).length;
    // Open ones first, so what still needs doing is never below the fold.
    const sorted = [...habits].sort((a, b) => Number(a.completedToday) - Number(b.completedToday));
    const shown = all ? sorted : sorted.slice(0, HABITS_VISIBLE);
    return (
        <>
            <p className="db-sub">{done === habits.length ? 'All checked in today.' : `${done} of ${habits.length} checked in`}</p>
            <ul className="db-list">
                {shown.map(h => {
                    const on = h.completedToday;
                    const weekly = h.schedule_type === 'weekly';
                    return (
                        // Anywhere on the row checks in (or undoes). The button stays the keyboard and screen-reader way in.
                        <li key={h.id} className={`db-habit gl-c-${h.color || 'teal'} ${on ? 'is-done' : ''} ${popId === h.id ? 'is-pop' : ''}`} onClick={() => check(h)}>
                            <button type="button" className="db-habit-check" onClick={(e) => { e.stopPropagation(); check(h); }} aria-pressed={on}
                                aria-label={on ? `Undo check-in for ${h.title}` : `Check in ${h.title}: ${h.tiny_version || h.title}`}>
                                {on ? <Check size={14} strokeWidth={3} /> : <span className="db-habit-emoji" aria-hidden="true">{h.emoji ? <Emoji e={h.emoji} /> : '•'}</span>}
                            </button>
                            <span className="db-task-text">
                                <span className="db-task-title" title={h.title}>{h.title}</span>
                                <span className={`db-task-meta ${h.stats?.missedLast && !on ? 'is-amber' : ''}`}>
                                    {on ? 'Done for today'
                                        : h.stats?.missedLast ? 'Missed last time. Don\'t miss twice.'
                                            : (h.tiny_version ? `Tiny version: ${h.tiny_version}` : 'Two minutes is enough')}
                                    {weekly && ` (${h.stats?.week?.done ?? 0} of ${h.stats?.week?.target ?? 0} this week)`}
                                </span>
                            </span>
                            {h.streak > 1 && <span className="db-streak" title={`${h.streak} ${h.stats?.unit || 'day'} streak`}><Flame size={12} /> {h.streak}</span>}
                        </li>
                    );
                })}
            </ul>
            {sorted.length > HABITS_VISIBLE && (
                <button type="button" className="db-link db-more" onClick={() => setAll(v => !v)}>
                    {all ? 'Show fewer' : `Show ${sorted.length - HABITS_VISIBLE} more`}
                </button>
            )}
        </>
    );
};

/* ==========================================================================
   Goal next steps
   ========================================================================== */

export const GoalSteps = ({ goals, onDoToday, onOpen, onOpenAll, busyId }) => {
    if (goals.length === 0) {
        return <p className="db-empty">No active goals yet. <button type="button" className="db-link" onClick={onOpenAll}>Plan a goal</button></p>;
    }
    return (
        <ul className="db-list db-goals">
            {goals.map(({ goal, step, progress, quiet, quietDays, inToday }) => (
                <li key={goal.id} className={`db-goal gl-c-${goal.color || 'blue'}`}>
                    <button type="button" className="db-goal-head" onClick={() => onOpen(goal)}>
                        <span className="db-goal-emoji" aria-hidden="true"><Emoji e={goal.emoji || '🎯'} /></span>
                        <span className="db-goal-title" title={goal.title}>{goal.title}</span>
                        <span className="db-goal-pct">{Math.round(progress * 100)}%</span>
                    </button>
                    <span className="db-goal-bar"><i style={{ width: `${Math.round(progress * 100)}%` }} /></span>
                    {step ? (
                        <div className="db-goal-step">
                            <span title={step.title}><em>Next:</em> {step.title}</span>
                            {inToday
                                ? <span className="db-tag is-ok"><Check size={12} /> In today</span>
                                : <button type="button" className="tk-btn tk-btn-soft" onClick={() => onDoToday(goal, step)} disabled={busyId === step.id}>Do it today</button>}
                        </div>
                    ) : (
                        <div className="db-goal-step"><span className="db-muted">No next step yet.</span><button type="button" className="db-link" onClick={() => onOpen(goal)}>Add one</button></div>
                    )}
                    {quiet && <p className="db-quiet">Quiet for {quietDays} days. One small step restarts it.</p>}
                </li>
            ))}
        </ul>
    );
};

/* ==========================================================================
   Today's suggestion (DASH-4 P4): today's Wellness read as one quiet chip on the sky.
   Replaces the Wellness card. Opens the article in the Wellness reader (same route as before).
   ========================================================================== */

export const TodaySuggestion = ({ article, onOpen, disabled = false }) => {
    if (!article) return null;
    const meta = [article.readTime, article.category].filter(Boolean).join(' · ');
    return (
        <aside className="db-tip" aria-label="For you today">
            <BookOpen size={15} className="db-tip-icon" aria-hidden="true" />
            <span className="db-tip-text">
                <span className="db-tip-label">For you today</span>
                <span className="db-tip-title" title={article.title}>{article.title}</span>
                {meta && <span className="db-tip-meta">{meta}</span>}
            </span>
            <button type="button" className="db-tip-go" onClick={onOpen} disabled={disabled} aria-label={`Read "${article.title}"`}>
                Read <ArrowRight size={13} />
            </button>
        </aside>
    );
};

/* ==========================================================================
   Quick capture in the hero (DASH-4 P5): the field on the ground band, left of the three stats.
   Replaces the Quick capture and notes card. Same behaviour as the card's field: Task or Note,
   a task's date and time are read from the text ("friday 3pm", parseQuickAdd), Enter adds.
   Feedback is a toast (Dashboard.jsx: a task gets Undo); a found date shows as a small chip in the field.
   ========================================================================== */

export const HeroCapture = ({ onAddTask, onAddNote, disabled = false }) => {
    const [text, setText] = useState('');
    const [kind, setKind] = useState('task');
    const [busy, setBusy] = useState(false);
    const parsed = useMemo(() => (kind === 'task' && text.trim() ? parseQuickAdd(text) : null), [text, kind]);
    const when = parsed?.hasDate ? describeParsed(parsed) : '';

    const submit = async (e) => {
        e.preventDefault();
        const v = text.trim();
        if (!v || busy) return;
        setBusy(true);
        try {
            if (kind === 'task') await onAddTask(parsed?.title ? parsed : { title: v });
            else await onAddNote(v);
            setText('');
        } finally {
            setBusy(false);
        }
    };

    return (
        <form onSubmit={submit} className="db-capture" aria-label="Quick capture">
            <div className="db-seg" role="radiogroup" aria-label="Capture as">
                <button type="button" role="radio" aria-checked={kind === 'task'} className={kind === 'task' ? 'is-on' : ''} onClick={() => setKind('task')} disabled={disabled}>Task</button>
                <button type="button" role="radio" aria-checked={kind === 'note'} className={kind === 'note' ? 'is-on' : ''} onClick={() => setKind('note')} disabled={disabled}>Note</button>
            </div>
            <input
                className="db-capture-input" value={text} onChange={(e) => setText(e.target.value)} disabled={disabled}
                placeholder={kind === 'task' ? 'Capture a task, try "friday 3pm"' : 'Capture a note'}
                aria-label={kind === 'task' ? 'Capture a task' : 'Capture a note'}
                title={kind === 'task' ? 'Enter adds it. A date or time in the text plans it.' : 'Enter saves it to your Notes inbox.'}
            />
            {when && <span className="db-capture-when" title={when}><CalendarDays size={12} /> {when}</span>}
            <button type="submit" className="db-capture-add" disabled={disabled || busy || !text.trim()} aria-label={kind === 'task' ? 'Add task' : 'Save note'}><Plus size={16} /></button>
        </form>
    );
};

/* ==========================================================================
   Phase two (Soon)
   ========================================================================== */

export const SoonRow = () => (
    <div className="db-soon">
        <div className="db-soon-item"><Sparkles size={16} /><span><strong>Plan my day with AI</strong> Suggests your three and when to do them.</span><em>Soon</em></div>
        <div className="db-soon-item"><Users size={16} /><span><strong>Team activity</strong> What friends finished on shared goals.</span><em>Soon</em></div>
    </div>
);

/* ==========================================================================
   Close your day (evening shutdown)
   ========================================================================== */

export const CloseDay = ({ doneTasks, habitsDone, minutes, openFocus, onMove, onFinish, onDiary, onClose }) => {
    const [keep, setKeep] = useState(() => new Set(openFocus.map(t => t.id)));
    const [step, setStep] = useState(0);
    const toggle = (id) => setKeep(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
    const wins = doneTasks.length + habitsDone.length;
    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [onClose]);

    return (
        <div className="db-sheet-back" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="db-sheet" role="dialog" aria-modal="true" aria-labelledby="db-close-title">
                <header className="db-sheet-head">
                    <span className="db-eyebrow"><Moon size={13} /> Close your day</span>
                    <button type="button" className="db-icon-btn" onClick={onClose} aria-label="Close"><X size={16} /></button>
                </header>

                {step === 0 && (
                    <div className="db-sheet-body">
                        <h2 id="db-close-title">{wins > 0 || minutes > 0 ? 'Look what you did today' : 'Some days are for resting'}</h2>
                        <div className="db-sum">
                            <span><strong>{doneTasks.length}</strong> {doneTasks.length === 1 ? 'task' : 'tasks'} done</span>
                            <span><strong>{fmtMins(minutes)}</strong> focused</span>
                            <span><strong>{habitsDone.length}</strong> {habitsDone.length === 1 ? 'habit' : 'habits'} kept</span>
                        </div>
                        {wins > 0 ? (
                            <ul className="db-wins">
                                {doneTasks.slice(0, 6).map(c => <li key={c.id}><Check size={13} /> {c.title}</li>)}
                                {habitsDone.slice(0, 4).map(h => <li key={h.id}><Check size={13} /> {h.title}</li>)}
                                {doneTasks.length + habitsDone.length > 10 && <li className="db-muted">and more</li>}
                            </ul>
                        ) : <p className="db-muted">Nothing logged today, and that's allowed. Tomorrow is a fresh start.</p>}
                        <div className="db-sheet-foot">
                            <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" onClick={() => setStep(openFocus.length ? 1 : 2)}>Next</button>
                        </div>
                    </div>
                )}

                {step === 1 && (
                    <div className="db-sheet-body">
                        <h2 id="db-close-title">Move these to tomorrow?</h2>
                        <p className="db-muted">Unfinished is normal. Writing down where they go lets your mind let go of them.</p>
                        <ul className="db-list">
                            {openFocus.map(t => (
                                <li key={t.id}>
                                    <label className="db-carry">
                                        <input type="checkbox" checked={keep.has(t.id)} onChange={() => toggle(t.id)} />
                                        <span>{t.title}</span>
                                        <em>{keep.has(t.id) ? 'Tomorrow' : 'Back to the list'}</em>
                                    </label>
                                </li>
                            ))}
                        </ul>
                        <div className="db-sheet-foot">
                            <button type="button" className="tk-btn tk-btn-ghost" onClick={() => setStep(0)}>Back</button>
                            <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" onClick={async () => { await onMove([...keep], openFocus.filter(t => !keep.has(t.id)).map(t => t.id)); setStep(2); }}>
                                {keep.size ? `Move ${keep.size} to tomorrow` : 'Continue'}
                            </button>
                        </div>
                    </div>
                )}

                {step === 2 && (
                    <div className="db-sheet-body">
                        <h2 id="db-close-title">Done for today</h2>
                        <p className="db-muted">Tomorrow's list is ready. If you like, write a short evening review: what went well, what you learned, what's next.</p>
                        <div className="db-sheet-foot">
                            <button type="button" className="tk-btn tk-btn-ghost" onClick={onDiary}><PenLine size={15} /> Write in diary</button>
                            <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" onClick={onFinish}><Moon size={15} /> Close the day</button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};


