import { addDays, differenceInMinutes, format, startOfDay, startOfWeek } from 'date-fns';

/*
 * Dashboard ("Today") rules. Pure: no React, no database.
 * Brief: docs/phase-one/briefs/dashboard.md
 */

export const dayKey = (d = new Date()) => format(d, 'yyyy-MM-dd');
const hm = (s, fallback) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || ''));
    return m ? Number(m[1]) * 60 + Number(m[2]) : fallback;
};
const minutesOf = (d) => d.getHours() * 60 + d.getMinutes();

/** Card ids, in their default order. The keys match settings.dashboardWidgets. */
export const CARDS = [
    { id: 'tasks', label: "What matters today" },
    { id: 'habits', label: 'Habits due today' },
    { id: 'dailyProgress', label: 'Focus progress' },
    { id: 'goals', label: 'Goal next steps' },
    { id: 'dailyArticle', label: 'Wellness' },
    { id: 'notes', label: 'Quick capture and notes' },
];
export const DEFAULT_ORDER = ['tasks', 'habits', 'goals', 'dailyArticle', 'notes', 'dailyProgress'];
/** DASH-3: two independent columns. Right = what you do (and Wellness); left = the Now card, then capture and progress. */
export const SIDE_CARDS = ['tasks', 'habits', 'goals', 'dailyArticle'];
const OLD_DEFAULT_ORDERS = [
    ['tasks', 'habits', 'dailyProgress', 'goals', 'dailyArticle', 'notes'],
    ['tasks', 'habits', 'goals', 'notes', 'dailyProgress', 'dailyArticle'],
].map(o => o.join());

/**
 * DASH-2: layouts in one click. `show` = cards on the page; `open` = cards that start unfolded.
 * Everything not in `show` is hidden. Order is always the default order (what matters first).
 */
export const PRESETS = [
    { id: 'essentials', label: 'Essentials', hint: 'Today\'s three and habits only', show: ['tasks', 'habits'], open: ['tasks', 'habits'] },
    { id: 'balanced', label: 'Balanced', hint: 'Plus focus progress and goals, folded', show: ['tasks', 'habits', 'dailyProgress', 'goals'], open: ['tasks', 'habits', 'dailyProgress'] },
    { id: 'everything', label: 'Everything', hint: 'All cards', show: DEFAULT_ORDER, open: ['tasks', 'habits', 'dailyProgress', 'notes'] },
];
export const presetSettings = (preset) => ({
    dashboardOrder: [...DEFAULT_ORDER],
    dashboardWidgets: Object.fromEntries(DEFAULT_ORDER.map(id => [id, preset.show.includes(id)])),
    dashboardCollapsed: Object.fromEntries(DEFAULT_ORDER.map(id => [id, !preset.open.includes(id)])),
});

/** Saved order, with unknown ids dropped and new cards appended. */
export const normalizeOrder = (saved) => {
    // Someone who never reordered gets the new default (what matters first).
    if (Array.isArray(saved) && OLD_DEFAULT_ORDERS.includes(saved.join())) return [...DEFAULT_ORDER];
    const known = new Set(DEFAULT_ORDER);
    const list = (Array.isArray(saved) ? saved : []).filter((id, i, a) => known.has(id) && a.indexOf(id) === i);
    return [...list, ...DEFAULT_ORDER.filter(id => !list.includes(id))];
};

/** Move one id up (-1) or down (+1) in the order. */
export const moveCard = (order, id, dir) => {
    const list = [...order];
    const i = list.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return list;
    [list[i], list[j]] = [list[j], list[i]];
    return list;
};

/**
 * Part of the day: 'morning' (before noon), 'day', or 'evening'.
 * Evening starts at the wind-down start when wind-down is on, otherwise at 18:00,
 * or at the end of working hours if that is later than 18:00.
 */
export const dayPhase = ({ now = new Date(), workEnd = '18:00', windDown } = {}) => {
    const t = minutesOf(now);
    let evening = Math.max(18 * 60, hm(workEnd, 18 * 60));
    if (windDown?.enabled) {
        const start = (hm(windDown.bedtime, 23 * 60) - (Number(windDown.leadMin) || 45) + 1440) % 1440;
        if (start >= 12 * 60) evening = Math.min(evening, start);
    }
    if (t < 4 * 60) return 'evening'; // after midnight still counts as the end of the day
    if (t < 12 * 60) return 'morning';
    if (t >= evening) return 'evening';
    return 'day';
};

export const greetingFor = (now = new Date()) => {
    const h = now.getHours();
    if (h < 4) return 'Still up';
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    return 'Good evening';
};

const fmtIn = (mins) => {
    if (mins <= 1) return 'now';
    if (mins < 60) return `in ${mins} min`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `in ${h}h${m ? ` ${m}m` : ''}`;
};

/**
 * Candidates for the "Now" card, most useful first. The card shows one at a time;
 * "Something else" steps through the rest.
 *
 * Each: { id, kind, eyebrow, title, detail, action, actionLabel, payload }
 *   kind: 'timer' | 'event' | 'close' | 'plan' | 'task' | 'habit' | 'clear' | 'closed'
 */
export const pickNow = ({
    now = new Date(), phase, timer, events = [], focusOpen = [], pendingCount = 0,
    habitsDue = [], closedToday = false, focusDoneCount = 0,
}) => {
    const out = [];

    if (timer?.isActive) {
        out.push({
            id: 'timer', kind: 'timer', eyebrow: 'Focusing now',
            title: timer.taskTitle || 'Focus session',
            detail: `${timer.left} left. Keep going, the rest can wait.`,
            action: 'openFocus', actionLabel: 'Open focus',
        });
    }

    // An event that is on now or starts within 30 minutes.
    const soon = events
        .filter(e => !e.allDay && e.end > now && differenceInMinutes(e.start, now) <= 30)
        .sort((a, b) => a.start - b.start)[0];
    if (soon) {
        const on = soon.start <= now;
        out.push({
            id: `event-${soon.occKey || soon.id}`, kind: 'event',
            eyebrow: on ? 'Happening now' : `Starts ${fmtIn(differenceInMinutes(soon.start, now))}`,
            title: soon.title || 'Event',
            detail: soon.place ? `At ${soon.place}.` : (on ? 'Give it your full attention.' : 'A good moment to wrap up what you are doing.'),
            action: 'openCalendar', actionLabel: 'Open calendar',
        });
    }

    if (phase === 'evening' && closedToday) {
        out.push({
            id: 'closed', kind: 'closed', eyebrow: 'Day closed',
            title: 'You can switch off now.',
            detail: 'Tomorrow is planned. Anything else can wait until then.',
            action: 'reopenDay', actionLabel: 'Look again',
        });
    } else if (phase === 'evening') {
        out.push({
            id: 'close', kind: 'close', eyebrow: 'End of the day',
            title: 'Close your day',
            detail: 'Two minutes: see what you got done, move the rest to tomorrow, and let it go.',
            action: 'closeDay', actionLabel: 'Close your day',
        });
    }

    if (focusOpen.length === 0 && pendingCount > 0 && phase !== 'evening') {
        out.push({
            id: 'plan', kind: 'plan',
            eyebrow: focusDoneCount > 0 ? 'Nice work so far' : (phase === 'morning' ? 'Plan your day' : 'No plan yet'),
            title: focusDoneCount > 0 ? 'Pick what comes next' : 'Pick up to 3 things for today',
            detail: 'A short list gets done. A long one gets avoided.',
            action: 'plan', actionLabel: 'Pick today\'s three',
        });
    }

    focusOpen.slice(0, 3).forEach((t, i) => {
        out.push({
            id: `task-${t.id}`, kind: 'task',
            eyebrow: i === 0 ? 'Your next task' : 'Or this one',
            title: t.title,
            detail: t.estimated_minutes ? `About ${t.estimated_minutes} min. Just start; the first five minutes are the hardest.` : 'Just start; the first five minutes are the hardest.',
            action: 'focusTask', actionLabel: 'Start focus on this', payload: t,
        });
    });

    habitsDue.filter(h => !h.completedToday).slice(0, 2).forEach(h => {
        out.push({
            id: `habit-${h.id}`, kind: 'habit',
            eyebrow: h.stats?.missedLast ? 'Don\'t miss twice' : 'A small habit',
            title: h.tiny_version || h.title,
            detail: h.stats?.missedLast ? `${h.title} was missed last time. Today's tiny version keeps it alive.` : `Two minutes for ${h.title.toLowerCase()}.`,
            action: 'checkHabit', actionLabel: 'Check in', payload: h,
        });
    });

    if (out.length === 0) {
        out.push({
            id: 'clear', kind: 'clear',
            eyebrow: 'All clear',
            title: phase === 'evening' ? 'Nothing left for today.' : 'Nothing pressing right now.',
            detail: phase === 'evening' ? 'Rest is part of the work.' : 'Start a free focus session, or take a real break.',
            action: phase === 'evening' ? null : 'openFocus', actionLabel: 'Start a focus session',
        });
    }
    return out;
};

/**
 * The day strip: a timeline for today between working hours (stretched to fit items).
 * Returns { from, to, hours, items, free, nowPct } where positions are percentages.
 *   items: { id, kind: 'event'|'task'|'session', title, start, end, left, width, past }
 *   free:  { start, end, minutes, left, width } blocks of 30+ minutes after now
 */
export const buildDayStrip = ({ now = new Date(), events = [], taskBlocks = [], sessions = [], workStart = '09:00', workEnd = '18:00' }) => {
    const day = startOfDay(now);
    const timed = [
        ...events.filter(e => !e.allDay).map(e => ({ id: e.occKey || e.id, kind: 'event', title: e.title || 'Event', start: e.start, end: e.end, color: e.color })),
        ...taskBlocks.map(t => ({ id: `t-${t.id}`, kind: 'task', title: t.title, start: t.start, end: t.end })),
        ...sessions.map(s => ({ id: `s-${s.id}`, kind: 'session', title: s.task_title || 'Focus', start: s.start, end: s.end })),
    ].filter(i => i.end > day && i.start < addDays(day, 1));

    let from = hm(workStart, 9 * 60);
    let to = hm(workEnd, 18 * 60);
    if (to <= from) to = from + 8 * 60;
    for (const i of timed) {
        from = Math.min(from, Math.max(0, differenceInMinutes(i.start, day)));
        to = Math.max(to, Math.min(1440, differenceInMinutes(i.end, day)));
    }
    const n = minutesOf(now);
    if (n < from && n >= from - 120) from = n;
    if (n > to && n <= to + 120) to = n + 30;
    from = Math.floor(from / 60) * 60;
    to = Math.min(1440, Math.ceil(to / 60) * 60);
    const span = Math.max(60, to - from);
    const pct = (m) => Math.min(100, Math.max(0, ((m - from) / span) * 100));

    const items = timed.map(i => {
        const s = differenceInMinutes(i.start, day);
        const e = differenceInMinutes(i.end, day);
        return { ...i, left: pct(s), width: Math.max(0.8, pct(e) - pct(s)), past: i.end <= now };
    }).sort((a, b) => a.start - b.start);

    // Free time after now inside the strip, outside events and planned tasks (sessions are in the past).
    const busy = items.filter(i => i.kind !== 'session')
        .map(i => [differenceInMinutes(i.start, day), differenceInMinutes(i.end, day)])
        .sort((a, b) => a[0] - b[0]);
    const free = [];
    let t = Math.max(from, hm(workStart, 9 * 60), Math.ceil(n / 15) * 15);
    const workEndMin = Math.min(to, hm(workEnd, 18 * 60));
    for (const [s, e] of busy) {
        if (e <= t) continue;
        if (s - t >= 30 && t < workEndMin) free.push([t, Math.min(s, workEndMin)]);
        t = Math.max(t, e);
    }
    if (workEndMin - t >= 30) free.push([t, workEndMin]);

    const hours = [];
    for (let m = from; m <= to; m += 60) hours.push({ m, left: pct(m), label: m === 1440 ? '12a' : format(new Date(day.getTime() + m * 60000), 'ha').toLowerCase().replace('m', '') });

    return {
        from, to, hours, items,
        free: free.filter(([s, e]) => e - s >= 30).map(([s, e]) => ({
            start: new Date(day.getTime() + s * 60000), end: new Date(day.getTime() + e * 60000),
            minutes: e - s, left: pct(s), width: pct(e) - pct(s),
        })),
        nowPct: n >= from && n <= to ? pct(n) : null,
    };
};

/** Free time after now, in minutes (for the strip caption). */
export const freeMinutes = (strip) => strip.free.reduce((s, f) => s + f.minutes, 0);

/**
 * "Showed up" this week: a day counts when you focused, finished a task, or checked in a habit.
 * Returns { days: [{ key, label, showed, isToday, future }], count, elapsed }.
 */
export const weekShowUp = ({ now = new Date(), focusHistory = [], completions = [], habits = [], weekStartsOn = 1 }) => {
    const start = startOfWeek(now, { weekStartsOn });
    const today = dayKey(now);
    const active = new Set();
    for (const h of focusHistory || []) if ((h.minutes || 0) > 0) active.add(String(h.date).slice(0, 10));
    for (const c of completions || []) active.add(dayKey(new Date(c.completed_at)));
    for (const h of habits || []) {
        for (const l of h.logs || []) {
            if (l.kind === 'skip') continue;
            active.add(l.day || dayKey(new Date(l.completed_at)));
        }
    }
    const days = [];
    for (let i = 0; i < 7; i++) {
        const d = addDays(start, i);
        const key = dayKey(d);
        days.push({ key, label: format(d, 'EEEEE'), long: format(d, 'EEEE'), showed: active.has(key), isToday: key === today, future: key > today });
    }
    return { days, count: days.filter(d => d.showed).length, elapsed: days.filter(d => !d.future).length };
};

/** Habits for today: scheduled today, or weekly habits that still need check-ins this week. */
export const habitsForToday = (habits = []) => {
    const order = { morning: 0, afternoon: 1, evening: 2, anytime: 3 };
    return habits
        .filter(h => h.status === 'active' && (h.stats?.dueToday || (h.schedule_type === 'weekly' && (h.completedToday || (h.stats?.week?.done ?? 0) < (h.stats?.week?.target ?? 0)))))
        .sort((a, b) => (order[a.time_of_day] ?? 3) - (order[b.time_of_day] ?? 3));
};

/** Habits whose time of day is now (or anytime). */
export const habitsDueNow = (habits, phase) => habits.filter(h => {
    const t = h.time_of_day || 'anytime';
    if (t === 'anytime') return true;
    if (phase === 'morning') return t === 'morning';
    if (phase === 'day') return t === 'morning' || t === 'afternoon';
    return true;
});

/** Good candidates to pick for today's focus: due soonest, then priority. */
export const focusSuggestions = (tasks, now = new Date(), limit = 5) => {
    const today = dayKey(now);
    return tasks
        .filter(t => t.status !== 'completed' && t.focus_date !== today)
        .map(t => {
            const due = t.due_at ? new Date(t.due_at) : null;
            const days = due ? Math.floor((due - startOfDay(now)) / 86400000) : 99;
            return { t, score: (days <= 0 ? 0 : Math.min(days, 30)) * 10 - (Number(t.priority) || 0) * 15 };
        })
        .sort((a, b) => a.score - b.score)
        .slice(0, limit)
        .map(x => x.t);
};

/** Goal progress from the list row: steps when there are any, else milestones. */
export const rowGoalProgress = (g) => {
    const ts = Number(g.total_steps) || 0;
    const tp = Number(g.total_phases) || 0;
    if (tp > 0 && ts > 0) {
        // Blend: finished milestones count fully, open ones by their share of steps.
        const stepShare = (Number(g.done_steps) || 0) / ts;
        return Math.min(1, Math.max((Number(g.completed_phases) || 0) / tp, stepShare));
    }
    if (ts > 0) return (Number(g.done_steps) || 0) / ts;
    if (tp > 0) return (Number(g.completed_phases) || 0) / tp;
    return 0;
};

/** Plain text from note content (TipTap HTML or old plain text). */
export const plainText = (html, max = 90) => {
    const s = String(html || '')
        .replace(/<(br|\/p|\/li|\/h\d)>/gi, ' ')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
        .replace(/\s+/g, ' ')
        .trim();
    return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
};

/** Short "1h 20m" style text. */
export const fmtMins = (m) => {
    const v = Math.max(0, Math.round(m || 0));
    if (v < 60) return `${v}m`;
    return `${Math.floor(v / 60)}h${v % 60 ? ` ${v % 60}m` : ''}`;
};
