/* Wellness: pure rules (no React, no DB). Brief: docs/phase-one/briefs/wellness.md */

const toMin = (hm) => {
    const [h, m] = String(hm || '23:00').split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
};
export const MORNING = 6 * 60; // wind-down ends at 06:00

/**
 * Wind-down state at `now`: 'off' | 'winding' (bedtime − lead … bedtime) | 'bedtime' (bedtime … 06:00).
 * Handles bedtimes after midnight.
 */
export const windDownState = (cfg, now = new Date()) => {
    if (!cfg?.enabled) return 'off';
    const bed = toMin(cfg.bedtime);
    const start = (bed - (Number(cfg.leadMin) || 45) + 1440) % 1440;
    const t = now.getHours() * 60 + now.getMinutes();
    const inRange = (a, b) => (a <= b ? t >= a && t < b : t >= a || t < b); // [a, b) on a 24h clock
    if (inRange(bed, MORNING)) return 'bedtime';
    if (inRange(start, bed)) return 'winding';
    return 'off';
};

/** "Starts at 22:15" for display. */
export const windDownStart = (cfg) => {
    const m = (toMin(cfg.bedtime) - (Number(cfg.leadMin) || 45) + 1440) % 1440;
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/**
 * Break engine step (pure). state: { activeSince, lastInput, lastReminder, snoozeUntil }.
 * Returns { state, remind }.
 */
export const IDLE_RESET_MS = 5 * 60 * 1000;
export const breakTick = (state, { now, everyMin, focusing, enabled }) => {
    const s = { ...state };
    if (now - s.lastInput >= IDLE_RESET_MS) {
        // Away from the keyboard for 5+ minutes counts as a break.
        s.activeSince = null;
        return { state: s, remind: false };
    }
    if (!s.activeSince) s.activeSince = s.lastInput;
    if (!enabled || focusing) return { state: s, remind: false };
    if (s.snoozeUntil && now < s.snoozeUntil) return { state: s, remind: false };
    const due = now - s.activeSince >= everyMin * 60 * 1000;
    if (!due) return { state: s, remind: false };
    s.activeSince = now; // next reminder after another full interval
    s.lastReminder = now;
    s.snoozeUntil = null;
    return { state: s, remind: true };
};
