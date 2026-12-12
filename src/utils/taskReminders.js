/*
 * TASK-15: desktop reminders for a task's deadline. Pure rules, no React, no DB.
 * A task has `remind_before` (minutes before due_at; 0 = at the deadline; null = none).
 */
export const REMINDER_OPTIONS = [
    { value: null, label: 'No reminder' },
    { value: 0, label: 'At the deadline' },
    { value: 10, label: '10 minutes before' },
    { value: 60, label: '1 hour before' },
    { value: 1440, label: '1 day before' },
];

export const reminderLabel = (v) => (REMINDER_OPTIONS.find(o => o.value === (v == null ? null : Number(v))) || REMINDER_OPTIONS[0]).label;

/** When the reminder should fire, or null. */
export const reminderAt = (task) => {
    if (!task || task.status === 'completed' || task.due_at == null || task.remind_before == null) return null;
    const due = new Date(task.due_at);
    if (Number.isNaN(due.getTime())) return null;
    return new Date(due.getTime() - Number(task.remind_before) * 60000);
};

export const reminderKey = (task) => `${task.id}|${task.due_at}|${task.remind_before}`;

/**
 * Tasks whose reminder is due now and not shown yet. A reminder missed while the app was closed still
 * shows once, unless the deadline passed more than an hour ago (then it is only noise).
 */
export const dueReminders = (tasks, fired, now = new Date()) => tasks.filter((t) => {
    const at = reminderAt(t);
    if (!at || at > now) return false;
    if (now - new Date(t.due_at) > 60 * 60000) return false;
    return !fired.includes(reminderKey(t));
});

export const reminderBody = (task, now = new Date()) => {
    const due = new Date(task.due_at);
    const mins = Math.round((due - now) / 60000);
    if (mins > 90) return `Due in about ${Math.round(mins / 60)} hours.`;
    if (mins > 1) return `Due in ${mins} minutes.`;
    if (mins >= -1) return 'Due now.';
    return 'It is past its deadline.';
};
