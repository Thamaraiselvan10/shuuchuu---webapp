// WEB-ONLY. Tiny external stores for Tasks UI memory, so a sheet (rendered outside the screen tree) and the screen stay in step.
// MIRRORS src/components/TaskWindow.jsx @ 0102ed4  (PREFS_KEY, DEFAULT_PREFS, loadPrefs/savePrefs, FILTER_GROUPS, STATUS_META)
// Same localStorage keys as the desktop (task_window_prefs_v2, isContentBlurred): a desktop and a phone share their view memory.
import { useSyncExternalStore } from 'react';

export const PREFS_KEY = 'task_window_prefs_v2';
export const DEFAULT_PREFS = { view: 'board', sort: 'smart', reversed: false, status: 'open', priority: 'any', due: 'any' };
export const FOCUS_WINDOW_NAME = "Today's Focus"; // the desktop id of the Today's Focus board; the phone opens it as a category screen

export const STATUS_META = {
    pending: { label: 'To do', next: 'In progress' },
    progress: { label: 'In progress', next: 'Done' },
    completed: { label: 'Done', next: 'To do' },
};

export const FILTER_GROUPS = [
    { key: 'status', label: 'Status', views: ['cards', 'list'], options: [['open', 'Open'], ['all', 'All'], ['pending', 'To do'], ['progress', 'In progress'], ['completed', 'Done']] },
    { key: 'priority', label: 'Priority', options: [['any', 'Any'], [2, 'High'], [1, 'Medium'], [0, 'Low']] },
    { key: 'due', label: 'Due', options: [['any', 'Any'], ['overdue', 'Overdue'], ['today', 'Today'], ['week', 'Next 7 days'], ['none', 'No date']] },
];

/* ---------- prefs per category ---------- */
const prefsCache = new Map();
const prefsSubs = new Set();

const loadPrefs = (id) => {
    try {
        const all = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
        return { ...DEFAULT_PREFS, ...(all[id] || {}) };
    } catch {
        return { ...DEFAULT_PREFS };
    }
};
const savePrefs = (id, prefs) => {
    try {
        const all = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
        all[id] = prefs;
        localStorage.setItem(PREFS_KEY, JSON.stringify(all));
    } catch { /* storage unavailable: preferences just won't persist */ }
};

const getPrefs = (id) => {
    if (!prefsCache.has(id)) prefsCache.set(id, loadPrefs(id));
    return prefsCache.get(id);
};
const setPrefs = (id, patch) => {
    const next = { ...getPrefs(id), ...patch };
    prefsCache.set(id, next);
    savePrefs(id, next);
    prefsSubs.forEach((f) => f());
};
const subscribePrefs = (f) => { prefsSubs.add(f); return () => prefsSubs.delete(f); };

/** [prefs, update(patch)] for one category (or Today's Focus). */
export function useTaskPrefs(id) {
    const prefs = useSyncExternalStore(subscribePrefs, () => getPrefs(id));
    return [prefs, (patch) => setPrefs(id, patch)];
}

/* ---------- content blur (the desktop "blur the page behind" toggle, kept as "Hide task text") ---------- */
const BLUR_KEY = 'isContentBlurred';
const blurSubs = new Set();
let blurVal = null;
const readBlur = () => {
    if (blurVal === null) {
        try { blurVal = JSON.parse(localStorage.getItem(BLUR_KEY) || 'false') === true; } catch { blurVal = false; }
    }
    return blurVal;
};
export const setContentBlur = (on) => {
    blurVal = !!on;
    try { localStorage.setItem(BLUR_KEY, JSON.stringify(blurVal)); } catch { /* ignore */ }
    blurSubs.forEach((f) => f());
};
export function useContentBlur() {
    const on = useSyncExternalStore((f) => { blurSubs.add(f); return () => blurSubs.delete(f); }, readBlur);
    return [on, setContentBlur];
}
