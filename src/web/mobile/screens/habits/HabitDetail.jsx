// WEB-ONLY. Habit detail for phones (pushed screen) and tablets (right pane). Logic: useHabitDetail.js.
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { Pencil, MoreHorizontal, Pause, Play, Archive, RotateCcw, Trash2, UserPlus, Target, Check, ChevronsUp, Moon, Eraser } from '../../../../components/icons';
import HabitBuilder from '../../../../components/habits/HabitBuilder';
import { StrengthMeter } from '../../../../components/habits/HabitRow';
import { HabitGlyph } from '../../../../components/SproutIcon';
import { AUTOMATIC_DAYS, TIME_OF_DAY, scheduleLabel, strengthLabel } from '../../../../utils/habitInsights';
import Screen from '../../components/Screen';
import { DateTimeField } from '../../components/Field';
import { useActionSheet } from '../../components/ActionSheet';
import { useHabitDetail } from './useHabitDetail';
import { later } from '../goals/useGoalsData';
import { Emoji } from '../../../../components/icons/Emoji';

const STATE_LABEL = { done: 'Done', more: 'Did more', skip: 'Rest day', miss: 'Missed', off: 'Not scheduled', before: '', future: '' };
const DAY_KIND = { done: 'done', more: 'more', skip: 'skip' };

function Heatmap({ d }) {
    const scroller = useRef(null);
    const [sel, setSel] = useState(null);
    const cells = d.cells;

    // Start at the most recent weeks.
    useEffect(() => { const el = scroller.current; if (el) el.scrollLeft = el.scrollWidth; }, [cells.length]);

    const monthLabels = cells.map((col, i) => {
        const first = col[0].date;
        const prev = i > 0 ? cells[i - 1][0].date : null;
        return !prev || prev.getMonth() !== first.getMonth() ? format(first, 'MMM') : '';
    });
    const flat = cells.flat();
    const current = sel ? flat.find(c => c.key === sel) : null;
    const editable = current && current.state !== 'future' && current.state !== 'before';

    const pick = (e) => {
        const key = e.target.closest?.('[data-day]')?.getAttribute('data-day');
        if (key) setSel(key);
    };
    const onDate = (e) => {
        const v = e.target.value;
        if (v) setSel(v);
    };
    const set = async (kind) => {
        if (!current) return;
        await d.setDay(current.date, kind);
    };
    const cur = current?.state;
    const today = format(new Date(), 'yyyy-MM-dd');
    const firstDay = flat[0] ? format(flat[0].date, 'yyyy-MM-dd') : undefined;

    return (
        <section className="mx-hb-panel">
            <div className="mx-hb-heat-head">
                <span className="mx-hb-eyebrow">Last 12 months</span>
                <span className="mx-hb-heat-hint">Forgot to check in? Tap a day to fix it.</span>
            </div>
            <div className="mx-hb-heat-wrap" ref={scroller} tabIndex={0} aria-label="Habit history, scroll sideways">
                <div className="hb-heat-days mx-hb-heat-days" aria-hidden="true">
                    {['', 'Mon', '', 'Wed', '', 'Fri', '', 'Sun'].map((x, i) => <span key={i}>{x}</span>)}
                </div>
                <div className="hb-heat-cols mx-hb-heat-cols">
                    <div className="hb-heat-months mx-hb-heat-months" aria-hidden="true">
                        {monthLabels.map((m, i) => <span key={i}>{m}</span>)}
                    </div>
                    <div className="hb-heat mx-hb-heat" onClick={pick} role="grid" aria-label="Days">
                        {cells.map((col, i) => (
                            <div key={i} className="hb-heat-col mx-hb-heat-col" role="row">
                                {col.map(c => (
                                    <div key={c.key} role="gridcell" data-day={c.key} aria-label={`${format(c.date, 'MMM d')}: ${STATE_LABEL[c.state] || 'none'}`}
                                        className={`hb-cell mx-hb-cell s-${c.state}${sel === c.key ? ' is-sel' : ''}`} />
                                ))}
                            </div>
                        ))}
                    </div>
                </div>
            </div>
            <div className="hb-legend mx-hb-legend">
                <span><i className="hb-cell s-done" /> Done</span>
                <span><i className="hb-cell s-more" /> Did more</span>
                <span><i className="hb-cell s-skip" /> Rest day</span>
                <span><i className="hb-cell s-miss" /> Missed</span>
            </div>

            <div className="mx-hb-day">
                <DateTimeField type="date" label="Fix a day" value={sel || ''} min={firstDay} max={today} onChange={onDate} />
                {current && (
                    <>
                        <p className="mx-hb-day-state">
                            <strong>{format(current.date, 'EEEE, MMM d')}</strong>
                            <span>{editable ? (STATE_LABEL[cur] || 'Nothing logged') : (cur === 'future' ? 'In the future' : 'Before this habit started')}</span>
                        </p>
                        <div className="mx-hb-day-btns" role="group" aria-label="Set this day">
                            <button type="button" className={`mx-btn mx-btn-soft${cur === 'done' ? ' is-on' : ''}`} disabled={!editable} aria-pressed={cur === 'done'} onClick={() => set(DAY_KIND.done)}><Check size={16} /> Done</button>
                            <button type="button" className={`mx-btn mx-btn-soft${cur === 'more' ? ' is-on' : ''}`} disabled={!editable} aria-pressed={cur === 'more'} onClick={() => set(DAY_KIND.more)}><ChevronsUp size={16} /> Did more</button>
                            <button type="button" className={`mx-btn mx-btn-soft${cur === 'skip' ? ' is-on' : ''}`} disabled={!editable} aria-pressed={cur === 'skip'} onClick={() => set(DAY_KIND.skip)}><Moon size={16} /> Rest day</button>
                            <button type="button" className="mx-btn mx-btn-ghost" disabled={!editable || !['done', 'more', 'skip'].includes(cur)} onClick={() => set(null)}><Eraser size={16} /> Clear</button>
                        </div>
                    </>
                )}
            </div>
        </section>
    );
}

export default function HabitDetail({ id, embedded = false, onMissing, onDeleted }) {
    const navigate = useNavigate();
    const { choose } = useActionSheet();
    const d = useHabitDetail(id, { onMissing, onDeleted });
    const [editOpen, setEditOpen] = useState(false);
    const habit = d.habit;

    if (!habit) return embedded ? <div className="mx-hb-detail-empty" /> : <Screen title="Habit" back tabBar={false} search={false}><div /></Screen>;

    const { stats } = habit;
    const status = habit.status;

    const menu = () => choose({
        title: habit.title,
        actions: [
            { label: 'Pause', icon: <Pause size={20} />, onSelect: () => d.pauseHabit(habit.id), hidden: status !== 'active' },
            { label: 'Resume', icon: <Play size={20} />, onSelect: () => d.resumeHabit(habit), hidden: status !== 'paused' },
            { label: 'Archive', icon: <Archive size={20} />, onSelect: () => d.archiveHabit(habit.id), hidden: status === 'archived' },
            { label: 'Restore', icon: <RotateCcw size={20} />, onSelect: () => d.unarchiveHabit(habit.id), hidden: status !== 'archived' },
            { label: 'Delete', icon: <Trash2 size={20} />, danger: true, onSelect: () => later(d.askDelete) },
        ],
    });

    const body = (
        <div className={`mx-hb-detail gl-c-${habit.color || 'teal'}`}>
            <header className="mx-hb-hero">
                <span className="mx-hb-hero-emoji" aria-hidden="true"><HabitGlyph emoji={habit.emoji} size={32} /></span>
                <div className="mx-hb-hero-main">
                    <div className="mx-hb-hero-tags">
                        <span className="mx-hb-tag">{scheduleLabel(habit)} · {TIME_OF_DAY.find(t => t.id === (habit.time_of_day || 'anytime'))?.label}</span>
                        {status !== 'active' && <span className="mx-hb-tag">{status === 'paused' ? 'Paused' : 'Archived'}</span>}
                        {habit.cue_type === 'urge' && <span className="mx-hb-tag">Replacement habit</span>}
                    </div>
                    <h1 className="mx-hb-hero-title">{habit.title}</h1>
                    {habit.identity && <p className="mx-hb-identity">I'm becoming someone who {habit.identity}.</p>}
                    {d.sentence && <blockquote className="mx-hb-sentence">{d.sentence}</blockquote>}
                    {d.goal && (
                        <button type="button" className="mx-hb-goal-link" onClick={() => navigate(`/goals/${d.goal.id}`)}>
                            <Target size={15} /> Supports <Emoji e={d.goal.emoji || '🎯'} /> {d.goal.title}
                        </button>
                    )}
                </div>
                {embedded && (
                    <div className="mx-hb-hero-actions">
                        <button type="button" className="mx-btn mx-btn-ghost" onClick={() => setEditOpen(true)}><Pencil size={16} /> Edit</button>
                        <button type="button" className="mx-hb-iconbtn" aria-label="Habit actions" onClick={menu}><MoreHorizontal size={22} /></button>
                    </div>
                )}
            </header>

            <section className="mx-hb-stats">
                <div className="mx-hb-stat is-wide">
                    <span className="mx-hb-eyebrow">Habit strength</span>
                    <strong>{Math.round(stats.strength * 100)}%</strong>
                    <StrengthMeter strength={stats.strength} />
                    <span className="mx-hb-stat-sub">
                        {stats.strength >= 0.9 ? 'This runs on autopilot now.' : `Most habits feel automatic after about ${AUTOMATIC_DAYS} days of practice.`}
                    </span>
                </div>
                <div className="mx-hb-stat">
                    <span className="mx-hb-eyebrow">Current streak</span>
                    <strong>{stats.streak}</strong>
                    <span className="mx-hb-stat-sub">{stats.unit === 'week' ? 'weeks on target' : 'scheduled days'}{stats.missedLast && !habit.completedToday && stats.todayKind !== 'skip' ? ' · missed last time, don’t miss twice' : ''}</span>
                </div>
                <div className="mx-hb-stat">
                    <span className="mx-hb-eyebrow">Best streak</span>
                    <strong>{stats.best}</strong>
                    <span className="mx-hb-stat-sub">{stats.unit === 'week' ? 'weeks' : 'days'}</span>
                </div>
                <div className="mx-hb-stat is-wide">
                    <span className="mx-hb-eyebrow">All check-ins</span>
                    <strong>{stats.totalDone}</strong>
                    <span className="mx-hb-stat-sub">never resets{d.moreCount ? ` · did more ${d.moreCount}×` : ''}</span>
                </div>
            </section>

            <Heatmap d={d} />

            <section className="mx-hb-panel">
                <span className="mx-hb-eyebrow">What the data says</span>
                <ul className="mx-hb-insights">
                    {stats.rate30 !== null && (
                        <li>You showed up on <strong>{Math.round(stats.rate30 * 100)}%</strong> of scheduled days in the last 30.
                            {stats.rate30 < 0.5 ? ' Try shrinking it to an even smaller version.' : stats.rate30 >= 0.85 ? ' That is excellent.' : ''}</li>
                    )}
                    {d.hard && <li><strong>{d.hard.label}</strong> are hardest ({Math.round(d.hard.rate * 100)}%). Plan a smaller version or a different cue for that day.</li>}
                    {d.usual && (
                        <li>You usually check in in the <strong>{d.usual}</strong>.
                            {d.planned && d.planned !== d.usual ? ` It's planned for the ${d.planned}; moving it might fit your day better.` : ''}</li>
                    )}
                    <li>Strength: <strong>{strengthLabel(stats.strength)}</strong>. {stats.strength < 0.3 ? 'Early days are the hardest. Keep it tiny.' : 'Keep the cue the same; consistency is doing the work.'}</li>
                </ul>
            </section>

            <section className="mx-hb-panel">
                <span className="mx-hb-eyebrow">Accountability partner</span>
                <p className="mx-hb-muted">Habits shared with a friend last longer: you see each other's check-ins and cheer each other on.</p>
                <button type="button" className="mx-btn mx-btn-ghost" disabled title="Arrives with sync in phase two">
                    <UserPlus size={16} /> Invite a friend <span className="mx-hb-soon">Soon</span>
                </button>
            </section>

            <HabitBuilder isOpen={editOpen} initialData={habit} otherHabits={d.allHabits} onClose={() => setEditOpen(false)} onSave={d.save} />
        </div>
    );

    if (embedded) return <div className="mx-hb-pane">{body}</div>;

    return (
        <Screen title="Habit" back tabBar={false} search={false}
            actions={[
                { id: 'edit', icon: <Pencil size={20} />, label: 'Edit habit', onClick: () => setEditOpen(true) },
                { id: 'more', icon: <MoreHorizontal size={22} />, label: 'Habit actions', onClick: menu },
            ]}>
            {body}
        </Screen>
    );
}
