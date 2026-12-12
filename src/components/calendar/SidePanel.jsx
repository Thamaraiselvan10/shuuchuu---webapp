import React, { useState } from 'react';
import { format, differenceInCalendarDays } from 'date-fns';
import { Wand2, GripVertical, CalendarCheck, X, ChevronDown, Target } from '../icons';
import { fmtDuration, fmtRange, taskMinutes } from '../../utils/calendarInsights';
import { Emoji } from '../icons/Emoji';

const DRAG_TYPE = 'application/x-shuuchuu';

const PlanItem = ({ payload, title, meta, color, emoji, late, minutes, onFindTime }) => (
    <li
        className={`cl-plan-item gl-c-${color || 'blue'} ${late ? 'is-late' : ''}`}
        draggable
        onDragStart={(e) => {
            e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(payload));
            e.dataTransfer.effectAllowed = 'move';
        }}
        title="Drag onto the calendar to plan when you'll do it"
    >
        <GripVertical size={13} className="cl-plan-grip" aria-hidden="true" />
        <span className="cl-plan-text">
            <span className="cl-plan-title">{emoji ? <><Emoji e={emoji} />{' '}</> : null}{title}</span>
            <span className="cl-plan-meta">{meta}{minutes ? ` · ${fmtDuration(minutes)}` : ''}</span>
        </span>
    </li>
);

/** A collapsible group inside "To plan": "Needs a new date · 1". */
const Sub = ({ title, count, late = false, children }) => {
    const [open, setOpen] = useState(true);
    return (
        <div className="cl-sub">
            <button type="button" className={`cl-side-sub ${late ? 'is-late' : ''}`} onClick={() => setOpen(o => !o)} aria-expanded={open}>
                <ChevronDown size={12} className={open ? 'is-open' : ''} /> {title} · {count}
            </button>
            {open && children}
        </div>
    );
};

const Section = ({ title, count, children, defaultOpen = true }) => {
    const [open, setOpen] = useState(defaultOpen);
    return (
        <section className="cl-side-sec">
            <button type="button" className="cl-side-head" onClick={() => setOpen(o => !o)} aria-expanded={open}>
                <ChevronDown size={14} className={open ? 'is-open' : ''} />
                <span className="tk-eyebrow">{title}</span>
                {count != null && <span className="tk-pill">{count}</span>}
            </button>
            {open && children}
        </section>
    );
};

/**
 * Right panel: Next up and To plan
 * (needs a new date, open tasks, goal steps), each draggable onto the grid.
 */
const SidePanel = ({ lateTasks, openTasks, openSteps, nextUp, nearestGoal, onFindTime, onItemClick }) => (
    <aside className="cl-side">
        <Section title="Next up" count={nextUp.length}>
            <ul className="cl-next">
                {nextUp.length === 0 ? (
                    <li className="cl-next-empty">Nothing else timed today.</li>
                ) : nextUp.map(it => (
                    <li key={it.id}>
                        <button type="button" className={`cl-next-item gl-c-${it.color || 'blue'}`} onClick={(e) => onItemClick(it, e.currentTarget.getBoundingClientRect())}>
                            <span className="cl-next-time">{fmtRange(it.start, it.end)}</span>
                            <span className="cl-next-title">{it.emoji ? <><Emoji e={it.emoji} />{' '}</> : null}{it.title}</span>
                        </button>
                    </li>
                ))}
            </ul>
            {nearestGoal && (
                <p className="cl-countdown">
                    <Target size={13} className="cl-countdown-ic" /> <strong>{nearestGoal.title}</strong>:{' '}
                    {(() => {
                        const n = differenceInCalendarDays(new Date(nearestGoal.deadline), new Date());
                        return n === 0 ? 'target is today' : `${n} day${n === 1 ? '' : 's'} to the target (${format(new Date(nearestGoal.deadline), 'MMM d')})`;
                    })()}
                </p>
            )}
        </Section>

        <Section title="To plan" count={lateTasks.length + openTasks.length + openSteps.length}>
            <p className="cl-side-hint">Find a time in the calendar: drag a task onto a free slot.</p>
            {lateTasks.length > 0 && (
                <Sub title="Needs a new date" count={lateTasks.length} late>
                    <ul className="cl-plan">
                        {lateTasks.map(t => (
                            <PlanItem key={t.id} payload={{ type: 'task', id: t.id }} title={t.title} late
                                meta={`Was due ${format(new Date(t.due_at), 'MMM d')}`} minutes={taskMinutes(t)} color="amber" onFindTime={onFindTime} />
                        ))}
                    </ul>
                </Sub>
            )}
            {openTasks.length > 0 && (
                <Sub title="Tasks" count={openTasks.length}>
                    <ul className="cl-plan">
                        {openTasks.map(t => (
                            <PlanItem key={t.id} payload={{ type: 'task', id: t.id }} title={t.title}
                                meta={t.due_at ? `Due ${format(new Date(t.due_at), 'EEE MMM d')}` : t.category || 'Task'}
                                minutes={taskMinutes(t)} color="blue" onFindTime={onFindTime} />
                        ))}
                    </ul>
                </Sub>
            )}
            {openSteps.length > 0 && (
                <Sub title="Goal steps" count={openSteps.length}>
                    <ul className="cl-plan">
                        {openSteps.map(s => (
                            <PlanItem key={s.id} payload={{ type: 'step', id: s.id }} title={s.title} emoji={s.goal_emoji}
                                meta={s.goal_title} minutes={s.estimate_minutes || 0} color={s.goal_color || 'violet'} onFindTime={onFindTime} />
                        ))}
                    </ul>
                </Sub>
            )}
            {lateTasks.length + openTasks.length + openSteps.length === 0 && (
                <p className="cl-side-hint">Everything open has a time. Nice.</p>
            )}
        </Section>
    </aside>
);

export default SidePanel;
