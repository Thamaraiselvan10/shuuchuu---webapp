import { addDays, format, startOfWeek } from 'date-fns';

/*
 * What friends see (SOC-6). Pure: no React, no Electron, no database. Built on this PC from the fields the person ticked
 * in Settings > Grove > What friends can see. Privacy is by omission: a key that is off is never in the result, so it is
 * never uploaded. The main process checks the same keys again against social/rules.cjs (SNAPSHOT_FIELDS).
 * Never read here: diary, notes, tasks, calendar, wellness, mood, coins, garden, goal or habit titles.
 * Brief: docs/phase-one/briefs/friends.md Section 7.5
 */

export const SNAPSHOT_KEYS = ['showUpWeek', 'shelf', 'since', 'focusWeekMinutes', 'level', 'identity', 'habitsWeek'];

const dayKey = (d) => format(d, 'yyyy-MM-dd');

/**
 * input: {
 *   visibility: settings.grove.visibility,
 *   byDay: Map<yyyy-MM-dd, { focus, tasks, habits, steps }>   (profileService.load; diary is ignored here)
 *   level: number (levelFor(xp).level, worked out by the caller), badgeIds: string[] (newest first), identity: string[], groveSince: ISO | null, firstDay: yyyy-MM-dd | null,
 *   now?: Date
 * } -> only the opted-in keys.
 */
export const buildSnapshot = (input = {}) => {
    const v = input.visibility || {};
    const now = input.now || new Date();
    const byDay = input.byDay instanceof Map ? input.byDay : new Map();
    const monday = startOfWeek(now, { weekStartsOn: 1 });
    const week = Array.from({ length: 7 }, (_, i) => dayKey(addDays(monday, i)));
    const out = {};
    if (v.showUpWeek === true) {
        out.showUpWeek = week.map((k) => {
            const d = byDay.get(k);
            return Boolean(d && ((d.focus || 0) + (d.tasks || 0) + (d.habits || 0) + (d.steps || 0)) > 0);
        });
    }
    if (v.shelf === true) out.shelf = (input.badgeIds || []).filter((x) => typeof x === 'string' && x).slice(0, 5);
    if (v.since === true) {
        const t = Date.parse(input.groveSince || '');
        const month = Number.isFinite(t) ? format(new Date(t), 'yyyy-MM') : (input.firstDay || '').slice(0, 7);
        if (/^\d{4}-\d{2}$/.test(month)) out.since = month;
    }
    if (v.focusWeekMinutes === true) out.focusWeekMinutes = Math.round(week.reduce((s, k) => s + (byDay.get(k)?.focus || 0), 0));
    if (v.level === true) out.level = Math.max(1, Math.round(Number(input.level) || 1));
    if (v.identity === true) out.identity = (input.identity || []).filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim().slice(0, 40)).slice(0, 3);
    if (v.habitsWeek === true) out.habitsWeek = Math.round(week.reduce((s, k) => s + (byDay.get(k)?.habits || 0), 0));
    return out;
};
