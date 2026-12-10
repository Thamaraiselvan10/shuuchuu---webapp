// MIRRORS src/pages/GoalDetails.jsx @ 0102ed4
// Goal detail logic for phones and tablets: same contexts, services and activity types as the desktop page.
// Presentation lives in GoalDetail.jsx.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useGoals } from '../../../../context/GoalsContext';
import { useTasks } from '../../../../context/TasksContext';
import { useHabits } from '../../../../context/HabitsContext';
import { useToast } from '../../../../context/ToastContext';
import { useConfirm } from '../../../../context/ConfirmContext';
import { useCelebration } from '../../../../context/CelebrationContext';
import { play as playSound } from '../../../../services/sound';
import { deleteWithUndo } from '../../../../utils/undo';
import { goalService } from '../../../../services/goalService';
import { noteService } from '../../../../services/noteService';
import { useSendStepToTasks } from '../../../../components/goals/useSendStepToTasks';
import { useGoalMembers } from '../../../../components/goals/people';
import { currentMilestoneIndex, goalProgress, goalStatus, horizonOf, paceForecast } from '../../../../utils/goalInsights';

export function useGoalDetail(id, { onMissing, onDeleted } = {}) {
    const { showToast } = useToast();
    const askConfirm = useConfirm();
    const { triggerCelebration } = useCelebration();
    const { tasks, completions } = useTasks();
    const sendStep = useSendStepToTasks();
    const { habits } = useHabits();
    const {
        goals, loading, updateGoal, deleteGoal, refreshGoals,
        getGoalPhases, addPhase, updatePhase, deletePhase, reorderPhases,
        getGoalSteps, addStep, updateStep, setStepDone, deleteStep, reorderSteps,
        getActivity,
    } = useGoals();

    const goal = goals.find(g => g.id === id) || null;
    const members = useGoalMembers(goal);

    const [phases, setPhases] = useState([]);
    const [steps, setSteps] = useState([]);
    const [activity, setActivity] = useState([]);
    const [selectedId, setSelectedId] = useState(null);
    const [linkedNotes, setLinkedNotes] = useState([]);

    const load = useCallback(async () => {
        if (!id) return;
        const [p, s, a] = await Promise.all([getGoalPhases(id), getGoalSteps(id), getActivity(id)]);
        setPhases(p.sort((x, y) => (x.order_index || 0) - (y.order_index || 0)));
        setSteps(s);
        setActivity(a);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]);
    useEffect(() => { setPhases([]); setSteps([]); setActivity([]); setSelectedId(null); load(); }, [load]);

    useEffect(() => { if (id) noteService.notesFor('goal', id).then(setLinkedNotes); }, [id]);

    // Unknown goal id (deleted, bad link): leave once goals have loaded.
    useEffect(() => { if (id && !loading && !goal) onMissing?.(); }, [id, loading, goal, onMissing]);

    const currentIdx = currentMilestoneIndex(phases);

    useEffect(() => {
        if (phases.length === 0) { setSelectedId(null); return; }
        if (!selectedId || !phases.some(p => p.id === selectedId)) {
            setSelectedId(phases[Math.max(0, currentIdx)].id);
        }
    }, [phases, currentIdx, selectedId]);

    // GOAL-2: a step sent to Tasks counts as done once its task is done there.
    const syncing = useRef(new Set());
    useEffect(() => {
        const pending = steps.filter(s => s.task_id && !s.done && !syncing.current.has(s.id) && (
            tasks.some(t => t.id === s.task_id && t.status === 'completed') ||
            (completions || []).some(c => c.task_id === s.task_id)
        ));
        if (pending.length === 0) return;
        pending.forEach(s => syncing.current.add(s.id));
        (async () => {
            for (const s of pending) await setStepDone(s, true);
            await load();
            refreshGoals();
            pending.forEach(s => syncing.current.delete(s.id));
        })();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [steps, tasks, completions]);

    const tasksById = useMemo(() => Object.fromEntries(tasks.map(t => [t.id, t])), [tasks]);

    const refreshAll = async () => { await load(); await refreshGoals(); };

    const derived = useMemo(() => {
        if (!goal) return null;
        const status = goalStatus(goal);
        const progress = goalProgress(phases, steps);
        const milestonesDone = phases.filter(p => p.status === 'completed').length;
        const selected = phases.find(p => p.id === selectedId) || null;
        return {
            status,
            achieved: status === 'achieved',
            horizon: horizonOf(goal),
            progress,
            pace: paceForecast(goal, progress),
            milestonesDone,
            allMilestonesDone: phases.length > 0 && milestonesDone === phases.length,
            selected,
            selectedIndex: selected ? phases.indexOf(selected) : -1,
            selectedSteps: selected ? steps.filter(s => s.phase_id === selected.id) : [],
            stepsDone: steps.filter(s => s.done).length,
            goalHabits: habits.filter(h => h.goal_id === goal.id),
        };
    }, [goal, phases, steps, selectedId, habits]);

    /* ---------- Goal ---------- */
    const setStatus = async (next) => {
        const achieved = goalStatus(goal) === 'achieved';
        const type = achieved && next === 'active' ? 'goal_reopened'
            : next === 'achieved' ? 'goal_achieved' : next === 'someday' ? 'goal_someday' : 'goal_active';
        await updateGoal(goal.id, { status: next, achieved_at: next === 'achieved' ? new Date().toISOString() : null }, { type, payload: {} });
        await load();
        if (next === 'achieved') triggerCelebration('goal_achieved', goal.title);
    };

    const saveEdit = async (data) => {
        const dateChanged = (data.deadline || null) !== (goal.deadline || null);
        await updateGoal(goal.id, data, dateChanged ? { type: 'date_changed', payload: { deadline: data.deadline } } : undefined);
        await load();
    };

    const saveCover = async (data) => {
        await updateGoal(goal.id, data);
        await load();
    };

    const saveWhy = async (value) => {
        const v = (value || '').trim();
        if (v !== (goal.why || '')) await updateGoal(goal.id, { why: v });
    };

    const askDeleteGoal = async () => {
        const parts = [];
        if (phases.length) parts.push(`${phases.length} ${phases.length === 1 ? 'milestone' : 'milestones'}`);
        if (steps.length) parts.push(`${steps.length} ${steps.length === 1 ? 'step' : 'steps'}`);
        const ok = await askConfirm({
            title: `Delete “${goal.title}”?`,
            body: `Removes the goal${parts.length ? `, ${parts.join(' and ')}` : ''} and its logbook. This can't be undone.`,
            tone: 'danger',
            confirmLabel: 'Delete goal',
            cancelLabel: 'Keep it',
            alternative: goalStatus(goal) === 'active' ? { label: 'Move to someday', onSelect: () => setStatus('someday') } : null,
        });
        if (!ok) return;
        await deleteGoal(goal.id);
        showToast('Goal deleted.', 'success');
        onDeleted?.();
    };

    /* ---------- Milestones ---------- */
    const saveMilestone = async (data, editing) => {
        if (editing) {
            await updatePhase(editing.id, data);
        } else {
            const created = await addPhase({ ...data, goal_id: goal.id, order_index: phases.length });
            setSelectedId(created.id);
        }
        await refreshAll();
    };

    const moveMilestone = async (phase, dir) => {
        const from = phases.indexOf(phase);
        const to = from + dir;
        if (to < 0 || to >= phases.length) return;
        const next = [...phases];
        [next[from], next[to]] = [next[to], next[from]];
        setPhases(next);
        await reorderPhases(next);
    };

    const finishMilestone = async (phase, noteText) => {
        const note = (noteText || '').trim();
        await updatePhase(phase.id, { status: 'completed', completion_comment: note || null }, {
            goalId: goal.id, type: 'milestone_done', payload: { title: phase.title, note: note || undefined },
        });
        await refreshAll();
        const nextOpen = phases.find(p => p.id !== phase.id && p.status !== 'completed');
        if (nextOpen) setSelectedId(nextOpen.id);
        triggerCelebration('goals', goal?.title);
    };

    const reopenMilestone = async (phase) => {
        await updatePhase(phase.id, { status: 'pending', completion_comment: null });
        await refreshAll();
    };

    const deleteMilestone = async (phase) => {
        const captured = await goalService.capturePhase(phase.id);
        const n = captured.find(c => c.table === 'goal_steps')?.rows.length || 0;
        await deleteWithUndo({
            message: n ? `Milestone deleted, with ${n} ${n === 1 ? 'step' : 'steps'}.` : 'Milestone deleted.',
            remove: async () => { await deletePhase(phase.id); await refreshAll(); },
            restore: async () => { await goalService.restoreCaptured(captured); await refreshAll(); },
        });
    };

    /* ---------- Steps ---------- */
    const addStepTo = async (phase, title) => {
        const own = steps.filter(s => s.phase_id === phase.id);
        await addStep({ goal_id: goal.id, phase_id: phase.id, title, order_index: own.length });
        await refreshAll();
    };

    const toggleStep = async (step, done) => {
        await setStepDone(step, done);
        if (done) playSound('goalStep');
        await refreshAll();
    };

    const patchStep = async (step, updates) => {
        setSteps(prev => prev.map(s => (s.id === step.id ? { ...s, ...updates } : s)));
        await updateStep(step.id, updates);
    };

    const reorder = async (ordered) => {
        const ids = new Set(ordered.map(s => s.id));
        setSteps(prev => [...prev.filter(s => !ids.has(s.id)), ...ordered]);
        await reorderSteps(ordered);
    };

    const sendToTasks = async (step) => {
        const phase = phases.find(p => p.id === step.phase_id);
        const { category } = await sendStep({ step, goalTitle: goal.title, goalEmoji: goal.emoji, phaseTitle: phase?.title });
        await refreshAll();
        showToast(`Sent to Tasks, in the "${category}" list`, 'success');
    };

    const deleteStepNow = async (step) => {
        const captured = await goalService.captureStep(step.id);
        await deleteWithUndo({
            message: 'Step deleted.',
            remove: async () => { await deleteStep(step.id); await refreshAll(); },
            restore: async () => { await goalService.restoreCaptured(captured); await refreshAll(); },
        });
    };

    const newLinkedNote = async () => {
        const noteId = await noteService.createLinked({ title: `${goal.title}: notes`, content: '', targetType: 'goal', targetId: goal.id });
        return noteId;
    };

    return {
        goal, goals, loading, members, phases, steps, activity, selectedId, setSelectedId, currentIdx, linkedNotes, tasksById, ...derived,
        setStatus, saveEdit, saveCover, saveWhy, askDeleteGoal, saveMilestone, moveMilestone, finishMilestone, reopenMilestone, deleteMilestone,
        addStepTo, toggleStep, patchStep, reorder, sendToTasks, deleteStepNow, newLinkedNote,
    };
}
