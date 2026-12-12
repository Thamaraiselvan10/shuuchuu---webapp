import React from 'react';
import { ArrowUp, CalendarClock, CheckCircle2, Timer } from '../icons';
import { formatMinutes } from '../../utils/taskInsights';
import { useAttention } from '../../hooks/useAttention';
import AttentionBadge from './AttentionBadge';

/*
 * TASK-12: "Your progress", minimal. Same facts as before (done today, this week against last week, active days,
 * focus time against the daily goal, tasks that need a new date) in one small card with no extra headings.
 * Self-comparison only, never punishing: fewer than last week is stated plainly, not in red.
 */
const weekLine = ({ thisWeek, lastWeekSoFar, delta }) => {
    if (thisWeek === 0 && lastWeekSoFar === 0) return { text: 'Nothing yet this week', up: false };
    if (delta > 0) return { text: `${delta} more than this time last week`, up: true };
    if (delta === 0) return { text: 'Same pace as last week', up: false };
    return { text: `${Math.abs(delta)} fewer than this time last week`, up: false };
};

const ProgressPanel = ({ stats, focusMinutesToday, dailyGoalHours, onReschedule }) => {
    const { quiet, snooze } = useAttention();
    const { doneToday, activeDays, activeCount, needNewDate } = stats;
    const week = weekLine(stats);
    const goalMinutes = Math.max(0, Number(dailyGoalHours) || 0) * 60;
    const focusPct = goalMinutes ? Math.min(100, Math.round((focusMinutesToday / goalMinutes) * 100)) : 0;

    return (
        <aside className="tk-progress is-head" aria-label="Your progress">
            <div className="tk-strip-main">
                <span className="tk-hero-num">{doneToday}</span>
                <span className="tk-strip-text">
                    <strong>done today</strong>
                    <span className={`tk-delta ${week.up ? 'is-up' : 'is-neutral'}`}>
                        {week.up && <ArrowUp size={11} strokeWidth={2.5} />} {week.text}
                    </span>
                </span>
            </div>

            <ol className="tk-days" aria-label={`Days this week with a finished task: ${activeCount} of 7`}>
                {activeDays.map((d) => (
                    <li
                        key={d.key}
                        className={`tk-day ${d.active ? 'is-active' : ''} ${d.isToday ? 'is-today' : ''} ${d.isFuture ? 'is-future' : ''}`}
                        title={`${d.name}${d.active ? ': tasks done' : ''}`}
                    >
                        {d.label}
                    </li>
                ))}
            </ol>

            <div className="tk-strip-focus">
                <span className="tk-strip-focus-label"><Timer size={13} /> Focus {formatMinutes(focusMinutesToday)}{goalMinutes > 0 && <em> / {formatMinutes(goalMinutes)}</em>}</span>
                {goalMinutes > 0 && (
                    <div className="tk-track tk-track-thin" role="progressbar" aria-label="Focus goal" aria-valuemin={0} aria-valuemax={100} aria-valuenow={focusPct}>
                        <span className="tk-track-fill" style={{ width: `${focusPct}%` }} />
                    </div>
                )}
            </div>

        </aside>
    );
};

export default ProgressPanel;
