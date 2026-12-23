import React, { useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import Modal from '../Modal';
import DateTimePicker from '../DateTimePicker';
import ActionMenu from '../ActionMenu';
import CategoryIcon from '../CategoryIcon';
import { AlignLeft, Bell, CalendarDays, Tag, Check, ChevronDown, ChevronUp, Clock, Flag, Hourglass, Plus, Trash2, X } from '../icons';
import { useTasks } from '../../context/TasksContext';
import { useToast } from '../../context/ToastContext';
import { subtaskService, refreshSubtaskCounts } from '../../services/subtaskService';
import { ESTIMATE_PRESETS } from './EstimatePicker';
import { REMINDER_OPTIONS, reminderLabel } from '../../utils/taskReminders';
import { defaultDueFor } from '../../utils/taskInsights';

/*
 * TASK-15: the task details popup. Opens when a task row is clicked. Everything saves as you go (no Save button):
 * title and description when you leave the field, the rest the moment you pick. Subtasks are one level, drawn as a branch.
 */
const PRIORITIES = [{ v: 2, label: 'High' }, { v: 1, label: 'Medium' }, { v: 0, label: 'Low' }];
const FORM = "yyyy-MM-dd'T'HH:mm";

const TaskDetail = ({ taskId, categories = [], onClose }) => {
    const { tasks, updateTask, deleteTaskWithUndo } = useTasks();
    const { showToast } = useToast() || {};
    const task = tasks.find((t) => t.id === taskId);

    const [title, setTitle] = useState('');
    const [desc, setDesc] = useState('');
    const [subs, setSubs] = useState([]);
    const [newSub, setNewSub] = useState('');
    const [ghostA, setGhostA] = useState('');
    const [ghostB, setGhostB] = useState('');
    const ghostBRef = useRef(null);
    const [editing, setEditing] = useState(null); // subtask id being renamed
    const [editText, setEditText] = useState('');
    const subInput = useRef(null);
    const [menu, setMenu] = useState(null); // { name: 'category' | 'reminder', rect }
    const openMenu = (name) => (e) => setMenu({ name, rect: e.currentTarget.getBoundingClientRect() });

    // Load once per task. Later edits come from this component, so the fields never jump under the cursor.
    useEffect(() => {
        if (!task) return;
        setTitle(task.title || '');
        setDesc(task.description || '');
        subtaskService.forTask(task.id).then(setSubs);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [taskId]);

    if (!task) return null;

    const save = async (patch) => {
        try { await updateTask(task.id, patch); } catch { showToast?.('Could not save that change.', 'error'); }
    };
    const saveTitle = () => {
        const v = title.trim();
        if (!v) { setTitle(task.title); return; }
        if (v !== task.title) save({ title: v });
    };
    const saveDesc = () => { if (desc !== (task.description || '')) save({ description: desc }); };

    // "Do it on": planned_start + planned_minutes is what puts the task on the Calendar.
    const planValue = task.planned_start ? format(new Date(task.planned_start), FORM) : '';
    const setPlan = (v) => {
        if (!v) { save({ planned_start: null, planned_minutes: null }); return; }
        const mins = Number(task.planned_minutes) || Number(task.estimated_minutes) || 30;
        save({ planned_start: new Date(v).toISOString(), planned_minutes: mins });
        showToast?.('Planned in your Calendar.', 'success');
    };
    const setEstimate = (value) => {
        const patch = { estimated_minutes: value };
        if (task.planned_start && value) patch.planned_minutes = value;
        save(patch);
    };

    const hasDue = Boolean(task.due_at);
    const dueValue = hasDue ? format(new Date(task.due_at), FORM) : '';
    const setDue = (v) => {
        const d = v ? new Date(v) : null;
        // A reminder needs a deadline: clearing the date clears it too.
        save(d ? { due_at: d.toISOString() } : { due_at: null, remind_before: null });
    };
    const done = task.status === 'completed';
    // A reminder needs a time to count from. Picking one with no deadline sets tomorrow's default and says so.
    const setReminder = (value) => {
        if (value != null && !hasDue) {
            const d = defaultDueFor('tomorrow');
            save({ due_at: d.toISOString(), remind_before: value });
            showToast?.(`Deadline set to ${format(d, 'EEE d MMM, h:mm a')} so the reminder has a time. Change it above.`, 'info');
            return;
        }
        save({ remind_before: value });
    };

    /* ---- subtasks ---- */
    const sync = (next) => { setSubs(next); refreshSubtaskCounts(); };
    const addSub = async (text = newSub, clear = () => setNewSub(''), refocus) => {
        const v = String(text || '').trim();
        if (!v) return;
        try {
            const row = await subtaskService.create(task.id, v, subs.length);
            clear();
            sync([...subs, row]);
            setTimeout(() => (refocus ? refocus() : subInput.current?.focus()), 0);
        } catch (err) {
            console.error('Subtask create failed:', err);
            showToast?.('Could not add the subtask. Restart Shuuchuu once so it can update its data, then try again.', 'error');
        }
    };
    const toggleSub = async (s) => {
        const is_done = Number(s.is_done) ? 0 : 1;
        await subtaskService.update(s.id, { is_done });
        sync(subs.map((x) => (x.id === s.id ? { ...x, is_done } : x)));
    };
    const renameSub = async (s) => {
        const v = editText.trim();
        setEditing(null);
        if (!v || v === s.title) return;
        await subtaskService.update(s.id, { title: v });
        sync(subs.map((x) => (x.id === s.id ? { ...x, title: v } : x)));
    };
    const removeSub = async (s) => {
        await subtaskService.remove(s.id);
        sync(subs.filter((x) => x.id !== s.id));
        showToast?.('Subtask removed.', 'info', {
            action: {
                label: 'Undo',
                onClick: async () => {
                    const row = await subtaskService.create(task.id, s.title, s.order_index || 0);
                    if (Number(s.is_done)) await subtaskService.update(row.id, { is_done: 1 });
                    setSubs(await subtaskService.forTask(task.id));
                    refreshSubtaskCounts();
                },
            },
        });
    };
    const move = async (i, dir) => {
        const j = i + dir;
        if (j < 0 || j >= subs.length) return;
        const next = [...subs];
        [next[i], next[j]] = [next[j], next[i]];
        sync(next);
        await subtaskService.reorder(next.map((x) => x.id));
    };

    const close = () => { saveTitle(); saveDesc(); onClose(); };
    const doneCount = subs.filter((s) => Number(s.is_done)).length;

    return (
        <Modal isOpen onClose={close} size="md" ariaLabel={`Details: ${task.title}`} hideHeader className="tk-detail-modal">
            <div className="tk-dt">
                <div className="tk-dt-top">
                    <button
                        type="button" className={`tk-check ${done ? 'is-on' : ''}`} aria-pressed={done}
                        aria-label={done ? 'Mark not done' : 'Mark done'}
                        onClick={() => save({ status: done ? 'pending' : 'completed' })}
                    >{done && <Check size={13} strokeWidth={3} />}</button>
                    <input
                        className="tk-dt-title" value={title} onChange={(e) => setTitle(e.target.value)}
                        onBlur={saveTitle} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                        aria-label="Task name" maxLength={200}
                    />
                    <button type="button" className="tk-icon-btn" onClick={close} aria-label="Close"><X size={18} /></button>
                </div>

                <label className="tk-dt-desc">
                    <AlignLeft size={16} aria-hidden="true" />
                    <textarea
                        value={desc} onChange={(e) => { setDesc(e.target.value); e.target.style.height = 'auto'; e.target.style.height = `${Math.min(e.target.scrollHeight, 240)}px`; }} onBlur={saveDesc}
                        placeholder="Add a description" rows={3} aria-label="Description"
                    />
                </label>

                <dl className="tk-dt-grid">
                    <dt><CalendarDays size={14} /> Do it on</dt>
                    <dd className="tk-dt-pair">
                        <DateTimePicker compact clearLabel="Inbox" value={planValue} onChange={setPlan} ariaLabel="When will you do it" placeholder="Not planned yet" />
                        <span className="tk-dt-sub"><Clock size={13} /> Deadline</span>
                        <DateTimePicker compact value={dueValue} onChange={setDue} ariaLabel="Deadline" placeholder="No deadline" />
                    </dd>

                    <dt><Hourglass size={14} /> Duration</dt>
                    <dd>
                        <div className="tk-dt-chips" role="radiogroup" aria-label="Estimated time">
                            {[{ label: 'Not sure', value: 0 }, ...ESTIMATE_PRESETS.filter((o) => o.value <= 120)].map((o) => (
                                <button
                                    key={o.value} type="button" role="radio" aria-checked={(Number(task.estimated_minutes) || 0) === o.value}
                                    className={`tk-dt-chip ${(Number(task.estimated_minutes) || 0) === o.value ? 'is-on' : ''}`}
                                    onClick={() => setEstimate(o.value)}
                                >{o.label}</button>
                            ))}
                        </div>
                    </dd>

                    <dt><Flag size={14} /> Priority</dt>
                    <dd>
                        <div className="tk-dt-chips" role="radiogroup" aria-label="Priority">
                            {PRIORITIES.map((o) => (
                                <button
                                    key={o.v} type="button" role="radio" aria-checked={(Number(task.priority) || 0) === o.v}
                                    className={`tk-dt-chip p${o.v} ${(Number(task.priority) || 0) === o.v ? 'is-on' : ''}`}
                                    onClick={() => save({ priority: o.v })}
                                >{o.label}</button>
                            ))}
                        </div>
                    </dd>

                    <dt><Tag size={14} /> Category</dt>
                    <dd className="tk-dt-pair">
                        {(() => {
                            const c = categories.find((x) => x.name === task.category);
                            return (
                                <button type="button" className="tk-dt-menu" aria-haspopup="menu" onClick={openMenu('category')} title={c ? c.name : undefined}>
                                    {c ? <CategoryIcon value={c.icon} category={c} size={15} /> : null}
                                    <span className="tk-dt-menu-label">{c ? c.name : 'No category'}</span> <ChevronDown size={14} />
                                </button>
                            );
                        })()}
                        <span className="tk-dt-sub"><Bell size={13} /> Reminder</span>
                        <button type="button" className="tk-dt-menu" aria-haspopup="menu" onClick={openMenu('reminder')}>
                            <span className="tk-dt-menu-label">{reminderLabel(task.remind_before)}</span> <ChevronDown size={14} />
                        </button>
                    </dd>
                </dl>

                <section className="tk-dt-subs" aria-label="Subtasks">
                    <h3 className="tk-dt-subhead">
                        Subtasks {subs.length > 0 && <span>{doneCount} of {subs.length}</span>}
                    </h3>
                    <ul className="tk-branch">
                        {subs.map((s, i) => (
                            <li key={s.id} className={`tk-branch-item ${Number(s.is_done) ? 'is-done' : ''}`}>
                                <button
                                    type="button" className={`tk-check ${Number(s.is_done) ? 'is-on' : ''}`} aria-pressed={Boolean(Number(s.is_done))}
                                    aria-label={`Mark "${s.title}" ${Number(s.is_done) ? 'not done' : 'done'}`} onClick={() => toggleSub(s)}
                                >{Number(s.is_done) ? <Check size={12} strokeWidth={3} /> : null}</button>
                                {editing === s.id ? (
                                    <input
                                        className="tk-branch-edit" autoFocus value={editText} onChange={(e) => setEditText(e.target.value)}
                                        onBlur={() => renameSub(s)} aria-label="Subtask name"
                                        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.stopPropagation(); setEditing(null); } }}
                                    />
                                ) : (
                                    <button type="button" className="tk-branch-title" title="Click to rename" onClick={() => { setEditing(s.id); setEditText(s.title); }}>{s.title}</button>
                                )}
                                <span className="tk-branch-actions">
                                    <button type="button" className="tk-icon-btn" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ChevronUp size={14} /></button>
                                    <button type="button" className="tk-icon-btn" aria-label="Move down" disabled={i === subs.length - 1} onClick={() => move(i, 1)}><ChevronDown size={14} /></button>
                                    <button type="button" className="tk-icon-btn" aria-label={`Remove "${s.title}"`} onClick={() => removeSub(s)}><Trash2 size={14} /></button>
                                </span>
                            </li>
                        ))}
                        {subs.length === 0 ? (
                            <>
                                <li className="tk-branch-item is-ghost">
                                    <span className="tk-check is-ghost" aria-hidden="true" />
                                    <input
                                        className="tk-branch-ghost" value={ghostA} onChange={(e) => setGhostA(e.target.value)} placeholder="Subtask 1" aria-label="First subtask" maxLength={200}
                                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (ghostA.trim()) addSub(ghostA, () => setGhostA(''), () => ghostBRef.current?.focus()); else ghostBRef.current?.focus(); } }}
                                    />
                                </li>
                                <li className="tk-branch-item is-ghost">
                                    <span className="tk-check is-ghost" aria-hidden="true" />
                                    <input
                                        ref={ghostBRef} className="tk-branch-ghost" value={ghostB} onChange={(e) => setGhostB(e.target.value)} placeholder="Subtask 2" aria-label="Second subtask" maxLength={200}
                                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSub(ghostB, () => setGhostB('')); } }}
                                    />
                                </li>
                            </>
                        ) : (
                            <li className="tk-branch-item is-ghost">
                                <span className="tk-check is-ghost" aria-hidden="true" />
                                <input
                                    ref={subInput} className="tk-branch-ghost" value={newSub} onChange={(e) => setNewSub(e.target.value)} placeholder="Add another subtask, press Enter" aria-label="New subtask" maxLength={200}
                                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSub(); } }}
                                />
                            </li>
                        )}
                    </ul>
                </section>

                <div className="tk-dt-foot">
                    <button type="button" className="tk-btn tk-btn-danger-ghost" onClick={() => { deleteTaskWithUndo(task.id); onClose(); }}>
                        <Trash2 size={14} /> Delete task
                    </button>
                    <button type="button" className="tk-btn tk-btn-primary" onClick={close}>Done</button>
                </div>
            </div>
            {menu && (
                <ActionMenu
                    anchor={{ rect: menu.rect }} onClose={() => setMenu(null)}
                    caption={menu.name === 'category' ? 'Category' : 'Remind me'}
                    items={menu.name === 'category'
                        ? [
                            { label: 'No category', checked: !task.category, onSelect: () => save({ category: '' }) },
                            ...(categories.length ? ['divider'] : []),
                            ...categories.map((c) => ({ label: c.name, icon: <CategoryIcon value={c.icon} category={c} size={16} />, checked: c.name === task.category, onSelect: () => save({ category: c.name }) })),
                        ]
                        : REMINDER_OPTIONS.map((o) => ({ label: o.label, checked: (task.remind_before == null ? null : Number(task.remind_before)) === o.value, onSelect: () => setReminder(o.value) }))}
                />
            )}
        </Modal>
    );
};

export default TaskDetail;
