import { dbQuery, onSyncApplied } from '../platform';

/*
 * SYNC-2: small personal state that must follow the person to every device (profile, theme, task lists, focus goal...).
 *
 * Each allow-listed key lives in two places:
 *   - localStorage, read synchronously so the first paint is right (get / getRaw);
 *   - an app_meta row named `state:<key>`. app_meta syncs per row, last write wins by updated_at (SYNC-1).
 * Local change times are kept in localStorage under `syncedStore:at` (key -> ISO time). A key that has no local time
 * counts as old (never edited on this PC), so a cloud value wins over it; a value that only exists here is uploaded
 * once with the oldest possible time, so it can never beat a real edit made on another device.
 * When the cloud applies app_meta rows (sync:applied), the rows are re-read, localStorage is updated and subscribers
 * are told, so open screens update without a restart.
 *
 * Stays local on purpose (not in SYNCED_KEYS): the running timer (focus_isActive, focus_mode, focus_endTime,
 * focus_timeLeft, focus_session_start, focus_session_type), window and dock layout, task window prefs,
 * per-day UI memory (dismissed nudges, "hidden for today"), list/view layouts, Arrival clocks, game snapshots, and
 * the settings that settingsSync.js keeps device-only (shortcuts, music paths, aiEndpoint, sidebar.pinned).
 *
 * Portable: only platform.dbQuery and platform.onSyncApplied are used. A web build can swap those two functions.
 */

export const SYNCED_KEYS = [
    'user-profile',
    'theme', 'accent', 'accent_custom',
    'task_categories_v2', 'task_categories_hidden_v1',
    'focus_daily_goal', 'focus_duration', 'focus_history', 'focus_parking_lot',
    'calendar_create_kind', 'calendar_quick_kind', 'calendar_plan_dismissed',
    'habits_intro_seen', 'habits_ideas_collapsed', 'habits_cards_hidden',
    'wellness_checkin', 'wellness_tried', 'evening_routine',
    'garden_album', // GAME-5: pressed-flower album
    'goal_vehicles', // GOAL-6: { [goalId]: vehicle id } the little vehicle that rides a goal's milestone road
];

export const ROW_PREFIX = 'state:';
const AT_KEY = 'syncedStore:at';
export const EPOCH = '1970-01-01T00:00:00.000Z';

const ts = (s) => { const n = Date.parse(s); return Number.isFinite(n) ? n : 0; };

/** Keys whose two copies are merged instead of one replacing the other. */
const MERGERS = {
    // GAME-5: [{ id, species, variant, pressedAt, plantId }]: union by id so two PCs never lose a pressed flower.
    garden_album: (a, b) => {
        try {
            const byId = new Map();
            [...JSON.parse(a), ...JSON.parse(b)].forEach(p => { if (p && p.id && !byId.has(p.id)) byId.set(p.id, p); });
            return JSON.stringify([...byId.values()].sort((x, y) => (String(x.pressedAt) < String(y.pressedAt) ? -1 : 1)).slice(-300));
        } catch { return b; }
    },
    // [{ date, minutes }]: per day, the larger total wins (two PCs that both focused today must not lose minutes).
    focus_history: (a, b) => {
        try {
            const byDate = new Map();
            [...JSON.parse(a), ...JSON.parse(b)].forEach(h => {
                if (!h || !h.date) return;
                const cur = byDate.get(h.date);
                if (!cur || (Number(h.minutes) || 0) > (Number(cur.minutes) || 0)) byDate.set(h.date, h);
            });
            return JSON.stringify([...byDate.values()].sort((x, y) => (x.date < y.date ? -1 : 1)));
        } catch { return b; }
    },
};

const safeStorage = () => {
    try { if (typeof localStorage !== 'undefined') return localStorage; } catch { /* storage unavailable */ }
    const m = new Map();
    return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); } };
};

export function createSyncedStore({
    storage = safeStorage(), query = dbQuery, onApplied = onSyncApplied, now = () => new Date().toISOString(),
    keys = SYNCED_KEYS, flushDelay = 400,
} = {}) {
    const allowed = new Set(keys);
    const subs = new Map(); // key -> Set(cb)
    const pending = new Set(); // keys waiting to be written to app_meta
    let timer = null;
    let started = false;
    let off = null;

    const readAt = () => { try { return JSON.parse(storage.getItem(AT_KEY)) || {}; } catch { return {}; } };
    const setAt = (k, v) => { const a = readAt(); a[k] = v; storage.setItem(AT_KEY, JSON.stringify(a)); };

    const notify = (key, remote) => {
        const raw = storage.getItem(key);
        (subs.get(key) || []).forEach(cb => { try { cb({ key, raw, remote }); } catch { /* one bad listener must not stop the rest */ } });
    };

    const upsert = async (k) => {
        const raw = storage.getItem(k);
        if (raw === null) return;
        const at = readAt()[k] || EPOCH;
        await query('INSERT OR REPLACE INTO app_meta (key, value, updated_at) VALUES (?, ?, ?)', [ROW_PREFIX + k, raw, at]);
    };

    const flush = async () => {
        if (timer) { clearTimeout(timer); timer = null; }
        const list = [...pending];
        pending.clear();
        for (const k of list) { try { await upsert(k); } catch { pending.add(k); } }
    };
    const queue = (k) => {
        pending.add(k);
        if (!timer) timer = setTimeout(() => { timer = null; flush(); }, flushDelay);
    };

    const getRaw = (k) => storage.getItem(k);
    // `defaultRaw`: the value a screen starts with. Writing it while nothing is stored yet is not an edit (it would
    // otherwise beat a real value that is still on its way from the cloud).
    const setRaw = (k, raw, defaultRaw) => {
        if (!allowed.has(k)) { storage.setItem(k, raw); return; }
        const cur = storage.getItem(k);
        if (cur === raw) return; // no change: never bump the time (screens write their state on every mount)
        if (cur === null && defaultRaw !== undefined && raw === defaultRaw) return;
        storage.setItem(k, raw);
        setAt(k, now());
        queue(k);
        notify(k, false);
    };
    const get = (k, fallback = null) => {
        const raw = storage.getItem(k);
        if (raw === null) return fallback;
        try { return JSON.parse(raw); } catch { return raw; }
    };
    const set = (k, value, defaultValue) => {
        const str = (v) => (typeof v === 'string' ? v : JSON.stringify(v));
        setRaw(k, str(value), defaultValue === undefined ? undefined : str(defaultValue));
    };

    /** Pull every state:* row once and reconcile with localStorage. Resolves the keys changed from the cloud. */
    const refresh = async () => {
        let rows;
        try { rows = await query("SELECT key, value, updated_at FROM app_meta WHERE key LIKE 'state:%'"); } catch { return []; }
        if (!Array.isArray(rows)) return [];
        const byKey = new Map(rows.filter(r => r && typeof r.key === 'string').map(r => [r.key.slice(ROW_PREFIX.length), r]));
        const at = readAt();
        const changed = [];
        for (const k of allowed) {
            const row = byKey.get(k);
            const local = storage.getItem(k);
            if (row && typeof row.value === 'string') {
                const rowAt = row.updated_at || EPOCH;
                if (local === row.value) { if (!at[k]) setAt(k, rowAt); continue; }
                const merge = MERGERS[k];
                if (merge && local !== null) {
                    const merged = merge(local, row.value);
                    if (merged !== row.value) {
                        // The merged copy must outrank the cloud row even if this PC's clock runs behind.
                        const t = ts(now()) > ts(rowAt) ? now() : new Date(ts(rowAt) + 1).toISOString();
                        storage.setItem(k, merged); setAt(k, t); queue(k);
                        if (merged !== local) changed.push(k);
                        continue;
                    }
                }
                if (local === null || !at[k] || ts(rowAt) > ts(at[k])) {
                    storage.setItem(k, row.value); setAt(k, rowAt); changed.push(k); // the cloud copy is newer (or ours was never edited)
                } else if (ts(at[k]) > ts(rowAt)) {
                    queue(k); // ours is newer: send it
                }
            } else if (local !== null) {
                if (!at[k]) setAt(k, EPOCH); // first run: upload what was only in localStorage, as the oldest copy
                queue(k);
            }
        }
        changed.forEach(k => notify(k, true));
        return changed;
    };

    const subscribe = (k, cb) => {
        if (!subs.has(k)) subs.set(k, new Set());
        subs.get(k).add(cb);
        return () => subs.get(k)?.delete(cb);
    };

    const start = () => {
        if (started) return;
        started = true;
        refresh();
        off = onApplied((tables) => {
            if (Array.isArray(tables) && (tables.includes('app_meta') || tables.includes('*'))) refresh();
        });
        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
        }
    };
    const stop = () => { started = false; if (off) off(); off = null; };

    return { has: k => allowed.has(k), getRaw, setRaw, get, set, subscribe, refresh, flush, start, stop };
}

export const syncedStore = createSyncedStore();
if (typeof window !== 'undefined') syncedStore.start();

/** JSON helpers for pages that keep small prefs: synced keys go through the store, the rest stay in localStorage. */
export const readPref = (key, fallback) => {
    if (syncedStore.has(key)) return syncedStore.get(key, fallback);
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
};
export const writePref = (key, value, defaultValue) => {
    if (syncedStore.has(key)) { syncedStore.set(key, value, defaultValue); return; }
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ }
};
