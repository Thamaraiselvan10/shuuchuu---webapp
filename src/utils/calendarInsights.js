/*
 * Calendar: pure rules (no React, no DB).
 * Brief: docs/phase-one/briefs/calendar.md
 */
import {
    addDays, addMinutes, addMonths, addWeeks, addYears, differenceInCalendarDays, differenceInMinutes,
    format, getDay, isValid, parseISO, startOfDay, startOfWeek, setHours, setMinutes,
} from 'date-fns';

// WEEK and PREFS are updated from Settings > General (see applyCalendarPrefs) and read at call time.
export const WEEK = { weekStartsOn: 1 };
export const PREFS = { hour12: true };

export const applyCalendarPrefs = (general = {}) => {
    WEEK.weekStartsOn = general.weekStartsOn === 0 ? 0 : 1;
    PREFS.hour12 = general.timeFormat !== '24';
};
export const SNAP = 15;
export const DEFAULT_BLOCK = 30;
export const EVENT_COLORS = ['violet', 'blue', 'teal', 'green', 'amber', 'coral', 'rose', 'slate'];
export const REPEATS = [
    { id: '', label: 'Does not repeat' },
    { id: 'daily', label: 'Every day' },
    { id: 'weekdays', label: 'Every weekday (Mon–Fri)' },
    { id: 'weekly', label: 'Every week' },
    { id: 'monthly', label: 'Every month' },
    { id: 'yearly', label: 'Every year' },
];

export const dayKey = (d) => format(d, 'yyyy-MM-dd');
export const toDate = (v) => {
    if (!v) return null;
    const d = v instanceof Date ? v : parseISO(v);
    return isValid(d) ? d : null;
};
/** "09:30" -> 570 */
export const hmToMinutes = (hm) => {
    const [h, m] = String(hm || '0:0').split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
};
export const atMinutes = (day, minutes) => setMinutes(setHours(startOfDay(day), Math.floor(minutes / 60)), minutes % 60);
export const minutesOfDay = (d) => d.getHours() * 60 + d.getMinutes();
export const snap = (minutes, step = SNAP) => Math.round(minutes / step) * step;

export const fmtTime = (d) => (PREFS.hour12
    ? format(d, d.getMinutes() ? 'h:mm' : 'h') + format(d, 'a').toLowerCase()
    : format(d, 'HH:mm'));
/** Hour label for the time grid gutter. */
export const fmtHour = (d) => (PREFS.hour12 ? format(d, 'h a') : format(d, 'HH:mm'));
export const fmtRange = (a, b) => `${fmtTime(a)} – ${fmtTime(b)}`;
export const fmtDuration = (min) => {
    if (min < 60) return `${min}m`;
    const h = Math.floor(min / 60);
    const m = min % 60;
    return m ? `${h}h ${m}m` : `${h}h`;
};

/* ---------- Tasks as blocks ---------- */

export const taskMinutes = (task) => Number(task?.planned_minutes) || Number(task?.estimated_minutes) || DEFAULT_BLOCK;

export const taskBlock = (task) => {
    const start = toDate(task?.planned_start);
    if (!start) return null;
    return { start, end: addMinutes(start, taskMinutes(task)) };
};

/* ---------- Events (with repeats) ---------- */

const stepFor = (repeat) => ({
    daily: (d) => addDays(d, 1),
    weekdays: (d) => addDays(d, 1),
    weekly: (d) => addWeeks(d, 1),
    monthly: (d) => addMonths(d, 1),
    yearly: (d) => addYears(d, 1),
}[repeat]);

/**
 * Occurrences of events between [from, to). Each occurrence:
 * { ...event, start: Date, end: Date, allDay, occKey, recurring }
 */
export const expandEvents = (events, from, to) => {
    const out = [];
    for (const ev of events || []) {
        const s0 = toDate(ev.start_at);
        if (!s0) continue;
        const e0 = toDate(ev.end_at) || addMinutes(s0, 60);
        const len = Math.max(15, differenceInMinutes(e0, s0));
        const allDay = Boolean(ev.all_day);
        const ex = new Set(String(ev.exdates || '').split(',').filter(Boolean));
        const until = ev.repeat_until || null; // last day of the series ("This and following")
        const push = (start) => {
            const end = addMinutes(start, len);
            if (end <= from || start >= to) return;
            const k = dayKey(start);
            if (ex.has(k) || (until && k > until)) return;
            out.push({ ...ev, start, end, allDay, occKey: `${ev.id}@${k}`, recurring: Boolean(ev.repeat) });
        };
        const step = stepFor(ev.repeat);
        if (!step) { push(s0); continue; }
        // Jump close to the range for daily/weekly series, then walk.
        let cur = s0;
        if (cur < from && (ev.repeat === 'daily' || ev.repeat === 'weekdays')) {
            cur = addDays(cur, Math.max(0, differenceInCalendarDays(from, cur) - 1));
        } else if (cur < from && ev.repeat === 'weekly') {
            cur = addWeeks(cur, Math.max(0, Math.floor(differenceInCalendarDays(from, cur) / 7) - 1));
        }
        for (let i = 0; i < 800 && cur < to; i++) {
            if (ev.repeat !== 'weekdays' || ![0, 6].includes(getDay(cur))) push(cur);
            cur = step(cur);
        }
    }
    return out.sort((a, b) => a.start - b.start);
};

/* ---------- Layout overlapping blocks in a day column ---------- */

/** "1 habit", "2 habits" (UI-4). */
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * Adds { col, cols } so overlapping blocks sit side by side. Input: [{ start, end }].
 * minMinutes: the shortest height a block is drawn at, so a 5-minute block that is drawn
 * 22px tall also counts as overlapping the block that starts 10 minutes later.
 */
export const layoutDay = (items, minMinutes = 0) => {
    const endOf = (it) => (minMinutes && it.end - it.start < minMinutes * 60000 ? new Date(it.start.getTime() + minMinutes * 60000) : it.end);
    const sorted = [...items].sort((a, b) => a.start - b.start || endOf(b) - endOf(a));
    const out = [];
    let cluster = [];
    let clusterEnd = null;
    let clusterNo = 0;
    const flush = () => {
        const colsEnd = [];
        cluster.forEach(it => {
            let c = colsEnd.findIndex(e => e <= it.start);
            const e = endOf(it);
            if (c === -1) { c = colsEnd.length; colsEnd.push(e); } else colsEnd[c] = e;
            it.col = c;
        });
        cluster.forEach(it => { it.cols = colsEnd.length; it.cluster = clusterNo; out.push(it); });
        clusterNo += 1;
        cluster = [];
    };
    sorted.forEach(raw => {
        const it = { ...raw };
        if (clusterEnd && it.start >= clusterEnd) { flush(); clusterEnd = null; }
        cluster.push(it);
        const e = endOf(it);
        clusterEnd = !clusterEnd || e > clusterEnd ? e : clusterEnd;
    });
    if (cluster.length) flush();
    return out;
};

/* ---------- Load and free time ---------- */

const overlap = (aS, aE, bS, bE) => Math.max(0, Math.min(aE, bE) - Math.max(aS, bS));

/** Rest intervals (in minutes of day) for one day. */
export const restForDay = (rest, day) => {
    const ds = startOfDay(day);
    const de = addDays(ds, 1);
    return (rest || []).map(r => ({ ...r, s: toDate(r.start_at), e: toDate(r.end_at) }))
        .filter(r => r.s && r.e && r.e > ds && r.s < de)
        .map(r => ({
            ...r,
            from: r.all_day ? 0 : Math.max(0, differenceInMinutes(r.s, ds)),
            to: r.all_day ? 1440 : Math.min(1440, differenceInMinutes(r.e, ds)),
        }));
};

/**
 * Planned vs free time for a day inside working hours.
 * busy: [{ start, end }] timed task blocks and events.
 */
export const dayLoad = ({ day, busy, rest, workStart = '09:00', workEnd = '18:00' }) => {
    const ws = hmToMinutes(workStart);
    const we = hmToMinutes(workEnd);
    const restMins = restForDay(rest, day).reduce((sum, r) => sum + overlap(r.from, r.to, ws, we), 0);
    const available = Math.max(0, we - ws - restMins);
    const ds = startOfDay(day);
    const planned = (busy || []).reduce((sum, b) => {
        const s = differenceInMinutes(b.start, ds);
        const e = differenceInMinutes(b.end, ds);
        return sum + overlap(s, e, ws, we);
    }, 0);
    return { planned, available, over: planned > available, ratio: available ? planned / available : (planned ? 2 : 0) };
};

/**
 * First free slot that fits `minutes` inside working hours, outside busy blocks and rest,
 * starting from `from` (rounded up to the next 15 minutes). Searches `days` days.
 */
export const findSlot = ({ minutes, busy, rest, workStart = '09:00', workEnd = '18:00', from = new Date(), days = 14 }) => {
    const need = Math.max(SNAP, minutes || DEFAULT_BLOCK);
    const ws = hmToMinutes(workStart);
    const we = hmToMinutes(workEnd);
    for (let i = 0; i < days; i++) {
        const day = addDays(startOfDay(from), i);
        const blocked = [
            ...restForDay(rest, day).map(r => [r.from, r.to]),
            ...(busy || []).filter(b => dayKey(b.start) === dayKey(day) || (b.start < day && b.end > day))
                .map(b => [Math.max(0, differenceInMinutes(b.start, day)), Math.min(1440, differenceInMinutes(b.end, day))]),
        ].sort((a, b) => a[0] - b[0]);
        let t = ws;
        if (i === 0) t = Math.max(ws, Math.ceil(minutesOfDay(from) / SNAP) * SNAP);
        for (const [s, e] of blocked) {
            if (e <= t) continue;
            if (s - t >= need && t + need <= we) return { start: atMinutes(day, t), end: atMinutes(day, t + need) };
            t = Math.max(t, Math.ceil(e / SNAP) * SNAP);
            if (t >= we) break;
        }
        if (t + need <= we) return { start: atMinutes(day, t), end: atMinutes(day, t + need) };
    }
    return null;
};

/* ---------- Fresh starts ---------- */

export const freshStartLabel = (day, holidayTitle) => {
    if (day.getDate() === 1) return 'New month';
    if (holidayTitle) return null;
    if (getDay(day) === 1) return 'New week';
    return null;
};

export const weekRange = (anchor) => {
    const start = startOfWeek(anchor, WEEK);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
};

/* ---------- Quick add (offline, plain words) ---------- */

const WD = { sunday: 0, sun: 0, monday: 1, mon: 1, tuesday: 2, tue: 2, tues: 2, wednesday: 3, wed: 3, thursday: 4, thu: 4, thur: 4, thurs: 4, friday: 5, fri: 5, saturday: 6, sat: 6 };
const MONTHS = { jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3, may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11 };
const WD_RE = '(sunday|sun|monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat)';
const MON_RE = '(january|february|march|april|may|june|july|august|september|sept|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)';

const to24 = (h, m, ap) => {
    let hh = Number(h);
    const mm = Number(m || 0);
    if (ap) {
        ap = ap.toLowerCase();
        if (ap === 'pm' && hh < 12) hh += 12;
        if (ap === 'am' && hh === 12) hh = 0;
    }
    return hh * 60 + mm;
};

/**
 * "Gym tomorrow 6pm" -> { title: 'Gym', date, minutes (start of day), duration, allDay, repeat, hasDate, hasTime }
 */
export const parseQuickAdd = (input, now = new Date()) => {
    let text = ` ${String(input || '').trim()} `;
    let date = null;
    let time = null;
    let endTime = null;
    let duration = null;
    let repeat = null;
    const take = (re, fn) => {
        const m = text.match(re);
        if (!m) return false;
        fn(m);
        text = text.replace(m[0], ' ');
        return true;
    };
    const today = startOfDay(now);
    /** Next date with this weekday; today counts only when `includeToday`. */
    const nextWeekday = (wd, includeToday) => {
        let diff = (wd - getDay(today) + 7) % 7;
        if (diff === 0 && !includeToday) diff = 7;
        return addDays(today, diff);
    };

    // Repeats
    take(new RegExp(`\\bevery\\s+(day|weekday|week|month|year|${WD_RE.slice(1, -1)})\\b`, 'i'), (m) => {
        const w = m[1].toLowerCase();
        if (w === 'day') repeat = 'daily';
        else if (w === 'weekday') repeat = 'weekdays';
        else if (w === 'week') repeat = 'weekly';
        else if (w === 'month') repeat = 'monthly';
        else if (w === 'year') repeat = 'yearly';
        else { repeat = 'weekly'; date = nextWeekday(WD[w], true); }
    });
    // Duration
    take(/\bfor\s+(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours|m|min|mins|minute|minutes)\b/i, (m) => {
        const n = parseFloat(m[1]);
        duration = Math.round(/^h/i.test(m[2]) ? n * 60 : n);
    });
    // Time range: 3-4pm, 3pm to 5pm, 15:00-16:30
    take(/\b(?:from\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:-|–|to)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i, (m) => {
        const ap2 = m[6];
        const ap1 = m[3] || ap2;
        time = to24(m[1], m[2], ap1);
        endTime = to24(m[4], m[5], ap2);
        if (endTime <= time && !m[3]) time = to24(m[1], m[2], ap2 === 'pm' ? 'am' : 'pm');
    }) || take(/\b([01]?\d|2[0-3]):([0-5]\d)\s*-\s*([01]?\d|2[0-3]):([0-5]\d)\b/, (m) => {
        time = to24(m[1], m[2]);
        endTime = to24(m[3], m[4]);
    });
    // Single time
    if (time === null) {
        take(/\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i, (m) => { time = to24(m[1], m[2], m[3]); })
            || take(/\b(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/, (m) => { time = to24(m[1], m[2]); })
            || take(/\b(?:at\s+)?noon\b/i, () => { time = 720; })
            || take(/\b(?:at\s+)?midnight\b/i, () => { time = 0; })
            || take(/\bat\s+(\d{1,2})\b/i, (m) => { const h = Number(m[1]); time = (h >= 1 && h <= 7 ? h + 12 : h) * 60; });
    }
    // Day words
    if (!date) {
        take(/\b(day after tomorrow)\b/i, () => { date = addDays(today, 2); })
            || take(/\b(tomorrow|tmrw|tmr)\b/i, () => { date = addDays(today, 1); })
            || take(/\btonight\b/i, () => { date = today; if (time === null) time = 20 * 60; })
            || take(/\btoday\b/i, () => { date = today; })
            || take(/\bin\s+(\d+)\s+(day|days|week|weeks)\b/i, (m) => { date = addDays(today, Number(m[1]) * (/week/i.test(m[2]) ? 7 : 1)); })
            || take(new RegExp(`\\b(next|this)?\\s*${WD_RE}\\b`, 'i'), (m) => {
                // "fri" / "next fri" = the coming Friday; "this fri" on a Friday = today.
                date = nextWeekday(WD[m[2].toLowerCase()], m[1]?.toLowerCase() === 'this');
            })
            || take(new RegExp(`\\b${MON_RE}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s*(\\d{4}))?\\b`, 'i'), (m) => {
                date = new Date(m[3] ? Number(m[3]) : today.getFullYear(), MONTHS[m[1].toLowerCase()], Number(m[2]));
                if (!m[3] && date < today) date = addYears(date, 1);
            })
            || take(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${MON_RE}(?:,?\\s*(\\d{4}))?\\b`, 'i'), (m) => {
                date = new Date(m[3] ? Number(m[3]) : today.getFullYear(), MONTHS[m[2].toLowerCase()], Number(m[1]));
                if (!m[3] && date < today) date = addYears(date, 1);
            });
    }

    const hasDate = Boolean(date);
    const hasTime = time !== null;
    if (!date && (hasTime || repeat)) {
        date = today;
        // A time already gone today means the next day.
        if (hasTime && time <= minutesOfDay(now) && !repeat) date = addDays(today, 1);
    }
    if (endTime !== null && duration === null) duration = Math.max(SNAP, endTime - time);

    const title = text
        .replace(/\s+/g, ' ')
        .replace(/^\s*(on|at|from|by|for)\s+/i, '')
        .replace(/\s+(on|at|from|by|for|this|next)\s*$/i, '')
        .trim();

    return {
        title,
        date,
        start: date && hasTime ? atMinutes(date, time) : null,
        duration,
        allDay: Boolean(date) && !hasTime,
        repeat,
        hasDate: hasDate || Boolean(repeat),
        hasTime,
    };
};

/** Short preview text for the quick-add chip. */
export const describeParsed = (p) => {
    if (!p.date) return 'No date: goes to "To plan"';
    const day = differenceInCalendarDays(p.date, new Date());
    const dayText = day === 0 ? 'Today' : day === 1 ? 'Tomorrow' : format(p.date, day < 7 && day > 0 ? 'EEEE' : 'EEE, MMM d');
    const timeText = p.start ? ` · ${fmtRange(p.start, addMinutes(p.start, p.duration || 60))}` : ' · all day';
    const rep = p.repeat ? ` · repeats ${REPEATS.find(r => r.id === p.repeat)?.label.toLowerCase()}` : '';
    return `${dayText}${timeText}${rep}`;
};
