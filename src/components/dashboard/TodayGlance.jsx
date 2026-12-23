import React, { useId } from 'react';
import { Check, Minus, PenLine, Plus } from '../icons';
import ActionMenu from '../ActionMenu';
import { fmtMins } from '../../utils/dashboardInsights';

/*
 * DASH-4: "Today at a glance". Three quiet stats on the hero's ground band, under the day timeline
 * (NowCard's `glance` slot): focus time (with this week's focus days as seven small circles under its
 * label, and a small pencil beside it to change the daily focus goal), today's three, and habits. Each stat is a button (never a heading: the smoke test matches card
 * headings by part of their name). Brief: docs/phase-one/briefs/dashboard-living-sky.md (4.7).
 * onOpen(id) with id 'focus' | 'tasks' | 'habits'; Dashboard.jsx decides where it goes.
 * onSetGoal(hours) is TimerContext.setDailyGoalHours (the setting the old Focus progress card changed).
 *
 * DASH-4 P4 "Ground strip": no boxes. Each stat is a small line-art glyph from the landscape
 * (focus = an hourglass filling with sand, tasks = three stepping stones on a path, habits = a sprout
 * in a pot that grows with the day's check-ins), then the
 * number and its label. A finished stat gets a quiet
 * check. Glyph fills play once on mount (`still` or reduced motion: none).
 */
// The three glyphs share one 32 x 32 box, one 1.6 px stroke with round caps: --db-ink-soft for the
// drawing, the accent only for the part that shows progress.

const Hourglass = ({ p }) => {
    const id = useId().replace(/:/g, '');
    const top = (1 - p) * 9; // sand left in the top bulb
    const low = p * 10; // sand in the bottom bulb
    return (
        <svg className="db-mark db-mark-focus" viewBox="0 0 32 32" aria-hidden="true">
            <defs>
                <clipPath id={`${id}t`}><path d="M10 5 C10 11 15 13.5 16 16 C17 13.5 22 11 22 5 Z" /></clipPath>
                <clipPath id={`${id}b`}><path d="M10 27 C10 21 15 18.5 16 16 C17 18.5 22 21 22 27 Z" /></clipPath>
            </defs>
            {top > 0.2 && <rect className="db-sand is-top" x="8" y={16 - top} width="16" height={top} clipPath={`url(#${id}t)`} />}
            {low > 0.2 && <rect className="db-sand is-low" x="8" y={27 - low} width="16" height={low} clipPath={`url(#${id}b)`} />}
            <path className="db-line" d="M10 5 C10 11 15 13.5 16 16 C17 13.5 22 11 22 5 M10 27 C10 21 15 18.5 16 16 C17 18.5 22 21 22 27" />
            <path className="db-line" d="M8 4.5 H24 M8 27.5 H24" />
        </svg>
    );
};

const STONES = [[5.5, 25.5], [16, 19], [26.5, 12.5]];
const Stones = ({ done, total }) => {
    const on = total <= 3 ? Math.min(done, 3) : Math.round((done / total) * 3);
    return (
        <svg className="db-mark db-mark-tasks" viewBox="0 0 32 32" aria-hidden="true">
            <path className="db-line is-faint" d="M1 28.5 C7 28 10 21.5 16 21.5 S25 15 31 10" />
            {STONES.map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="3.4" ry="2.2" className={`db-stone ${i < on ? 'is-on' : ''}`} style={{ '--i': i }} />)}
        </svg>
    );
};

const Sprout = ({ share }) => {
    const all = share >= 1;
    const s = 0.7 + 0.3 * Math.min(1, share);
    const stemTop = all ? 8.5 : 12;
    return (
        <svg className={`db-mark db-mark-habits ${all ? 'is-all' : ''}`} viewBox="0 0 32 32" aria-hidden="true">
            <path className="db-line" d="M10.5 22 H21.5 L20 28.5 H12 Z" />
            {share <= 0 ? <ellipse className="db-seed" cx="16" cy="20.4" rx="2" ry="1.4" /> : (
                <g className="db-grow">
                    <path className="db-stem" d={`M16 22 V${stemTop}`} />
                    <g transform={`translate(16 17) scale(${s}) translate(-16 -17)`}>
                        <path className="db-leaf" d="M16 18 C14.5 13 10 11.5 6.5 12.5 C7.5 17 12 19 16 18 Z" />
                        <path className="db-leaf" d="M16 15.5 C17.5 10.5 22 9 25.5 10 C24.5 14.5 20 16.5 16 15.5 Z" />
                    </g>
                    {all && <circle className="db-bud" cx="16" cy="6.4" r="2.5" />}
                </g>
            )}
        </svg>
    );
};

const Stat = ({ kind, done, label, onClick, mark, value, sub, extra }) => (
    <button type="button" className={`db-stat is-${kind} ${done ? 'is-done' : ''}`} onClick={onClick} aria-label={label}>
        <span className="db-stat-vis">{mark}</span>
        <span className="db-stat-text">
            <strong className="db-stat-value">{value}{done && <Check size={14} strokeWidth={3} className="db-stat-tick" aria-hidden="true" />}</strong>
            <span className="db-stat-label">{sub}</span>
            {extra}
        </span>
    </button>
);

// The focus week inside the focus stat: seven small circles from the week start, lit on days with
// focus, today ringed, days ahead faint. Each has its own tooltip; the stat's aria-label says the count.
const WeekDots = ({ days = [] }) => (
    <span className="db-wkd" aria-hidden="true">
        {days.map((d, i) => (
            <span key={d.key} style={{ '--i': i }}
                className={`db-wkd-dot ${d.showed ? 'is-on' : ''} ${d.isToday ? 'is-today' : ''} ${d.future ? 'is-future' : ''}`}
                title={`${d.long.slice(0, 3)}: ${d.future ? 'still ahead' : d.showed ? 'focused' : d.isToday ? 'no focus yet' : 'no focus'}`} />
        ))}
    </span>
);

/** Daily focus goal choices (hours) and the stepper size, for the small goal menu beside the focus stat. */
const GOALS = [0.5, 1, 1.5, 2, 3, 4];
const STEP = 0.25;
const clampGoal = (h) => Math.min(12, Math.max(STEP, Math.round(h / STEP) * STEP));

export const TodayGlance = ({ minutes = 0, goalHours = 2, onSetGoal, focus, habits = [], week, onOpen, still = false, editing = false }) => {
    const goal = Math.max(1, goalHours * 60);
    const p = Math.min(1, minutes / goal);
    const reached = p >= 1;
    const { done = 0, total = 0 } = focus || {};
    const hDone = habits.filter(h => h.completedToday).length;
    const hAll = habits.length;
    const count = week?.count ?? 0;
    const elapsed = week?.elapsed ?? 1;
    const weekLine = `Focused ${count} of ${elapsed} ${elapsed === 1 ? 'day' : 'days'} this week.`;
    const setGoal = (h) => onSetGoal?.(clampGoal(h));
    const goalItems = [
        // Two rows of three: the menu is 244 px wide, six choices in one row would not fit.
        ...[['Shorter', GOALS.slice(0, 3)], ['Longer', GOALS.slice(3)]].map(([label, list]) => ({
            type: 'segmented', label, value: list.includes(goalHours) ? goalHours : null, onChange: setGoal,
            options: list.map(h => ({ value: h, label: fmtMins(h * 60) })),
        })),
        'divider',
        { label: `15 minutes less (${fmtMins(clampGoal(goalHours - STEP) * 60)})`, icon: <Minus size={15} />, disabled: goalHours <= STEP, onSelect: () => setGoal(goalHours - STEP) },
        { label: `15 minutes more (${fmtMins(clampGoal(goalHours + STEP) * 60)})`, icon: <Plus size={15} />, disabled: goalHours >= 12, onSelect: () => setGoal(goalHours + STEP) },
    ];

    return (
        <div className={`db-glance ${still ? 'is-still' : ''}`} role="group" aria-label="Today at a glance">
            {/* The goal button sits beside the stat button (never inside it). */}
            <div className="db-stat-wrap is-focus">
                <Stat kind="focus" done={reached} onClick={() => onOpen('focus')}
                    label={reached
                        ? `Focus today: ${fmtMins(minutes)}. Daily goal reached. ${weekLine} Open Focus`
                        : `Focus today: ${fmtMins(minutes)} of ${fmtMins(goal)}. ${weekLine} Open Focus`}
                    mark={<Hourglass p={p} />}
                    value={fmtMins(minutes)}
                    sub={reached ? 'Daily goal reached' : `of ${fmtMins(goal)} focus goal`}
                    extra={<WeekDots days={week?.days} />} />
                {onSetGoal && (
                    <ActionMenu items={goalItems} label="Change daily focus goal" caption={`Daily focus goal: ${fmtMins(goal)}`}
                        triggerClassName="db-stat-goal" triggerTitle="Change daily focus goal" triggerIcon={<PenLine size={14} />}
                        disabled={editing} align="left" />
                )}
            </div>

            <Stat kind="tasks" done={total > 0 && done >= total} onClick={() => onOpen('tasks')}
                label={total === 0 ? "Today's focus: nothing picked yet. Pick today's three" : `Today's focus: ${done} of ${total} finished. Show today's picks`}
                mark={<Stones done={done} total={total} />}
                value={total === 0 ? 'None yet' : `${done} of ${total}`}
                sub={total === 0 ? "Pick today's three" : "today's focus done"} />

            <Stat kind="habits" done={hAll > 0 && hDone >= hAll} onClick={() => onOpen('habits')}
                label={hAll === 0 ? 'Habits: none due today. Open Habits' : `Habits: ${hDone} of ${hAll} checked in today. Show today's habits`}
                mark={<Sprout share={hAll > 0 ? hDone / hAll : 0} />}
                value={hAll === 0 ? 'None due' : `${hDone} of ${hAll}`}
                sub={hAll === 0 ? 'No habits due today' : 'habits checked in'} />
        </div>
    );
};
