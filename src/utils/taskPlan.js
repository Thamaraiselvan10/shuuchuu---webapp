import { addDays, format, isSameDay } from 'date-fns';
import { dayKey } from './taskInsights';

/*
 * TASK-13: sorting open tasks into the three places of the Tasks page. Pure: no React, no database.
 *   Today's tasks: picked for today (focus_date is today). Handled by Today's Focus, not here.
 *   Inbox (add now, plan later): open tasks with no day at all.
 *   Planned later: open tasks with a day after today, grouped by day.
 *   Needs a new date: a day in the past. Shown first in Planned later, kindly.
 *   Due today but not picked: a day of today, not in Today yet. Shown under Today's tasks.
 * A task's day is, first match: planned_start, due_at, or a focus_date after today (moved to tomorrow).
 */

export const taskDay = (task, today = dayKey()) => {
    if (task?.planned_start) return dayKey(new Date(task.planned_start));
    if (task?.due_at) return dayKey(new Date(task.due_at));
    if (task?.focus_date && task.focus_date > today) return task.focus_date;
    return null;
};

const timeOf = (t) => {
    const v = t.planned_start || t.due_at;
    return v ? new Date(v).getTime() : 0;
};
const byTimeThenPriority = (a, b) => (timeOf(a) - timeOf(b)) || ((Number(b.priority) || 0) - (Number(a.priority) || 0));

const dayLabel = (key, now) => {
    const d = new Date(`${key}T12:00:00`);
    if (isSameDay(d, addDays(now, 1))) return `Tomorrow, ${format(d, 'EEE d MMM')}`;
    const days = Math.round((d - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
    return days < 7 ? format(d, 'EEEE, d MMM') : format(d, 'EEE, d MMM');
};

/** categoryFilter: '' = all, otherwise a category name; '__none' = tasks with no category. */
export const splitTasks = (tasks, now = new Date(), categoryFilter = '') => {
    const today = dayKey(now);
    const match = (t) => !categoryFilter || (categoryFilter === '__none' ? !t.category : t.category === categoryFilter);
    const inbox = [];
    const overdue = [];
    const dueToday = [];
    const byDay = new Map();

    for (const t of tasks) {
        if (t.status === 'completed' || t.focus_date === today || !match(t)) continue;
        const day = taskDay(t, today);
        if (!day) inbox.push(t);
        else if (day < today) overdue.push(t);
        else if (day === today) dueToday.push(t);
        else (byDay.get(day) || byDay.set(day, []).get(day)).push(t);
    }

    inbox.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || ''))); // newest first
    overdue.sort(byTimeThenPriority);
    dueToday.sort(byTimeThenPriority);
    const days = [...byDay.keys()].sort().map((key) => ({
        key, label: dayLabel(key, now), tasks: byDay.get(key).sort(byTimeThenPriority),
    }));
    const plannedCount = overdue.length + days.reduce((n, d) => n + d.tasks.length, 0);
    return { inbox, overdue, dueToday, days, plannedCount };
};

/* TASK-16: the order inside each section. Due date first by default (no date last). */
export const SORT_OPTIONS = [
    { id: 'due', label: 'Due date' },
    { id: 'priority', label: 'Priority' },
    { id: 'newest', label: 'Newest first' },
    { id: 'oldest', label: 'Oldest first' },
];
const prio = (t) => Number(t.priority) || 0;
const dueKey = (t) => { const v = t.planned_start || t.due_at; return v ? new Date(v).getTime() : Infinity; };
export const sortTasks = (tasks, by = 'due') => {
    const list = [...tasks];
    const newest = (a, b) => String(b.created_at || '').localeCompare(String(a.created_at || ''));
    const due = (a, b) => (dueKey(a) === dueKey(b) ? 0 : dueKey(a) < dueKey(b) ? -1 : 1);
    if (by === 'priority') return list.sort((a, b) => (prio(b) - prio(a)) || due(a, b) || newest(a, b));
    if (by === 'newest') return list.sort(newest);
    if (by === 'oldest') return list.sort((a, b) => -newest(a, b));
    return list.sort((a, b) => due(a, b) || (prio(b) - prio(a)) || newest(a, b));
};
