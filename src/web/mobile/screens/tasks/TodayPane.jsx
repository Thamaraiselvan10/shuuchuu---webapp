// WEB-ONLY. "Today" pane of Tasks: progress, carry-over, nudges, Today's Focus rows, done today, progress details.
// Data and handlers come from useFocusPane (mirrors the desktop TodayFocusPanel + ProgressPanel wiring in src/pages/Tasks.jsx).
import React, { useState } from 'react';
import {
    ArrowUp, CalendarClock, Check, CheckCircle2, ChevronDown, Clock, Hourglass, Layers, LayoutGrid, Play, Plus, RotateCcw, Sunrise, Target,
    Timer, X, Zap, PartyPopper,
} from '../../../../components/icons';
import { formatClock, formatMinutes } from '../../../../utils/taskInsights';
import CategoryIcon from '../../../../components/CategoryIcon';
import EmptyHero from '../../components/EmptyHero';
import TaskRow from './TaskRow';
import QuickCapture from '../../../../components/tasks/QuickCapture';
import { useContentBlur } from './store';

const NUDGE_ICON = { 'start-now': Zap, 'start-by': Clock, 'due-soon': Clock, 'was-due': CalendarClock, 'over-budget': Hourglass, 'energy-first': Sunrise, 'full-day': Layers };

const headline = ({ open, total }) => {
    if (total === 0) return 'Pick what matters today';
    if (open.length === 0) return 'All done for today';
    if (open.length === 1) return '1 more to finish';
    return `${open.length} more to finish`;
};

const todayMessage = (n) => {
    if (n === 0) return 'The first one is the hardest. Start small.';
    if (n === 1) return 'Nice start. Keep the momentum.';
    if (n < 4) return 'Good progress today.';
    return 'Strong day. Remember to rest too.';
};

function Ring({ done, total }) {
    const R = 26;
    const C = 2 * Math.PI * R;
    const p = total ? Math.min(1, done / total) : 0;
    return (
        <svg className="mx-tk-ring" viewBox="0 0 64 64" role="img" aria-label={`${done} of ${total} done`}>
            <circle cx="32" cy="32" r={R} className="mx-tk-ring-bg" />
            <circle cx="32" cy="32" r={R} className="mx-tk-ring-fg" style={{ strokeDasharray: C, strokeDashoffset: C * (1 - p) }} transform="rotate(-90 32 32)" />
            <text x="32" y="38" className="mx-tk-ring-num">{total ? `${done}/${total}` : '0'}</text>
        </svg>
    );
}

export default function TodayPane({ hub, pane, onOpenTask, onOpenBoard }) {
    const { now, categoriesByName } = hub;
    const { focusProgress, nudges, carryOver, doneToday, stats, focusMinutesToday } = pane;
    const { open, done, total } = focusProgress;
    const [more, setMore] = useState(false);
    const [blurred] = useContentBlur();
    const goalMin = Math.max(0, Number(hub.timer?.dailyGoalHours) || 0) * 60;
    const goalPct = goalMin ? Math.min(100, Math.round((focusMinutesToday / goalMin) * 100)) : 0;
    const hasAny = hub.tasks.some((t) => t.status !== 'completed');
    const allDone = total > 0 && open.length === 0;

    return (
        <div className={`mx-tk-today${blurred ? ' is-blurred' : ''}`} data-tour="today-focus">
            <QuickCapture categories={hub.categories} category={hub.capture.category} onCategoryChange={hub.capture.setCategory}
                onSubmit={hub.capture.submit} onNewCategory={hub.openNewCategory} />

            <section className="mx-tk-hero" aria-label="Today's progress">
                <Ring done={done} total={total} />
                <div className="mx-tk-hero-text">
                    <h2>{headline(focusProgress)}</h2>
                    <p>
                        {total > 0 ? `${done} of ${total} done` : 'Choose a few tasks'}
                        {focusMinutesToday > 0 ? ` · ${formatMinutes(focusMinutesToday)} focused` : ''}
                    </p>
                </div>
                {total > 0 && (
                    <button type="button" className="mx-tk-iconbtn" onClick={onOpenBoard} aria-label="Open today's focus as a board"><LayoutGrid size={20} /></button>
                )}
            </section>

            {stats.needNewDate.length > 0 ? (
                <button type="button" className="mx-tk-needdate" onClick={() => hub.openReschedule()}>
                    <CalendarClock size={18} />
                    <span>{stats.needNewDate.length === 1 ? '1 task needs a new date' : `${stats.needNewDate.length} tasks need a new date`}</span>
                    <span className="mx-tk-needdate-go">Reschedule</span>
                </button>
            ) : null}

            {carryOver.length > 0 && (
                <div className="mx-tk-note is-carry" role="status">
                    <div className="mx-tk-note-row">
                        <span className="mx-tk-note-icon"><RotateCcw size={18} /></span>
                        <p>{carryOver.length === 1
                            ? '1 task from your last focus list wasn\'t finished. Add it to today?'
                            : `${carryOver.length} tasks from your last focus list weren't finished. Add them to today?`}</p>
                    </div>
                    <div className="mx-tk-note-actions">
                        <button type="button" className="mx-btn mx-btn-soft" onClick={pane.carryAdd}>
                            {carryOver.length === 1 ? 'Add it' : carryOver.length === 2 ? 'Add both' : `Add all ${carryOver.length}`}
                        </button>
                        <button type="button" className="mx-btn mx-btn-ghost" onClick={pane.carryDismiss}>Not now</button>
                    </div>
                </div>
            )}

            {nudges.length > 0 && (
                <ul className="mx-tk-nudges" aria-label="Suggestions">
                    {nudges.map((n) => {
                        const Icon = NUDGE_ICON[n.kind] || Clock;
                        return (
                            <li key={n.id} className={`mx-tk-note tone-${n.tone}`}>
                                <div className="mx-tk-note-row">
                                    <span className="mx-tk-note-icon"><Icon size={18} /></span>
                                    <p>{n.text}</p>
                                    <button type="button" className="mx-tk-x" onClick={() => pane.nudgeDismiss(n)} aria-label="Dismiss suggestion"><X size={16} /></button>
                                </div>
                                {n.action === 'focus' && (
                                    <div className="mx-tk-note-actions"><button type="button" className="mx-btn mx-btn-soft" onClick={() => pane.nudgeAction(n)}><Play size={14} fill="currentColor" /> Start</button></div>
                                )}
                                {n.action === 'reschedule' && (
                                    <div className="mx-tk-note-actions"><button type="button" className="mx-btn mx-btn-soft" onClick={() => pane.nudgeAction(n)}>New date</button></div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}

            <div className="mx-tk-sechead"><h2>Today's focus</h2>{total > 0 && <span className="mx-tk-count">{open.length} open</span>}</div>

            {total === 0 && (
                <EmptyHero icon={<Target size={26} />} title="What will you do today?" body="Pick a few tasks from your lists. A short list is easier to finish."
                    action={hasAny
                        ? { label: "Choose today's tasks", icon: <Plus size={18} />, onClick: () => hub.setPickerOpen(true) }
                        : { label: 'Create your first task', icon: <Plus size={18} />, onClick: () => hub.openNewTask(undefined, { toToday: true }) }} />
            )}
            {allDone && (
                <EmptyHero icon={<PartyPopper size={26} />} title="You finished everything you picked." body="Take a real break, or add one more if you still have energy."
                    action={{ label: 'Add one more', icon: <Plus size={18} />, onClick: () => hub.setPickerOpen(true) }} />
            )}
            {open.length > 0 && (
                <>
                    <div className="mx-tk-list">
                        {open.map((task) => (
                            <TaskRow key={task.id} task={task} hub={hub} now={now} category={categoriesByName[task.category]} showCategory showStatus
                                onOpen={onOpenTask} onToggle={pane.completeWithToast} inToday
                                trailingFirst={[{ id: 'untoday', label: 'Not today', color: 'var(--primary-color)', icon: <X size={20} />, remove: true, onCommit: () => hub.removeFromFocus(task) }]}
                                action={<button type="button" className="mx-tk-play" onClick={(e) => { e.stopPropagation(); hub.startFocus(task); }} aria-label={`Start focus on "${task.title}"`}><Play size={16} fill="currentColor" /></button>} />
                        ))}
                    </div>
                    <button type="button" className="mx-tk-addrow" onClick={() => hub.setPickerOpen(true)}><Plus size={18} /> Add from your lists</button>
                </>
            )}

            {doneToday.length > 0 && (
                <div className="mx-tk-done">
                    <button type="button" className="mx-tk-done-toggle" onClick={pane.toggleDone} aria-expanded={pane.doneOpen}>
                        <ChevronDown size={18} className={`mx-tk-chev${pane.doneOpen ? ' is-open' : ''}`} /> Done today <span className="mx-tk-count">{doneToday.length}</span>
                    </button>
                    {pane.doneOpen && (
                        <ul className="mx-tk-donelist">
                            {doneToday.map((c) => {
                                const cat = categoriesByName[c.category];
                                return (
                                    <li key={c.id}>
                                        <span className="mx-tk-donecheck"><Check size={12} strokeWidth={3.4} /></span>
                                        <span className="mx-tk-donetitle">{c.title}</span>
                                        {cat && <CategoryIcon value={cat.icon} category={cat} size={20} />}
                                        <time dateTime={c.completed_at}>{formatClock(new Date(c.completed_at))}</time>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            )}

            <section className="mx-tk-prog">
                <button type="button" className="mx-tk-done-toggle" onClick={() => setMore((v) => !v)} aria-expanded={more}>
                    <ChevronDown size={18} className={`mx-tk-chev${more ? ' is-open' : ''}`} /> Your progress
                    <span className="mx-tk-count">{stats.doneToday} today</span>
                </button>
                {more && (
                    <div className="mx-tk-prog-body">
                        <p className="mx-tk-hint">{todayMessage(stats.doneToday)}</p>
                        <div className="mx-tk-stat"><span>This week</span><strong>{stats.thisWeek}</strong></div>
                        <div className="mx-tk-delta">
                            {stats.thisWeek === 0 && stats.lastWeekSoFar === 0 ? 'Nothing yet this week'
                                : stats.delta > 0 ? <><ArrowUp size={13} strokeWidth={2.6} /> {stats.delta} more than this time last week</>
                                    : stats.delta === 0 ? 'Same pace as last week' : `${Math.abs(stats.delta)} fewer than this time last week`}
                        </div>
                        <div className="mx-tk-stat"><span>Active days</span><strong>{stats.activeCount} of 7</strong></div>
                        <ol className="mx-tk-days" aria-label="Days this week with a finished task">
                            {stats.activeDays.map((d) => (
                                <li key={d.key} className={`${d.active ? 'is-active' : ''}${d.isToday ? ' is-today' : ''}${d.isFuture ? ' is-future' : ''}`} title={d.name}>{d.label}</li>
                            ))}
                        </ol>
                        <div className="mx-tk-stat"><span><Timer size={14} /> Focus time today</span><strong>{formatMinutes(focusMinutesToday)}</strong></div>
                        {goalMin > 0 && (
                            <>
                                <div className="mx-tk-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={goalPct}><span style={{ width: `${goalPct}%` }} /></div>
                                <p className="mx-tk-hint">of your {formatMinutes(goalMin)} daily goal</p>
                            </>
                        )}
                        {stats.needNewDate.length === 0 && <p className="mx-tk-ontrack"><CheckCircle2 size={16} /> All deadlines on track</p>}
                    </div>
                )}
            </section>
        </div>
    );
}
