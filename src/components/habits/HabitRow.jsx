import React from 'react';
import { Flame, Moon, Undo2, Pause, ChevronUp, Check } from 'lucide-react';
import Menu from '../goals/Menu';
import { strengthLabel, scheduleOf, cueSentence } from '../../utils/habitInsights';
import { HabitGlyph } from '../SproutIcon';
import { GroveFace } from '../grove/GroveParts';

/** Small strength meter: grows toward "Automatic" (~66 days). Used on the habit details page. */
export const StrengthMeter = ({ strength, compact = false }) => (
    <span className={`hb-strength ${compact ? 'is-compact' : ''}`} title={`Habit strength ${Math.round(strength * 100)}%`}>
        <span className="hb-strength-bar"><span style={{ width: `${Math.max(4, strength * 100)}%` }} /></span>
        {!compact && <span className="hb-strength-label">{strengthLabel(strength)}</span>}
    </span>
);

const R = 21;
const CIRC = 2 * Math.PI * R;

/** HABIT-8: the check ring. The outer arc is habit strength; inside is the glyph, a moon (rest day) or a drawn check. */
const StrengthRing = ({ strength, done, skipped, missed, glyph }) => (
    <>
        <svg className="hb-ring-svg" viewBox="0 0 48 48" aria-hidden="true">
            <circle className={`hb-ring-track ${missed ? 'is-missed' : ''}`} cx="24" cy="24" r={R} />
            <circle
                className="hb-ring-arc"
                cx="24" cy="24" r={R}
                strokeDasharray={`${Math.max(0, Math.min(1, strength)) * CIRC} ${CIRC}`}
                transform="rotate(-90 24 24)"
            />
            <circle className="hb-ring-disc" cx="24" cy="24" r="17" />
            <path className="hb-ring-tick" d="M16.5 24.8 L21.8 30 L31.5 18.6" pathLength="1" />
        </svg>
        <span className="hb-ring-inner">
            {skipped ? <Moon size={19} /> : !done && glyph}
        </span>
    </>
);

/** Line 2 cue, kept short: "After I pour my coffee". */
const shortCue = (habit) => {
    const cue = (habit.cue || '').trim();
    if (!cue) return '';
    const l = /^[A-Z][a-z]/.test(cue) ? cue[0].toLowerCase() + cue.slice(1) : cue;
    if (habit.cue_type === 'urge') return `When you feel the urge to ${l}`;
    if (habit.cue_type === 'time') return `At ${cue}`;
    return `After I ${l}`;
};

/**
 * One habit on the Today list (HABIT-8, HABIT-9). One primary action: the "Check in" button (the ring does the same on click)
 * = the two-minute version. "Did more" is a small quiet chip, works with or without checking in first. Rest day is a planned skip (menu).
 */
const HabitRow = ({ habit, onCheck, onMore, onLess, onSkip, onClear, onOpen, onPause, justChecked, buddies = [] }) => {
    const { stats } = habit;
    const kind = stats.todayKind;
    const more = kind === 'more';
    const done = kind === 'done' || more;
    const skipped = kind === 'skip';
    const missed = !!stats.missedLast && !done && !skipped;
    const weekly = scheduleOf(habit).type === 'weekly';
    const tiny = (habit.tiny_version || habit.title || '').trim();
    const cue = shortCue(habit);
    const pct = Math.round(stats.strength * 100);
    const ringTitle = `Strength ${pct}% · ${strengthLabel(stats.strength)}`;
    const identity = (habit.identity || '').trim();

    return (
        <li className={`hb-row gl-c-${habit.color || 'teal'} ${done ? 'is-done' : ''} ${more ? 'is-more' : ''} ${skipped ? 'is-skipped' : ''} ${missed ? 'is-missed' : ''} ${justChecked ? 'is-pop' : ''}`}>
            <button
                type="button"
                className="hb-check"
                onClick={() => (done ? onClear(habit) : onCheck(habit))}
                tabIndex={-1}
                aria-hidden="true"
                title={ringTitle}
            >
                <StrengthRing
                    strength={stats.strength}
                    done={done}
                    skipped={skipped}
                    missed={missed}
                    glyph={<HabitGlyph emoji={habit.emoji} size={22} />}
                />
                {more && <span className="hb-ring-up" aria-hidden="true"><ChevronUp size={11} strokeWidth={3.2} /></span>}
            </button>

            <button type="button" className="hb-row-main" onClick={() => onOpen(habit)}>
                <span className="hb-row-title">
                    {habit.title}
                    {skipped && <span className="hb-rest-badge">Rest day</span>}
                </span>
                {done ? (
                    <span className="hb-row-line hb-row-identity">
                        <span className="hb-sr">{cueSentence(habit)} </span>
                        {identity ? <>+1 vote · someone who {identity}</> : <>Done. Tiny counts.</>}
                    </span>
                ) : (
                    <span className="hb-row-line">
                        <span className="hb-row-tiny">Tiny:</span> {tiny}{cue ? ` · ${cue}` : ''}
                    </span>
                )}
                {missed && (
                    <span className="hb-row-line hb-row-missed">Missed last time. Today's tiny version keeps it going.</span>
                )}
            </button>

            <div className="hb-row-side">
                {buddies.length > 0 && (
                    <span className="hb-buddies" data-testid="row-buddies" aria-label={`Growing with ${buddies.map(b => b.name).join(', ')}`}>
                        {buddies.slice(0, 3).map(b => (
                            <span key={b.userId} className={`hb-buddy ${b.today ? 'is-today' : ''}`} title={`${b.name}${b.today ? ' checked in today' : ''}`}>
                                <GroveFace value={b.avatar} name={b.name} size={22} />
                            </span>
                        ))}
                    </span>
                )}
                {weekly ? (
                    <span className="hb-week" title={`This week: ${stats.week.done} of ${stats.week.target}`}>
                        {Array.from({ length: stats.week.target }).map((_, i) => (
                            <span key={i} className={i < stats.week.done ? 'is-on' : ''} />
                        ))}
                    </span>
                ) : (
                    stats.streak > 0 && (
                        <span className="hb-streak" title={`Current streak: ${stats.streak} ${stats.unit}s`}>
                            <Flame size={14} strokeWidth={2.2} />
                            <span>{stats.streak} {stats.unit}{stats.streak === 1 ? '' : 's'}</span>
                        </span>
                    )
                )}

                {!skipped && (
                    <button
                        type="button"
                        className={`hb-more-chip2 ${more ? 'is-on' : ''}`}
                        onClick={() => (more ? onLess(habit) : onMore(habit))}
                        aria-pressed={more}
                        title={more
                            ? 'Did more today. Click to count it as a normal check-in.'
                            : habit.full_version ? `Did the full version: ${habit.full_version}` : 'Went beyond the two-minute version'}
                    >
                        <span aria-hidden="true">{more ? 'Did more ✓' : '↑ Did more'}</span>
                        <span className="hb-sr">Did more</span>
                    </button>
                )}

                <button
                    type="button"
                    className={`hb-checkin ${done ? 'is-done' : ''} ${skipped ? 'is-rest' : ''}`}
                    onClick={() => (done ? onClear(habit) : onCheck(habit))}
                    aria-label={done ? `Undo ${habit.title}` : `Check in ${habit.title}`}
                    aria-pressed={done}
                    title={done ? 'Done today. Click to undo.'
                        : weekly ? `This week: ${stats.week.done} of ${stats.week.target}. Check in: ${tiny}`
                            : `Check in: ${tiny}`}
                >
                    {done ? (
                        <>
                            <span className="hb-checkin-done"><Check size={15} strokeWidth={3} /> Done</span>
                            <span className="hb-checkin-undo"><Undo2 size={14} /> Undo</span>
                        </>
                    ) : (
                        <><Check size={15} strokeWidth={2.6} /> <span>Check in</span></>
                    )}
                </button>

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
