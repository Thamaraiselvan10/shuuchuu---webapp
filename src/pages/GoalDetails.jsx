import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Pencil, Moon, Sun, Trophy, RotateCcw, Trash2, Plus, Image as ImageIcon } from 'lucide-react';
import { useGoals } from '../context/GoalsContext';
import { useTasks } from '../context/TasksContext';
import { useHabits } from '../context/HabitsContext';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import { deleteWithUndo } from '../utils/undo';
import { goalService } from '../services/goalService';
import { useCelebration } from '../context/CelebrationContext';
import Modal from '../components/Modal';
import GoalWizard from '../components/goals/GoalWizard';
import JourneyPath from '../components/goals/JourneyPath';
import MilestonePanel from '../components/goals/MilestonePanel';
import MilestoneModal from '../components/goals/MilestoneModal';
import GoalSidePanel from '../components/goals/GoalSidePanel';
import GoalCover from '../components/goals/GoalCover';
import CoverPicker from '../components/goals/CoverPicker';
import { useSendStepToTasks } from '../components/goals/useSendStepToTasks';
import { noteService } from '../services/noteService';
import Menu from '../components/goals/Menu';
import { AvatarStack, useGoalMembers } from '../components/goals/people';
import { colorOf, currentMilestoneIndex, goalProgress, goalStatus, horizonOf, paceForecast } from '../utils/goalInsights';
import { play as playSound } from '../services/sound';
import '../components/tasks/tasks.css';
import '../components/goals/goals.css';

/*
 * One goal (brief: docs/phase-one/briefs/goals.md).
 * Hero (identity + why) -> journey path ("You are here") -> the selected
 * milestone's steps, with Progress / People / Logbook on the side.
 */

const GoalDetails = () => {
    const { id } = useParams();
    const navigate = useNavigate();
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
    const [editOpen, setEditOpen] = useState(false);
    const [coverOpen, setCoverOpen] = useState(false);
    const [msModal, setMsModal] = useState({ open: false, data: null });
    const [finishing, setFinishing] = useState(null);
    const [note, setNote] = useState('');
    const [whyEditing, setWhyEditing] = useState(false);
    const [whyDraft, setWhyDraft] = useState('');

    const load = useCallback(async () => {
        const [p, s, a] = await Promise.all([getGoalPhases(id), getGoalSteps(id), getActivity(id)]);
        setPhases(p.sort((x, y) => (x.order_index || 0) - (y.order_index || 0)));
        setSteps(s);
        setActivity(a);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]);

    useEffect(() => { load(); }, [load]);

    // Notes linked to this goal (NOTE-3).
    const [linkedNotes, setLinkedNotes] = useState([]);
    useEffect(() => { noteService.notesFor('goal', id).then(setLinkedNotes); }, [id]);

    // Unknown goal id (deleted, bad link): back to the list once goals have loaded.
    useEffect(() => {
        if (!loading && !goal) navigate('/goals', { replace: true });
    }, [loading, goal, navigate]);

    const currentIdx = currentMilestoneIndex(phases);

    // Select the current milestone by default (and after the selected one is deleted).
    useEffect(() => {
        if (phases.length === 0) { setSelectedId(null); return; }
        if (!selectedId || !phases.some(p => p.id === selectedId)) {
            setSelectedId(phases[Math.max(0, currentIdx)].id);
        }
    }, [phases, currentIdx, selectedId]);

    // GOAL-2: a step sent to Tasks counts as done once its task is done there
    // (also when Tasks has since auto-deleted it; the completion log remembers).
    const syncing = React.useRef(new Set());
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

    const refreshAll = async () => {
        await load();
        await refreshGoals();
    };

    if (!goal) return <div className="gl-page" />;

    const status = goalStatus(goal);
    const achieved = status === 'achieved';
    const horizon = horizonOf(goal);
    const progress = goalProgress(phases, steps);
    const pace = paceForecast(goal, progress);
    const milestonesDone = phases.filter(p => p.status === 'completed').length;
    const allMilestonesDone = phases.length > 0 && milestonesDone === phases.length;
    const selected = phases.find(p => p.id === selectedId) || null;
    const selectedIndex = selected ? phases.indexOf(selected) : -1;
    const selectedSteps = selected ? steps.filter(s => s.phase_id === selected.id) : [];

    /* ---------- Goal ---------- */

    const setStatus = async (next) => {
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

    const saveWhy = async () => {
        setWhyEditing(false);
        const v = whyDraft.trim();
        if (v !== (goal.why || '')) await updateGoal(goal.id, { why: v });
    };

    /* ---------- Milestones ---------- */

    const saveMilestone = async (data) => {
        if (msModal.data) {
            await updatePhase(msModal.data.id, data);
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

    const confirmFinish = async () => {
        const phase = finishing;
        if (!phase) return;
        await updatePhase(phase.id, { status: 'completed', completion_comment: note.trim() || null }, {
            goalId: goal.id, type: 'milestone_done', payload: { title: phase.title, note: note.trim() || undefined },
        });
        setFinishing(null);
        setNote('');
        await refreshAll();
        const nextOpen = phases.find(p => p.id !== phase.id && p.status !== 'completed');
        if (nextOpen) setSelectedId(nextOpen.id);
        triggerCelebration('goals', goal?.title);
    };

    const reopenMilestone = async (phase) => {
        await updatePhase(phase.id, { status: 'pending', completion_comment: null });
        await refreshAll();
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

    /* ---------- Deletes ---------- */

    // The goal itself is costly: confirm, with the gentler path first.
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
            alternative: status === 'active' ? { label: 'Move to someday', onSelect: () => setStatus('someday') } : null,
        });
        if (!ok) return;
        await deleteGoal(goal.id);
        showToast('Goal deleted.', 'success');
        navigate('/goals');
    };

    // Milestones and steps are small and reversible: delete at once, Undo restores the same rows (UI-1).
    const deleteMilestone = async (phase) => {
        const captured = await goalService.capturePhase(phase.id);
        const n = captured.find(c => c.table === 'goal_steps')?.rows.length || 0;
        await deleteWithUndo({
            message: n ? `Milestone deleted, with ${n} ${n === 1 ? 'step' : 'steps'}.` : 'Milestone deleted.',
            remove: async () => { await deletePhase(phase.id); await refreshAll(); },
            restore: async () => { await goalService.restoreCaptured(captured); await refreshAll(); },
        });
    };

    const deleteStepNow = async (step) => {
        const captured = await goalService.captureStep(step.id);
        await deleteWithUndo({
            message: 'Step deleted.',
            remove: async () => { await deleteStep(step.id); await refreshAll(); },
            restore: async () => { await goalService.restoreCaptured(captured); await refreshAll(); },
        });
    };

    const goalMenu = [
        { label: 'Move to someday', icon: <Moon size={15} />, onClick: () => setStatus('someday'), hidden: status !== 'active' },
        { label: 'Make active', icon: <Sun size={15} />, onClick: () => setStatus('active'), hidden: status !== 'someday' },
        { label: 'Mark achieved', icon: <Trophy size={15} />, onClick: () => setStatus('achieved'), hidden: achieved },
        { label: 'Reopen', icon: <RotateCcw size={15} />, onClick: () => setStatus('active'), hidden: !achieved },
        { label: 'Delete goal', icon: <Trash2 size={15} />, onClick: askDeleteGoal, danger: true },
    ];

    return (
        <div className={`gl-page gl-c-${colorOf(goal)}`}>
            <div className="gl-scroll">
                <button type="button" className="gl-back" onClick={() => navigate('/goals')}>
                    <ArrowLeft size={15} /> Goals &amp; Projects
                </button>

                <header className={`gl-hero has-cover is-${status}`}>
                    <GoalCover goal={goal} />
                    <div className="gl-hero-scrim" aria-hidden="true" />
                    <span className="gl-hero-emoji" aria-hidden="true">{achieved ? '🏆' : (goal.emoji || '🎯')}</span>
                    <div className="gl-hero-main">
                        <div className="gl-hero-top">
                            {goal.category && <span className="gl-hero-area">{goal.category}</span>}
                            {status === 'someday' && <span className="gl-hero-area">Someday</span>}
                        </div>
                        <h1 className="gl-hero-title">{goal.title}</h1>
                        {whyEditing ? (
                            <input
                                className="gl-hero-why-edit"
                                value={whyDraft}
                                autoFocus
                                maxLength={200}
                                onChange={(e) => setWhyDraft(e.target.value)}
                                onBlur={saveWhy}
                                onKeyDown={(e) => { if (e.key === 'Enter') saveWhy(); if (e.key === 'Escape') setWhyEditing(false); }}
                                placeholder="Why does this matter to you?"
                                aria-label="Why this matters"
                            />
                        ) : (
                            <button
                                type="button"
                                className={`gl-hero-why ${goal.why ? '' : 'is-empty'}`}
                                onClick={() => { setWhyDraft(goal.why || ''); setWhyEditing(true); }}
                                title="Click to edit"
                            >
                                {goal.why || '+ Add why this matters to you'}
                            </button>
                        )}
                        <div className="gl-hero-meta">
                            <button type="button" className={`gl-horizon tone-${horizon.tone}`} onClick={() => setEditOpen(true)} title="Change the target date">
                                {horizon.text}
                            </button>
                            <AvatarStack people={members} size={26} />
                        </div>
                    </div>
                    <div className="gl-hero-actions">
                        <button type="button" className="tk-btn tk-btn-ghost" onClick={() => setCoverOpen(true)} aria-label="Change cover" title="Change cover"><ImageIcon size={14} /> Cover</button>
                        <button type="button" className="tk-btn tk-btn-ghost" onClick={() => setEditOpen(true)}><Pencil size={14} /> Edit</button>
                        <Menu items={goalMenu} label="Goal actions" />
                    </div>
                </header>

                {allMilestonesDone && status === 'active' && (
                    <div className="gl-banner" role="status">
                        <span>🎉 Every milestone is done. Mark this goal achieved?</span>
                        <button type="button" className="tk-btn tk-btn-primary" onClick={() => setStatus('achieved')}><Trophy size={14} /> Mark achieved</button>
                    </div>
                )}

                {phases.length > 0 ? (
                    <JourneyPath
                        phases={phases}
                        steps={steps}
                        currentIndex={currentIdx}
                        selectedId={selectedId}
                        onSelect={setSelectedId}
                        onAdd={() => setMsModal({ open: true, data: null })}
                    />
                ) : null}

                <div className="gl-layout">
                    <div className="gl-main">
                        {selected ? (
                            <MilestonePanel
                                phase={selected}
                                index={selectedIndex}
                                count={phases.length}
                                steps={selectedSteps}
                                members={members}
                                tasksById={tasksById}
                                onToggleStep={toggleStep}
                                onAddStep={addStepTo}
                                onUpdateStep={patchStep}
                                onDeleteStep={deleteStepNow}
                                onReorderSteps={reorder}
                                onSendStep={sendToTasks}
                                onEdit={(p) => setMsModal({ open: true, data: p })}
                                onDelete={deleteMilestone}
                                onMove={moveMilestone}
                                onFinish={(p) => { setNote(''); setFinishing(p); }}
                                onReopen={reopenMilestone}
                            />
                        ) : (
                            <section className="gl-panel gl-start">
                                <span className="gl-empty-icon">🗺️</span>
                                <h3>Map the road</h3>
                                <p>Break this goal into 3 to 6 milestones: checkpoints you can see. Then add small steps to the first one.</p>
                                <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" onClick={() => setMsModal({ open: true, data: null })}>
                                    <Plus size={16} /> Add the first milestone
                                </button>
                            </section>
                        )}
                    </div>

                    <GoalSidePanel
                        progress={progress}
                        milestonesDone={milestonesDone}
                        milestonesTotal={phases.length}
                        stepsDone={steps.filter(s => s.done).length}
                        stepsTotal={steps.length}
                        pace={pace}
                        members={members}
                        activity={activity}
                        achieved={achieved}
                        habits={habits.filter(h => h.goal_id === goal.id)}
                        onOpenHabit={(h) => navigate(`/habits/${h.id}`)}
                        onAddHabit={() => navigate('/habits')}
                        notes={linkedNotes}
                        onOpenNote={(n) => navigate(`/notes?note=${n.id}`)}
                        onNewNote={async () => {
                            const noteId = await noteService.createLinked({ title: `${goal.title}: notes`, content: '', targetType: 'goal', targetId: goal.id });
                            navigate(`/notes?note=${noteId}`);
                        }}
                    />
                </div>
            </div>

            <GoalWizard isOpen={editOpen} onClose={() => setEditOpen(false)} onSave={saveEdit} initialData={goal}
                areas={[...new Set(goals.map(g => g.category).filter(Boolean))]} />

            <CoverPicker isOpen={coverOpen} onClose={() => setCoverOpen(false)} goal={goal} onSave={saveCover} />

            <MilestoneModal
                isOpen={msModal.open}
                initialData={msModal.data}
                onClose={() => setMsModal({ open: false, data: null })}
                onSave={saveMilestone}
            />

            <Modal isOpen={Boolean(finishing)} onClose={() => setFinishing(null)} title="Milestone reached" maxWidth="480px">
                <div className="gl-form">
                    <p className="gl-lead">You finished <strong>{finishing?.title}</strong>. Take a second to notice it.</p>
                    <div className="gl-field">
                        <label className="gl-label" htmlFor="gl-note">What do you want to remember from it? <em>(optional)</em></label>
                        <textarea
                            id="gl-note"
                            className="gl-input"
                            rows={3}
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            placeholder="What worked, what you learned, what you'd do differently…"
                            maxLength={400}
                            autoFocus
                        />
                    </div>
                    <div className="gl-confirm-actions">
                        <button type="button" className="tk-btn tk-btn-ghost" onClick={() => setFinishing(null)}>Not yet</button>
                        <button type="button" className="tk-btn tk-btn-primary" onClick={confirmFinish}><Trophy size={14} /> Finish milestone</button>
                    </div>
                </div>
            </Modal>
        </div>
    );
};

export default GoalDetails;
