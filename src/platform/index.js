/**
 * Platform layer (web implementation).
 *
 * Pages, contexts and services import from here instead of touching browser storage, auth or sync directly.
 * Same export names and return shapes as the desktop (Electron) build, so the rest of the app does not change.
 * Desktop-only features report themselves as unavailable through `capabilities` and the no-op exports below.
 */

import db from './web/database.js';
import * as authMod from './web/auth.js';
import { createSync } from './web/sync/index.js';
import { on, emit } from './web/events.js';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from '../config/cloud.js';
import { savedQuietNow } from '../utils/quietHours';
import { version as APP_VERSION } from '../../package.json';

/* ---------- Boot ---------- */

let dbReady = null;
let syncReady = Promise.resolve(null);
let syncCtl = null;

const boot = () => {
    if (!dbReady) {
        dbReady = db.init();
        authMod.init();
        syncReady = dbReady
            .then(() => createSync({ db, auth: authMod, emit }))
            .then((c) => (syncCtl = c))
            .catch((e) => { console.error('Sync could not start (the app works without it):', e); return null; });
        document.addEventListener('visibilitychange', () => { if (document.hidden) { db.flush(); emit('app-hidden'); } });
        window.addEventListener('pagehide', () => db.flush());
        navigator.storage?.persist?.().catch(() => {});
    }
    return dbReady;
};

// Nothing touches window/indexedDB at import time when they are missing (Node check scripts import this file).
if (typeof window !== 'undefined' && typeof indexedDB !== 'undefined') boot();

const noop = () => {};

/* ---------- Capabilities ---------- */

/** True when running inside the desktop shell. Never true on the web. */
export const isDesktop = () => false;

/** What this build can do. UI hides desktop-only controls by checking these. */
export const capabilities = {
    miniTimer: false,
    captureHotkey: false,
    launchAtLogin: false,
    openDataFolder: false,
    alwaysOnTop: false,
    tray: false,
    localDatabase: true,
    accounts: Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY),
    backup: true,
    nativeNotifications: typeof window !== 'undefined' && 'Notification' in window,
};

/**
 * Only one tab may own the local database at a time. Resolves true when this tab got the lock (or when the
 * browser has no Web Locks), false when another tab already holds it.
 */
export const claimSingleTab = () => new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.locks?.request) { resolve(true); return; }
    try {
        navigator.locks
            .request('shuuchuu-db', { ifAvailable: true }, (lock) => {
                if (!lock) { resolve(false); return null; }
                resolve(true);
                return new Promise(() => {}); // hold the lock for the life of the tab
            })
            .catch(() => resolve(true));
    } catch { resolve(true); }
});

/** True when onboarding and Arrival should behave like a development build (nothing starts by itself). */
export const isDevBuild = () => Boolean(import.meta.env.DEV);

/* ---------- Database ---------- */

/** Run a SQL statement against the local SQLite database. */
export const dbQuery = async (sql, params = []) => {
    await boot();
    // The sync queue and sync state belong to the sync engine. The app screens must not read or write them.
    if (/\bsync_(outbox|state)\b/i.test(String(sql))) throw new Error('That table is not available to the app screens.');
    const result = await db.query(sql, params);
    if (syncCtl && /^\s*(insert|update|delete|replace|commit)\b/i.test(String(sql))) syncCtl.nudge(); // sync soon after a write
    return result;
};

/* ---------- Notifications ---------- */

/**
 * Show a browser notification. Silent during the user's quiet hours (Settings > Notifications)
 * unless `payload.force` is set (test button). Asks for permission only when `force` is set.
 */
export const sendNativeNotification = (payload) => {
    if (!payload?.force && savedQuietNow()) return;
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const { title, body, route } = payload || {};
    const show = () => {
        try {
            const n = new Notification(title, { body, icon: '/favicon.svg' });
            n.onclick = () => {
                window.focus();
                n.close();
                if (route) emit('navigate', route);
            };
        } catch { /* some browsers only allow notifications from a service worker */ }
    };
    if (Notification.permission === 'granted') show();
    else if (payload?.force && Notification.permission === 'default') {
        Promise.resolve(Notification.requestPermission()).then((p) => { if (p === 'granted') show(); }).catch(() => {});
    }
};

/* ---------- Settings: data, backup, startup (Settings > Privacy & data, General) ---------- */

/** Everything stored in the renderer (profile, settings, theme, ...) that a backup should carry. */
export const BACKUP_LOCAL_KEYS = [
    'user-profile', 'app-settings', 'theme', 'accent', 'accent_custom', 'task_categories_v2',
    'focus_daily_goal', 'focus_history', 'focus_parking_lot', 'habits_intro_seen', 'shuuchuu_user',
];

const readLocal = () => Object.fromEntries(BACKUP_LOCAL_KEYS.map(k => [k, localStorage.getItem(k)]).filter(([, v]) => v !== null));

/** Download a backup file. Resolves { saved, filePath?, rows? }. */
export const backupData = async () => {
    try {
        await boot();
        const tables = await db.exportAll();
        const payload = {
            app: 'shuuchuu',
            format: 1,
            appVersion: APP_VERSION,
            createdAt: new Date().toISOString(),
            tables,
            local: readLocal(),
        };
        const name = `shuuchuu-backup-${new Date().toISOString().slice(0, 10)}.json`;
        const url = URL.createObjectURL(new Blob([JSON.stringify(payload)], { type: 'application/json' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        const rows = Object.values(tables).reduce((n, r) => n + (r?.length || 0), 0);
        return { saved: true, filePath: name, rows };
    } catch (e) {
        return { saved: false, error: e?.message || 'The backup could not be created.' };
    }
};

const pickJsonFile = () => new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.style.display = 'none';
    input.addEventListener('change', () => { resolve(input.files?.[0] || null); input.remove(); });
    input.addEventListener('cancel', () => { resolve(null); input.remove(); });
    document.body.appendChild(input);
    input.click();
});

/** Restore from a backup file the user chooses. A safety copy is made first. Resolves { restored, ... }. */
export const restoreData = async () => {
    const file = await pickJsonFile();
    if (!file) return { restored: false };
    let data;
    try {
        data = JSON.parse(await file.text());
    } catch {
        return { restored: false, error: 'That file could not be read as a backup.' };
    }
    // New format has { app, tables, local }; the old format was the plain { table: rows } object.
    const tables = data && data.tables ? data.tables : data;
    try {
        await boot();
        const { counts, safetyCopy } = await db.importAll(tables);
        await db.flush();
        const rows = Object.values(counts || {}).reduce((a, b) => a + b, 0);
        const local = data?.local || null;
        if (local) {
            const restored = [];
            Object.entries(local).forEach(([k, v]) => { if (BACKUP_LOCAL_KEYS.includes(k) && typeof v === 'string') { localStorage.setItem(k, v); restored.push(k); } });
            // SYNC-2: a restored value counts as a change made now, so the cloud copy (syncedStore) does not undo it.
            try {
                const at = JSON.parse(localStorage.getItem('syncedStore:at')) || {};
                const t = new Date().toISOString();
                restored.forEach(k => { at[k] = t; });
                localStorage.setItem('syncedStore:at', JSON.stringify(at));
            } catch { /* storage unavailable */ }
        }
        return { restored: true, rows, safetyCopy: safetyCopy || 'browser', local };
    } catch (e) {
        return { restored: false, error: e?.message || 'Restore failed. Your data was not changed.' };
    }
};

export const openDataFolder = () => {};
export const getStorageInfo = async () => {
    try { await boot(); return db.storageInfo() || null; } catch { return null; }
};
export const getAppVersion = async () => APP_VERSION;
export const getLaunchAtLogin = async () => ({ supported: false, enabled: false });
export const setLaunchAtLogin = async () => ({ supported: false, enabled: false });

/* ---------- Floating mini timer (desktop only) ---------- */

export const isMiniTimerWindow = () => false;
export const setMiniTimer = async () => false;
export const getMiniTimerOpen = async () => false;
export const onMiniTimerChange = () => noop;
export const publishTimerState = () => {};
export const getTimerState = async () => null;
export const onTimerState = () => noop;
export const sendMiniCommand = () => {};
export const onMiniCommand = () => noop;

/**
 * Save text to a file the user chooses. On the web this is always a download. Resolves { saved, filePath? }.
 */
export const saveTextFile = async ({ defaultName, content, mime = 'text/plain' }) => {
    const url = URL.createObjectURL(new Blob([content], { type: mime }));
    const a = document.createElement('a');
    a.href = url;
    a.download = defaultName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { saved: true };
};

/** A notification was clicked and wants a page opened. Returns an unsubscribe. */
export const onNavigate = (callback) => on('navigate', callback);

/** Tab hidden (Diary auto-lock). Returns an unsubscribe. */
export const onAppHidden = (callback) => on('app-hidden', callback);

/* ---------- Quick capture (desktop only) ---------- */

export const isCaptureWindow = () => false;
export const setCaptureHotkey = async () => false;
export const closeCaptureWindow = () => {};
export const notifyNotesChanged = () => {};
export const onNotesChanged = () => noop;
export const onCaptureOpen = () => noop;

/** Generic native call. Nothing to call on the web. */
export const invokeNative = async () => undefined;

/* ---------- Accounts (AUTH-1) ---------- */

const AUTH_UNAVAILABLE = {
    ok: false,
    error: {
        code: 'unavailable',
        message: authMod.MESSAGES?.unavailable || 'Accounts are not available right now. Your data is safe on this device.',
    },
};
const authCall = async (name, payload) => {
    try {
        const fn = authMod.api?.[name];
        if (typeof fn !== 'function') return AUTH_UNAVAILABLE;
        return await fn(payload);
    } catch { return AUTH_UNAVAILABLE; }
};

/** True when accounts can work here (Supabase is configured). */
export const authAvailable = () => capabilities.accounts;

/**
 * Account calls. Each resolves { ok: true, ... } or { ok: false, error: { code, message } } and never throws.
 * The app only learns { signedIn, email, userId }.
 */
export const auth = {
    signUp: (email, password) => authCall('signUp', { email, password }),
    verifySignup: (email, token) => authCall('verifySignup', { email, token }),
    resendSignup: (email) => authCall('resendSignup', { email }),
    signIn: (email, password) => authCall('signIn', { email, password }),
    forgot: (email) => authCall('forgot', { email }),
    verifyRecovery: (email, token) => authCall('verifyRecovery', { email, token }),
    setNewPassword: (password) => authCall('setNewPassword', { password }),
    signOut: (keepLocalData = true) => authCall('signOut', { keepLocalData }),
    status: async () => {
        const off = { signedIn: false, email: null, userId: null, resendSeconds: 60 };
        try {
            const fn = authMod.api?.status;
            if (typeof fn !== 'function') return off;
            return await fn();
        } catch { return off; }
    },
};

/** Account signed in, signed out or changed. Returns an unsubscribe. */
export const onAuthChanged = (callback) => on('auth:changed', callback);

/* ---------- Cloud sync (SYNC-1) ---------- */

const SYNC_OFF = { state: 'off', pending: 0, lastSyncedAt: null, error: null, diary: 'off', vaultConflict: false, email: null, needsDecision: false };
const SYNC_UNAVAILABLE = { ok: false, error: { code: 'unavailable', message: 'Sync is not available right now.' } };
const SYNC_UNKNOWN = { ok: false, error: { code: 'unknown', message: 'Something went wrong.' } };

// Resolve the controller (or null when sync could not start).
const ctl = async () => { if (typeof window === 'undefined') return null; await boot().catch(() => {}); return syncReady; };

export const sync = {
    /** { state: 'off'|'synced'|'syncing'|'offline'|'error', pending, lastSyncedAt, error: {code,message}|null, diary, email, needsDecision } */
    status: async () => {
        try { const c = await ctl(); return c ? await c.status() : SYNC_OFF; } catch { return SYNC_OFF; }
    },
    now: async () => {
        try { const c = await ctl(); return c ? await c.now() : SYNC_OFF; } catch { return SYNC_OFF; }
    },
    /** Answer to "needsDecision": 'merge' (keep both) or 'wipeLocal' (remove this device's data first). */
    decide: async (choice) => {
        try { const c = await ctl(); return c ? await c.decide(choice) : SYNC_OFF; } catch { return SYNC_OFF; }
    },
    /** Sign out of the account and stop syncing. wipe: also remove the synced data from this device. force: go on even if changes or the diary are not in the cloud. Resolves { ok, ... }. */
    signOut: async ({ wipe = false, force = false } = {}) => {
        try {
            const c = await ctl();
            if (!c) return SYNC_UNAVAILABLE;
            return await c.signOut(force ? { wipe, force: true } : { wipe });
        } catch { return SYNC_UNKNOWN; }
    },
    /** Diary sync passphrase. Resolves { ok, created?, status } or { ok:false, error:{ code, message } }. */
    setDiaryPassphrase: async (passphrase) => {
        try { const c = await ctl(); return c ? await c.setDiaryPassphrase(passphrase) : SYNC_UNAVAILABLE; } catch { return SYNC_UNKNOWN; }
    },
    /** Forget the diary passphrase on this device (the diary stops syncing here; nothing is deleted). Resolves the status. */
    clearDiaryPassphrase: async () => {
        try { const c = await ctl(); return c ? await c.clearDiaryPassphrase() : SYNC_OFF; } catch { return SYNC_OFF; }
    },
    /** Forgot the passphrase: delete the cloud copy of the diary (ask the person to confirm first). The local diary stays. */
    resetDiaryCloud: async () => {
        try { const c = await ctl(); return c ? await c.resetDiaryCloud() : SYNC_UNAVAILABLE; } catch { return SYNC_UNKNOWN; }
    },
    /** The synced diary PIN record this device did not take because it has its own PIN-locked entries (or null). */
    getVaultConflict: async () => {
        try { const c = await ctl(); return c ? await c.getVaultConflict() : null; } catch { return null; }
    },
    /** This device adopted the synced diary PIN (or dismissed it): stop holding back its own vault. Resolves the status. */
    resolveVaultConflict: async () => {
        try { const c = await ctl(); return c ? await c.resolveVaultConflict() : SYNC_OFF; } catch { return SYNC_OFF; }
    },
    /** Hand the syncable settings to the sync engine. `data` has no device-only keys; `at` is an ISO time. */
    pushSettings: async (data, at) => {
        try { const c = await ctl(); return c ? Boolean(await c.pushSettings(data, at)) : false; } catch { return false; }
    },
    /** Newest settings payload from the cloud: { data, updatedAt } or null. */
    getSettings: async () => {
        try { const c = await ctl(); return c ? ((await c.getSettings()) || null) : null; } catch { return null; }
    },
};

/** This device's sync device id (reward ledger chains are per device). */
export const deviceId = async () => {
    try { await boot(); return db.getSyncState('device_id') || null; } catch { return null; }
};

/** Settings from another device arrived: callback({ data, updatedAt }). Returns an unsubscribe. */
export const onSyncSettings = (callback) => on('sync:settings', callback);
/** Status changed. Returns an unsubscribe. */
export const onSyncStatus = (callback) => on('sync:status', callback);
/** Data from the cloud was applied: callback(tableNames). Reload what you show. Returns an unsubscribe. */
export const onSyncApplied = (callback) => on('sync:applied', callback);
/** First sync on a device that holds another account's data: callback({ email }). Returns an unsubscribe. */
export const onSyncNeedsDecision = (callback) => on('sync:needsDecision', callback);
