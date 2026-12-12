import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { format } from 'date-fns';
import { ArrowLeft, Pencil, Pause, Play, Archive, RotateCcw, Trash2, Target } from '../components/icons';
import { useHabits } from '../context/HabitsContext';
import { useGoals } from '../context/GoalsContext';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import Menu from '../components/goals/Menu';
import HabitBuilder from '../components/habits/HabitBuilder';
import { StrengthMeter } from '../components/habits/HabitRow';
import {
    AUTOMATIC_DAYS, TIME_OF_DAY, cueSentence, hardestWeekday, heatmap, scheduleLabel, strengthLabel, usualTime,
} from '../utils/habitInsights';
import '../components/tasks/tasks.css';
import '../components/goals/goals.css';
import '../components/habits/habits.css';
import { HabitGlyph } from '../components/SproutIcon';
import PartnerPanel from '../components/grove/PartnerPanel';
import { social } from '../platform';
import { Emoji } from '../components/icons/Emoji';
import { HABIT_LINES } from '../data/habitLines';

const STATE_LABEL = { done: 'Done', more: 'Did more', skip: 'Rest day', miss: 'Missed', off: 'Not scheduled', before: '', future: '' };
const NEXT_KIND = { off: 'done', miss: 'done', done: 'more', more: 'skip', skip: null };

/** One calm line for this habit's page: fits where the habit is now, and stays the same all day. */
const pickHabitLine = (habit, stats) => {
    const group = stats.missedLast && !habit.completedToday ? 'rebuild'
        : stats.totalDone === 0 ? 'start'
            : stats.strength >= 0.9 ? 'strong'
                : stats.streak >= 7 ? 'steady'
                    : stats.streak >= 1 ? 'building' : 'any';
    const pool = [...HABIT_LINES[group], ...HABIT_LINES.any];
    const seed = `${habit.id}${new Date().toDateString()}`;
    let h = 0;
    for (let k = 0; k < seed.length; k++) h = (h * 31 + seed.charCodeAt(k)) >>> 0;
    return pool[h % pool.length];
};

const HabitDetails = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const { showToast } = useToast();
    const confirm = useConfirm();
    const { goals } = useGoals();
    const {
        allHabits, loading, updateHabit, deleteHabit, setHabitLog,
        pauseHabit, resumeHabit, archiveHabit, unarchiveHabit,
    } = useHabits();
    const habit = allHabits.find(h => h.id === id) || null;
    const [editOpen, setEditOpen] = useState(false);

    useEffect(() => {
        if (!loading && !habit) navigate('/habits', { replace: true });
    }, [loading, habit, navigate]);

    const cells = useMemo(() => (habit ? heatmap(habit, 52) : []), [habit]);
    if (!habit) return <div className="gl-page" />;

    const { stats } = habit;
    const hard = hardestWeekday(habit);
    const usual = usualTime(habit);
    const planned = habit.time_of_day && habit.time_of_day !== 'anytime' ? habit.time_of_day : null;
    const goal = habit.goal_id ? goals.find(g => g.id === habit.goal_id) : null;
    const moreCount = habit.logs.filter(l => l.kind === 'more').length;
    const sentence = cueSentence(habit);
    const status = habit.status;

    const cycle = async (cell) => {
        if (cell.state === 'future' || cell.state === 'before') return;
        await setHabitLog(habit.id, cell.date, NEXT_KIND[cell.state] ?? null);
    };

    // Costly (the history goes too): confirm, with Archive as the gentler path.
    const askDelete = async () => {
        const days = habit.logs.length;
        const ok = await confirm({
            title: `Delete “${habit.title}”?`,
            body: `Removes the habit and ${days} ${days === 1 ? 'day' : 'days'} of history. This can't be undone.`,
            tone: 'danger',
            confirmLabel: 'Delete habit',
            cancelLabel: 'Keep it',
            alternative: status !== 'archived' ? { label: 'Archive instead', onSelect: () => archiveHabit(habit.id) } : null,
        });
        if (!ok) return;
        if (habit.shared_habit_id) await social.leave(habit.shared_habit_id); // SOC-8: partners see that I left; if offline, the link goes with the habit anyway
        await deleteHabit(habit.id);
        showToast('Habit deleted.', 'success');
        navigate('/habits');
    };

    const menu = [
        { label: 'Pause', icon: <Pause size={15} />, onClick: () => pauseHabit(habit.id), hidden: status !== 'active' },
        { label: 'Resume', icon: <Play size={15} />, onClick: () => resumeHabit(habit), hidden: status !== 'paused' },
        { label: 'Archive', icon: <Archive size={15} />, onClick: () => archiveHabit(habit.id), hidden: status === 'archived' },
        { label: 'Restore', icon: <RotateCcw size={15} />, onClick: () => unarchiveHabit(habit.id), hidden: status !== 'archived' },
        { label: 'Delete', icon: <Trash2 size={15} />, onClick: askDelete, danger: true },
    ];

    const monthLabels = cells.map((col, i) => {
        const first = col[0].date;
        const prev = i > 0 ? cells[i - 1][0].date : null;
        return !prev || prev.getMonth() !== first.getMonth() ? format(first, 'MMM') : '';
    });

    return (
        <div className={`gl-page hb-page gl-c-${habit.color || 'teal'}`}>
            <div className="gl-scroll">
                <button type="button" className="gl-back" onClick={() => navigate('/habits')}>
                    <ArrowLeft size={15} /> Habits
                </button>

                <header className="gl-hero">
                    <span className="gl-hero-emoji" aria-hidden="true"><HabitGlyph emoji={habit.emoji} size={30} /></span>
                    <div className="gl-hero-main">
                        <div className="gl-hero-top">
                            <span className="gl-hero-area">{scheduleLabel(habit)} · {TIME_OF_DAY.find(t => t.id === (habit.time_of_day || 'anytime'))?.label}</span>
                            {status !== 'active' && <span className="gl-hero-area">{status === 'paused' ? 'Paused' : 'Archived'}</span>}
                            {habit.cue_type === 'urge' && <span className="gl-hero-area">Replacement habit</span>}
                        </div>
                        <h1 className="gl-hero-title">{habit.title}</h1>
                        {habit.identity && <p className="hb-identity">I'm becoming someone who {habit.identity}.</p>}
                        {sentence && <blockquote className="hb-sentence">{sentence}</blockquote>}
                        <p className="hb-line">{pickHabitLine(habit, stats)}</p>
                        {goal && (
                            <button type="button" className="hb-goal-link" onClick={() => navigate(`/goals/${goal.id}`)}>
                                <Target size={13} /> Supports <Emoji e={goal.emoji || '🎯'} /> {goal.title}
                            </button>
                        )}
                    </div>
                    <div className="hb-hstats" aria-label="Habit stats">
                        <div className="hb-hstat hb-hstat-strength">
                            <span className="tk-eyebrow">Habit strength</span>
                            <strong>{Math.round(stats.strength * 100)}<small>%</small></strong>
                            <StrengthMeter strength={stats.strength} />
                            <span className="hb-stat-sub">
                                {stats.strength >= 0.9 ? 'Runs on autopilot now.' : `Automatic after about ${AUTOMATIC_DAYS} days.`}
                            </span>
                        </div>
                        <div className="hb-hstat">
                            <span className="tk-eyebrow">Current streak</span>
                            <strong>{stats.streak}<small>{stats.unit === 'week' ? (stats.streak === 1 ? 'week' : 'weeks') : (stats.streak === 1 ? 'day' : 'days')}</small></strong>
                            {stats.missedLast && !habit.completedToday && stats.todayKind !== 'skip' && <span className="hb-stat-sub">Don’t miss twice.</span>}
                        </div>
                        <div className="hb-hstat">
                            <span className="tk-eyebrow">Best streak</span>
                            <strong>{stats.best}<small>{stats.unit === 'week' ? (stats.best === 1 ? 'week' : 'weeks') : (stats.best === 1 ? 'day' : 'days')}</small></strong>
                        </div>
                        <div className="hb-hstat">
                            <span className="tk-eyebrow">All check-ins</span>
                            <strong>{stats.totalDone}</strong>
                            <span className="hb-stat-sub">never resets{moreCount ? ` · did more ${moreCount}×` : ''}</span>
                        </div>
                    </div>
                    <div className="gl-hero-actions">
                        <button type="button" className="tk-btn tk-btn-ghost" onClick={() => setEditOpen(true)}><Pencil size={14} /> Edit</button>
                        <Menu items={menu} label="Habit actions" />
                    </div>
                </header>

                <section className="gl-panel">
                    <div className="hb-heat-head">
                        <span className="tk-eyebrow">Last 12 months</span>
                        <span className="hb-heat-hint">Forgot to check in? Click a past day to fix it.</span>
                    </div>
                    <div className="hb-heat-wrap" style={{ '--cols': cells.length }}>
                        <div className="hb-heat-days" aria-hidden="true">
                            {['', 'Mon', '', 'Wed', '', 'Fri', '', 'Sun'].map((d, i) => <span key={i}>{d}</span>)}
                        </div>
                        <div className="hb-heat-cols">
                            <div className="hb-heat-months" aria-hidden="true">
                                {monthLabels.map((m, i) => <span key={i}>{m}</span>)}
                            </div>
                            <div className="hb-heat">
                                {cells.map((col, i) => (
                                    <div key={i} className="hb-heat-col">
                                        {col.map(c => (
                                            <button
                                                key={c.key}
                                                type="button"
                                                className={`hb-cell s-${c.state}`}
                                                title={c.state === 'future' || c.state === 'before' ? '' : `${format(c.date, 'EEE, MMM d')}: ${STATE_LABEL[c.state]}`}
                                                onClick={() => cycle(c)}
                                                disabled={c.state === 'future' || c.state === 'before'}
                                                aria-label={`${format(c.date, 'MMM d')}: ${STATE_LABEL[c.state] || 'none'}`}
                                            />
                                        ))}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                    <div className="hb-legend">
                        <span><i className="hb-cell s-done" /> Done</span>
                        <span><i className="hb-cell s-more" /> Did more</span>
                        <span><i className="hb-cell s-skip" /> Rest day</span>
                        <span><i className="hb-cell s-miss" /> Missed</span>
                    </div>
                </section>

                <div className="hb-detail-grid">
                    <section className="gl-panel">
                        <span className="tk-eyebrow">What the data says</span>
                        <ul className="hb-insights">
                            {stats.rate30 !== null && (
                                <li>
                                    You showed up on <strong>{Math.round(stats.rate30 * 100)}%</strong> of scheduled days in the last 30.
                                    {stats.rate30 < 0.5 ? ' Try shrinking it to an even smaller version.' : stats.rate30 >= 0.85 ? ' That is excellent.' : ''}
                                </li>
                            )}
                            {hard && (
                                <li><strong>{hard.label}</strong> are hardest ({Math.round(hard.rate * 100)}%). Plan a smaller version or a different cue for that day.</li>
                            )}
                            {usual && (
                                <li>
                                    You usually check in in the <strong>{usual}</strong>.
                                    {planned && planned !== usual ? ` It's planned for the ${planned}; moving it might fit your day better.` : ''}
                                </li>
                            )}
                            <li>Strength: <strong>{strengthLabel(stats.strength)}</strong>. {stats.strength < 0.3 ? 'Early days are the hardest. Keep it tiny.' : 'Keep the cue the same; consistency is doing the work.'}</li>
                        </ul>
                    </section>

                    <PartnerPanel habit={habit} />
                </div>
            </div>

            <HabitBuilder
                isOpen={editOpen}
                initialData={habit}
                otherHabits={allHabits}
                onClose={() => setEditOpen(false)}
                onSave={async (data) => { await updateHabit(habit.id, data); showToast('Habit updated', 'success'); }}
            />
        </div>
    );
};

export default HabitDetails;
