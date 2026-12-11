import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { startOfWeek, format, getDay, addDays } from 'date-fns';
import { Plus, BookOpen, ChevronDown, Play, RotateCcw, X } from '../components/icons';
import { useHabits } from '../context/HabitsContext';
import { useToast } from '../context/ToastContext';
import { useCelebration } from '../context/CelebrationContext';
import { useSettings } from '../context/SettingsContext';
import { useGrove } from '../context/GroveContext';
import { useBuddies, partnersOf } from '../components/grove/useBuddies';
import { social } from '../platform';
import HabitRow from '../components/habits/HabitRow';
import HabitBuilder from '../components/habits/HabitBuilder';
import { HabitIdeasRow, HabitIdeaReader } from '../components/habits/HabitIdeas';
import { TIME_OF_DAY, dayKey, milestoneFor, scheduleLabel, scheduleOf, strugglingHabits } from '../utils/habitInsights';
import '../components/tasks/tasks.css';
import '../components/goals/goals.css';
import '../components/wellness/wellness.css';
import '../components/habits/habits.css';
import { readPref, writePref } from '../services/syncedStore';
import { play as playSound } from '../services/sound';
import SproutIcon, { HabitGlyph } from '../components/SproutIcon';
import { Emoji } from '../components/icons/Emoji';

/*
 * Habits (brief: docs/phase-one/briefs/habits.md).
 * Today first, grouped by time of day. Forgiving streaks, habit strength,
 * fresh starts and a weekly review that suggests making hard habits easier.
 */

// SYNC-2: habits_intro_seen, habits_ideas_collapsed and habits_cards_hidden follow the person (syncedStore); open lists stay local.
// HABIT-8: "Next: Thu" for a habit that is not due today.
const nextDueLabel = (h) => {
    const s = scheduleOf(h);
    if (s.type === 'weekly') return null;
    for (let i = 1; i <= 7; i++) {
        const d = addDays(new Date(), i);
        if (s.days.has(getDay(d))) return `Next: ${format(d, 'EEE')}`;
    }
    return null;
};
const read = readPref;
const write = (key, value) => writePref(key, value, key === 'habits_cards_hidden' ? {} : undefined);

const currentPeriod = () => {
    const h = new Date().getHours();
    return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
};

const freshStartLine = () => {
    const now = new Date();
    if (now.getDate() === 1) return `A new month. ${format(now, 'MMMM')} is a fresh start.`;
    if (getDay(now) === 1) return 'Monday: a fresh start for the week.';
    return 'Small steps, on the right days.';
};

const Ring = ({ done, total }) => {
    const r = 26;
    const c = 2 * Math.PI * r;
    const p = total ? done / total : 0;
    return (
        <svg className="hb-ring" width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
            <circle cx="32" cy="32" r={r} className="hb-ring-track" />
            <circle cx="32" cy="32" r={r} className="hb-ring-fill" strokeDasharray={c} strokeDashoffset={c * (1 - p)} />
        </svg>
    );
};

const Habits = () => {
    const navigate = useNavigate();
    const { showToast } = useToast();
    const { triggerCelebration } = useCelebration();
    const { settings } = useSettings() || {};
    const {
        habits, allHabits, loading, createHabit, updateHabit, deleteHabit, setHabitLog,
        pauseHabit, resumeHabit, unarchiveHabit, refreshHabits,
    } = useHabits();
    const grove = useGrove();
    const [params, setParams] = useSearchParams();
    // SOC-8: partner faces on rows come from the main process cache (works offline).
    const buddyData = useBuddies(useMemo(() => allHabits.map(h => h.shared_habit_id), [allHabits]));
    // SOC-8: "?invite=<itemId>" (from the bell) opens the builder prefilled from that invite.
    const inviteId = params.get('invite');
    const invite = useMemo(() => (inviteId ? grove.inbox.find(i => i.kind === 'invite' && i.itemId === inviteId && i.itemKind === 'habit') || null : null), [inviteId, grove.inbox]);

    const [builder, setBuilder] = useState({ open: false, data: null });
    const [introOpen, setIntroOpen] = useState(false);
    const [introStart, setIntroStart] = useState(0);
    // HABIT-6: idea row. Open for new users, collapsed once there are 3+ habits, until the user chooses.
    const [ideasPref, setIdeasPref] = useState(() => read('habits_ideas_collapsed', null));
    const [justChecked, setJustChecked] = useState(null);
    const [openLists, setOpenLists] = useState(() => read('habits_open_lists', { notToday: false, paused: false, archived: false }));
    const [hidden, setHidden] = useState(() => read('habits_cards_hidden', {}));

    const today = dayKey();
    const weekKey = dayKey(startOfWeek(new Date(), { weekStartsOn: 1 }));

    useEffect(() => write('habits_open_lists', openLists), [openLists]);
    useEffect(() => write('habits_cards_hidden', hidden), [hidden]);
    useEffect(() => { if (ideasPref !== null) write('habits_ideas_collapsed', ideasPref); }, [ideasPref]);

    // First visit: intro slides (HABIT-1).
    useEffect(() => {
        if (!loading && !read('habits_intro_seen', false)) openIntro(0);
    }, [loading]);
    const openIntro = (start = 0) => { setIntroStart(start); setIntroOpen(true); };
    const closeIntro = () => {
        write('habits_intro_seen', true);
        setIntroOpen(false);
    };

    const due = useMemo(() => habits.filter(h => h.stats.dueToday || h.stats.todayKind), [habits]);
    const notToday = useMemo(() => habits.filter(h => !h.stats.dueToday && !h.stats.todayKind), [habits]);
    const paused = useMemo(() => allHabits.filter(h => h.status === 'paused'), [allHabits]);
    const archived = useMemo(() => allHabits.filter(h => h.status === 'archived'), [allHabits]);

    const countable = due.filter(h => h.stats.todayKind !== 'skip');
    const doneCount = countable.filter(h => h.completedToday).length;

    const groups = useMemo(() => TIME_OF_DAY.map(t => ({
        ...t,
        items: due.filter(h => (h.time_of_day || 'anytime') === t.id),
    })).filter(g => g.items.length), [due]);

    const broken = habits.filter(h => h.stats.broken && !h.completedToday);
    const struggling = strugglingHabits(habits);
    const showReview = [0, 1].includes(getDay(new Date())) && hidden.review !== weekKey && habits.length > 0;
    const showWelcome = broken.length > 0 && hidden.welcome !== today;

    const flash = (id) => {
        setJustChecked(id);
        setTimeout(() => setJustChecked(c => (c === id ? null : c)), 700);
    };

    /* ---------- Actions ---------- */

    const check = async (h, kind = 'done') => {
        const before = h.stats;
        await setHabitLog(h.id, new Date(), kind);
        flash(h.id);

        const weekCompletes = before.unit === 'week' && before.week.done + 1 === before.week.target;
        const newStreak = before.unit === 'day' ? before.streak + 1 : before.streak + (weekCompletes ? 1 : 0);
        const milestone = (before.unit === 'day' || weekCompletes) ? milestoneFor(newStreak, before.unit) : null;
        const othersLeft = countable.filter(x => x.id !== h.id && !x.completedToday).length;
        // UI-5: the celebration plays its own sound (milestone chord, or the four-note run for a full day).
        if (!milestone && !(othersLeft === 0 && countable.length > 1)) playSound('habitCheck');

        if (milestone) {
            triggerCelebration('habit_milestone', `${h.title}: ${milestone}`);
        } else if (othersLeft === 0 && countable.length > 1) {
            triggerCelebration('habits');
        } else if (kind === 'more') {
            showToast(h.full_version ? `Did more: ${h.full_version}` : 'Did more today', 'success');
        } else {
            showToast(h.identity ? `+1 vote for someone who ${h.identity}` : 'Done. Tiny counts.', 'success');
        }
    };

    // "Did more" works straight away: not checked in yet = a full check-in at the "more" level.
    const more = async (h) => {
        if (!h.completedToday) return check(h, 'more');
        await setHabitLog(h.id, new Date(), 'more');
        playSound('habitCheck');
        flash(h.id);
        showToast(h.full_version ? `Did more: ${h.full_version}` : 'Did more today', 'success');
    };

    // Clicking an active "Did more" steps back to a normal check-in.
    const less = async (h) => {
        await setHabitLog(h.id, new Date(), 'done');
    };

    const clear = async (h) => {
        const prev = h.stats.todayKind;
        await setHabitLog(h.id, new Date(), null);
        showToast(`Cleared today for ${h.title}`, 'info', { action: { label: 'Undo', onClick: () => setHabitLog(h.id, new Date(), prev) } });
    };

    const skip = async (h) => {
        const prev = h.stats.todayKind;
        await setHabitLog(h.id, new Date(), 'skip');
        showToast('Rest day. Your streak is safe.', 'info', { action: { label: 'Undo', onClick: () => setHabitLog(h.id, new Date(), prev) } });
    };

    const pause = async (h) => {
        await pauseHabit(h.id);
        showToast(`${h.title} paused. Its history is kept.`, 'info', { action: { label: 'Undo', onClick: () => resumeHabit({ ...h, paused_at: null }) } });
    };

    const closeInvite = () => setParams((p) => { const n = new URLSearchParams(p); n.delete('invite'); return n; }, { replace: true });

    // The invite is gone (answered elsewhere or ended): say so once and tidy the address.
    useEffect(() => {
        if (inviteId && grove.inboxLoaded && !invite) { showToast('That invite is no longer there.', 'info'); closeInvite(); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [inviteId, grove.inboxLoaded, invite]);

    // Accepting makes my own habit (my cue, my place, my identity) and links it; if the cloud says no, nothing is left behind.
    const acceptInvite = async (data, linkId = null) => {
        let id = linkId;
        if (!id) id = await createHabit(data);
        const out = await social.respondInvite(invite.itemId, true, id);
        if (!out?.ok) {
            if (!linkId) await deleteHabit(id);
            showToast(out?.error?.message || 'Could not join. Try again in a moment.', 'error');
            return false;
        }
        await refreshHabits();
        showToast(`You're growing this with ${invite.from?.name || 'your friend'} now.`, 'success');
        closeInvite();
        return true;
    };
    const declineInvite = async () => { await grove.declineInvite(invite); closeInvite(); };

    const saveHabit = async (data) => {
        if (invite && !builder.data) return acceptInvite(data);
        if (builder.data) {
            await updateHabit(builder.data.id, data);
            showToast('Habit updated', 'success');
        } else {
            await createHabit(data);
            showToast(`${data.title} starts today. Two minutes is enough.`, 'success');
        }
    };

    const toggleList = (key) => setOpenLists(prev => ({ ...prev, [key]: !prev[key] }));
    const open = (h) => navigate(`/habits/${h.id}`);
    const period = currentPeriod();

    return (
        <div className="gl-page hb-page">
            <div className="gl-scroll">
                <header className="tk-header">
                    <div>
                        <h1 className="tk-title">Habits</h1>
                        <p className="tk-date">{freshStartLine()}</p>
                    </div>
                    <div className="hb-head-actions">
                        <button type="button" className="tk-btn tk-btn-ghost" onClick={() => openIntro(0)}><BookOpen size={15} /> How habits work</button>
                        <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" onClick={() => setBuilder({ open: true, data: null })}>
                            <Plus size={17} /> New habit
                        </button>
                    </div>
                </header>

                {!loading && (
                    <HabitIdeasRow
                        collapsed={ideasPref ?? habits.length >= 3}
                        onToggle={() => setIdeasPref(!(ideasPref ?? habits.length >= 3))}
                        onOpen={openIntro}
                    />
                )}

                {!loading && habits.length === 0 && paused.length === 0 ? (
                    <div className="gl-empty">
                        <span className="gl-empty-icon"><SproutIcon size={36} /></span>
                        <h3>Start with one tiny habit</h3>
                        <p>Pick something you can do in two minutes, and tie it to something you already do every day. That's the whole trick.</p>
                        <div className="gl-empty-actions">
                            <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" onClick={() => setBuilder({ open: true, data: null })}><Plus size={17} /> Build my first habit</button>
                            <button type="button" className="tk-btn tk-btn-ghost tk-btn-lg" onClick={() => openIntro(0)}><BookOpen size={16} /> How habits work</button>
                        </div>
                    </div>
                ) : (
                    <>
                        <section className="hb-today-card">
                            <Ring done={doneCount} total={countable.length} />
                            <div className="hb-today-text">
                                <span className="tk-eyebrow">Today</span>
                                <strong>
                                    {countable.length === 0 ? 'Nothing due today. Enjoy the rest.'
                                        : doneCount === countable.length ? `All ${countable.length} done. That's who you are now.`
                                            : `${doneCount} of ${countable.length} done`}
                                </strong>
                                {countable.length > 0 && doneCount < countable.length && (
                                    <span className="hb-today-sub">{countable.length - doneCount === 1 ? 'One to go. Even the two-minute version counts.' : 'Start with the easiest one.'}</span>
                                )}
                            </div>
                        </section>

                        {showWelcome && (
                            <div className="hb-card hb-welcome" role="status">
                                <div>
                                    <strong>Welcome back.</strong>{' '}
                                    {broken.length === 1
                                        ? <>Your streak on <em>{broken[0].title}</em>{' '}reset, but all {broken[0].stats.totalDone} check-ins still count.</>
                                        : <>A few streaks reset, but every check-in you've done still counts.</>}
                                    {' '}Today is a fresh start.
                                </div>
                                <button type="button" className="tk-icon-btn" onClick={() => setHidden(p => ({ ...p, welcome: today }))} aria-label="Dismiss"><X size={15} /></button>
                            </div>
                        )}

                        {showReview && (
                            <div className="hb-card hb-review-card">
                                <div className="hb-review-head">
                                    <span className="tk-eyebrow">Weekly review</span>
                                    <button type="button" className="tk-icon-btn" onClick={() => setHidden(p => ({ ...p, review: weekKey }))} aria-label="Done reviewing"><X size={15} /></button>
                                </div>
                                {struggling.length === 0 ? (
                                    <p>Every habit is on track. Keep the same plan this week.</p>
                                ) : (
                                    <>
                                        <p>These have been hard lately. A habit that keeps getting missed is usually too big or badly cued, not a sign you lack discipline.</p>
                                        <ul className="hb-review-items">
                                            {struggling.slice(0, 3).map(h => (
                                                <li key={h.id}>
                                                    <span><HabitGlyph emoji={h.emoji} size={15} /> <strong>{h.title}</strong> · {Math.round(h.stats.rate30 * 100)}% of scheduled days</span>
                                                    <button type="button" className="tk-btn tk-btn-soft" onClick={() => setBuilder({ open: true, data: h })}>Make it easier</button>
                                                </li>
                                            ))}
                                        </ul>
                                    </>
                                )}
                            </div>
                        )}

                        {groups.length > 0 && !hidden.actionsTip && (
                            <div className="hb-tip" role="note">
                                <span>
                                    Press <strong>Check in</strong> (or tap the circle) when you did the tiny version. That's enough, and it keeps your streak. The ring around the circle shows how strong the habit is getting.{' '}
                                    <strong>Did more</strong> is for good days when you went further. Both count.
                                </span>
                                <button type="button" className="tk-icon-btn" onClick={() => setHidden(p => ({ ...p, actionsTip: true }))} aria-label="Got it"><X size={15} /></button>
                            </div>
                        )}

                        {groups.map(g => (
                            <section key={g.id} className={`hb-group ${g.id === period ? 'is-now' : ''}`}>
                                <h2 className="hb-group-title">
                                    <span><Emoji e={g.emoji} /> {g.label}</span>
                                    {g.id === period && <span className="hb-now">Now</span>}
                                </h2>
                                <ul className="hb-list">
                                    {g.items.map(h => (
                                        <HabitRow
                                            key={h.id}
                                            habit={h}
                                            justChecked={justChecked === h.id}
                                            onCheck={check}
                                            onMore={more}
                                            onLess={less}
                                            onSkip={skip}
                                            onClear={clear}
                                            onOpen={open}
                                            onPause={pause}
                                            buddies={partnersOf(buddyData[h.shared_habit_id])}
                                        />
                                    ))}
                                </ul>
                            </section>
                        ))}

                        {notToday.length > 0 && (
                            <Collapsible title="Not today" count={notToday.length} open={openLists.notToday} onToggle={() => toggleList('notToday')}>
                                {notToday.map(h => (
                                    <li key={h.id} className={`hb-mini gl-c-${h.color || 'teal'}`}>
                                        <button type="button" onClick={() => open(h)}>
                                            <span><HabitGlyph emoji={h.emoji} size={15} /></span> {h.title}
                                            <em>{h.stats.unit === 'week' ? `${h.stats.week.done}/${h.stats.week.target} this week ✓` : (nextDueLabel(h) || scheduleLabel(h))}</em>
                                        </button>
                                        <button type="button" className="hb-mini-check" onClick={() => check(h)} aria-label={`Check in ${h.title} anyway`}>Check in</button>
                                    </li>
                                ))}
                            </Collapsible>
                        )}

                        {paused.length > 0 && (
                            <Collapsible title="Paused" count={paused.length} open={openLists.paused} onToggle={() => toggleList('paused')}>
                                {paused.map(h => (
                                    <li key={h.id} className={`hb-mini gl-c-${h.color || 'teal'}`}>
                                        <button type="button" onClick={() => open(h)}><span><HabitGlyph emoji={h.emoji} size={15} /></span> {h.title}<em>Paused, history kept</em></button>
                                        <button type="button" className="tk-btn tk-btn-soft" onClick={() => resumeHabit(h)}><Play size={13} /> Resume</button>
                                    </li>
                                ))}
                            </Collapsible>
                        )}

                        {archived.length > 0 && (
                            <Collapsible title="Archived" count={archived.length} open={openLists.archived} onToggle={() => toggleList('archived')}>
                                {archived.map(h => (
                                    <li key={h.id} className={`hb-mini gl-c-${h.color || 'teal'}`}>
                                        <button type="button" onClick={() => open(h)}><span><HabitGlyph emoji={h.emoji} size={15} /></span> {h.title}<em>{h.stats.totalDone} check-ins</em></button>
                                        <button type="button" className="tk-btn tk-btn-ghost" onClick={() => unarchiveHabit(h.id)}><RotateCcw size={13} /> Restore</button>
                                    </li>
                                ))}
                            </Collapsible>
                        )}
                    </>
                )}
            </div>

            <HabitBuilder
                isOpen={builder.open || Boolean(invite)}
                initialData={builder.data}
                invite={builder.open ? null : invite}
                otherHabits={allHabits}
                onClose={() => { if (invite && !builder.open) closeInvite(); else setBuilder({ open: false, data: null }); }}
                onSave={saveHabit}
                onLinkExisting={(habitId) => acceptInvite(null, habitId)}
                onDeclineInvite={declineInvite}
                onOpenIntro={() => openIntro(0)}
            />
            <HabitIdeaReader isOpen={introOpen} start={introStart} onClose={closeIntro} onBuild={() => { closeIntro(); if (!builder.open) setBuilder({ open: true, data: null }); }} />
        </div>
    );
};

const Collapsible = ({ title, count, open, onToggle, children }) => (
    <section className="hb-collapse">
        <button type="button" className="hb-collapse-head" onClick={onToggle} aria-expanded={open}>
            <ChevronDown size={16} className={open ? 'is-open' : ''} />
            {title} <span className="tk-pill">{count}</span>
        </button>
        {open && <ul className="hb-mini-list">{children}</ul>}
    </section>
);

export default Habits;
