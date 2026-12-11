/*
 * Goals & Projects: pure rules (no React, no DB).
 * Brief: docs/phase-one/briefs/goals.md
 */
import { differenceInCalendarDays, addDays, format, formatDistanceToNowStrict, parseISO, isValid } from 'date-fns';

/** Above this many active goals, a gentle nudge suggests parking one in Someday. */
export const ACTIVE_SOFT_LIMIT = 3;

/** A goal with no activity for this many days is "quiet". */
export const QUIET_DAYS = 10;

export const GOAL_COLORS = ['blue', 'teal', 'green', 'amber', 'coral', 'rose', 'violet', 'slate'];

export const GOAL_EMOJIS = ['🎯', '🚀', '📚', '💪', '🎨', '💻', '🎸', '✍️', '🌱', '🏃', '💰', '🧠', '🏠', '✈️', '🎓', '🛠️'];

export const HORIZONS = [
    { id: '1m', label: '1 month', days: 30 },
    { id: '3m', label: '3 months', days: 91 },
    { id: '6m', label: '6 months', days: 182 },
    { id: '1y', label: '1 year', days: 365 },
];

const toDate = (value) => {
    if (!value) return null;
    const d = value instanceof Date ? value : parseISO(value);
    return isValid(d) ? d : null;
};

/** active | someday | achieved. Older rows ('completed', null) are mapped. */
export const goalStatus = (goal) => {
    const s = goal?.status;
    if (s === 'someday') return 'someday';
    if (s === 'achieved' || s === 'completed') return 'achieved';
    return 'active';
};

export const colorOf = (goal) => (GOAL_COLORS.includes(goal?.color) ? goal.color : 'blue');

/** Days since anything happened on the goal. */
export const daysSinceActivity = (goal, now = new Date()) => {
    const last = toDate(goal?.last_activity_at) || toDate(goal?.updated_at) || toDate(goal?.created_at);
    return last ? Math.max(0, differenceInCalendarDays(now, last)) : 0;
};

/** Quiet = active goal with no activity for QUIET_DAYS or more. */
export const isQuiet = (goal, now = new Date()) =>
    goalStatus(goal) === 'active' && daysSinceActivity(goal, now) >= QUIET_DAYS;

/**
 * Time left until the target date, in calm words.
 * tone: 'neutral' | 'soon' | 'late' (late is shown in amber, never red).
 */
export const horizonOf = (goal, now = new Date()) => {
    const deadline = toDate(goal?.deadline);
    if (goalStatus(goal) === 'achieved') {
        const at = toDate(goal?.achieved_at);
        return { text: at ? `Achieved ${format(at, 'MMM d, yyyy')}` : 'Achieved', tone: 'done' };
    }
    if (!deadline) return { text: 'No target date', tone: 'neutral' };
    const days = differenceInCalendarDays(deadline, now);
    if (days < 0) return { text: 'Needs a new date', tone: 'late' };
    if (days === 0) return { text: 'Target is today', tone: 'soon' };
    if (days < 14) return { text: `${days} day${days === 1 ? '' : 's'} left`, tone: 'soon' };
    if (days < 60) return { text: `${Math.round(days / 7)} weeks left`, tone: 'neutral' };
    const months = Math.round(days / 30.4);
    return { text: `${months} months left`, tone: 'neutral' };
};

/**
 * Goal-gradient / small-area copy: before halfway count what's done,
 * after halfway count what's left.
 */
export const gradientCopy = (done, total, unit = 'milestone') => {
    if (!total) return `No ${unit}s yet`;
    if (done >= total) return `All ${total} ${unit}${total === 1 ? '' : 's'} done`;
    const left = total - done;
    if (done / total >= 0.5) return `${left} ${unit}${left === 1 ? '' : 's'} to go`;
    if (done === 0) return `${total} ${unit}${total === 1 ? '' : 's'} planned`;
    return `${done} of ${total} ${unit}s done`;
};

/** Index of the milestone the user is on: first one not completed (-1 if none). */
export const currentMilestoneIndex = (phases) => {
    if (!phases || phases.length === 0) return -1;
    const i = phases.findIndex(p => p.status !== 'completed');
    return i === -1 ? phases.length - 1 : i;
};

/**
 * Overall progress 0..1. A finished milestone counts 1; an open one counts
 * its share of finished steps, so ticking steps moves the bar.
 */
export const goalProgress = (phases, steps) => {
    if (!phases || phases.length === 0) {
        if (!steps || steps.length === 0) return 0;
        return steps.filter(s => s.done).length / steps.length;
    }
    const total = phases.reduce((sum, p) => {
        if (p.status === 'completed') return sum + 1;
        const own = (steps || []).filter(s => s.phase_id === p.id);
        if (own.length === 0) return sum;
        return sum + own.filter(s => s.done).length / own.length;
    }, 0);
    return total / phases.length;
};

/**
 * Pace forecast from progress so far: when will it finish at this rate?
 * Returns null until there is enough signal (some progress, at least a day in).
 * verdict: 'ahead' | 'on-track' | 'behind' | 'no-target'
 */
export const paceForecast = (goal, progress, now = new Date()) => {
    const start = toDate(goal?.start_date) || toDate(goal?.created_at);
    if (!start || progress <= 0 || progress >= 1) return null;
    const elapsed = differenceInCalendarDays(now, start);
    if (elapsed < 1) return null;
    const totalDays = elapsed / progress;
    const eta = addDays(start, Math.round(totalDays));
    const deadline = toDate(goal?.deadline);
    if (!deadline) return { eta, verdict: 'no-target' };
    const slack = differenceInCalendarDays(deadline, eta);
    const verdict = slack >= 7 ? 'ahead' : slack >= -7 ? 'on-track' : 'behind';
    return { eta, verdict };
};

/** "2 days ago", "just now". */
export const timeAgo = (iso) => {
    const d = toDate(iso);
    if (!d) return '';
    if (Date.now() - d.getTime() < 60 * 1000) return 'just now';
    return `${formatDistanceToNowStrict(d)} ago`;
};

/** First open step of each goal, keyed by goal id (input already ordered). */
export const nextStepByGoal = (openSteps) => {
    const map = {};
    for (const s of openSteps || []) {
        if (!map[s.goal_id]) map[s.goal_id] = s;
    }
    return map;
};

/** One line for a logbook entry. */
export const describeActivity = (entry) => {
    const t = entry?.payload?.title ? `"${entry.payload.title}"` : '';
    switch (entry?.type) {
        case 'goal_created': return 'Started this goal';
        case 'milestone_added': return `Added milestone ${t}`;
        case 'milestone_done': return `Reached milestone ${t}`;
        case 'step_done': return `Finished ${t}`;
        case 'step_sent': return `Sent ${t} to Tasks`;
        case 'note': return 'Left a note';
        case 'goal_achieved': return 'Achieved the goal 🏆';
        case 'goal_reopened': return 'Reopened the goal';
        case 'goal_someday': return 'Moved to Someday';
        case 'goal_active': return 'Made it active again';
        case 'date_changed': return entry?.payload?.deadline
            ? `Set the target to ${format(parseISO(entry.payload.deadline), 'MMM d, yyyy')}`
            : 'Removed the target date';
        default: return 'Updated the goal';
    }
};
