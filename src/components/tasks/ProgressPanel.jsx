import React from 'react';
import { ArrowUp, CalendarClock, CheckCircle2, ChevronDown, Timer } from 'lucide-react';
import { formatMinutes } from '../../utils/taskInsights';
import { useAttention } from '../../hooks/useAttention';
import AttentionBadge from './AttentionBadge';

const todayMessage = (n) => {
    if (n === 0) return 'The first one is the hardest. Start small.';
    if (n === 1) return 'Nice start. Keep the momentum.';
    if (n < 4) return 'Good progress today.';
    return 'Strong day. Remember to rest too.';
};

// Self-comparison only, and never punishing: fewer than last week is stated plainly, not in red.
const WeekDelta = ({ thisWeek, lastWeekSoFar, delta }) => {
    if (thisWeek === 0 && lastWeekSoFar === 0) {
        return <span className="tk-delta is-neutral">Nothing yet this week</span>;
    }
    if (delta > 0) {
        return (
            <span className="tk-delta is-up">
                <ArrowUp size={12} strokeWidth={2.5} /> {delta} more than this time last week
            </span>
        );
    }
    if (delta === 0) return <span className="tk-delta is-neutral">Same pace as last week</span>;
    return <span className="tk-delta is-neutral">{Math.abs(delta)} fewer than this time last week</span>;
};

const ProgressPanel = ({ stats, focusMinutesToday, dailyGoalHours, onReschedule }) => {
    const { quiet, snooze } = useAttention();
    const { doneToday, thisWeek, lastWeekSoFar, delta, activeDays, activeCount, needNewDate } = stats;
    const goalMinutes = Math.max(0, Number(dailyGoalHours) || 0) * 60;
    const focusPct = goalMinutes ? Math.min(100, Math.round((focusMinutesToday / goalMinutes) * 100)) : 0;

    return (
        <aside className="tk-card tk-progress" aria-labelledby="tk-progress-title">
            <div className="tk-eyebrow" id="tk-progress-title">Your progress</div>

            <div className="tk-hero-stat">
                <span className="tk-hero-num">{doneToday}</span>
                <div>
                    <div className="tk-hero-label">done today</div>
                    <div className="tk-hero-sub">{todayMessage(doneToday)}</div>
                </div>
            </div>

            <div className="tk-stat">
                <div className="tk-stat-row">
                    <span className="tk-stat-label">This week</span>
                    <span className="tk-stat-value">{thisWeek}</span>
                </div>
                <WeekDelta thisWeek={thisWeek} lastWeekSoFar={lastWeekSoFar} delta={delta} />
            </div>

            <div className="tk-stat">
                <div className="tk-stat-row">
                    <span className="tk-stat-label">Active days</span>
                    <span className="tk-stat-value tk-stat-small">{activeCount} of 7</span>
                </div>
                <ol className="tk-days" aria-label="Days this week with a finished task">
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
            </div>

            <div className="tk-stat">
                <div className="tk-stat-row">
                    <span className="tk-stat-label"><Timer size={13} /> Focus time today</span>
                    <span className="tk-stat-value tk-stat-small">{formatMinutes(focusMinutesToday)}</span>
                </div>
                {goalMinutes > 0 && (
                    <>
                        <div className="tk-track tk-track-thin" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={focusPct}>
                            <span className="tk-track-fill" style={{ width: `${focusPct}%` }} />
                        </div>
                        <div className="tk-stat-foot">of your {formatMinutes(goalMinutes)} daily goal</div>
                    </>
                )}
            </div>

            {needNewDate.length > 0 ? (
                <div className={`tk-needdate-wrap ${quiet ? 'is-quiet' : ''}`}>
                    <button type="button" className="tk-needdate" onClick={onReschedule}>
                        <CalendarClock size={16} />
                        <span>
                            {needNewDate.length === 1 ? '1 task needs a new date' : `${needNewDate.length} tasks need a new date`}
                        </span>
                        <ChevronDown size={15} className="tk-needdate-chevron" />
                    </button>
                    {!quiet && (
                        <AttentionBadge
                            onReschedule={onReschedule}
                            onSnooze={snooze}
                            label={`${needNewDate.length === 1 ? '1 task needs' : `${needNewDate.length} tasks need`} a new date. Pick new dates`}
                        />
                    )}
                </div>
            ) : (
                <div className="tk-ontrack">
                    <CheckCircle2 size={16} /> All deadlines on track
                </div>
            )}
        </aside>
    );
};

export default ProgressPanel;
