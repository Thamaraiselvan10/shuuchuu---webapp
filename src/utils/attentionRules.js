import { dayKey } from './taskInsights';

/*
 * TASK-6: the soft cue on the "N tasks need a new date" button (Tasks > Your progress).
 * Pure rules, no React, no DB. "Not now" quiets the motion until tomorrow; the static amber edge stays.
 */

/** snooze: { [key]: 'yyyy-MM-dd' } = quiet until that day (exclusive). */
export const isSnoozed = (snooze, key, now = new Date()) => {
    const until = snooze?.[key];
    return Boolean(until) && until > dayKey(now);
};

export const tomorrowKey = (now = new Date()) => {
    const d = new Date(now);
    d.setDate(d.getDate() + 1);
    return dayKey(d);
};

/** Drop snoozes that already ended. */
export const pruneSnooze = (snooze, now = new Date()) => {
    const today = dayKey(now);
    const out = {};
    Object.entries(snooze || {}).forEach(([k, until]) => { if (until > today) out[k] = until; });
    return out;
};
