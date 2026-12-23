/*
 * FOCUS-18: hydration reminders. Pure rules, no React, no WebAudio.
 * Only real focus time counts (a running focus session, not breaks or a paused timer).
 * After `everyMin` minutes of it, a reminder is due and the count starts again.
 * A long time away (over 3 hours since the last focus tick) starts the count fresh.
 */

export const HYDRATION_INTERVALS = [20, 30, 45, 60];
export const TICK_MS = 15000;
const FRESH_AFTER_MS = 3 * 60 * 60 * 1000;
const MAX_STEP_MS = 60 * 1000; // a sleeping PC or a hidden window never counts as a big jump of focus

export const emptyHydration = () => ({ secs: 0, lastTick: 0, lastFocusAt: 0 });

/** One tick. Returns { state, due }. lastTick is 0 between sessions; lastFocusAt remembers the last focus tick. */
export const hydrationStep = (state, { now, focusing, everyMin }) => {
    const s = { ...emptyHydration(), ...(state || {}) };
    if (!focusing) return { state: { ...s, lastTick: 0 }, due: false };
    const fresh = s.lastFocusAt && now - s.lastFocusAt > FRESH_AFTER_MS;
    if (fresh) s.secs = 0;
    const step = s.lastTick && !fresh ? Math.min(MAX_STEP_MS, Math.max(0, now - s.lastTick)) : 0;
    let secs = s.secs + step / 1000;
    const due = secs >= Math.max(1, Number(everyMin) || 30) * 60;
    if (due) secs = 0;
    return { state: { secs, lastTick: now, lastFocusAt: now }, due };
};

/** Minutes of focus left before the next reminder (for the Focus page card). */
export const minutesToNextSip = (state, everyMin) => Math.max(0, Math.ceil((Math.max(1, Number(everyMin) || 30) * 60 - (Number(state?.secs) || 0)) / 60));
