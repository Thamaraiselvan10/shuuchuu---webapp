// WEB-ONLY. One task as a touch row: check, title, meta chips. Swipe right = done / reopen, swipe left = delete (Undo) + tomorrow,
// long-press = the same menu as the desktop "..." menu, tap = task sheet. Nothing is swipe-only: the task sheet and the menu have it all.
import React from 'react';
import { Check, CalendarPlus, Clock, Hourglass, RotateCcw, Trash2 } from '../../../../components/icons';
import SwipeRow from '../../components/SwipeRow';
import CategoryIcon from '../../../../components/CategoryIcon';
import { describeDue, formatMinutes, PRIORITY_LABEL } from '../../../../utils/taskInsights';
import TaskNoteBadge from '../../../../components/tasks/TaskNoteBadge';
import { STATUS_META } from './store';
import { haptic } from '../../lib/haptics';

export function TaskCheck({ task, onToggle }) {
    const done = task.status === 'completed';
    return (
        <button type="button" className={`mx-tk-check${done ? ' is-done' : ''}${task.status === 'progress' ? ' is-progress' : ''}`}
            aria-label={done ? `Reopen "${task.title}"` : `Mark "${task.title}" done`}
            onClick={(e) => { e.stopPropagation(); haptic('tick'); onToggle(task); }}>
            <span className="mx-tk-check-box" aria-hidden="true"><Check size={14} strokeWidth={3.2} /></span>
        </button>
    );
}

export function TaskMeta({ task, now, category, showCategory, showStatus, dense }) {
    const due = describeDue(task, now);
    const est = Number(task.estimated_minutes) || 0;
    const prio = Number(task.priority) || 0;
    const done = task.status === 'completed';
    return (
        <span className="mx-tk-meta">
            {showStatus && !done && task.status === 'progress' && <span className="mx-tk-chip is-progress">{STATUS_META.progress.label}</span>}
            {showStatus && done && <span className="mx-tk-chip is-done">Done</span>}
            {prio === 2 && !done && <span className="mx-tk-chip is-high">{PRIORITY_LABEL[2]}</span>}
            {!dense && prio === 1 && !done && <span className="mx-tk-chip is-med">{PRIORITY_LABEL[1]}</span>}
            {showCategory && task.category && (
                <span className="mx-tk-chip is-cat">
                    {category && <CategoryIcon value={category.icon} category={category} size={16} />}{task.category}
                </span>
            )}
            {est > 0 && <span className="mx-tk-chip"><Hourglass size={12} /> {formatMinutes(est)}</span>}
            <TaskNoteBadge taskId={task.id} className="mx-tk-chip tk-note-badge" />
            {due && !done && <span className={`mx-tk-chip is-due-${due.tone}`}><Clock size={12} /> {due.text}</span>}
        </span>
    );
}

export default function TaskRow({
    task, hub, now, category, showCategory = false, showStatus = false, dense = false, onOpen, onToggle, inToday = false,
    trailingFirst = [], action = null,
}) {
    const done = task.status === 'completed';
    const hasDate = Boolean(task.due_at || task.focus_date);
    const toggle = onToggle || ((t) => hub.updateTaskStatus(t.id, t.status === 'completed' ? 'pending' : 'completed'));
    const leading = [{
        id: 'done', label: done ? 'Reopen' : 'Done', color: done ? 'var(--primary-color)' : 'var(--mx-success)',
        icon: done ? <RotateCcw size={20} /> : <Check size={22} strokeWidth={3} />,
        onCommit: () => toggle(task),
    }];
    const trailing = [
        ...trailingFirst,
        { id: 'delete', label: 'Delete', color: 'var(--danger)', icon: <Trash2 size={20} />, remove: true, onCommit: () => hub.deleteTaskWithUndo(task.id) },
        ...(!done && hasDate ? [{ id: 'tomorrow', label: 'Tomorrow', color: '#e0a23a', icon: <CalendarPlus size={20} />, onCommit: () => hub.moveToTomorrow(task) }] : []),
    ];
    const prio = Number(task.priority) || 0;
    return (
        <SwipeRow leading={leading} trailing={trailing} fullSwipeCommits="both" onTap={(e) => { if (!e?.target?.closest?.('button')) onOpen(task); }} onLongPress={() => hub.openTaskMenu(task)}>
            <div className={`mx-tk-row p${prio}${done ? ' is-done' : ''}${dense ? ' is-dense' : ''}${inToday ? ' is-today' : ''}`}>
                <TaskCheck task={task} onToggle={toggle} />
                <div className="mx-tk-main">
                    <div className="mx-tk-title">{task.title}</div>
                    {!dense && task.description ? <div className="mx-tk-desc">{task.description}</div> : null}
                    <TaskMeta task={task} now={now} category={category} showCategory={showCategory} showStatus={showStatus} dense={dense} />
                </div>
                {action}
            </div>
        </SwipeRow>
    );
}
