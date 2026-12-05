/*
 * Habits: pure rules (no React, no DB).
 * Brief: docs/phase-one/briefs/habits.md
 *
 * Streaks count scheduled days only. Skips (rest days) are neutral.
 * One missed scheduled day is forgiven; two in a row end the streak
 * ("never miss twice"). Weekly habits (N times a week) count weeks.
 */
import { format, parseISO, isValid, addDays, subDays, startOfWeek, differenceInCalendarDays, getDay } from 'date-fns';

export const MILESTONES = [7, 21, 30, 66, 100];
export const AUTOMATIC_DAYS = 66;
export const TIME_OF_DAY = [
    { id: 'morning', label: 'Morning', emoji: '🌅' },
    { id: 'afternoon', label: 'Afternoon', emoji: '☀️' },
    { id: 'evening', label: 'Evening', emoji: '🌙' },
    { id: 'anytime', label: 'Anytime', emoji: '⏳' },
];
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WEEKDAYS_LONG = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
export const HABIT_COLORS = ['teal', 'blue', 'green', 'amber', 'coral', 'rose', 'violet', 'slate'];

export const dayKey = (date = new Date()) => format(date, 'yyyy-MM-dd');
const fromKey = (key) => parseISO(key);

const toDate = (v) => {
    if (!v) return null;
    const d = v instanceof Date ? v : parseISO(v);
    return isValid(d) ? d : null;
};

/* ---------- Schedule ---------- */

export const scheduleOf = (habit) => {
    const type = ['daily', 'weekdays', 'weekly'].includes(habit?.schedule_type) ? habit.schedule_type : 'daily';
    const days = new Set(String(habit?.schedule_days || '').split(',').filter(s => s !== '').map(Number));
    const target = Math.max(1, Math.min(7, Number(habit?.weekly_target) || 3));
    if (type === 'weekdays' && days.size === 0) return { type: 'daily', days: new Set([0, 1, 2, 3, 4, 5, 6]), target: 7, perWeek: 7 };
    if (type === 'weekly') return { type, days, target, perWeek: target };
    if (type === 'weekdays') return { type, days, target: days.size, perWeek: days.size };
    return { type: 'daily', days: new Set([0, 1, 2, 3, 4, 5, 6]), target: 7, perWeek: 7 };
};

/** Is the habit expected on this date? (Weekly habits: any day can count, none is required.) */
export const isScheduledOn = (habit, date) => {
    const s = scheduleOf(habit);
    if (s.type === 'weekly') return false;
    return s.days.has(getDay(date));
};

export const scheduleLabel = (habit) => {
    const s = scheduleOf(habit);
    if (s.type === 'weekly') return `${s.target}× a week`;
    if (s.type === 'weekdays') {
        const d = [...s.days].sort();
        if (d.join(',') === '1,2,3,4,5') return 'Weekdays';
        if (d.join(',') === '0,6') return 'Weekends';
        return d.map(i => WEEKDAYS[i]).join(' · ');
    }
    return 'Every day';
};

/* ---------- Logs ---------- */

/** Map yyyy-MM-dd -> 'done' | 'more' | 'skip'. */
export const logMap = (habit) => {
    const m = new Map();
    for (const l of habit?.logs || []) {
        const day = l.day || (toDate(l.completed_at) ? dayKey(toDate(l.completed_at)) : null);
        if (!day) continue;
        const kind = l.kind || 'done';
        const prev = m.get(day);
        // "more" beats "done" beats "skip" if a day somehow has several rows.
        if (!prev || kind === 'more' || (kind === 'done' && prev === 'skip')) m.set(day, kind);
    }
    return m;
};

const isDone = (k) => k === 'done' || k === 'more';

/* ---------- Core stats (one forward pass) ---------- */

/**
 * Everything the UI needs about one habit, computed from its logs.
 * { streak, best, unit, strength, totalDone, todayKind, missedLast, broken,
 *   dueToday, week: { done, target }, rate30 }
 */
export const habitStats = (habit, now = new Date()) => {
    const map = logMap(habit);
    const s = scheduleOf(habit);
    const today = dayKey(now);
    const created = toDate(habit?.created_at) || now;
    // Start from the earliest of creation and first log (imported history).
    let start = created;
    for (const k of map.keys()) { const d = fromKey(k); if (d < start) start = d; }
    const totalDays = Math.min(800, Math.max(0, differenceInCalendarDays(now, start)));
    const inc = 7 / (AUTOMATIC_DAYS * s.perWeek);
    const dec = inc * 2;
    const paused = habit?.status === 'paused';
    const pausedAt = toDate(habit?.paused_at);

    let streak = 0;
    let best = 0;
    let missRun = 0;
    let strength = 0;
    let totalDone = 0;

    if (s.type !== 'weekly') {
        for (let i = totalDays; i >= 0; i--) {
            const date = subDays(now, i);
            const key = dayKey(date);
            const kind = map.get(key);
            if (isDone(kind)) totalDone++;
            if (paused && pausedAt && date >= pausedAt) continue;
            if (!s.days.has(getDay(date))) {
                // Off-day check-ins still count as practice.
                if (isDone(kind)) strength = Math.min(1, strength + inc * 0.5);
                continue;
            }
            if (key === today && !kind) continue; // today is still open
            if (kind === 'skip') continue;
            if (isDone(kind)) {
                streak++;
                missRun = 0;
                strength = Math.min(1, strength + (kind === 'more' ? inc * 1.5 : inc));
            } else {
                missRun++;
                strength = Math.max(0, strength - dec);
                if (missRun >= 2) streak = 0;
            }
            if (streak > best) best = streak;
        }
    } else {
        // Weekly: walk weeks (Mon-start). The current week never counts as missed.
        const firstWeek = startOfWeek(start, { weekStartsOn: 1 });
        const thisWeek = startOfWeek(now, { weekStartsOn: 1 });
        for (let w = firstWeek; w <= thisWeek; w = addDays(w, 7)) {
            let done = 0;
            let skips = 0;
            for (let d = 0; d < 7; d++) {
                const kind = map.get(dayKey(addDays(w, d)));
                if (isDone(kind)) { done++; totalDone++; strength = Math.min(1, strength + (kind === 'more' ? inc * 1.5 : inc)); }
                if (kind === 'skip') skips++;
            }
            const current = w.getTime() === thisWeek.getTime();
            if (paused && pausedAt && addDays(w, 6) >= pausedAt) continue;
            const target = Math.max(0, s.target - skips);
            if (done >= target) {
                streak++;
                missRun = 0;
            } else if (!current) {
                missRun++;
                strength = Math.max(0, strength - dec * (target - done));
                if (missRun >= 2) streak = 0;
            }
            if (streak > best) best = streak;
        }
    }

    best = Math.max(best, Number(habit?.max_streak) || 0);
    const todayKind = map.get(today) || null;

    // Was the last scheduled (non-skip) day before today missed?
    let missedLast = false;
    let missedTwo = false;
    if (s.type !== 'weekly') {
        let found = 0;
        for (let i = 1; i <= 60 && found < 2; i++) {
            const date = subDays(now, i);
            if (differenceInCalendarDays(start, date) > 0) break; // before the habit existed
            if (!s.days.has(getDay(date))) continue;
            const kind = map.get(dayKey(date));
            if (kind === 'skip') continue;
            const missed = !isDone(kind);
            if (found === 0) missedLast = missed;
            if (found === 1) missedTwo = missedLast && missed;
            found++;
        }
    }

    // Current week (for weekly habits and the weekly ring).
    const wk = startOfWeek(now, { weekStartsOn: 1 });
    let weekDone = 0;
    for (let d = 0; d < 7; d++) if (isDone(map.get(dayKey(addDays(wk, d))))) weekDone++;

    const scheduledToday = s.type === 'weekly' ? (weekDone < s.target || Boolean(todayKind)) : s.days.has(getDay(now));

    // Completion rate on scheduled days, last 30 days (before today).
    let sched = 0;
    let hit = 0;
    if (s.type !== 'weekly') {
        for (let i = 1; i <= 30; i++) {
            const date = subDays(now, i);
            if (differenceInCalendarDays(start, date) > 0) break;
            if (!s.days.has(getDay(date))) continue;
            const kind = map.get(dayKey(date));
            if (kind === 'skip') continue;
            sched++;
            if (isDone(kind)) hit++;
        }
    }

    return {
        streak,
        best,
        unit: s.type === 'weekly' ? 'week' : 'day',
        strength,
        totalDone,
        todayKind,
        missedLast: missedLast && !missedTwo,
        broken: missedTwo && best > 0,
        dueToday: habit?.status !== 'paused' && habit?.status !== 'archived' && scheduledToday,
        week: { done: weekDone, target: s.target },
        rate30: sched >= 3 ? hit / sched : null,
    };
};

/* ---------- Words ---------- */

export const strengthLabel = (strength) => {
    if (strength >= 0.9) return 'Automatic';
    if (strength >= 0.6) return 'Strong';
    if (strength >= 0.3) return 'Growing';
    if (strength > 0) return 'Forming';
    return 'New';
};

/** The implementation-intention sentence. */
export const cueSentence = (habit) => {
    const action = (habit?.tiny_version || habit?.title || '').trim();
    const cue = (habit?.cue || '').trim();
    const place = (habit?.place || '').trim();
    const where = place ? ` ${place}` : '';
    if (!cue) return action ? `I will ${lower(action)}${where}.` : '';
    if (habit?.cue_type === 'urge') return `When I feel the urge to ${lower(cue)}, I will ${lower(action)}${where} instead.`;
    if (habit?.cue_type === 'time') return `At ${cue}, I will ${lower(action)}${where}.`;
    return `After I ${lower(cue)}, I will ${lower(action)}${where}.`;
};
const lower = (s) => (s && /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

export const milestoneFor = (streak, unit) => {
    if (!MILESTONES.includes(streak)) return null;
    if (unit === 'week') return `${streak} weeks in a row`;
    if (streak === 66) return '66 days. This is becoming automatic.';
    return `${streak}-day streak`;
};

/* ---------- Detail insights ---------- */

/** Weekday with the lowest completion rate over the last 8 weeks (needs signal). */
export const hardestWeekday = (habit, now = new Date()) => {
    const s = scheduleOf(habit);
    if (s.type === 'weekly') return null;
    const map = logMap(habit);
    const created = toDate(habit?.created_at) || now;
    const tally = Array.from({ length: 7 }, () => ({ n: 0, hit: 0 }));
    for (let i = 1; i <= 56; i++) {
        const date = subDays(now, i);
        if (date < created) break;
        const wd = getDay(date);
        if (!s.days.has(wd)) continue;
        const kind = map.get(dayKey(date));
        if (kind === 'skip') continue;
        tally[wd].n++;
        if (isDone(kind)) tally[wd].hit++;
    }
    let worst = null;
    tally.forEach((t, wd) => {
        if (t.n < 3) return;
        const rate = t.hit / t.n;
        if (rate < 0.7 && (!worst || rate < worst.rate)) worst = { wd, rate };
    });
    return worst ? { label: WEEKDAYS_LONG[worst.wd], rate: worst.rate } : null;
};

/** Most common time of day you actually check in. */
export const usualTime = (habit) => {
    const counts = { morning: 0, afternoon: 0, evening: 0 };
    for (const l of habit?.logs || []) {
        if (l.kind === 'skip') continue;
        const d = toDate(l.completed_at);
        if (!d) continue;
        const h = d.getHours();
        counts[h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening']++;
    }
    const total = counts.morning + counts.afternoon + counts.evening;
    if (total < 5) return null;
    return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
};

/**
 * Heatmap cells for the last `weeks` weeks, Monday-start columns.
 * state: done | more | skip | miss | off | before | future
 */
export const heatmap = (habit, weeks = 26, now = new Date()) => {
    const map = logMap(habit);
    const s = scheduleOf(habit);
    const created = toDate(habit?.created_at) || now;
    let start = created;
    for (const k of map.keys()) { const d = fromKey(k); if (d < start) start = d; }
    const startKey = dayKey(start);
    const today = dayKey(now);
    const first = startOfWeek(subDays(now, (weeks - 1) * 7), { weekStartsOn: 1 });
    const cols = [];
    for (let w = 0; w < weeks; w++) {
        const col = [];
        for (let d = 0; d < 7; d++) {
            const date = addDays(first, w * 7 + d);
            const key = dayKey(date);
            let state;
            if (key > today) state = 'future';
            else if (key < startKey) state = 'before';
            else {
                const kind = map.get(key);
                if (kind) state = kind;
                else if (key === today) state = 'off';
                else if (s.type !== 'weekly' && s.days.has(getDay(date))) state = 'miss';
                else state = 'off';
            }
            col.push({ key, state, date });
        }
        cols.push(col);
    }
    return cols;
};

/** Habits that keep getting missed: candidates for "make it easier". */
export const strugglingHabits = (habitsWithStats) =>
    habitsWithStats.filter(h => h.stats.rate30 !== null && h.stats.rate30 < 0.5);
