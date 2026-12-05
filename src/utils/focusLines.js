import { FOCUS_LINES, SHORT_LINES } from '../data/focusLines';

/*
 * Pure rules for the focus companion lines (FOCUS-5). No React, no DB.
 * Which moment the session is in, and a deterministic line for it.
 */

const MIN = 60;
export const LINE_CHANGE_SECONDS = 5 * MIN; // a line changes at most this often while running
const PARKED_SHOW_MS = 45 * 1000;           // "Parked." shows for a little while after a thought is parked

/**
 * @param {object} s
 * @param {string} s.mode         setup | running | paused | completed
 * @param {string} s.sessionType  focus | shortBreak | longBreak
 * @param {number} s.duration     minutes
 * @param {number} s.timeLeft     seconds
 * @param {number} [s.lastParkedAt] ms timestamp of the latest parked thought
 * @param {number} [s.now]        ms timestamp
 * @returns {string|null} a key of FOCUS_LINES, or null when no line should show
 */
export const momentFor = ({ mode, sessionType, duration, timeLeft, lastParkedAt = 0, now = Date.now() }) => {
    if (mode === 'completed') return null;
    if (mode === 'paused') return 'paused';
    if (sessionType !== 'focus') return 'break';
    if (mode === 'setup') return 'setup';

    const total = Math.max(1, Number(duration) || 1) * MIN;
    const elapsed = Math.max(0, total - Math.max(0, Number(timeLeft) || 0));
    const left = total - elapsed;
    if (lastParkedAt && now - lastParkedAt >= 0 && now - lastParkedAt < PARKED_SHOW_MS) return 'parked';
    if (elapsed < 3 * MIN) return 'start';
    if (left <= 3 * MIN) return 'end';
    if (elapsed >= 25 * MIN && total >= 35 * MIN) return 'deep';
    return 'middle';
};

const hash = (str) => {
    let h = 2166136261;
    for (let i = 0; i < str.length; i += 1) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
};

const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** Lines usable right now: ones that need a task name are dropped when no task is linked. */
const pool = (moment, short, hasTask) => {
    const list = (short ? SHORT_LINES : FOCUS_LINES)[moment] || (short ? SHORT_LINES.middle : FOCUS_LINES.middle);
    const usable = list.filter((l) => hasTask || !l.includes('{task}'));
    return usable.length ? usable : list.filter((l) => !l.includes('{task}'));
};

const indexFor = (seed, moment, bucket, n) => hash(`${seed}|${moment}|${bucket}`) % n;

/**
 * A deterministic line for a moment. The same seed (the session) and time bucket always give the same
 * line, and a new bucket never repeats the one before it.
 * @param {object} o
 * @param {string} o.moment
 * @param {string} o.seed         session id or start time
 * @param {number} [o.elapsed]    seconds into the session (sets the 5-minute bucket)
 * @param {string} [o.taskTitle]
 * @param {boolean} [o.short]
 */
export const pickLine = ({ moment, seed = '', elapsed = 0, taskTitle = '', short = false }) => {
    if (!moment) return '';
    const list = pool(moment, short, Boolean(taskTitle));
    if (!list.length) return '';
    const bucket = Math.floor(Math.max(0, elapsed) / LINE_CHANGE_SECONDS);
    let i = indexFor(seed, moment, bucket, list.length);
    if (list.length > 1 && bucket > 0) {
        const before = indexFor(seed, moment, bucket - 1, list.length);
        if (i === before) i = (i + 1) % list.length;
    }
    const name = taskTitle ? clip(taskTitle.trim(), short ? 20 : 32) : '';
    return list[i].replace('{task}', name);
};

/** Convenience: moment and line in one call. Returns '' when nothing should show. */
export const lineFor = (state, { seed, taskTitle, short } = {}) => {
    const moment = momentFor(state);
    if (!moment) return '';
    const total = Math.max(1, Number(state.duration) || 1) * MIN;
    const elapsed = state.mode === 'running' || state.mode === 'paused' ? Math.max(0, total - (Number(state.timeLeft) || 0)) : 0;
    return pickLine({ moment, seed, elapsed, taskTitle, short });
};
