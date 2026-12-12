import React, { useEffect, useState } from 'react';
import { format } from 'date-fns';
import Modal from '../Modal';
import DateTimePicker from '../DateTimePicker';
import { ESTIMATE_PRESETS } from '../tasks/EstimatePicker';
import { Check, Clock, Hourglass, ArrowRight, Trash2, User, X } from '../icons';
import { memberById } from './people';

/*
 * GOAL-7: the step details popup, the same template as the task details popup (TASK-15). Opens when a milestone step is clicked.
 * Everything saves as you go. Steps have no description or priority (those would need new columns), so the popup holds
 * what a step has: name, deadline, duration, who it is for, and the link to Tasks.
 */
const FORM = "yyyy-MM-dd'T'HH:mm";
const TASK_STATUS = { pending: 'To do', progress: 'In progress', completed: 'Done' };

const StepDetail = ({ step, members = [], shared = false, linkedTask = null, onClose, onUpdate, onToggle, onDelete, onSend }) => {
    const [title, setTitle] = useState('');
    useEffect(() => { setTitle(step?.title || ''); }, [step?.id]); // eslint-disable-line react-hooks/exhaustive-deps
    if (!step) return null;

    const done = Boolean(step.done);
    const partners = members.filter((m) => !m.isMe);
    const assignee = memberById(members, step.assignee_id);
    const assignValue = step.assignee_id == null ? '__me' : step.assignee_id === '' ? '__none' : step.assignee_id;
    const assignTo = (v) => onUpdate(step, { assignee_id: v === '__me' ? null : v === '__none' ? '' : v });

    const saveTitle = () => {
        const v = title.trim();
        if (!v) { setTitle(step.title); return; }
        if (v !== step.title) onUpdate(step, { title: v });
    };
    const close = () => { saveTitle(); onClose(); };
    const est = Number(step.estimate_minutes) || 0;
    const dueValue = step.due_at ? format(new Date(step.due_at), FORM) : '';

    return (
        <Modal isOpen onClose={close} size="md" ariaLabel={`Details: ${step.title}`} hideHeader className="tk-detail-modal">
            <div className="tk-dt">
                <div className="tk-dt-top">
                    <button
                        type="button" className={`tk-check ${done ? 'is-on' : ''}`} aria-pressed={done}
                        aria-label={done ? 'Mark not done' : 'Mark done'} onClick={() => onToggle(step, !done)}
                    >{done && <Check size={13} strokeWidth={3} />}</button>
                    <input
                        className="tk-dt-title" value={title} onChange={(e) => setTitle(e.target.value)}
                        onBlur={saveTitle} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                        aria-label="Step name" maxLength={140}
                    />
                    <button type="button" className="tk-icon-btn" onClick={close} aria-label="Close"><X size={18} /></button>
                </div>

                <dl className="tk-dt-grid">
                    <dt><Clock size={14} /> Deadline</dt>
                    <dd>
                        <DateTimePicker
                            compact value={dueValue} ariaLabel="Deadline" placeholder="No deadline"
                            onChange={(v) => onUpdate(step, { due_at: v ? new Date(v).toISOString() : null })}
                        />
                    </dd>

                    <dt><Hourglass size={14} /> Duration</dt>
                    <dd>
                        <div className="tk-dt-chips" role="radiogroup" aria-label="Estimated time">
                            {[{ label: 'Not sure', value: 0 }, ...ESTIMATE_PRESETS.filter((o) => o.value <= 120)].map((o) => (
                                <button
                                    key={o.value} type="button" role="radio" aria-checked={est === o.value}
                                    className={`tk-dt-chip ${est === o.value ? 'is-on' : ''}`}
                                    onClick={() => onUpdate(step, { estimate_minutes: o.value })}
                                >{o.label}</button>
                            ))}
                        </div>
                    </dd>

                    <dt><User size={14} /> For</dt>
                    <dd>
                        {shared ? (
                            <select className="gl-assign" aria-label="Assign this step" value={assignValue} onChange={(e) => assignTo(e.target.value)}>
                                <option value="__none">Nobody</option>
                                <option value="__me">{members[0]?.name && members[0].name !== 'You' ? `${members[0].name} (you)` : 'You'}</option>
                                {partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                                {assignee?.left && <option value={assignee.id}>{assignee.name}</option>}
                            </select>
                        ) : (
                            <span className="tk-dt-sub" style={{ margin: 0 }}>You</span>
                        )}
                    </dd>

                    <dt><ArrowRight size={14} /> In Tasks</dt>
                    <dd>
                        {step.task_id ? (
                            <span className="tk-meta">In Tasks{linkedTask ? ` · ${TASK_STATUS[linkedTask.status] || 'To do'}` : ''}</span>
                        ) : (
                            <button type="button" className="tk-dt-menu" onClick={() => { onSend(step); }} disabled={done}>
                                <ArrowRight size={14} /> Send to Tasks
                            </button>
                        )}
                    </dd>
                </dl>

                <div className="tk-dt-foot">
                    <button type="button" className="tk-btn tk-btn-danger-ghost" onClick={() => { onDelete(step); onClose(); }}>
                        <Trash2 size={14} /> Delete step
                    </button>
                    <button type="button" className="tk-btn tk-btn-primary" onClick={close}>Done</button>
                </div>
            </div>
        </Modal>
    );
};

export default StepDetail;
