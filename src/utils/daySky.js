/*
 * DASH-4: Living sky. Pure rules for the Today hero landscape (no React, no DB).
 * Brief: docs/phase-one/briefs/dashboard-living-sky.md (4.2).
 * Imports workHours.js with the .js extension so scripts/check-day-sky.mjs can run it in Node.
 */
import { hmToMin, workEndMinutes } from './workHours.js';

export const SKY_PHASES = ['dawn', 'day', 'dusk', 'night'];

const minutesOf = (now) => {
    const d = now instanceof Date ? now : new Date(now);
    return d.getHours() * 60 + d.getMinutes();
};

const clamp01 = (x) => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);

/** Sky colour by the clock: night 21:00-04:59, dawn 05:00-07:59, day 08:00-17:29, dusk 17:30-20:59. */
export const skyPhase = (now = new Date()) => {
    const t = minutesOf(now);
    if (t < 5 * 60) return 'night';
    if (t < 8 * 60) return 'dawn';
    if (t < 17 * 60 + 30) return 'day';
    if (t < 21 * 60) return 'dusk';
    return 'night';
};

/** Short hour label for the arc and the day timeline: "9a" / "6p" on a 12 h clock, "09" / "18" on 24 h. */
export const hourLabelOf = (m, hour12 = true) => {
    const h = Math.floor(m / 60) % 24;
    if (!hour12) return String(h).padStart(2, '0');
    return `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? 'a' : 'p'}`;
};

/**
 * Where the sun or moon sits. Inside working hours: p = progress through the work day (0..1), inWork true.
 * Outside: p = progress through the rest window (work end -> next work start), inWork false.
 * TASK-24: an end at or before the start runs past midnight; in the small hours before that end, add 1440 to now.
 * body: 'moon' when skyPhase is night, else 'sun'.
 * Returns { p, inWork, body, startMin, endMin, startLabel, endLabel }.
 */
export const dayArc = ({ now = new Date(), workStart = '09:00', workEnd = '18:00', hour12 = true } = {}) => {
    const start = hmToMin(workStart, 540);
    const end = workEndMinutes(workEnd, workStart);
    let t = minutesOf(now);
    if (end > 1440 && t < end - 1440) t += 1440;

    let p;
    let inWork;
    if (t >= start && t < end) {
        p = (t - start) / (end - start);
        inWork = true;
    } else {
        const rest = start + 1440 - end;
        let r = t - end;
        while (r < 0) r += 1440;
        p = rest > 0 ? clamp01(r / rest) : 0;
        inWork = false;
    }

    return {
        p: clamp01(p),
        inWork,
        body: skyPhase(now) === 'night' ? 'moon' : 'sun',
        startMin: start,
        endMin: end,
        startLabel: hourLabelOf(start, hour12),
        endLabel: hourLabelOf(end, hour12),
    };
};
