import React from 'react';
import { Check, ChevronsUp, Moon, Undo2, Pause } from 'lucide-react';
import Menu from '../goals/Menu';
import { cueSentence, strengthLabel, scheduleOf } from '../../utils/habitInsights';
import { HabitGlyph } from '../SproutIcon';

/** Small strength meter: grows toward "Automatic" (~66 days). */
export const StrengthMeter = ({ strength, compact = false }) => (
    <span className={`hb-strength ${compact ? 'is-compact' : ''}`} title={`Habit strength ${Math.round(strength * 100)}%`}>
        <span className="hb-strength-bar"><span style={{ width: `${Math.max(4, strength * 100)}%` }} /></span>
        {!compact && <span className="hb-strength-label">{strengthLabel(strength)}</span>}
    </span>
);

/**
 * One habit on the Today list. "Check in" = the two-minute version (showing up).
 * "Did more" = went beyond it; works with or without checking in first.
 * The emoji tile is a shortcut for Check in. Rest day is a planned skip (menu).
 */
const HabitRow = ({ habit, onCheck, onMore, onLess, onSkip, onClear, onOpen, onPause, justChecked }) => {
    const { stats } = habit;
    const kind = stats.todayKind;
    const done = kind === 'done' || kind === 'more';
    const skipped = kind === 'skip';
    const weekly = scheduleOf(habit).type === 'weekly';
    const sentence = cueSentence(habit);

    return (
        <li className={`hb-row gl-c-${habit.color || 'teal'} ${done ? 'is-done' : ''} ${skipped ? 'is-skipped' : ''} ${justChecked ? 'is-pop' : ''}`}>
            <button
                type="button"
                className={`hb-check ${done ? 'is-on' : ''}`}
                onClick={() => (done ? onClear(habit) : onCheck(habit))}
                aria-label={done ? `Undo ${habit.title}` : `Check in ${habit.title}`}
                aria-pressed={done}
            >
                {done ? <Check size={18} strokeWidth={3} /> : <span className="hb-check-emoji"><HabitGlyph emoji={habit.emoji} size={22} /></span>}
            </button>

            <button type="button" className="hb-row-main" onClick={() => onOpen(habit)}>
                <span className="hb-row-title">
                    {habit.title}
                    {kind === 'more' && <span className="hb-more-badge">Did more</span>}
                    {skipped && <span className="hb-rest-badge">Rest day</span>}
                </span>
                <span className="hb-row-cue">{sentence || habit.tiny_version}</span>
                {stats.missedLast && !done && !skipped && (
                    <span className="hb-nudge">Missed last time. Don't miss twice, even 2 minutes counts.</span>
                )}
            </button>

            <div className="hb-row-side">
                {weekly ? (
                    <span className="hb-week" title="This week">
                        {Array.from({ length: stats.week.target }).map((_, i) => (
                            <span key={i} className={i < stats.week.done ? 'is-on' : ''} />
                        ))}
                    </span>
                ) : (
                    stats.streak > 0 && (
                        <span className="hb-streak" title={`Current streak: ${stats.streak} ${stats.unit}s`}>
                            🔥 {stats.streak}
                        </span>
                    )
                )}
                <StrengthMeter strength={stats.strength} compact />

                {/* The two daily actions, always visible. */}
                <div className="hb-actions">
                    <button
                        type="button"
                        className={`hb-act hb-act-check ${done ? 'is-on' : ''}`}
                        onClick={() => (done ? onClear(habit) : onCheck(habit))}
                        aria-pressed={done}
                        title={done ? 'Checked in. Click to undo.' : `Check in: ${habit.tiny_version || habit.title}`}
                    >
                        <Check size={15} strokeWidth={3} />
                        <span className="hb-act-text">
                            <span className="hb-act-label">{done ? 'Done' : 'Check in'}</span>
                            <span className="hb-act-sub">{habit.tiny_version || 'Two-minute version'}</span>
                        </span>
                    </button>
                    <button
                        type="button"
                        className={`hb-act hb-act-more ${kind === 'more' ? 'is-on' : ''}`}
                        onClick={() => (kind === 'more' ? onLess(habit) : onMore(habit))}
                        aria-pressed={kind === 'more'}
                        title={kind === 'more'
                            ? 'Did more today. Click to count it as a normal check-in.'
                            : habit.full_version ? `Did the full version: ${habit.full_version}` : 'Went beyond the two-minute version'}
                    >
                        <ChevronsUp size={15} />
                        <span className="hb-act-text">
                            <span className="hb-act-label">Did more</span>
                            <span className="hb-act-sub">{habit.full_version || 'Went further'}</span>
                        </span>
                    </button>
                </div>

                <Menu
                    label={`More for ${habit.title}`}
                    items={[
                        { label: 'Rest day (no streak loss)', icon: <Moon size={15} />, onClick: () => onSkip(habit), hidden: skipped },
                        { label: 'Clear today', icon: <Undo2 size={15} />, onClick: () => onClear(habit), hidden: !kind },
                        { label: 'Pause habit', icon: <Pause size={15} />, onClick: () => onPause(habit) },
                    ]}
                />
            </div>
        </li>
    );
};

export default HabitRow;
