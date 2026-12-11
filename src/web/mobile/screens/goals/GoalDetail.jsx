// WEB-ONLY. Goal detail for phones (pushed screen) and tablets (right pane). Logic: useGoalDetail.js.
import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { format, parseISO, isValid } from 'date-fns';
import {
    Pencil, MoreHorizontal, Trophy, Plus, Check, Flag, RotateCcw, ArrowRight, Trash2, ChevronLeft, ChevronRight,
    Moon, Sun, UserPlus, CornerDownLeft, Image as ImageIcon,
} from '../../../../components/icons';
import GoalWizard from '../../../../components/goals/GoalWizard';
import JourneyPath from '../../../../components/goals/JourneyPath';
import MilestoneModal from '../../../../components/goals/MilestoneModal';
import GoalCover from '../../../../components/goals/GoalCover';
import CoverPicker from '../../../../components/goals/CoverPicker';
import { AvatarStack, Avatar, memberById } from '../../../../components/goals/people';
import { HabitGlyph } from '../../../../components/SproutIcon';
import { colorOf, describeActivity, gradientCopy, timeAgo } from '../../../../utils/goalInsights';
import Screen from '../../components/Screen';
import Segmented from '../../components/Segmented';
import SwipeRow from '../../components/SwipeRow';
import ReorderList from '../../components/ReorderList';
import ChipRow from '../../components/ChipRow';
import { ListSection, ListRow } from '../../components/ListRow';
import Field, { DateTimeField } from '../../components/Field';
import { useSheet } from '../../components/Sheet';
import { useActionSheet } from '../../components/ActionSheet';
import { useGoalDetail } from './useGoalDetail';
import { later } from './useGoalsData';
import { Emoji } from '../../../../components/icons/Emoji';

const ESTIMATES = [
    { id: 0, label: 'None' }, { id: 15, label: '15m' }, { id: 30, label: '30m' }, { id: 60, label: '1h' },
    { id: 120, label: '2h' }, { id: 240, label: '4h' }, { id: 480, label: '1 day' },
];
const TASK_STATUS = { pending: 'To do', progress: 'In progress', completed: 'Done' };
const PACE = {
    ahead: { tone: 'good', line: 'ahead of your target' },
    'on-track': { tone: 'good', line: 'right on your target' },
    behind: { tone: 'warn', line: 'later than your target. Fewer steps, or a new date?' },
    'no-target': { tone: 'neutral', line: '' },
};

const fmtDay = (iso) => {
    if (!iso) return null;
    const d = parseISO(iso);
    return isValid(d) ? format(d, 'MMM d') : null;
};
const toInput = (iso) => {
    if (!iso) return '';
    const d = parseISO(iso);
    return isValid(d) ? format(d, 'yyyy-MM-dd') : '';
};

/* ---------- Sheets ---------- */

function StepForm({ step, onSave, onSend, onDelete, close }) {
    const [title, setTitle] = useState(step.title);
    const [est, setEst] = useState(step.estimate_minutes || 0);
    const [due, setDue] = useState(toInput(step.due_at));
    const canSave = title.trim().length > 0;
    const save = async () => {
        if (!canSave) return;
        close();
        await onSave(step, {
            title: title.trim(),
            estimate_minutes: est,
            due_at: due ? new Date(`${due}T17:00:00`).toISOString() : null,
        });
    };
    return (
        <div className="mx-gl-form">
            <Field label="Step" value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} />
            {!step.done && (
                <>
                    <div className="mx-field-label mx-gl-label">How long will this take?</div>
                    <ChipRow chips={ESTIMATES} value={est} onChange={setEst} aria-label="Estimate" />
                    <div className="mx-gl-gap" />
                    <DateTimeField type="date" label="Due date" value={due} onChange={(e) => setDue(e.target.value)} />
                </>
            )}
            <div className="mx-gl-form-actions">
                <button type="button" className="mx-btn mx-btn-primary" disabled={!canSave} onClick={save}>Save</button>
            </div>
            {!step.done && !step.task_id && (
                <button type="button" className="mx-btn mx-btn-soft mx-btn-block mx-gl-form-extra" onClick={() => { close(); onSend(step); }}>
                    <ArrowRight size={16} /> Send to Tasks
                </button>
            )}
            <button type="button" className="mx-btn mx-btn-danger mx-btn-block mx-gl-form-extra" onClick={() => { close(); onDelete(step); }}>
                <Trash2 size={16} /> Delete step
            </button>
        </div>
    );
}

function NoteForm({ lead, label, placeholder, cta, icon, onDone, close }) {
    const [text, setText] = useState('');
    return (
        <div className="mx-gl-form">
            {lead && <p className="mx-gl-lead">{lead}</p>}
            <Field as="textarea" label={label} value={text} maxLength={400} rows={3} placeholder={placeholder} onChange={(e) => setText(e.target.value)} />
            <div className="mx-gl-form-actions is-two">
                <button type="button" className="mx-btn mx-btn-ghost" onClick={() => close()}>Not yet</button>
                <button type="button" className="mx-btn mx-btn-primary" onClick={() => { close(); onDone(text); }}>{icon}{cta}</button>
            </div>
        </div>
    );
}

function WhyForm({ initial, onSave, close }) {
    const [text, setText] = useState(initial);
    return (
        <div className="mx-gl-form">
            <Field as="textarea" label="Why this matters" rows={3} maxLength={200} value={text} placeholder="Why does this matter to you?" onChange={(e) => setText(e.target.value)} />
            <div className="mx-gl-form-actions">
                <button type="button" className="mx-btn mx-btn-primary" onClick={() => { close(); onSave(text); }}>Save</button>
            </div>
        </div>
    );
}

/* ---------- Milestone section ---------- */

function StepRow({ step, members, linkedTask, handle, d, onOpen }) {
    const done = Boolean(step.done);
    const assignee = memberById(members, step.assignee_id);
    const due = fmtDay(step.due_at);
    const leading = [{
        id: 'toggle', label: done ? 'Not done' : 'Done', icon: done ? <RotateCcw size={20} /> : <Check size={20} />,
        color: done ? '#6b7a99' : 'var(--mx-success, #2fa66a)', onCommit: () => d.toggleStep(step, !done),
    }];
    const trailing = [
        { id: 'delete', label: 'Delete', icon: <Trash2 size={20} />, color: 'var(--danger)', remove: true, onCommit: () => d.deleteStepNow(step) },
        !done && !step.task_id && { id: 'send', label: 'To Tasks', icon: <ArrowRight size={20} />, color: 'var(--primary-color)', onCommit: () => d.sendToTasks(step) },
    ].filter(Boolean);
    return (
        <SwipeRow leading={leading} trailing={trailing} fullSwipeCommits="leading" onTap={(e) => { if (!e.target.closest('[data-mx-no-tap]')) onOpen(step); }}>
            <div className={`mx-gl-step${done ? ' is-done' : ''}`}>
                <button type="button" data-mx-no-tap className={`mx-gl-check${done ? ' is-on' : ''}`}
                    aria-label={done ? `Mark "${step.title}" not done` : `Mark "${step.title}" done`} onClick={() => d.toggleStep(step, !done)}>
                    <span><Check size={14} strokeWidth={3} /></span>
                </button>
                <div className="mx-gl-step-main">
                    <span className="mx-gl-step-title">{step.title}</span>
                    {(step.estimate_minutes > 0 || due || step.task_id) && !done && (
                        <span className="mx-gl-step-meta">
                            {step.estimate_minutes > 0 && <span>{step.estimate_minutes >= 60 ? `${step.estimate_minutes / 60}h` : `${step.estimate_minutes}m`}</span>}
                            {due && <span>Due {due}</span>}
                            {step.task_id && <span className={`mx-gl-intasks${linkedTask?.status === 'completed' ? ' is-done' : ''}`}>In Tasks{linkedTask ? ` · ${TASK_STATUS[linkedTask.status] || 'To do'}` : ''}</span>}
                        </span>
                    )}
                </div>
                {assignee && !assignee.isMe && <Avatar person={assignee} size={22} />}
                {handle}
            </div>
        </SwipeRow>
    );
}

function MilestoneSection({ d, openStep, onFinish, onEditMilestone }) {
    const { choose } = useActionSheet();
    const [draft, setDraft] = useState('');
    const inputRef = useRef(null);
    const phase = d.selected;
    const steps = d.selectedSteps;
    const done = phase.status === 'completed';
    const doneSteps = steps.filter(s => s.done).length;
    const allStepsDone = steps.length > 0 && doneSteps === steps.length;
    const openMinutes = steps.filter(s => !s.done).reduce((sum, s) => sum + (s.estimate_minutes || 0), 0);
    const dates = [fmtDay(phase.start_date) && `Starts ${fmtDay(phase.start_date)}`, fmtDay(phase.deadline) && `Due ${fmtDay(phase.deadline)}`].filter(Boolean).join(' · ');
    const index = d.selectedIndex;
    const count = d.phases.length;

    const add = async () => {
        const t = draft.trim();
        if (!t) return;
        setDraft('');
        await d.addStepTo(phase, t);
        inputRef.current?.focus();
    };

    const menu = () => choose({
        title: phase.title,
        actions: [
            { label: 'Edit milestone', icon: <Pencil size={20} />, onSelect: () => later(() => onEditMilestone(phase)) },
            { label: 'Move earlier', icon: <ChevronLeft size={20} />, onSelect: () => d.moveMilestone(phase, -1), hidden: index === 0 },
            { label: 'Move later', icon: <ChevronRight size={20} />, onSelect: () => d.moveMilestone(phase, 1), hidden: index === count - 1 },
            { label: 'Delete milestone', icon: <Trash2 size={20} />, danger: true, onSelect: () => d.deleteMilestone(phase) },
        ],
    });

    return (
        <section className={`mx-gl-ms${done ? ' is-done' : ''}`} aria-label={`Milestone ${index + 1}: ${phase.title}`}>
            <header className="mx-gl-ms-head">
                <div className="mx-gl-ms-headtext">
                    <span className="mx-gl-eyebrow">Milestone {index + 1} of {count}{done ? ' · Done' : ''}</span>
                    <h2 className="mx-gl-ms-title">{phase.title}</h2>
                    {dates && <span className="mx-gl-ms-dates">{dates}</span>}
                </div>
                <button type="button" className="mx-gl-iconbtn" aria-label="Milestone actions" onClick={menu}><MoreHorizontal size={22} /></button>
            </header>

            {phase.description && <p className="mx-gl-ms-desc">{phase.description}</p>}
            {done && phase.completion_comment && <blockquote className="mx-gl-ms-note">{phase.completion_comment}</blockquote>}

            {allStepsDone && !done && (
                <div className="mx-gl-ready" role="status">
                    <span>All steps done. Ready to call this milestone finished?</span>
                </div>
            )}

            {!done ? (
                <button type="button" className={`mx-btn ${allStepsDone ? 'mx-btn-primary' : 'mx-btn-soft'} mx-btn-block`} onClick={() => onFinish(phase)}>
                    <Flag size={16} /> Finish milestone
                </button>
            ) : (
                <button type="button" className="mx-btn mx-btn-ghost mx-btn-block" onClick={() => d.reopenMilestone(phase)}>
                    <RotateCcw size={16} /> Reopen milestone
                </button>
            )}

            <div className="mx-gl-stepshead">
                <span className="mx-gl-eyebrow">Steps</span>
                {steps.length > 0 && (
                    <span className="mx-gl-count">
                        {doneSteps}/{steps.length} done
                        {openMinutes > 0 && ` · about ${openMinutes >= 60 ? `${Math.round(openMinutes / 6) / 10}h` : `${openMinutes}m`} left`}
                    </span>
                )}
            </div>

            {steps.length === 0 && <p className="mx-gl-ms-empty">What's the smallest next action? Something you could do in one sitting.</p>}

            {steps.length > 0 && (
                <div className="mx-gl-steps">
                    <ReorderList items={steps} onReorder={d.reorder} handle="grip"
                        renderItem={(s, { handle }) => (
                            <StepRow step={s} members={d.members} linkedTask={s.task_id ? d.tasksById[s.task_id] : null} handle={handle} d={d} onOpen={openStep} />
                        )} />
                </div>
            )}

            <form className="mx-gl-stepadd" onSubmit={(e) => { e.preventDefault(); add(); }}>
                <input ref={inputRef} className="mx-gl-stepadd-input" value={draft} onChange={(e) => setDraft(e.target.value)}
                    placeholder="Add a step" maxLength={140} aria-label="New step" enterKeyHint="done" />
                <button type="submit" className="mx-gl-stepadd-go" disabled={!draft.trim()} aria-label="Add step"><CornerDownLeft size={18} /></button>
            </form>
        </section>
    );
}

/* ---------- Tabs ---------- */

function ProgressTab({ d }) {
    const pct = Math.round(d.progress * 100);
    const paceInfo = d.pace ? PACE[d.pace.verdict] : null;
    return (
        <>
            <section className="mx-gl-panel">
                <span className="mx-gl-eyebrow">Progress</span>
                <div className="mx-gl-bigpct">
                    <strong>{d.achieved ? 100 : pct}%</strong>
                    <span>{gradientCopy(d.milestonesDone, d.phases.length)}</span>
                </div>
                <div className="gl-bar" aria-hidden="true"><span style={{ width: `${d.achieved ? 100 : pct}%` }} /></div>
                <dl className="mx-gl-stats">
                    <div><dt>Milestones</dt><dd>{d.milestonesDone} / {d.phases.length}</dd></div>
                    <div><dt>Steps</dt><dd>{d.stepsDone} / {d.steps.length}</dd></div>
                </dl>
                {!d.achieved && (d.pace ? (
                    <p className={`mx-gl-pace tone-${paceInfo.tone}`}>
                        At this pace: about <strong>{format(d.pace.eta, 'MMM d, yyyy')}</strong>{paceInfo.line ? `, ${paceInfo.line}` : '.'}
                    </p>
                ) : (
                    <p className="mx-gl-pace tone-neutral">Finish a few steps and a pace forecast appears here.</p>
                ))}
            </section>

            <section className="mx-gl-panel">
                <span className="mx-gl-eyebrow">Logbook</span>
                {d.activity.length === 0 ? (
                    <p className="mx-gl-muted">Your wins on this goal will collect here.</p>
                ) : (
                    <ol className="mx-gl-log">
                        {d.activity.map(a => (
                            <li key={a.id}>
                                <Avatar person={d.members[0]} size={24} title="" />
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
        </>
    );
}

function LinkedTab({ d, navigate }) {
    const newNote = async () => {
        const noteId = await d.newLinkedNote();
        navigate(`/notes?note=${noteId}`);
    };
    return (
        <>
            <ListSection title="Supporting habits" footer={d.goalHabits.length === 0 ? 'Big goals are built by small daily habits. Link one from the habit builder.' : undefined}>
                {d.goalHabits.map(h => (
                    <ListRow key={h.id} chevron onClick={() => navigate(`/habits/${h.id}`)}
                        leading={<span className="mx-gl-habit-emoji"><HabitGlyph emoji={h.emoji} size={18} /></span>}
                        title={h.title}
                        meta={h.completedToday ? 'Done today' : h.stats?.streak ? `${h.stats.streak}-day streak` : 'Today'} />
                ))}
                <ListRow icon={<Plus size={18} />} title="Go to Habits" chevron onClick={() => navigate('/habits')} />
            </ListSection>

            <ListSection title="Notes" footer={d.linkedNotes.length === 0 ? 'Research, ideas and meeting notes for this goal live here.' : undefined}>
                {d.linkedNotes.map(n => (
                    <ListRow key={n.id} chevron onClick={() => navigate(`/notes?note=${n.id}`)}
                        leading={<span className="mx-gl-habit-emoji"><Emoji e="📝" /></span>} title={n.title || 'Untitled'} />
                ))}
                <ListRow icon={<Plus size={18} />} title="New note for this goal" chevron onClick={newNote} />
            </ListSection>

            <ListSection title="People">
                {d.members.map((m, i) => (
                    <ListRow key={m.id ?? `me-${i}`} leading={<Avatar person={m} size={32} />}
                        title={`${m.name}${m.isMe && m.name !== 'You' ? ' (you)' : ''}`} meta="Owner" />
                ))}
                <ListRow icon={<UserPlus size={18} />} title="Invite friends" meta={<span className="mx-gl-soon">Soon</span>} disabled />
            </ListSection>
        </>
    );
}

/* ---------- Detail ---------- */

export default function GoalDetail({ id, embedded = false, onMissing, onDeleted }) {
    const navigate = useNavigate();
    const sheet = useSheet();
    const { choose } = useActionSheet();
    const d = useGoalDetail(id, { onMissing, onDeleted });
    const [tab, setTab] = useState('plan');
    const [editOpen, setEditOpen] = useState(false);
    const [coverOpen, setCoverOpen] = useState(false);
    const [msModal, setMsModal] = useState({ open: false, data: null });
    const goal = d.goal;

    if (!goal) {
        return embedded ? <div className="mx-gl-detail-empty" /> : <Screen title="Goal" back tabBar={false}><div /></Screen>;
    }

    const openStep = (step) => sheet.open({
        title: 'Edit step', detents: ['auto', 'large'],
        content: ({ close }) => <StepForm step={step} onSave={d.patchStep} onSend={d.sendToTasks} onDelete={d.deleteStepNow} close={close} />,
    });
    const finish = (phase) => sheet.open({
        title: 'Milestone reached', detents: ['auto'],
        content: ({ close }) => (
            <NoteForm lead={<>You finished <strong>{phase.title}</strong>. Take a second to notice it.</>}
                label="What do you want to remember from it? (optional)" placeholder="What worked, what you learned, what you'd do differently…"
                cta="Finish milestone" icon={<Trophy size={16} />} onDone={(text) => d.finishMilestone(phase, text)} close={close} />
        ),
    });
    const editWhy = () => sheet.open({
        title: 'Why it matters', detents: ['auto'],
        content: ({ close }) => <WhyForm initial={goal.why || ''} onSave={d.saveWhy} close={close} />,
    });
    const goalMenu = () => choose({
        title: goal.title,
        actions: [
            { label: 'Change cover', icon: <ImageIcon size={20} />, onSelect: () => later(() => setCoverOpen(true)) },
            { label: 'Move to someday', icon: <Moon size={20} />, onSelect: () => d.setStatus('someday'), hidden: d.status !== 'active' },
            { label: 'Make active', icon: <Sun size={20} />, onSelect: () => d.setStatus('active'), hidden: d.status !== 'someday' },
            { label: 'Mark achieved', icon: <Trophy size={20} />, onSelect: () => d.setStatus('achieved'), hidden: d.achieved },
            { label: 'Reopen', icon: <RotateCcw size={20} />, onSelect: () => d.setStatus('active'), hidden: !d.achieved },
            { label: 'Delete goal', icon: <Trash2 size={20} />, danger: true, onSelect: () => later(d.askDeleteGoal) },
        ],
    });

    const body = (
        <div className={`mx-gl-detail gl-c-${colorOf(goal)}`}>
            <header className={`mx-gl-hero has-cover is-${d.status}`}>
                <GoalCover goal={goal} />
                <div className="gl-hero-scrim" aria-hidden="true" />
                <span className="mx-gl-hero-emoji" aria-hidden="true"><Emoji e={d.achieved ? '🏆' : (goal.emoji || '🎯')} /></span>
                <div className="mx-gl-hero-main">
                    <div className="mx-gl-hero-tags">
                        {goal.category && <span className="mx-gl-tag">{goal.category}</span>}
                        {d.status === 'someday' && <span className="mx-gl-tag">Someday</span>}
                        {d.achieved && <span className="mx-gl-tag">Achieved</span>}
                    </div>
                    <h1 className="mx-gl-hero-title">{goal.title}</h1>
                    <button type="button" className={`mx-gl-why${goal.why ? '' : ' is-empty'}`} onClick={editWhy}>
                        {goal.why || '+ Add why this matters to you'}
                    </button>
                    <div className="mx-gl-hero-meta">
                        <button type="button" className={`gl-horizon tone-${d.horizon.tone} mx-gl-horizon`} onClick={() => setEditOpen(true)}>{d.horizon.text}</button>
                        <AvatarStack people={d.members} size={26} />
                        <button type="button" className="mx-gl-coverbtn" aria-label="Change cover" onClick={() => setCoverOpen(true)}><ImageIcon size={16} /> Cover</button>
                    </div>
                </div>
                {embedded && (
                    <div className="mx-gl-hero-actions">
                        <button type="button" className="mx-btn mx-btn-ghost" onClick={() => setEditOpen(true)}><Pencil size={16} /> Edit</button>
                        <button type="button" className="mx-gl-iconbtn" aria-label="Goal actions" onClick={goalMenu}><MoreHorizontal size={22} /></button>
                    </div>
                )}
            </header>

            {d.allMilestonesDone && d.status === 'active' && (
                <div className="mx-gl-banner" role="status">
                    <span><Emoji e="🎉" /> Every milestone is done. Mark this goal achieved?</span>
                    <button type="button" className="mx-btn mx-btn-primary" onClick={() => d.setStatus('achieved')}><Trophy size={16} /> Mark achieved</button>
                </div>
            )}

            <Segmented aria-label="Goal sections" value={tab} onChange={setTab}
                options={[
                    { value: 'plan', label: 'Plan', count: d.phases.length || undefined },
                    { value: 'progress', label: 'Progress' },
                    { value: 'linked', label: 'Linked', count: (d.goalHabits.length + d.linkedNotes.length) || undefined },
                ]} />

            {tab === 'plan' && (
                <div className="mx-gl-plan">
                    {d.phases.length > 0 && (
                        <JourneyPath phases={d.phases} steps={d.steps} currentIndex={d.currentIdx} selectedId={d.selectedId}
                            onSelect={d.setSelectedId} onAdd={() => setMsModal({ open: true, data: null })} />
                    )}
                    {d.selected ? (
                        <MilestoneSection d={d} openStep={openStep} onFinish={finish}
                            onEditMilestone={(p) => setMsModal({ open: true, data: p })} />
                    ) : (
                        <section className="mx-gl-start">
                            <span className="mx-gl-start-icon"><Emoji e="🗺️" /></span>
                            <h3>Map the road</h3>
                            <p>Break this goal into 3 to 6 milestones: checkpoints you can see. Then add small steps to the first one.</p>
                            <button type="button" className="mx-btn mx-btn-primary" onClick={() => setMsModal({ open: true, data: null })}>
                                <Plus size={18} /> Add the first milestone
                            </button>
                        </section>
                    )}
                </div>
            )}
            {tab === 'progress' && <ProgressTab d={d} />}
            {tab === 'linked' && <LinkedTab d={d} navigate={navigate} />}

            <GoalWizard isOpen={editOpen} onClose={() => setEditOpen(false)} onSave={d.saveEdit} initialData={goal}
                areas={[...new Set(d.goals.map(g => g.category).filter(Boolean))]} />
            <CoverPicker isOpen={coverOpen} onClose={() => setCoverOpen(false)} goal={goal} onSave={d.saveCover} />
            <MilestoneModal isOpen={msModal.open} initialData={msModal.data}
                onClose={() => setMsModal({ open: false, data: null })} onSave={(data) => d.saveMilestone(data, msModal.data)} />
        </div>
    );

    if (embedded) return <div className="mx-gl-pane">{body}</div>;

    return (
        <Screen title={goal.title} back tabBar={false} search={false}
            actions={[
                { id: 'edit', icon: <Pencil size={20} />, label: 'Edit goal', onClick: () => setEditOpen(true) },
                { id: 'more', icon: <MoreHorizontal size={22} />, label: 'Goal actions', onClick: goalMenu },
            ]}>
            {body}
        </Screen>
    );
}
