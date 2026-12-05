/*
 * Profile: pure rules (no React, no DB). Brief: docs/phase-one/briefs/profile-settings.md
 * Insights only appear with enough data, and are always framed kindly.
 */
import { format, subDays, getDay } from 'date-fns';

const ZERO = { focus: 0, tasks: 0, habits: 0, diary: 0, steps: 0 };
const WEEKDAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];

/** The last 365 days, oldest first: [{ key, date, focus, tasks, habits, diary, steps, active }]. */
export const buildYear = (byDay, now = new Date()) => Array.from({ length: 365 }, (_, i) => {
    const date = subDays(now, 364 - i);
    const key = format(date, 'yyyy-MM-dd');
    const v = byDay.get(key) || ZERO;
    return { key, date, ...v, active: v.focus + v.tasks + v.habits + v.diary + v.steps > 0 };
});

/** 0 (none) .. 4 intensity for one source on one day. */
export const level = (source, value) => {
    if (!value) return 0;
    if (source === 'focus') return value >= 180 ? 4 : value >= 90 ? 3 : value >= 30 ? 2 : 1;
    if (source === 'diary') return 3;
    return value >= 5 ? 4 : value >= 3 ? 3 : value >= 2 ? 2 : 1;
};

/** Month labels for the ribbon: [{ label, index }] at each month's first visible day. */
export const monthMarks = (days) => {
    const marks = [];
    days.forEach((d, i) => {
        if (d.date.getDate() === 1 || i === 0) marks.push({ label: format(d.date, 'MMM'), index: i });
    });
    // Drop a first label that would crowd the next one.
    return marks.length > 1 && marks[1].index - marks[0].index < 18 ? marks.slice(1) : marks;
};

const hourLabel = (h) => format(new Date(2000, 0, 1, h % 24), 'h a').toLowerCase();

/** "9–11 am": the two-hour window where you focus the most. Needs 5+ sessions. */
export const bestFocusWindow = (sessions) => {
    if (!sessions || sessions.length < 5) return null;
    const mins = Array(24).fill(0);
    sessions.forEach(s => { mins[s.hour] += s.minutes; });
    const total = mins.reduce((a, b) => a + b, 0);
    if (total < 120) return null;
    let best = 0;
    let at = 0;
    for (let h = 0; h < 24; h++) {
        const v = mins[h] + mins[(h + 1) % 24];
        if (v > best) { best = v; at = h; }
    }
    return { from: hourLabel(at), to: hourLabel(at + 2), share: Math.round((best / total) * 100) };
};

/** The weekday you show up most (needs 14+ active days and a clear lead). */
export const topWeekday = (days) => {
    const active = days.filter(d => d.active);
    if (active.length < 14) return null;
    const by = Array(7).fill(0);
    active.forEach(d => { by[getDay(d.date)] += 1; });
    const avg = active.length / 7;
    const top = by.indexOf(Math.max(...by));
    return by[top] >= avg * 1.25 ? { label: WEEKDAYS[top], days: by[top] } : null;
};

/** Your steadiest habit: highest 30-day rate with real history. habits carry `stats` (habitInsights). */
export const steadiestHabit = (habits) => {
    const pool = (habits || []).filter(h => h.stats && h.stats.rate30 !== null && h.stats.totalDone >= 10);
    if (!pool.length) return null;
    const best = pool.sort((a, b) => b.stats.rate30 - a.stats.rate30)[0];
    return best.stats.rate30 >= 0.6 ? { title: best.title, emoji: best.emoji, rate: Math.round(best.stats.rate30 * 100) } : null;
};

/** Unique identity lines from active habits ("reads every day"). */
export const identityChips = (habits) => [...new Set((habits || []).filter(h => h.status === 'active' && h.identity).map(h => h.identity.trim()))].slice(0, 6);

export const fmtHours = (minutes) => {
    if (minutes < 60) return `${minutes}m`;
    const h = minutes / 60;
    return h >= 100 ? `${Math.round(h)}h` : `${h.toFixed(1).replace(/\.0$/, '')}h`;
};
