import React from 'react';
import { format } from 'date-fns';
import { UserPlus } from 'lucide-react';
import { Avatar } from './people';
import { describeActivity, gradientCopy, timeAgo } from '../../utils/goalInsights';
import { HabitGlyph } from '../SproutIcon';

const PACE_COPY = {
    ahead: { tone: 'good', line: 'ahead of your target' },
    'on-track': { tone: 'good', line: 'right on your target' },
    behind: { tone: 'warn', line: 'later than your target. Fewer steps, or a new date?' },
    'no-target': { tone: 'neutral', line: '' },
};

/**
 * Right column of a goal: Progress (with pace), People, Logbook.
 * Logbook = progress principle: a visible record of small wins.
 */
const GoalSidePanel = ({ progress, milestonesDone, milestonesTotal, stepsDone, stepsTotal, pace, members, activity, achieved, habits = [], onOpenHabit, onAddHabit, notes = [], onOpenNote, onNewNote }) => {
    const pct = Math.round(progress * 100);
    const paceInfo = pace ? PACE_COPY[pace.verdict] : null;

    return (
        <aside className="gl-side">
            <section className="gl-panel">
                <span className="tk-eyebrow">Progress</span>
                <div className="gl-prog-big">
                    <strong>{achieved ? 100 : pct}%</strong>
                    <span>{gradientCopy(milestonesDone, milestonesTotal)}</span>
                </div>
                <div className="gl-bar" aria-hidden="true"><span style={{ width: `${achieved ? 100 : pct}%` }} /></div>
                <dl className="gl-prog-list">
                    <div><dt>Milestones</dt><dd>{milestonesDone} / {milestonesTotal}</dd></div>
                    <div><dt>Steps</dt><dd>{stepsDone} / {stepsTotal}</dd></div>
                </dl>
                {!achieved && (
                    pace ? (
                        <p className={`gl-pace tone-${paceInfo.tone}`}>
                            At this pace: about <strong>{format(pace.eta, 'MMM d, yyyy')}</strong>{paceInfo.line ? `, ${paceInfo.line}` : '.'}
                        </p>
                    ) : (
                        <p className="gl-pace tone-neutral">Finish a few steps and a pace forecast appears here.</p>
                    )
                )}
            </section>

            <section className="gl-panel">
                <span className="tk-eyebrow">Supporting habits</span>
                {habits.length === 0 ? (
                    <p className="gl-hint">Big goals are built by small daily habits. Link one from the habit builder.</p>
                ) : (
                    <ul className="gl-habits">
                        {habits.map(h => (
                            <li key={h.id}>
                                <button type="button" onClick={() => onOpenHabit?.(h)}>
                                    <span className="gl-habit-emoji"><HabitGlyph emoji={h.emoji} size={16} /></span>
                                    <span className="gl-habit-title">{h.title}</span>
                                    <span className={`gl-habit-state ${h.completedToday ? 'is-done' : ''}`}>
                                        {h.completedToday ? 'Done today' : h.stats?.streak ? `🔥 ${h.stats.streak}` : 'Today'}
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
                {onAddHabit && (
                    <button type="button" className="tk-btn tk-btn-ghost gl-invite" onClick={onAddHabit}>Go to Habits</button>
                )}
            </section>

            <section className="gl-panel">
                <span className="tk-eyebrow">Notes</span>
                {notes.length === 0 ? (
                    <p className="gl-hint">Research, ideas and meeting notes for this goal live here.</p>
                ) : (
                    <ul className="gl-habits">
                        {notes.map(n => (
                            <li key={n.id}>
                                <button type="button" onClick={() => onOpenNote?.(n)}>
                                    <span className="gl-habit-emoji">📝</span>
                                    <span className="gl-habit-title">{n.title || 'Untitled'}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
                {onNewNote && <button type="button" className="tk-btn tk-btn-ghost gl-invite" onClick={onNewNote}>New note for this goal</button>}
            </section>

            <section className="gl-panel">
                <span className="tk-eyebrow">People</span>
                <ul className="gl-people">
                    {members.map((m, i) => (
                        <li key={m.id ?? `me-${i}`}>
                            <Avatar person={m} size={30} />
                            <span className="gl-people-name">{m.name}{m.isMe && m.name !== 'You' ? ' (you)' : ''}</span>
                            <span className="gl-people-role">Owner</span>
                        </li>
                    ))}
                </ul>
                <button type="button" className="tk-btn tk-btn-ghost gl-invite" disabled title="Team goals arrive with sync in phase two">
                    <UserPlus size={14} /> Invite friends <span className="gl-soon">Soon</span>
                </button>
            </section>

            <section className="gl-panel gl-log">
                <span className="tk-eyebrow">Logbook</span>
                {activity.length === 0 ? (
                    <p className="gl-hint">Your wins on this goal will collect here.</p>
                ) : (
                    <ol className="gl-log-list">
                        {activity.map(a => (
                            <li key={a.id} className={`gl-log-item type-${a.type}`}>
                                <Avatar person={members[0]} size={22} title="" />
                                <div>
                                    <p>{describeActivity(a)}</p>
                                    {a.payload?.note && <blockquote>{a.payload.note}</blockquote>}
                                    <time dateTime={a.created_at}>{timeAgo(a.created_at)}</time>
                                </div>
                            </li>
                        ))}
                    </ol>
                )}
            </section>
        </aside>
    );
};

export default GoalSidePanel;
