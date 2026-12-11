import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { startOfWeek } from 'date-fns';
import { Plus, LayoutGrid, GanttChartSquare, Check, X, Sparkles } from '../components/icons';
import { useGoals } from '../context/GoalsContext';
import { useToast } from '../context/ToastContext';
import { useCelebration } from '../context/CelebrationContext';
import { useConfirm } from '../context/ConfirmContext';
import GoalCard from '../components/goals/GoalCard';
import GoalTimeline from '../components/goals/GoalTimeline';
import GoalWizard from '../components/goals/GoalWizard';
import { social } from '../platform';
import { ACTIVE_SOFT_LIMIT, goalStatus, nextStepByGoal } from '../utils/goalInsights';
import '../components/tasks/tasks.css';
import '../components/goals/goals.css';
import { Emoji } from '../components/icons/Emoji';

/*
 * Goals & Projects home (brief: docs/phase-one/briefs/goals.md).
 * Active / Someday / Achieved keeps work in progress small; the momentum
 * strip shows this week's wins and the next small steps across goals.
 */

const TABS = [
    { id: 'active', label: 'Active' },
    { id: 'someday', label: 'Someday' },
    { id: 'achieved', label: 'Achieved' },
];

const read = (key, fallback) => {
    try {
        const v = localStorage.getItem(key);
        return v ? JSON.parse(v) : fallback;
    } catch {
        return fallback;
    }
};
const write = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ }
};
const todayKey = () => new Date().toISOString().slice(0, 10);

const STATUS_ACTIVITY = { someday: 'goal_someday', active: 'goal_active', achieved: 'goal_achieved' };

const Goals = () => {
    const navigate = useNavigate();
    const { showToast } = useToast();
    const { triggerCelebration } = useCelebration();
    const confirm = useConfirm();
    const {
        goals, loading, addGoal, updateGoal, deleteGoal, addPhase,
        getOpenSteps, getStepsDoneSince, getAllMilestones, setStepDone, refreshGoals,
    } = useGoals();

    const [tab, setTab] = useState(() => read('goals_tab', 'active'));
    const [view, setView] = useState(() => read('goals_view', 'cards'));
    const [area, setArea] = useState('All');
    const [openSteps, setOpenSteps] = useState([]);
    const [weekDone, setWeekDone] = useState([]);
    const [milestones, setMilestones] = useState([]);
    const [wizardOpen, setWizardOpen] = useState(false);
    const [nudgeHidden, setNudgeHidden] = useState(() => read('goals_wip_nudge_hidden', null) === todayKey());

    useEffect(() => write('goals_tab', tab), [tab]);
    useEffect(() => write('goals_view', view), [view]);

    const loadExtras = useCallback(async () => {
        const since = startOfWeek(new Date(), { weekStartsOn: 1 }).toISOString();
        const [open, done, ms] = await Promise.all([getOpenSteps(), getStepsDoneSince(since), getAllMilestones()]);
        setOpenSteps(open);
        setWeekDone(done);
        setMilestones(ms);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => { loadExtras(); }, [goals, loadExtras]);

    const byStatus = useMemo(() => {
        const groups = { active: [], someday: [], achieved: [] };
        goals.forEach(g => groups[goalStatus(g)].push(g));
        groups.achieved.sort((a, b) => (b.achieved_at || '').localeCompare(a.achieved_at || ''));
        return groups;
    }, [goals]);

    const areas = useMemo(() => [...new Set(goals.map(g => g.category).filter(Boolean))], [goals]);

    const shown = useMemo(() => {
        const list = byStatus[tab] || [];
        return area === 'All' ? list : list.filter(g => g.category === area);
    }, [byStatus, tab, area]);

    const nextSteps = useMemo(() => nextStepByGoal(openSteps), [openSteps]);
    const nextChips = useMemo(
        () => byStatus.active.map(g => nextSteps[g.id]).filter(Boolean).slice(0, 3),
        [byStatus.active, nextSteps]
    );
    const weekGoals = new Set(weekDone.map(s => s.goal_id)).size;

    const open = (goal) => navigate(`/goals/${goal.id}`);

    const handleCreate = async (data, firstMilestones, { withFriends = false } = {}) => {
        const goal = await addGoal({ ...data, status: 'active' });
        for (let i = 0; i < firstMilestones.length; i++) {
            await addPhase({ goal_id: goal.id, title: firstMilestones[i], order_index: i });
        }
        await refreshGoals();
        setTab('active');
        // SOC-10 "With friends": share it right away (new ids), then the goal opens with the invite sheet. If sharing fails the goal is still here, personal.
        if (withFriends) {
            const out = await social.shareGoal(goal.id);
            if (out?.ok) {
                await refreshGoals();
                navigate(`/goals/${out.goalId}`, { replace: false, state: { invite: true } });
                return;
            }
            showToast(`Goal created, but it is not shared yet. ${out?.error?.message || 'Try again from the goal.'}`, 'info');
            navigate(`/goals/${goal.id}`);
            return;
        }
        showToast('Goal created. Add the first small step when you are ready.', 'success');
        navigate(`/goals/${goal.id}`);
    };

    const completeStep = async (step) => {
        await setStepDone(step, true);
        await refreshGoals();
        showToast(`Done: ${step.title}`, 'success');
    };

    const setStatus = async (goal, status) => {
        const updates = { status, achieved_at: status === 'achieved' ? new Date().toISOString() : null };
        const type = goalStatus(goal) === 'achieved' && status === 'active' ? 'goal_reopened' : STATUS_ACTIVITY[status];
        await updateGoal(goal.id, updates, { type, payload: {} });
        if (status === 'achieved') triggerCelebration('goal_achieved', goal.title);
        else showToast(status === 'someday' ? 'Moved to Someday. It will wait for you.' : 'Back in Active.', 'success');
    };

    // Costly (milestones, steps and the logbook go with it): confirm, with the gentler path first.
    const askDelete = async (goal) => {
        const phases = Number(goal.total_phases) || 0;
        const steps = Number(goal.total_steps) || 0;
        const parts = [];
        if (phases) parts.push(`${phases} ${phases === 1 ? 'milestone' : 'milestones'}`);
        if (steps) parts.push(`${steps} ${steps === 1 ? 'step' : 'steps'}`);
        const ok = await confirm({
            title: `Delete “${goal.title}”?`,
            body: `Removes the goal${parts.length ? `, ${parts.join(' and ')}` : ''} and its logbook. This can't be undone.`,
            tone: 'danger',
            confirmLabel: 'Delete goal',
            cancelLabel: 'Keep it',
            alternative: goalStatus(goal) === 'active' ? { label: 'Move to Someday', onSelect: () => setStatus(goal, 'someday') } : null,
        });
        if (!ok) return;
        await deleteGoal(goal.id);
        showToast('Goal deleted.', 'success');
    };

    const hideNudge = () => {
        write('goals_wip_nudge_hidden', todayKey());
        setNudgeHidden(true);
    };

    const showNudge = tab === 'active' && !nudgeHidden && byStatus.active.length > ACTIVE_SOFT_LIMIT;

    return (
        <div className="gl-page">
            <div className="gl-scroll">
                <header className="tk-header">
                    <div>
                        <h1 className="tk-title">Goals &amp; Projects</h1>
                        <p className="tk-date">Plan the big things here. Do the steps in Tasks.</p>
                    </div>
                    <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" onClick={() => setWizardOpen(true)}>
                        <Plus size={17} /> New goal
                    </button>
                </header>

                {byStatus.active.length > 0 && (
                    <section className="gl-momentum" aria-label="This week">
                        <div className="gl-momentum-stat">
                            <span className="tk-eyebrow">This week</span>
                            <strong>
                                {weekDone.length === 0
                                    ? 'A fresh week. One step starts it.'
                                    : `${weekDone.length} step${weekDone.length === 1 ? '' : 's'} done across ${weekGoals} goal${weekGoals === 1 ? '' : 's'}`}
                            </strong>
                        </div>
                        {nextChips.length > 0 && (
                            <div className="gl-momentum-next">
                                <span className="tk-eyebrow">Next small steps</span>
                                <div className="gl-next-chips">
                                    {nextChips.map(s => (
                                        <div key={s.id} className={`gl-next-chip gl-c-${s.goal_color || 'blue'}`}>
                                            <button type="button" className="gl-check" onClick={() => completeStep(s)} aria-label={`Mark "${s.title}" done`} title="Mark done">
                                                <Check size={12} strokeWidth={3} />
                                            </button>
                                            <button type="button" className="gl-next-chip-text" onClick={() => navigate(`/goals/${s.goal_id}`)} title={`${s.title} · ${s.goal_title}`}>
                                                <span className="gl-next-chip-title">{s.title}</span>
                                                <span className="gl-next-chip-goal"><Emoji e={s.goal_emoji || '🎯'} /> {s.goal_title}</span>
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </section>
                )}

                <div className="gl-toolbar">
                    <div className="gl-tabs" role="tablist" aria-label="Goal status">
                        {TABS.map(t => (
                            <button
                                key={t.id}
                                type="button"
                                role="tab"
                                aria-selected={tab === t.id}
                                className={`gl-tab ${tab === t.id ? 'is-on' : ''}`}
                                onClick={() => setTab(t.id)}
                            >
                                {t.label}
                                <span className="tk-pill">{byStatus[t.id].length}</span>
                            </button>
                        ))}
                    </div>
                    <div className="gl-toolbar-right">
                        {areas.length > 1 && (
                            <div className="gl-area">
                                {['All', ...areas].map(a => (
                                    <button key={a} type="button" className={`gl-chip ${area === a ? 'is-on' : ''}`} onClick={() => setArea(a)}>{a}</button>
                                ))}
                            </div>
                        )}
                        <div className="gl-seg" role="radiogroup" aria-label="View">
                            <button type="button" role="radio" aria-checked={view === 'cards'} className={`gl-seg-btn ${view === 'cards' ? 'is-on' : ''}`} onClick={() => setView('cards')}>
                                <LayoutGrid size={14} /> Cards
                            </button>
                            <button type="button" role="radio" aria-checked={view === 'timeline'} className={`gl-seg-btn ${view === 'timeline' ? 'is-on' : ''}`} onClick={() => setView('timeline')}>
                                <GanttChartSquare size={14} /> Timeline
                            </button>
                        </div>
                    </div>
                </div>

                {showNudge && (
                    <div className="gl-nudge" role="status">
                        <span>
                            You have {byStatus.active.length} active goals. People make more progress on fewer.
                            Move one to <strong>Someday</strong> from its ⋯ menu?
                        </span>
                        <button type="button" className="tk-icon-btn" onClick={hideNudge} aria-label="Hide for today"><X size={15} /></button>
                    </div>
                )}

                {!loading && shown.length === 0 ? (
                    <EmptyState tab={tab} hasAny={goals.length > 0} onNew={() => setWizardOpen(true)} />
                ) : view === 'timeline' ? (
                    <GoalTimeline goals={shown} milestones={milestones} onOpen={open} />
                ) : (
                    <div className="gl-grid">
                        {shown.map(g => (
                            <GoalCard
                                key={g.id}
                                goal={g}
                                nextStep={nextSteps[g.id]}
                                onOpen={open}
                                onCompleteStep={completeStep}
                                onSetStatus={setStatus}
                                onDelete={askDelete}
                            />
                        ))}
                        {tab === 'active' && (
                            <button type="button" className="gl-card-new" onClick={() => setWizardOpen(true)}>
                                <span className="gl-card-new-icon"><Plus size={20} /></span>
                                New goal
                            </button>
                        )}
                    </div>
                )}
            </div>

            <GoalWizard isOpen={wizardOpen} onClose={() => setWizardOpen(false)} onSave={handleCreate} areas={areas} />
        </div>
    );
};

const EmptyState = ({ tab, hasAny, onNew }) => {
    if (tab === 'someday') {
        return (
            <div className="gl-empty">
                <span className="gl-empty-icon"><Emoji e="🌙" /></span>
                <h3>Nothing parked</h3>
                <p>Goals you want "one day" can wait here, out of the way, without being forgotten.</p>
            </div>
        );
    }
    if (tab === 'achieved') {
        return (
            <div className="gl-empty">
                <span className="gl-empty-icon"><Emoji e="🏆" /></span>
                <h3>Your trophy shelf</h3>
                <p>Every goal you finish lands here, with the date you did it.</p>
            </div>
        );
    }
    return (
        <div className="gl-empty">
            <span className="gl-empty-icon"><Emoji e="🎯" /></span>
            <h3>{hasAny ? 'No active goals' : 'What do you want to finish this year?'}</h3>
            <p>Pick one thing that matters. Shuuchuu will help you break it down and keep moving.</p>
            <div className="gl-empty-actions">
                <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" onClick={onNew}><Plus size={17} /> New goal</button>
                <button type="button" className="tk-btn tk-btn-ghost tk-btn-lg" disabled title="The AI planner arrives with GOAL-1">
                    <Sparkles size={16} /> Plan with AI <span className="gl-soon">Soon</span>
                </button>
            </div>
        </div>
    );
};

export default Goals;
