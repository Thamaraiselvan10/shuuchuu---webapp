/**
 * Task insights: pure functions behind the Tasks page redesign.
 * TASK-1 (Today's Focus), TASK-2 (nudges), TASK-3 (done list), progress stats.
 * See docs/phase-one/briefs/tasks.md for the psychology behind each rule.
 *
 * No React and no database here, so every rule can be unit-tested.
 */
import { format, startOfWeek, addDays, subDays, isSameDay } from 'date-fns';

/** Nudges treat 10 PM as the end of the planning day. */
import { hmToMin, workEndMinutes } from './workHours';

export const PLANNING_DAY_END_HOUR = 22;

/**
 * TASK-23/24: the end of the planning day: the working hours end from Settings > Calendar
 * ("HH:MM"). An end at or before the start runs past midnight (tomorrow at that time); "00:00" is
 * midnight. Without one it falls back to 22:00.
 */
export const planningDayEnd = (now = new Date(), dayEnd, dayStart = '09:00') => {
    const end = new Date(now);
    end.setHours(0, 0, 0, 0);
    if (hmToMin(dayEnd) == null) { end.setHours(PLANNING_DAY_END_HOUR, 0, 0, 0); return end; }
    end.setMinutes(workEndMinutes(dayEnd, dayStart));
    return end;
};
/** Above this many open focus tasks, the "full day" nudge may appear. */
export const FOCUS_SOFT_LIMIT = 5;
/** At most this many nudges are shown at once. */
export const MAX_VISIBLE_NUDGES = 2;

export const PRIORITY = { LOW: 0, MEDIUM: 1, HIGH: 2 };
export const PRIORITY_LABEL = ['Low', 'Medium', 'High'];

/** Local calendar day as YYYY-MM-DD. */
export const dayKey = (date = new Date()) => format(date, 'yyyy-MM-dd');

export const isCompleted = (task) => task?.status === 'completed';

/** A task is in today's focus only when it was picked for today (fresh start each day). */
export const isInTodayFocus = (task, now = new Date()) => task?.focus_date === dayKey(now);

/**
 * Unfinished tasks from an earlier day's focus list. Also catches tasks flagged
 * with the old is_today_focus column before focus_date existed.
 */
export const getCarryOverCandidates = (tasks, now = new Date()) => {
    const today = dayKey(now);
    return tasks.filter((t) => !isCompleted(t) && (
        (t.focus_date && t.focus_date < today) ||
        (!t.focus_date && Number(t.is_today_focus) === 1)
    ));
};

export const isOverdue = (task, now = new Date()) =>
    !isCompleted(task) && Boolean(task?.due_at) && new Date(task.due_at) < now;

/** 45 -> "45m", 60 -> "1h", 90 -> "1h 30m". */
export const formatMinutes = (minutes) => {
    const m = Math.max(0, Math.round(Number(minutes) || 0));
    if (m < 60) return `${m}m`;
    const h = Math.floor(m / 60);
    const r = m % 60;
    return r ? `${h}h ${r}m` : `${h}h`;
};

export const formatClock = (date) => format(date, 'h:mm a');

export const truncate = (text, max = 42) => {
    const s = String(text ?? '');
    return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
};

const q = (title) => `“${truncate(title)}”`;

/** Priority high first, then earliest due, then oldest. */
export const sortFocusTasks = (tasks) => [...tasks].sort((a, b) => {
    const p = (Number(b.priority) || 0) - (Number(a.priority) || 0);
    if (p !== 0) return p;
    const ad = a.due_at ? new Date(a.due_at).getTime() : Infinity;
    const bd = b.due_at ? new Date(b.due_at).getTime() : Infinity;
    if (ad !== bd) return ad - bd;
    return String(a.created_at || '').localeCompare(String(b.created_at || ''));
});

/** Completions logged today, newest first. */
export const completionsOnDay = (completions, now = new Date()) => {
    const today = dayKey(now);
    return completions
        .filter((c) => dayKey(new Date(c.completed_at)) === today)
        .sort((a, b) => new Date(b.completed_at) - new Date(a.completed_at));
};

/**
 * Today's Focus progress. "Done" comes from the completion log, so it stays
 * correct even after completed tasks are auto-deleted.
 */
export const getFocusProgress = ({ tasks, completions, now = new Date() }) => {
    const today = dayKey(now);
    const open = sortFocusTasks(tasks.filter((t) => isInTodayFocus(t, now) && !isCompleted(t)));

    const doneIds = new Set(
        completions
            .filter((c) => Number(c.was_focus) === 1 && dayKey(new Date(c.completed_at)) === today)
            .map((c) => c.task_id)
    );
    tasks.filter((t) => isInTodayFocus(t, now) && isCompleted(t)).forEach((t) => doneIds.add(t.id));
    open.forEach((t) => doneIds.delete(t.id));

    const done = doneIds.size;
    return { open, done, total: done + open.length };
};

/**
 * Smart nudges for today's open focus tasks, based on priority, due time and
 * estimated time. Returns the most important first, one per task at most.
 *
 * Each nudge: { id, kind, tone, text, taskId?, action? }
 *   tone:   'urgent' | 'amber' | 'info' | 'calm'
 *   action: 'focus' (start a focus session on taskId) | 'reschedule' | undefined
 */
export const buildNudges = ({ focusTasks, now = new Date(), dismissedIds = [], dayEnd, dayStart }) => {
    const nudges = [];
    const endOfDay = planningDayEnd(now, dayEnd, dayStart);
    const minutesLeft = Math.max(0, (endOfDay - now) / 60000);

    for (const t of focusTasks) {
        const p = Number(t.priority) || 0;
        const est = Number(t.estimated_minutes) || 0;
        const due = t.due_at ? new Date(t.due_at) : null;
        if (!due) continue;

        if (due < now) {
            const when = isSameDay(due, now) ? `at ${formatClock(due)}` : `on ${format(due, 'MMM d')}`;
            nudges.push({
                id: `was-due:${t.id}`, kind: 'was-due', taskId: t.id, tone: 'amber', action: 'reschedule',
                weight: 70 + p * 10,
                text: `${q(t.title)} was due ${when}. Give it a new date?`,
            });
            continue;
        }

        if (!isSameDay(due, now)) continue;

        if (est > 0) {
            const startBy = new Date(due.getTime() - est * 60000);
            if (now >= startBy) {
                nudges.push({
                    id: `start-now:${t.id}`, kind: 'start-now', taskId: t.id, tone: 'urgent', action: 'focus',
                    weight: 100 + p * 10,
                    text: `Start ${q(t.title)} now. It needs about ${formatMinutes(est)} and is due at ${formatClock(due)}.`,
                });
            } else if (startBy - now <= 90 * 60000) {
                nudges.push({
                    id: `start-by:${t.id}`, kind: 'start-by', taskId: t.id, tone: 'info', action: 'focus',
                    weight: 80 + p * 10,
                    text: `${q(t.title)} is due at ${formatClock(due)} and needs about ${formatMinutes(est)}. Start by ${formatClock(startBy)}.`,
                });
            }
        } else if (due - now <= 120 * 60000) {
            nudges.push({
                id: `due-soon:${t.id}`, kind: 'due-soon', taskId: t.id, tone: 'info', action: 'focus',
                weight: 60 + p * 10,
                text: `${q(t.title)} is due at ${formatClock(due)}, about ${formatMinutes((due - now) / 60000)} from now.`,
            });
        }
    }

    // Planning fallacy: compare the estimated total with the time left today.
    const estimated = focusTasks.filter((t) => Number(t.estimated_minutes) > 0);
    const totalEstimate = estimated.reduce((sum, t) => sum + Number(t.estimated_minutes), 0);
    if (totalEstimate > 0 && minutesLeft > 0 && totalEstimate > minutesLeft) {
        nudges.push({
            id: 'over-budget', kind: 'over-budget', tone: 'amber',
            weight: 90,
            text: `Your list needs about ${formatMinutes(totalEstimate)}, but only ${formatMinutes(Math.floor(minutesLeft / 5) * 5)} are left today. Move one to tomorrow?`,
        });
    }

    // Energy first: mornings are best for the hardest task.
    if (now.getHours() < 12 && !focusTasks.some((t) => t.status === 'progress')) {
        const high = sortFocusTasks(focusTasks).find((t) => Number(t.priority) === PRIORITY.HIGH && t.status === 'pending');
        if (high) {
            nudges.push({
                id: `energy-first:${high.id}`, kind: 'energy-first', taskId: high.id, tone: 'calm', action: 'focus',
                weight: 50,
                text: `Start with ${q(high.title)} while your energy is fresh.`,
            });
        }
    }

    // Choice overload, when there are too few estimates to judge the time budget.
    if (focusTasks.length > FOCUS_SOFT_LIMIT && estimated.length < focusTasks.length / 2) {
        nudges.push({
            id: 'full-day', kind: 'full-day', tone: 'calm',
            weight: 40,
            text: `That's a full day (${focusTasks.length} tasks). People finish more when they pick fewer. Keeping it to ${FOCUS_SOFT_LIMIT} can help.`,
        });
    }

    const dismissed = new Set(dismissedIds);
    const bestPerTask = new Map();
    for (const n of nudges) {
        if (dismissed.has(n.id)) continue;
        const key = n.taskId || n.id;
        const prev = bestPerTask.get(key);
        if (!prev || n.weight > prev.weight) bestPerTask.set(key, n);
    }
    return [...bestPerTask.values()].sort((a, b) => b.weight - a.weight);
};

/** Nudge for the picker: how full today's list would become. */
export const pickerLoadMessage = ({ openFocusCount, selectedTasks, now = new Date(), dayEnd, dayStart }) => {
    const nextCount = openFocusCount + selectedTasks.length;
    const endOfDay = planningDayEnd(now, dayEnd, dayStart);
    const minutesLeft = Math.max(0, (endOfDay - now) / 60000);
    const selectedMinutes = selectedTasks.reduce((s, t) => s + (Number(t.estimated_minutes) || 0), 0);

    if (nextCount > FOCUS_SOFT_LIMIT) {
        return `That's ${nextCount} tasks for today. People finish more when they pick fewer, so ${FOCUS_SOFT_LIMIT} is a good limit.`;
    }
    if (selectedMinutes > 0 && minutesLeft > 0 && selectedMinutes > minutesLeft) {
        return `These need about ${formatMinutes(selectedMinutes)}, and about ${formatMinutes(Math.floor(minutesLeft / 5) * 5)} are left today.`;
    }
    return null;
};

/**
 * Progress panel stats. Compares with yourself only: this week so far versus
 * the same span of last week.
 */
export const computeProgress = ({ completions, tasks, now = new Date() }) => {
    const today = dayKey(now);
    const weekStart = startOfWeek(now, { weekStartsOn: 1 });
    const lastWeekStart = subDays(weekStart, 7);
    const lastWeekSameMoment = subDays(now, 7);

    let doneToday = 0;
    let thisWeek = 0;
    let lastWeekSoFar = 0;
    const activeSet = new Set();

    for (const c of completions) {
        const d = new Date(c.completed_at);
        if (dayKey(d) === today) doneToday += 1;
        if (d >= weekStart && d <= now) {
            thisWeek += 1;
            activeSet.add(dayKey(d));
        }
        if (d >= lastWeekStart && d <= lastWeekSameMoment) lastWeekSoFar += 1;
    }

    const activeDays = Array.from({ length: 7 }, (_, i) => {
        const date = addDays(weekStart, i);
        const key = dayKey(date);
        return {
            key,
            label: format(date, 'EEEEE'),
            name: format(date, 'EEEE'),
            active: activeSet.has(key),
            isToday: key === today,
            isFuture: key > today,
        };
    });

    return {
        doneToday,
        thisWeek,
        lastWeekSoFar,
        delta: thisWeek - lastWeekSoFar,
        activeDays,
        activeCount: activeSet.size,
        needNewDate: tasks.filter((t) => isOverdue(t, now)),
    };
};

/** Per-category numbers for the category cards. */
export const categoryStats = ({ tasks, completions, categoryName, now = new Date() }) => {
    const open = tasks.filter((t) => t.category === categoryName && !isCompleted(t));
    const weekStart = startOfWeek(now, { weekStartsOn: 1 });
    const doneThisWeek = completions.filter(
        (c) => c.category === categoryName && new Date(c.completed_at) >= weekStart
    ).length;
    const denominator = doneThisWeek + open.length;
    return {
        open: open.length,
        inProgress: open.filter((t) => t.status === 'progress').length,
        needDate: open.filter((t) => isOverdue(t, now)).length,
        doneThisWeek,
        ratio: denominator ? doneThisWeek / denominator : 0,
    };
};

/**
 * New due date for a one-tap reschedule. Keeps the task's original time of day
 * where that makes sense.
 *   'today'     -> later today (original time if still ahead, else ~1-2h from now)
 *   'tomorrow'  -> tomorrow at the original time (9:00 AM if none)
 *   'next-week' -> 7 days from today at the original time
 */
export const rescheduleDueDate = (kind, task, now = new Date()) => {
    const original = task?.due_at ? new Date(task.due_at) : null;
    const withTimeOf = (day, fallbackHour) => {
        const d = new Date(day);
        if (original) d.setHours(original.getHours(), original.getMinutes(), 0, 0);
        else d.setHours(fallbackHour, 0, 0, 0);
        return d;
    };

    if (kind === 'today') {
        const sameTime = original ? withTimeOf(now, 18) : null;
        if (sameTime && sameTime > now) return sameTime.toISOString();
        const later = new Date(now);
        later.setMinutes(0, 0, 0);
        later.setHours(later.getHours() + 2);
        if (!isSameDay(later, now)) {
            const endOfToday = new Date(now);
            endOfToday.setHours(23, 59, 0, 0);
            return endOfToday.toISOString();
        }
        return later.toISOString();
    }
    if (kind === 'tomorrow') return withTimeOf(addDays(now, 1), 9).toISOString();
    if (kind === 'next-week') return withTimeOf(addDays(now, 7), 9).toISOString();
    throw new Error(`Unknown reschedule kind: ${kind}`);
};

/**
 * Short due label for a task row. Overdue reads "Was due" in a calm tone,
 * never an alarm (see brief: avoid the ostrich effect).
 *   tone: 'past' | 'soon' (within 2h) | 'normal'
 */
export const describeDue = (task, now = new Date()) => {
    if (!task?.due_at) return null;
    const d = new Date(task.due_at);
    if (d < now) {
        return { text: `Was due ${isSameDay(d, now) ? formatClock(d) : format(d, 'MMM d')}`, tone: 'past' };
    }
    if (isSameDay(d, now)) {
        return { text: `Due ${formatClock(d)}`, tone: d - now <= 2 * 3600000 ? 'soon' : 'normal' };
    }
    if (isSameDay(d, addDays(now, 1))) return { text: `Due tomorrow ${formatClock(d)}`, tone: 'normal' };
    return { text: `Due ${format(d, 'EEE, MMM d')}`, tone: 'normal' };
};

/* ---------- Category board: sorting and filtering ---------- */

export const SORT_OPTIONS = [
    { key: 'smart', label: 'Smart order', hint: 'Priority, then due date' },
    { key: 'due', label: 'Due date', hint: 'Soonest first' },
    { key: 'priority', label: 'Priority', hint: 'Highest first' },
    { key: 'duration', label: 'Duration', hint: 'Quickest first' },
];

const byDueAsc = (a, b) => {
    const ad = a.due_at ? new Date(a.due_at).getTime() : null;
    const bd = b.due_at ? new Date(b.due_at).getTime() : null;
    if (ad === bd) return 0;
    if (ad === null) return 1; // no date always last
    if (bd === null) return -1;
    return ad - bd;
};
const byDurationAsc = (a, b) => {
    const ae = Number(a.estimated_minutes) || 0;
    const be = Number(b.estimated_minutes) || 0;
    if (ae === be) return 0;
    if (!ae) return 1; // no estimate always last
    if (!be) return -1;
    return ae - be;
};
const byPriorityDesc = (a, b) => (Number(b.priority) || 0) - (Number(a.priority) || 0);

/**
 * Sort for the category board.
 *   key: 'smart' | 'due' | 'priority' | 'duration'
 *   reversed: flips the primary order. Tasks with no date / no estimate stay last either way.
 * Ties fall back to smart order so the list stays stable.
 */
export const sortTasks = (tasks, key = 'smart', reversed = false) => {
    const smart = sortFocusTasks(tasks);
    if (key === 'smart') return reversed ? smart.reverse() : smart;
    const rank = new Map(smart.map((t, i) => [t.id, i]));
    const tie = (a, b) => rank.get(a.id) - rank.get(b.id);
    const flip = (cmp, isMissing) => (a, b) => {
        const am = isMissing(a);
        const bm = isMissing(b);
        if (am !== bm) return am ? 1 : -1;
        const r = cmp(a, b);
        return (reversed ? -r : r) || tie(a, b);
    };
    const primary = {
        due: flip(byDueAsc, (t) => !t.due_at),
        priority: flip(byPriorityDesc, () => false),
        duration: flip(byDurationAsc, (t) => !(Number(t.estimated_minutes) > 0)),
    }[key];
    if (!primary) throw new Error(`Unknown sort key: ${key}`);
    return [...tasks].sort(primary);
};

/**
 * Filters for the category board.
 *   status:   'open' (to do + in progress) | 'all' | 'pending' | 'progress' | 'completed'
 *   priority: 'any' | 0 | 1 | 2
 *   due:      'any' | 'overdue' | 'today' | 'week' | 'none'
 *   query:    free text in title or description
 */
export const filterTasks = (tasks, { status = 'all', priority = 'any', due = 'any', query = '' } = {}, now = new Date()) => {
    const q = query.trim().toLowerCase();
    const weekEnd = addDays(now, 7);
    return tasks.filter((t) => {
        if (status === 'open' && isCompleted(t)) return false;
        if (!['open', 'all'].includes(status) && t.status !== status) return false;
        if (priority !== 'any' && (Number(t.priority) || 0) !== Number(priority)) return false;
        if (due !== 'any') {
            const d = t.due_at ? new Date(t.due_at) : null;
            if (due === 'none' && d) return false;
            if (due === 'overdue' && !isOverdue(t, now)) return false;
            if (due === 'today' && !(d && isSameDay(d, now))) return false;
            if (due === 'week' && !(d && d >= now && d <= weekEnd)) return false;
        }
        if (q && !`${t.title} ${t.description || ''}`.toLowerCase().includes(q)) return false;
        return true;
    });
};

/** Sum of estimates, for column and list footers. */
export const totalEstimate = (tasks) => tasks.reduce((s, t) => s + (Number(t.estimated_minutes) || 0), 0);

/** Names of the categories older versions created automatically. */
export const LEGACY_DEFAULT_CATEGORIES = ['General', 'Work', 'Personal', 'Study', 'Goal', 'Events'];

/**
 * Starting due date for the quick picks in the New Task form. Always editable.
 *   'today'     -> 6:00 PM, or ~2h from now if it is already late (capped 11:59 PM)
 *   'tomorrow'  -> tomorrow 5:00 PM
 *   'next-week' -> 7 days from today, 5:00 PM
 * Returns a Date.
 */
export const defaultDueFor = (kind, now = new Date()) => {
    if (kind === 'today') {
        const evening = new Date(now);
        evening.setHours(18, 0, 0, 0);
        if (evening - now >= 60 * 60000) return evening;
        const later = new Date(now);
        later.setMinutes(0, 0, 0);
        later.setHours(later.getHours() + 2);
        if (!isSameDay(later, now)) {
            const end = new Date(now);
            end.setHours(23, 59, 0, 0);
            return end;
        }
        return later;
    }
    const days = kind === 'tomorrow' ? 1 : kind === 'next-week' ? 7 : null;
    if (days === null) throw new Error(`Unknown due kind: ${kind}`);
    const d = addDays(now, days);
    d.setHours(17, 0, 0, 0);
    return d;
};

/** Date -> value for <input type="datetime-local"> in local time. */
export const toLocalInputValue = (date) => format(date, "yyyy-MM-dd'T'HH:mm");

/** Stable hue per category name, so each card keeps its own color. */
export const categoryHue = (name) => {
    let h = 0;
    for (const ch of String(name)) h = (h * 31 + ch.codePointAt(0)) % 360;
    return h;
};
