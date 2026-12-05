/* Quiet hours: Windows notifications stay silent between two times. Pure; no React. */

const toMin = (hm) => {
    const [h, m] = String(hm || '0:0').split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
};

/** True when `now` is inside the quiet window (handles windows that cross midnight, e.g. 22:00 to 07:00). */
export const isQuietNow = (quiet, now = new Date()) => {
    if (!quiet?.enabled) return false;
    const from = toMin(quiet.from);
    const to = toMin(quiet.to);
    if (from === to) return false;
    const t = now.getHours() * 60 + now.getMinutes();
    return from < to ? t >= from && t < to : t >= from || t < to;
};

/** Read the saved quiet-hours setting without React (used by the platform layer). */
export const savedQuietNow = () => {
    try {
        const s = JSON.parse(localStorage.getItem('app-settings') || '{}');
        return isQuietNow(s.notifications?.quiet);
    } catch {
        return false;
    }
};
