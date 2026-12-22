/*
 * Sidebar signals (NAV-1): which items show the one soft "needs you now" dot, and why.
 * Pure: no React, no database, no timers. Brief: docs/phase-one/briefs/sidebar.md
 *
 * A signal is { count, reason }. `reason` is plain words for the tooltip and screen readers.
 * At most one signal per item. Quiet hours hide every dot; during a focus session only
 * a Calendar event within 10 minutes still shows.
 */

const MIN = 60000;
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const asDate = (v) => (v instanceof Date ? v : v ? new Date(v) : null);
const minutesBetween = (later, earlier) => (later ? Math.round((later.getTime() - earlier.getTime()) / MIN) : NaN);

/** "in 20 min", "in 1 h 5 min", "now". */
export const inWords = (mins) => {
    if (mins <= 0) return 'now';
    if (mins < 60) return `in ${mins} min`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `in ${h} h${m ? ` ${m} min` : ''}`;
};

/** The Today icon: sunrise, sun, sunset or moon, from the part of the day (and the late hours). */
export const todayGlyph = ({ now = new Date(), phase = 'day' } = {}) => {
    const h = now.getHours();
    if (h < 5 || (phase === 'evening' && h >= 21)) return 'moon';
    if (phase === 'morning') return 'sunrise';
    if (phase === 'evening') return 'sunset';
    return 'sun';
};

/** Habit time windows by clock hour: morning before 12, afternoon before 18, evening after. */
export const habitWindow = (now = new Date()) => {
    const h = now.getHours();
    return h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening';
};

/* ---------- One rule per item ---------- */

/** Today: evening and the day is not closed yet. */
export const todaySignal = ({ phase, dayClosed }) => (
    phase === 'evening' && !dayClosed ? { count: 1, reason: 'Time to close your day' } : null
);

/** Tasks: a task in Today's Focus is due within 60 minutes (or just passed, up to 30 minutes ago). */
export const tasksSignal = ({ tasks = [], now = new Date() }) => {
    const today = ymd(now);
    const due = tasks
        .filter(t => t && t.status !== 'completed' && t.focus_date === today && t.due_at)
        .map(t => ({ t, mins: minutesBetween(asDate(t.due_at), now) }))
        .filter(x => Number.isFinite(x.mins) && x.mins <= 60 && x.mins >= -30)
        .sort((a, b) => a.mins - b.mins);
    if (!due.length) return null;
    const first = due[0];
    const when = first.mins <= 0 ? 'is due now' : `is due ${inWords(first.mins)}`;
    const more = due.length > 1 ? `, and ${due.length - 1} more` : '';
    return { count: due.length, reason: `${first.t.title || 'A task'} ${when}${more}` };
};

/** Calendar: a timed event starts within `within` minutes (default 30). Events are expanded occurrences. */
export const calendarSignal = ({ events = [], now = new Date(), within = 30 }) => {
    const soon = events
        .filter(e => e && !e.allDay)
        .map(e => ({ e, mins: minutesBetween(asDate(e.start), now) }))
        .filter(x => Number.isFinite(x.mins) && x.mins >= 0 && x.mins <= within)
        .sort((a, b) => a.mins - b.mins);
    if (!soon.length) return null;
    const first = soon[0];
    const more = soon.length > 1 ? `, and ${soon.length - 1} more soon after` : '';
    return { count: soon.length, reason: `${first.e.title || 'An event'} ${first.mins <= 0 ? 'is starting now' : inWords(first.mins)}${more}` };
};

/** Habits: a habit scheduled for this part of the day that is not checked yet. 'anytime' habits never nudge. */
export const habitsSignal = ({ habits = [], now = new Date() }) => {
    const win = habitWindow(now);
    const open = habits.filter(h => h && h.status === 'active'
        && h.stats?.dueToday && !h.completedToday && h.stats?.todayKind !== 'skip'
        && (h.time_of_day || 'anytime') === win);
    if (!open.length) return null;
    const first = open[0].title || 'A habit';
    return { count: open.length, reason: open.length === 1 ? `${first} is waiting for a check-in` : `${first} and ${open.length - 1} more are waiting for a check-in` };
};

/** Momentum: a new badge, a claimable quest, thirsty plants, an unclaimed gift, a full essence tank or a field ready to open (Shuuchuu Garden). */
export const momentumSignal = ({ enabled = true, unseenBadges = 0, claimableQuests = 0, thirstyPlants = 0, giftReady = false, tankFull = false, fieldReady = false }) => {
    if (!enabled) return null;
    const parts = [];
    let count = 0;
    if (unseenBadges > 0) { parts.push(unseenBadges === 1 ? 'A new badge is waiting' : `${unseenBadges} new badges are waiting`); count += unseenBadges; }
    if (claimableQuests > 0) { parts.push(claimableQuests === 1 ? 'A quest is ready to claim' : `${claimableQuests} quests are ready to claim`); count += claimableQuests; }
    if (thirstyPlants > 0) { parts.push(thirstyPlants === 1 ? 'A plant in your Shuuchuu Garden is thirsty' : `${thirstyPlants} plants in your Shuuchuu Garden are thirsty`); count += thirstyPlants; }
    if (tankFull) { parts.push('Your essence tank is full'); count += 1; }
    if (fieldReady) { parts.push('A field in your Shuuchuu Garden is ready to open'); count += 1; }
    if (giftReady) { parts.push("Today's seed is waiting in your Shuuchuu Garden"); count += 1; }
    return parts.length ? { count, reason: parts.join('. ') } : null;
};

/** Grove (SOC-5): someone asks to grow with you, or invites you to something. Leaves and news stay in the bell, not the dot. */
export const groveSignal = ({ enabled = false, requests = 0, invites = 0 } = {}) => {
    if (!enabled) return null;
    const parts = [];
    if (requests > 0) parts.push(requests === 1 ? 'Someone wants to grow with you' : `${requests} people want to grow with you`);
    if (invites > 0) parts.push(invites === 1 ? 'You have an invite' : `You have ${invites} invites`);
    return parts.length ? { count: requests + invites, reason: parts.join('. ') } : null;
};

/**
 * All signals at once, as { today, tasks, calendar, habits, momentum, grove } (missing = no dot).
 * input: { now, phase, dayClosed, quietNow, focusSession, tasks, events, habits, momentum, grove: { enabled, requests, invites } }
 */
export const navSignals = ({
    now = new Date(), phase = 'day', dayClosed = false, quietNow = false, focusSession = false,
    tasks = [], events = [], habits = [], momentum = {}, grove = {},
} = {}) => {
    if (quietNow) return {};
    if (focusSession) {
        const c = calendarSignal({ events, now, within: 10 });
        return c ? { calendar: c } : {};
    }
    const out = {
        today: todaySignal({ phase, dayClosed }),
        tasks: tasksSignal({ tasks, now }),
        calendar: calendarSignal({ events, now }),
        habits: habitsSignal({ habits, now }),
        momentum: momentumSignal(momentum),
        grove: groveSignal(grove),
    };
    Object.keys(out).forEach(k => { if (!out[k]) delete out[k]; });
    return out;
};

/** Which sprout to show next to the level: by the number of plants in bloom. */
export const sproutStage = (bloomed = 0) => (bloomed >= 8 ? 'bloom' : bloomed >= 3 ? 'leafy' : bloomed >= 1 ? 'sprout' : 'seed');

/** Focus ring numbers, in whole minutes so it changes once a minute: { minsLeft, fraction (1 full to 0 empty) }. */
export const ringState = ({ timeLeft = 0, duration = 25 } = {}) => {
    const total = Math.max(1, Number(duration) || 1);
    const minsLeft = Math.max(0, Math.ceil((Number(timeLeft) || 0) / 60));
    return { minsLeft, fraction: Math.min(1, minsLeft / total) };
};
