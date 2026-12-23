/*
 * TASK-24: working hours from Settings > Calendar ("HH:MM" strings), shared by the Dashboard,
 * Arrival, the Garden and the Tasks nudges. An end at or before the start means the work day
 * runs past midnight (09:00 to 01:00 ends at 1 AM tomorrow), so the end comes back as minutes
 * after today's midnight, which can be more than 1440.
 */

export const hmToMin = (s, fallback = null) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || ''));
    if (!m) return fallback;
    const h = Number(m[1]), min = Number(m[2]);
    if (h > 24 || min > 59) return fallback;
    return h * 60 + min;
};

/** Minutes from today's midnight to the end of the work day; over 1440 when it ends after midnight. */
export const workEndMinutes = (workEnd, workStart = '09:00', fallback = 18 * 60) => {
    const end = hmToMin(workEnd, null);
    if (end == null) return fallback;
    const start = hmToMin(workStart, 9 * 60);
    return end <= start ? end + 1440 : end;
};
