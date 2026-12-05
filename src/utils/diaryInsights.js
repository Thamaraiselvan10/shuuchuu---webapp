/*
 * Diary: pure rules (no React, no DB). Brief: docs/phase-one/briefs/diary.md
 */
import { addDays, format, getDaysInMonth, parseISO, startOfYear, subMonths, subYears, differenceInCalendarDays } from 'date-fns';

export const dayKey = (d = new Date()) => format(d, 'yyyy-MM-dd');

/** Average mood per day: { 'yyyy-MM-dd': score } (entries without a mood are skipped). */
export const moodByDay = (entries) => {
    const acc = {};
    for (const e of entries || []) {
        if (!e.mood_score) continue;
        (acc[e.entry_date] ||= []).push(e.mood_score);
    }
    return Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, v.reduce((a, b) => a + b, 0) / v.length]));
};

/** Year in Pixels: 12 rows (months) x 31 cells. */
export const yearPixels = (entries, year = new Date().getFullYear()) => {
    const moods = moodByDay(entries);
    const written = new Set((entries || []).map(e => e.entry_date));
    return Array.from({ length: 12 }, (_, m) => {
        const first = new Date(year, m, 1);
        const n = getDaysInMonth(first);
        return {
            month: format(first, 'MMM'),
            days: Array.from({ length: 31 }, (_, i) => {
                if (i >= n) return { key: null };
                const key = dayKey(new Date(year, m, i + 1));
                return { key, mood: moods[key] ?? null, written: written.has(key) };
            }),
        };
    });
};

/** Last `days` days of mood (null where nothing written), oldest first. */
export const moodTrend = (entries, days = 30, now = new Date()) => {
    const moods = moodByDay(entries);
    return Array.from({ length: days }, (_, i) => {
        const key = dayKey(addDays(now, i - days + 1));
        return { key, mood: moods[key] ?? null };
    });
};

const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** This week vs last week average mood (rolling 7 days). */
export const weekCompare = (entries, now = new Date()) => {
    const moods = moodByDay(entries);
    const span = (from, to) => Object.entries(moods).filter(([k]) => k >= dayKey(from) && k <= dayKey(to)).map(([, v]) => v);
    return { now: avg(span(addDays(now, -6), now)), before: avg(span(addDays(now, -13), addDays(now, -7))) };
};

/**
 * "Your better days often include…": tags and app signals that come with a
 * higher average mood. Needs at least MIN days with and without each factor.
 * Positive framing only. signals: { day: { focus, tasks, habits } }.
 */
export const betterDays = (entries, signals = {}, { min = 4 } = {}) => {
    const moods = moodByDay(entries);
    const days = Object.keys(moods);
    if (days.length < min * 2) return [];
    const tagsByDay = {};
    for (const e of entries) for (const t of e.tags || []) (tagsByDay[e.entry_date] ||= new Set()).add(t);
    const factors = {};
    const add = (label, test) => { factors[label] = test; };
    const allTags = new Set(entries.flatMap(e => e.tags || []));
    allTags.forEach(t => add(t, (d) => tagsByDay[d]?.has(t)));
    add('2h+ of focus', (d) => (signals[d]?.focus || 0) >= 120);
    add('finishing 3+ tasks', (d) => (signals[d]?.tasks || 0) >= 3);
    add('checking in your habits', (d) => (signals[d]?.habits || 0) >= 1);
    const out = [];
    for (const [label, test] of Object.entries(factors)) {
        const yes = days.filter(test).map(d => moods[d]);
        const no = days.filter(d => !test(d)).map(d => moods[d]);
        if (yes.length < min || no.length < min) continue;
        const diff = avg(yes) - avg(no);
        if (diff >= 0.4) out.push({ label, diff, days: yes.length });
    }
    return out.sort((a, b) => b.diff - a.diff).slice(0, 3);
};

/** Distinct days written in the month of `now` (no fragile streaks). */
export const daysWrittenThisMonth = (entries, now = new Date()) => {
    const prefix = format(now, 'yyyy-MM');
    return new Set((entries || []).filter(e => (e.entry_date || '').startsWith(prefix)).map(e => e.entry_date)).size;
};

/** Entries from 1 month and 1 year ago (same date). */
export const onThisDay = (entries, now = new Date()) => {
    const monthKey = dayKey(subMonths(now, 1));
    const yearKey = dayKey(subYears(now, 1));
    return [
        ...entries.filter(e => e.entry_date === yearKey).map(e => ({ ...e, when: 'A year ago' })),
        ...entries.filter(e => e.entry_date === monthKey).map(e => ({ ...e, when: 'A month ago' })),
    ].filter(e => !e.locked);
};

export const yearStart = (now = new Date()) => dayKey(startOfYear(now));
export const daysAgo = (key) => differenceInCalendarDays(new Date(), parseISO(key));

/*
 * Gentle support card. Offline keyword check on the entry text, only to offer
 * help lines; never blocks or reports anything.
 */
const DISTRESS = /\b(kill(ing)? myself|suicid(e|al)|end(ing)? (it all|my life)|want(ed)? to die(?! of| for| laughing)|wish i (was|were) dead|better off dead|self[- ]?harm|hurt(ing)? myself|cut(ting)? myself|no reason to live|can'?t go on (like this|anymore)|give up on (life|everything))\b/i;
export const needsSupport = (text) => DISTRESS.test(String(text || ''));
