import React, { useEffect, useRef, useState } from 'react';
import { format, parseISO, isValid } from 'date-fns';
import { Check, Plus, GripVertical, ArrowRight, Trash2, Pencil, ChevronLeft, ChevronRight, Flag, RotateCcw, CornerDownLeft } from '../icons';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import Menu from './Menu';
import EstimateChip from './EstimateChip';
import DateTimePicker from '../DateTimePicker';
import { Avatar, memberById } from './people';
import StepDetail from './StepDetail';

const TASK_STATUS = { pending: 'To do', progress: 'In progress', completed: 'Done' };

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

/* ---------- One step ---------- */

const StepRow = ({ step, members, shared, linkedTask, onToggle, onUpdate, onDelete, onSend, onOpen }) => {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: step.id });
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(step.title);
    const assignee = memberById(members, step.assignee_id);
    const doneBy = shared && step.done ? memberById(members, step.done_by ?? null) : null;
    const partners = members.filter(m => !m.isMe);
    const assignValue = step.assignee_id == null ? '__me' : step.assignee_id === '' ? '__none' : step.assignee_id;
    const assignTo = (v) => onUpdate(step, { assignee_id: v === '__me' ? null : v === '__none' ? '' : v });
    const done = Boolean(step.done);

    useEffect(() => { if (!editing) setDraft(step.title); }, [step.title, editing]);

    const commit = () => {
        const t = draft.trim();
        setEditing(false);
        if (t && t !== step.title) onUpdate(step, { title: t });
    };

    return (
        <li
            ref={setNodeRef}
            style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 5 : undefined }}
            className={`gl-step ${done ? 'is-done' : ''} ${isDragging ? 'is-dragging' : ''}`}
            onClick={(e) => { if (!e.target.closest('button, a, input, select, textarea, .gl-step-grip')) onOpen(step); }}
        >
            <span className="gl-step-grip" {...attributes} {...listeners} title="Drag to reorder" aria-label="Drag to reorder">
                <GripVertical size={14} />
            </span>
            <button
                type="button"
                className={`gl-check ${done ? 'is-on' : ''}`}
                onClick={() => onToggle(step, !done)}
                aria-label={done ? `Mark "${step.title}" not done` : `Mark "${step.title}" done`}
            >
                <Check size={12} strokeWidth={3} />
            </button>

            <div className="gl-step-main">
                {editing ? (
                    <div className="tk-comp gl-step-comp">
                        <input
                            className="tk-comp-title"
                            value={draft}
                            autoFocus
                            onChange={(e) => setDraft(e.target.value)}
                            onBlur={commit}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') commit();
                                if (e.key === 'Escape') { setDraft(step.title); setEditing(false); }
                            }}
                            maxLength={140}
                            aria-label="Step title"
                        />
                    </div>
                ) : (
                    <button type="button" className="gl-step-title" onClick={() => onOpen(step)} title="Open step details">
                        {step.title}
                    </button>
                )}

                <div className="gl-step-meta">
                    {doneBy && <span className="gl-doneby" data-testid="done-by">Done by {doneBy.isMe ? 'you' : doneBy.name}</span>}
                    {!done && (
                        <>
                            <EstimateChip
                                value={step.estimate_minutes || 0}
                                onChange={(m) => onUpdate(step, { estimate_minutes: m })}
                            />
                            {/* Date-only value: picked day is stored as that local day at 17:00, read back with parseISO (local). */}
                            <DateTimePicker
                                mode="date"
                                className="gl-mini-date"
                                value={toInput(step.due_at)}
                                onChange={(v) => onUpdate(step, { due_at: v ? new Date(`${v}T17:00:00`).toISOString() : null })}
                                ariaLabel="Due date"
                                title="Due date"
                                placeholder="Due"
                            />
                        </>
                    )}

                    {/* Assignee: on a shared goal a picker over the people in it (NULL = you, '' = nobody); otherwise just you. */}
                    {shared ? (
                        <select className="gl-assign" aria-label={`Assign "${step.title}"`} value={assignValue} onChange={(e) => assignTo(e.target.value)}>
                            <option value="__none">Nobody</option>
                            <option value="__me">{members[0]?.name && members[0].name !== 'You' ? `${members[0].name} (you)` : 'You'}</option>
                            {partners.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                            {assignee?.left && <option value={assignee.id}>{assignee.name}</option>}
                        </select>
                    ) : (
                        <span className="gl-step-assignee" title={assignee ? `Assigned to ${assignee.isMe ? 'you' : assignee.name}.` : 'Unassigned'}>
                            <Avatar person={assignee} size={20} title="" />
                        </span>
                    )}

                    {step.task_id && (
                        <span className={`gl-in-tasks ${linkedTask?.status === 'completed' ? 'is-done' : ''}`} title="This step is in Tasks">
                            In Tasks{linkedTask ? ` · ${TASK_STATUS[linkedTask.status] || 'To do'}` : ''}
                        </span>
                    )}
                </div>
            </div>

            <div className="gl-step-actions">
                {!step.task_id && !done && (
                    <button type="button" className="gl-send" onClick={() => onSend(step)} title="Send to Tasks, where you do the work">
                        <ArrowRight size={13} /> Tasks
                    </button>
                )}
                <button type="button" className="tk-icon-btn gl-step-del" onClick={() => onDelete(step)} aria-label={`Delete "${step.title}"`}>
                    <Trash2 size={14} />
                </button>
            </div>
        </li>
    );
};

/* ---------- Milestone panel ---------- */

const MilestonePanel = ({
    phase, index, count, steps, members, shared = false, tasksById,
    onToggleStep, onAddStep, onUpdateStep, onDeleteStep, onReorderSteps, onSendStep,
    onEdit, onDelete, onMove, onFinish, onReopen,
}) => {
    const [draft, setDraft] = useState('');
    const [mineOnly, setMineOnly] = useState(false);
    const [adding, setAdding] = useState(false);
    const [openId, setOpenId] = useState(null);
    const inputRef = useRef(null);
    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    const done = phase.status === 'completed';
    const doneSteps = steps.filter(s => s.done).length;
    const allStepsDone = steps.length > 0 && doneSteps === steps.length;
    const openMinutes = steps.filter(s => !s.done).reduce((sum, s) => sum + (s.estimate_minutes || 0), 0);

    const add = async () => {
        const t = draft.trim();
        if (!t) return;
        setDraft('');
        await onAddStep(phase, t);
        inputRef.current?.focus();
    };

    // "Assigned to you" (shared goals): NULL assignee = me. Reordering a filtered list would renumber only part of it, so it waits.
    const shownSteps = shared && mineOnly ? steps.filter(s => s.assignee_id == null) : steps;

    const handleDragEnd = ({ active, over }) => {
        if (!over || active.id === over.id || shownSteps !== steps) return;
        const from = steps.findIndex(s => s.id === active.id);
        const to = steps.findIndex(s => s.id === over.id);
        onReorderSteps(arrayMove(steps, from, to));
    };

    const dates = [fmtDay(phase.start_date) && `Starts ${fmtDay(phase.start_date)}`, fmtDay(phase.deadline) && `Due ${fmtDay(phase.deadline)}`]
        .filter(Boolean).join(' · ');

    return (
        <section className={`gl-panel gl-ms ${done ? 'is-done' : ''}`} aria-label={`Milestone ${index + 1}: ${phase.title}`}>
            <header className="gl-ms-head">
                <div className="gl-ms-headtext">
                    <span className="tk-eyebrow">Milestone {index + 1} of {count}{done ? ' · Done' : ''}</span>
                    <h2 className="gl-ms-title">{phase.title}</h2>
                    {dates && <span className="gl-ms-dates">{dates}</span>}
                </div>
                <div className="gl-ms-actions">
                    {!done ? (
                        <button type="button" className="tk-btn tk-btn-soft" onClick={() => onFinish(phase)}>
                            <Flag size={14} /> Finish milestone
                        </button>
                    ) : (
                        <button type="button" className="tk-btn tk-btn-ghost" onClick={() => onReopen(phase)}>
                            <RotateCcw size={14} /> Reopen
                        </button>
                    )}
                    <Menu
                        label="Milestone actions"
                        items={[
                            { label: 'Edit milestone', icon: <Pencil size={15} />, onClick: () => onEdit(phase) },
                            { label: 'Move earlier', icon: <ChevronLeft size={15} />, onClick: () => onMove(phase, -1), hidden: index === 0 },
                            { label: 'Move later', icon: <ChevronRight size={15} />, onClick: () => onMove(phase, 1), hidden: index === count - 1 },
                            { label: 'Delete milestone', icon: <Trash2 size={15} />, onClick: () => onDelete(phase), danger: true },
                        ]}
                    />
                </div>
            </header>

            {phase.description && <p className="gl-ms-desc">{phase.description}</p>}

            {done && phase.completion_comment && (
                <blockquote className="gl-ms-note">{phase.completion_comment}</blockquote>
            )}

            {allStepsDone && !done && (
                <div className="gl-ms-ready" role="status">
                    <span>All steps done. Ready to call this milestone finished?</span>
                    <button type="button" className="tk-btn tk-btn-primary" onClick={() => onFinish(phase)}>Finish milestone</button>
                </div>
            )}

            <div className="gl-ms-stepshead">
                <span className="tk-eyebrow">Steps</span>
                {shared && (
                    <button type="button" className={`gl-chip gl-mine ${mineOnly ? 'is-on' : ''}`} aria-pressed={mineOnly} onClick={() => setMineOnly(v => !v)}>
                        Assigned to you
                    </button>
                )}
                {steps.length > 0 && (
                    <span className="gl-ms-count">
                        {doneSteps}/{steps.length} done
                        {openMinutes > 0 && ` · about ${openMinutes >= 60 ? `${Math.round(openMinutes / 6) / 10}h` : `${openMinutes}m`} left`}
                    </span>
                )}
            </div>

            {shared && mineOnly && shownSteps.length === 0 && steps.length > 0 && (
                <p className="gl-ms-empty" data-testid="mine-empty">Nothing in this milestone is assigned to you.</p>
            )}

            {steps.length === 0 && (
                <p className="gl-ms-empty">
                    What's the smallest next action? Something you could do in one sitting.
                </p>
            )}

            {/* Same template as the Tasks list: a quiet "+ Add" row on top that opens a box; Enter adds and keeps it open. */}
            {adding ? (
                <form className="tk-comp" onSubmit={(e) => { e.preventDefault(); add(); }} aria-label="Add a step">
                    <input
                        ref={inputRef}
                        className="tk-comp-title"
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setDraft(''); setAdding(false); } }}
                        placeholder="Step name. What's the next small action?"
                        maxLength={140}
                        aria-label="Step name"
                        autoFocus
                    />
                    <div className="tk-comp-row">
                        <span className="tk-comp-spacer" />
                        <button type="button" className="tk-btn tk-btn-ghost" onClick={() => { setDraft(''); setAdding(false); }}>Cancel</button>
                        <button type="submit" className="tk-comp-add" disabled={!draft.trim()} aria-label="Add step (Enter)" title="Add step (Enter)">
                            <CornerDownLeft size={15} strokeWidth={2.6} /> Enter
                        </button>
                    </div>
                </form>
            ) : (
                <button type="button" className="gl-add-step" onClick={() => setAdding(true)}>
                    <span className="gl-add-step-plus"><Plus size={14} strokeWidth={3} /></span> Add step
                </button>
            )}

            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                <SortableContext items={shownSteps.map(s => s.id)} strategy={verticalListSortingStrategy}>
                    <ul className="gl-steps">
                        {shownSteps.map(s => (
                            <StepRow
                                key={s.id}
                                step={s}
                                members={members}
                                shared={shared}
                                linkedTask={s.task_id ? tasksById[s.task_id] : null}
                                onToggle={onToggleStep}
                                onUpdate={onUpdateStep}
                                onDelete={onDeleteStep}
                                onSend={onSendStep}
                                onOpen={(st) => setOpenId(st.id)}
                            />
                        ))}
                    </ul>
                </SortableContext>
            </DndContext>

            {openId && (
                <StepDetail
                    step={steps.find(s => s.id === openId)}
                    members={members}
                    shared={shared}
                    linkedTask={(() => { const st = steps.find(s => s.id === openId); return st?.task_id ? tasksById[st.task_id] : null; })()}
                    onClose={() => setOpenId(null)}
                    onUpdate={onUpdateStep}
                    onToggle={onToggleStep}
                    onDelete={onDeleteStep}
                    onSend={onSendStep}
                />
            )}
        </section>
    );
};

export default MilestonePanel;
