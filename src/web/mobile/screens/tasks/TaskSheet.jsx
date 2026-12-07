// WEB-ONLY. Task detail sheet: everything the desktop board card offers (status, priority, date, estimate, today's focus, focus, delete).
import React, { useEffect, useState } from 'react';
import { CalendarClock, Pin, PinOff, Play, Trash2 } from 'lucide-react';
import { useTasks } from '../../../../context/TasksContext';
import { defaultDueFor, isInTodayFocus, toLocalInputValue, truncate } from '../../../../utils/taskInsights';
import EstimatePicker, { ESTIMATE_OPTIONS } from '../../../../components/tasks/EstimatePicker';
import CategoryIcon from '../../../../components/CategoryIcon';
import Segmented from '../../components/Segmented';
import Field, { DateTimeField } from '../../components/Field';

const STATUS = [{ value: 'pending', label: 'To do' }, { value: 'progress', label: 'In progress' }, { value: 'completed', label: 'Done' }];
const PRIORITY = [{ value: 0, label: 'Low' }, { value: 1, label: 'Medium' }, { value: 2, label: 'High' }];

export default function TaskSheet({ taskId, hub, onClose }) {
    const { tasks, updateTask, updateTaskStatus, updateTaskPriority } = useTasks();
    const task = tasks.find((t) => t.id === taskId);
    const [title, setTitle] = useState(task?.title || '');
    const [desc, setDesc] = useState(task?.description || '');
    const [custom, setCustom] = useState('20');
    useEffect(() => { if (task) { setTitle(task.title || ''); setDesc(task.description || ''); } }, [task?.id]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { if (!task) onClose?.(); }, [task, onClose]);
    if (!task) return null;

    const category = hub.categoriesByName[task.category];
    const now = new Date();
    const inFocus = isInTodayFocus(task, now);
    const done = task.status === 'completed';
    const est = Number(task.estimated_minutes) || 0;
    const known = ESTIMATE_OPTIONS.some((o) => typeof o.value === 'number' && o.value === est && o.value > 0);
    const choice = known ? est : est > 0 ? 'custom' : 0;
    const save = (patch) => updateTask(task.id, patch);

    const setDueKind = (kind) => save({ due_at: kind ? defaultDueFor(kind).toISOString() : null });
    const dueValue = task.due_at ? toLocalInputValue(new Date(task.due_at)) : '';

    return (
        <div className="mx-tk-sheet">
            <div className="mx-tk-sheet-cat">
                {category && <CategoryIcon value={category.icon} category={category} size={26} />}
                <span>{task.category || 'No category'}</span>
            </div>
            <Field label="Title" value={title} maxLength={160}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={() => { const v = title.trim(); if (v && v !== task.title) save({ title: v }); else setTitle(task.title); }} />
            <Field label="Notes" as="textarea" rows={2} value={desc} placeholder="Add details"
                onChange={(e) => setDesc(e.target.value)}
                onBlur={() => { if (desc !== (task.description || '')) save({ description: desc }); }} />

            <div className="mx-tk-field-label">Status</div>
            <Segmented aria-label="Status" value={task.status} options={STATUS} onChange={(v) => updateTaskStatus(task.id, v)} />

            <div className="mx-tk-field-label">Priority</div>
            <Segmented aria-label="Priority" value={Number(task.priority) || 0} options={PRIORITY} onChange={(v) => updateTaskPriority(task.id, v)} />

            <div className="mx-tk-field-label">Due</div>
            <div className="mx-tk-quick" role="group" aria-label="Quick dates">
                {[['today', 'Today'], ['tomorrow', 'Tomorrow'], ['next-week', 'Next week']].map(([k, l]) => (
                    <button key={k} type="button" className="mx-chip" onClick={() => setDueKind(k)}>{l}</button>
                ))}
                <button type="button" className="mx-chip" disabled={!task.due_at} onClick={() => setDueKind(null)}>No date</button>
            </div>
            <DateTimeField type="datetime-local" aria-label="Due date and time" value={dueValue}
                onChange={(e) => save({ due_at: e.target.value ? new Date(e.target.value).toISOString() : null })} />

            <div className="mx-tk-estimate">
                <EstimatePicker
                    choice={choice}
                    customMinutes={choice === 'custom' ? String(est) : custom}
                    onChoose={(v) => { if (v === 'custom') { save({ estimated_minutes: Math.max(1, Number(custom) || 20) }); } else save({ estimated_minutes: v }); }}
                    onCustomChange={(v) => { setCustom(v); const n = Math.round(Number(v) || 0); if (n > 0) save({ estimated_minutes: n }); }}
                />
            </div>

            <div className="mx-tk-actions">
                {!done && (
                    <button type="button" className="mx-btn mx-btn-primary mx-btn-block" onClick={() => { onClose?.(); hub.startFocus(task); }}>
                        <Play size={18} fill="currentColor" /> Start focus
                    </button>
                )}
                {!done && (inFocus
                    ? <button type="button" className="mx-btn mx-btn-soft mx-btn-block" onClick={() => hub.removeFromFocus(task)}><PinOff size={18} /> Remove from today</button>
                    : <button type="button" className="mx-btn mx-btn-soft mx-btn-block" onClick={() => hub.addToFocus(task)}><Pin size={18} /> Add to Today's Focus</button>)}
                {!done && task.due_at && (
                    <button type="button" className="mx-btn mx-btn-ghost mx-btn-block" onClick={() => { onClose?.(); setTimeout(() => hub.openReschedule(task), 320); }}>
                        <CalendarClock size={18} /> Reschedule…
                    </button>
                )}
                <button type="button" className="mx-btn mx-btn-danger mx-btn-block" onClick={() => { onClose?.(); hub.deleteTaskWithUndo(task.id); }}>
                    <Trash2 size={18} /> Delete task
                </button>
            </div>
        </div>
    );
}

export const taskSheetTitle = (task) => truncate(task?.title || 'Task', 40);
