// MIRRORS src/pages/Goals.jsx @ 6ef8270
// Goals home logic for phones and tablets: same contexts, same services, same storage keys
// (goals_tab, goals_view, goals_wip_nudge_hidden) as the desktop page. Presentation lives in GoalsList.jsx.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { startOfWeek } from 'date-fns';
import { Moon, Sun, Trophy, RotateCcw, Trash2 } from '../../../../components/icons';
import React from 'react';
import { useGoals } from '../../../../context/GoalsContext';
import { useToast } from '../../../../context/ToastContext';
import { useCelebration } from '../../../../context/CelebrationContext';
import { useConfirm } from '../../../../context/ConfirmContext';
import { ACTIVE_SOFT_LIMIT, goalStatus, nextStepByGoal } from '../../../../utils/goalInsights';

export const GOAL_TABS = [
    { value: 'active', label: 'Active' },
    { value: 'someday', label: 'Someday' },
    { value: 'achieved', label: 'Achieved' },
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

// An action sheet pops its own history layer after it closes; a dialog opened in the same tick would be closed with it.
export const later = (fn) => setTimeout(fn, 380);

const STATUS_ACTIVITY = { someday: 'goal_someday', active: 'goal_active', achieved: 'goal_achieved' };

/** Status + delete actions of a goal, as ActionSheet actions (same items as the desktop "..." menu). */
export function goalMenuActions(goal, { setStatus, askDelete }) {
    const status = goalStatus(goal);
    return [
        { label: 'Move to someday', icon: React.createElement(Moon, { size: 20 }), onSelect: () => setStatus(goal, 'someday'), hidden: status !== 'active' },
        { label: 'Make active', icon: React.createElement(Sun, { size: 20 }), onSelect: () => setStatus(goal, 'active'), hidden: status !== 'someday' },
        { label: 'Mark achieved', icon: React.createElement(Trophy, { size: 20 }), onSelect: () => setStatus(goal, 'achieved'), hidden: status === 'achieved' },
        { label: 'Reopen', icon: React.createElement(RotateCcw, { size: 20 }), onSelect: () => setStatus(goal, 'active'), hidden: status !== 'achieved' },
        { label: 'Delete goal', icon: React.createElement(Trash2, { size: 20 }), onSelect: () => later(() => askDelete(goal)), danger: true },
    ];
}

export function useGoalsData({ onCreated } = {}) {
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

    // An area filter that no longer exists (its last goal was deleted) falls back to All.
    const areaOn = area === 'All' || areas.includes(area) ? area : 'All';
    const shown = useMemo(() => {
        const list = byStatus[tab] || [];
        return areaOn === 'All' ? list : list.filter(g => g.category === areaOn);
    }, [byStatus, tab, areaOn]);

    const nextSteps = useMemo(() => nextStepByGoal(openSteps), [openSteps]);
    const nextChips = useMemo(
        () => byStatus.active.map(g => nextSteps[g.id]).filter(Boolean).slice(0, 3),
        [byStatus.active, nextSteps]
    );
    const weekGoals = new Set(weekDone.map(s => s.goal_id)).size;

    const create = async (data, firstMilestones) => {
        const goal = await addGoal({ ...data, status: 'active' });
        for (let i = 0; i < firstMilestones.length; i++) {
            await addPhase({ goal_id: goal.id, title: firstMilestones[i], order_index: i });
        }
        await refreshGoals();
        setTab('active');
        showToast('Goal created. Add the first small step when you are ready.', 'success');
        onCreated?.(goal);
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
        if (!ok) return false;
        await deleteGoal(goal.id);
        showToast('Goal deleted.', 'success');
        return true;
    };

    const hideNudge = () => {
        write('goals_wip_nudge_hidden', todayKey());
        setNudgeHidden(true);
    };

    const showNudge = tab === 'active' && !nudgeHidden && byStatus.active.length > ACTIVE_SOFT_LIMIT;

    return {
        goals, loading, tab, setTab, view, setView, area: areaOn, setArea, areas, byStatus, shown, nextSteps, nextChips,
        weekDone, weekGoals, milestones, showNudge, hideNudge, create, completeStep, setStatus, askDelete,
    };
}
