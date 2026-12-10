// WEB-ONLY. The habits list content shared by the phone screen and the tablet left pane.
import React from 'react';
import { Check, ChevronsUp, ChevronDown, Moon, Undo2, Pause, Play, RotateCcw, Pencil, X, Plus, BookOpen, ArrowUpRight, MoreHorizontal } from 'lucide-react';
import { HabitIdeasRow } from '../../../../components/habits/HabitIdeas';
import { StrengthMeter } from '../../../../components/habits/HabitRow';
import SproutIcon, { HabitGlyph } from '../../../../components/SproutIcon';
import { cueSentence, scheduleLabel, scheduleOf } from '../../../../utils/habitInsights';
import { nextDueLabel } from './useHabitsData';
import SwipeRow from '../../components/SwipeRow';
import EmptyHero from '../../components/EmptyHero';
import { ListRow } from '../../components/ListRow';
import { useActionSheet } from '../../components/ActionSheet';
import { currentPeriod, freshStartLine } from './useHabitsData';
import { later } from '../goals/useGoalsData';

const noTap = (e) => e.target.closest?.('[data-mx-no-tap]');

export function Ring({ done, total }) {
    const r = 26;
    const c = 2 * Math.PI * r;
    const p = total ? done / total : 0;
    return (
        <svg className="hb-ring" width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
            <circle cx="32" cy="32" r={r} className="hb-ring-track" />
            <circle cx="32" cy="32" r={r} className="hb-ring-fill" strokeDasharray={c} strokeDashoffset={c * (1 - p)} />
        </svg>
    );
}

export function HabitCard({ habit, d, onOpen, selected }) {
    const { choose } = useActionSheet();
    const { stats } = habit;
    const kind = stats.todayKind;
    const done = kind === 'done' || kind === 'more';
    const skipped = kind === 'skip';
    const weekly = scheduleOf(habit).type === 'weekly';
    const sentence = cueSentence(habit);
    const justChecked = d.justChecked === habit.id;

    const toggleCheck = () => (done ? d.clear(habit) : d.check(habit));
    const menu = () => choose({
        title: habit.title,
        actions: [
            { label: done ? 'Undo check-in' : 'Check in', icon: <Check size={20} />, onSelect: toggleCheck, hidden: skipped },
            { label: kind === 'more' ? 'Count as normal check-in' : 'Did more', icon: <ChevronsUp size={20} />, onSelect: () => (kind === 'more' ? d.less(habit) : d.more(habit)), hidden: skipped },
            { label: 'Rest day (no streak loss)', icon: <Moon size={20} />, onSelect: () => d.skip(habit), hidden: skipped },
            { label: 'Clear today', icon: <Undo2 size={20} />, onSelect: () => d.clear(habit), hidden: !kind },
            { label: 'Edit habit', icon: <Pencil size={20} />, onSelect: () => later(() => d.setBuilder({ open: true, data: habit })) },
            { label: 'Open details', icon: <ArrowUpRight size={20} />, onSelect: () => onOpen(habit) },
            { label: 'Pause habit', icon: <Pause size={20} />, onSelect: () => d.pause(habit) },
        ],
    });

    const leading = skipped ? [] : [done
        ? { id: 'undo', label: 'Undo', icon: <Undo2 size={20} />, color: '#6b7a99', onCommit: () => d.clear(habit) }
        : { id: 'check', label: 'Check in', icon: <Check size={20} />, color: 'var(--mx-success, #2fa66a)', onCommit: () => d.check(habit) }];
    const trailing = [
        !skipped && { id: 'rest', label: 'Rest day', icon: <Moon size={20} />, color: '#6b7a99', onCommit: () => d.skip(habit) },
        { id: 'pause', label: 'Pause', icon: <Pause size={20} />, color: '#d99a2b', onCommit: () => d.pause(habit) },
    ].filter(Boolean);

    return (
        <li className={`mx-hb-card gl-c-${habit.color || 'teal'}${done ? ' is-done' : ''}${skipped ? ' is-skipped' : ''}${justChecked ? ' is-pop' : ''}${selected ? ' is-selected' : ''}`}>
            <SwipeRow leading={leading} trailing={trailing} fullSwipeCommits={leading.length ? 'leading' : 'none'}
                onTap={(e) => { if (!noTap(e)) onOpen(habit); }} onLongPress={menu}>
                <div className="mx-hb-row">
                    <button type="button" data-mx-no-tap className={`mx-hb-check${done ? ' is-on' : ''}`} aria-pressed={done}
                        aria-label={done ? `Undo ${habit.title}` : `Check in ${habit.title}`} onClick={toggleCheck} disabled={skipped}>
                        <span>{done ? <Check size={22} strokeWidth={3} /> : <HabitGlyph emoji={habit.emoji} size={24} />}</span>
                    </button>
                    <div className="mx-hb-main">
                        <span className="mx-hb-title">
                            {habit.title}
                            {kind === 'more' && <span className="mx-hb-badge">Did more</span>}
                            {skipped && <span className="mx-hb-badge is-rest">Rest day</span>}
                        </span>
                        <span className="mx-hb-cue">{sentence || habit.tiny_version}</span>
                        {stats.missedLast && !done && !skipped && <span className="mx-hb-nudge">Missed last time. Don't miss twice, even 2 minutes counts.</span>}
                        <span className="mx-hb-line">
                            {weekly ? (
                                <span className="mx-hb-week" aria-label={`${stats.week.done} of ${stats.week.target} this week`}>
                                    {Array.from({ length: stats.week.target }).map((_, i) => <i key={i} className={i < stats.week.done ? 'is-on' : ''} />)}
                                </span>
                            ) : stats.streak > 0 && <span className="mx-hb-streak">🔥 {stats.streak}</span>}
                            <StrengthMeter strength={stats.strength} compact />
                            {!skipped && (
                                <button type="button" data-mx-no-tap className={`mx-hb-more${kind === 'more' ? ' is-on' : ''}`} aria-pressed={kind === 'more'}
                                    onClick={() => (kind === 'more' ? d.less(habit) : d.more(habit))}>
                                    <ChevronsUp size={15} /> Did more
                                </button>
                            )}
                        </span>
                    </div>
                    <button type="button" data-mx-no-tap className="mx-hb-menu" aria-label={`More for ${habit.title}`} onClick={menu}><MoreHorizontal size={20} /></button>
                </div>
            </SwipeRow>
        </li>
    );
}

function Collapsible({ title, count, open, onToggle, children }) {
    return (
        <section className="mx-hb-collapse">
            <button type="button" className="mx-hb-collapse-head" onClick={onToggle} aria-expanded={open}>
                <ChevronDown size={18} className={open ? 'is-open' : ''} />
                <span>{title}</span> <span className="mx-hb-count">{count}</span>
            </button>
            {open && <div className="mx-section-card">{children}</div>}
        </section>
    );
}

export function HabitsBody({ d, onOpen, selectedId }) {
    const { habits, loading, paused, archived, notToday, groups, countable, doneCount } = d;
    const period = currentPeriod();

    return (
        <div className="mx-hb-body">
            {!loading && <HabitIdeasRow collapsed={d.ideasCollapsed} onToggle={d.toggleIdeas} onOpen={d.openIntro} />}

            {!loading && habits.length === 0 && paused.length === 0 ? (
                <EmptyHero art={<span className="mx-hb-sprout"><SproutIcon size={40} /></span>} title="Start with one tiny habit"
                    body="Pick something you can do in two minutes, and tie it to something you already do every day. That's the whole trick."
                    action={{ label: 'Build my first habit', icon: <Plus size={18} />, onClick: () => d.setBuilder({ open: true, data: null }) }}
                    secondaryAction={{ label: 'How habits work', icon: <BookOpen size={16} />, onClick: () => d.openIntro(0) }} />
            ) : (
                <>
                    <section className="mx-hb-today">
                        <Ring done={doneCount} total={countable.length} />
                        <div className="mx-hb-today-text">
                            <span className="mx-hb-eyebrow">Today</span>
                            <strong>
                                {countable.length === 0 ? 'Nothing due today. Enjoy the rest.'
                                    : doneCount === countable.length ? `All ${countable.length} done. That's who you are now.`
                                        : `${doneCount} of ${countable.length} done`}
                            </strong>
                            {countable.length > 0 && doneCount < countable.length && (
                                <span className="mx-hb-today-sub">{countable.length - doneCount === 1 ? 'One to go. Even the two-minute version counts.' : 'Start with the easiest one.'}</span>
                            )}
                        </div>
                    </section>

                    {d.showWelcome && (
                        <div className="mx-hb-note" role="status">
                            <div>
                                <strong>Welcome back.</strong>{' '}
                                {d.broken.length === 1
                                    ? <>Your streak on <em>{d.broken[0].title}</em> reset, but all {d.broken[0].stats.totalDone} check-ins still count.</>
                                    : <>A few streaks reset, but every check-in you've done still counts.</>}
                                {' '}Today is a fresh start.
                            </div>
                            <button type="button" className="mx-hb-x" onClick={() => d.setHidden(p => ({ ...p, welcome: d.today }))} aria-label="Dismiss"><X size={16} /></button>
                        </div>
                    )}

                    {d.showReview && (
                        <div className="mx-hb-note is-review">
                            <div className="mx-hb-note-main">
                                <div className="mx-hb-note-head">
                                    <span className="mx-hb-eyebrow">Weekly review</span>
                                    <button type="button" className="mx-hb-x" onClick={() => d.setHidden(p => ({ ...p, review: d.weekKey }))} aria-label="Done reviewing"><X size={16} /></button>
                                </div>
                                {d.struggling.length === 0 ? (
                                    <p>Every habit is on track. Keep the same plan this week.</p>
                                ) : (
                                    <>
                                        <p>These have been hard lately. A habit that keeps getting missed is usually too big or badly cued, not a sign you lack discipline.</p>
                                        <ul className="mx-hb-review">
                                            {d.struggling.slice(0, 3).map(h => (
                                                <li key={h.id}>
                                                    <span><HabitGlyph emoji={h.emoji} size={16} /> <strong>{h.title}</strong> · {Math.round(h.stats.rate30 * 100)}% of scheduled days</span>
                                                    <button type="button" className="mx-btn mx-btn-soft" onClick={() => d.setBuilder({ open: true, data: h })}>Make it easier</button>
                                                </li>
                                            ))}
                                        </ul>
                                    </>
                                )}
                            </div>
                        </div>
                    )}

                    {groups.length > 0 && !d.hidden.actionsTip && (
                        <div className="mx-hb-note" role="note">
                            <div>
                                <strong>Check in</strong> when you did the two-minute version. That's enough, and it keeps your streak.{' '}
                                <strong>Did more</strong> is for good days when you did the full version.
                            </div>
                            <button type="button" className="mx-hb-x" onClick={() => d.setHidden(p => ({ ...p, actionsTip: true }))} aria-label="Got it"><X size={16} /></button>
                        </div>
                    )}

                    {groups.map(g => (
                        <section key={g.id} className={`mx-hb-group${g.id === period ? ' is-now' : ''}`}>
                            <h2 className="mx-hb-group-title">
                                <span>{g.emoji} {g.label}</span>
                                {g.id === period && <span className="mx-hb-now">Now</span>}
                            </h2>
                            <ul className="mx-hb-list">
                                {g.items.map(h => <HabitCard key={h.id} habit={h} d={d} onOpen={onOpen} selected={selectedId === h.id} />)}
                            </ul>
                        </section>
                    ))}

                    {notToday.length > 0 && (
                        <Collapsible title="Not today" count={notToday.length} open={d.openLists.notToday} onToggle={() => d.toggleList('notToday')}>
                            {notToday.map(h => (
                                <ListRow key={h.id} className={`gl-c-${h.color || 'teal'}`} chevron onClick={() => onOpen(h)} selected={selectedId === h.id}
                                    leading={<span className="mx-hb-mini-icon"><HabitGlyph emoji={h.emoji} size={18} /></span>}
                                    title={h.title}
                                    subtitle={h.stats.unit === 'week' ? `${h.stats.week.done}/${h.stats.week.target} this week ✓` : (nextDueLabel(h) || scheduleLabel(h))}
                                    trailing={<button type="button" data-mx-no-tap className="mx-btn mx-btn-ghost mx-hb-mini-btn" aria-label={`Check in ${h.title} anyway`} onClick={(e) => { e.stopPropagation(); d.check(h); }}>Check in</button>} />
                            ))}
                        </Collapsible>
                    )}

                    {paused.length > 0 && (
                        <Collapsible title="Paused" count={paused.length} open={d.openLists.paused} onToggle={() => d.toggleList('paused')}>
                            {paused.map(h => (
                                <ListRow key={h.id} as="div" role="button" tabIndex={0} className={`gl-c-${h.color || 'teal'}`} onClick={() => onOpen(h)} selected={selectedId === h.id}
                                    leading={<span className="mx-hb-mini-icon"><HabitGlyph emoji={h.emoji} size={18} /></span>}
                                    title={h.title} subtitle="Paused, history kept"
                                    trailing={<button type="button" data-mx-no-tap className="mx-btn mx-btn-soft mx-hb-mini-btn" onClick={(e) => { e.stopPropagation(); d.resumeHabit(h); }}><Play size={14} /> Resume</button>} />
                            ))}
                        </Collapsible>
                    )}

                    {archived.length > 0 && (
                        <Collapsible title="Archived" count={archived.length} open={d.openLists.archived} onToggle={() => d.toggleList('archived')}>
                            {archived.map(h => (
                                <ListRow key={h.id} as="div" role="button" tabIndex={0} className={`gl-c-${h.color || 'teal'}`} onClick={() => onOpen(h)} selected={selectedId === h.id}
                                    leading={<span className="mx-hb-mini-icon"><HabitGlyph emoji={h.emoji} size={18} /></span>}
                                    title={h.title} subtitle={`${h.stats.totalDone} check-ins`}
                                    trailing={<button type="button" data-mx-no-tap className="mx-btn mx-btn-ghost mx-hb-mini-btn" onClick={(e) => { e.stopPropagation(); d.unarchiveHabit(h.id); }}><RotateCcw size={14} /> Restore</button>} />
                            ))}
                        </Collapsible>
                    )}
                </>
            )}
        </div>
    );
}

export { freshStartLine };
