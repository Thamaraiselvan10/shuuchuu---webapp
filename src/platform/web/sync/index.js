/* Cloud sync in the browser (SYNC-1 Step 4a-1), port of sync/index.cjs. The UI never syncs; it only asks (through
 * platform/index.js) and listens to events.
 *
 * createSync({ db, auth, emit }) -> controller:
 *   status() -> status, now() -> status, decide('merge'|'wipeLocal') -> status,
 *   signOut({ wipe, force }) -> { ok, status, auth } | { ok:false, error, status }
 *   setDiaryPassphrase(passphrase) -> { ok, created?, status } | { ok:false, error:{code,message}, status }
 *   clearDiaryPassphrase() -> status;  resetDiaryCloud() -> { ok, status } | { ok:false, error, status }
 *   getVaultConflict() -> { salt_pin, wrapped_pin, salt_rec, wrapped_rec, auto_lock_min, source: 'cloud'|'offer' } | null
 *                         ('cloud': the synced diary PIN this device did not take; 'offer': another device's PIN, published sealed, DIARY-9)
 *   resolveVaultConflict({ adopted?: 'cloud'|'offer' }) -> status (+ refused: true when a conflict appeared meanwhile)
 *   pushSettings(data, at) -> boolean;  getSettings() -> { data, updatedAt } | null;  deviceId() -> string | null
 *   nudge() (a local write happened), scheduler
 * Events (via emit): sync:status (status), sync:applied (string[] table names), sync:needsDecision ({ email }),
 *               sync:settings ({ data, updatedAt })
 * status = { state: 'off'|'synced'|'syncing'|'offline'|'error', pending, lastSyncedAt, error: {code,message}|null,
 *            diary: 'off'|'needsPassphrase'|'on', vaultConflict: boolean, vaultOffer: boolean, email, needsDecision } */
import { createEngine } from './engine.js';
import { createScheduler } from './scheduler.js';
import { createDefault } from './cloud.js';
import { mapCloudError } from './errors.js';
import { createDiary } from './diary.js';
import { createIdbKeyStorage } from './keystore.js';
import * as settings from './settings.js';

// Stand-in for util.inspect: Error objects stringify to '{}', so list their useful fields.
const inspect = (e) => {
    try {
        if (e && typeof e === 'object') return JSON.stringify({ name: e.name, message: e.message, code: e.code, status: e.status, details: e.details, hint: e.hint, ...e });
        return String(e);
    } catch { return String(e); }
};

export const createSync = async ({ db, auth, emit, cloud = createDefault(auth), diaryStorage = createIdbKeyStorage() }) => {
    const getUser = () => auth.getSyncSession();
    const initial = await diaryStorage.load();
    const diary = createDiary({ db, cloud, storage: diaryStorage, initial });
    const engine = createEngine({ db, cloud, getUser, diary });

    let status = { state: 'off', pending: 0, lastSyncedAt: null, error: null, diary: 'off', vaultConflict: false, vaultOffer: false, email: null, needsDecision: false };
    let enabledCache = engine.isEnabled();
    let lastKey = '';

    const send = (channel, payload) => emit(channel, payload);
    const set = (patch) => {
        const u = getUser();
        status = { ...status, ...patch, pending: engine.pending(), lastSyncedAt: engine.lastSyncedAt(), email: u?.email || null, diary: diary.status(u?.userId), vaultConflict: Boolean(diary.vaultConflict()), vaultOffer: Boolean(diary.vaultOffer()) };
        const key = JSON.stringify(status);
        if (key !== lastKey) { lastKey = key; send('sync:status', status); }
        return status;
    };

    const online = () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false);
    const visible = () => typeof document === 'undefined' || document.visibilityState === 'visible';

    const runCycle = async () => {
        if (!getUser()) { set({ state: 'off', error: null, needsDecision: false }); return { ok: true }; }
        if (!online()) { set({ state: 'offline', error: null }); return { ok: false }; }
        set({ state: 'syncing', error: null });
        try {
            const out = await engine.cycle();
            await diary.refreshOffer(); // web: opening an offer is async, so the sync status reads a cache refreshed here
            if (out.status === 'needsDecision') {
                const first = !status.needsDecision;
                set({ state: 'off', needsDecision: true });
                if (first) send('sync:needsDecision', { email: out.email });
                return { ok: true };
            }
            enabledCache = true;
            set({ state: 'synced', error: null, needsDecision: false });
            if (out.applied.length) send('sync:applied', out.applied);
            if (out.settings) send('sync:settings', settings.remote(db));
            return { ok: true };
        } catch (e) {
            const err = mapCloudError(e);
            // Log the real thing: some failures are thrown as plain objects or strings (no .message).
            if (err.code === 'other') console.warn('[sync] cycle failed:', inspect(e), e?.stack ? `\n${e.stack}` : '');
            set(err.code === 'offline' ? { state: 'offline', error: null } : { state: 'error', error: { code: err.code, message: err.message } });
            return { ok: false };
        }
    };

    // One cycle at a time, whoever asks (scheduler or sign-out flush).
    let inflight = null;
    const run = () => (inflight = inflight || runCycle().finally(() => { inflight = null; }));

    const scheduler = createScheduler({ run, isOnline: online, isVisible: visible });

    /** Session changed (sign in/out/refresh). */
    const onSession = () => {
        const u = getUser();
        if (u) {
            if (diary.heldFor() && diary.heldFor() !== u.userId) diary.clear(); // another account: its key is not ours
            scheduler.start(); scheduler.now(); set({}); return;
        }
        scheduler.stop();
        diary.clear(); // signed out: the diary key is removed from this device
        if (engine.isEnabled()) engine.stop({ wipe: false }); // signed out: keep the data, stop queuing
        enabledCache = false;
        set({ state: 'off', error: null, needsDecision: false });
    };

    const controller = {
        status: () => set({}),
        now() { scheduler.now(); return set({}); },
        decide(choice) {
            if (!status.needsDecision) return set({});
            engine.decide(choice);
            scheduler.now();
            return set({});
        },
        async signOut(payload) {
            const wipe = Boolean(payload && payload.wipe);
            if (wipe && getUser() && !(payload && payload.force) && diary.status(getUser().userId) !== 'on' && db.allRows('diary_entries').length > 0) {
                // The diary only travels with a passphrase; removing this device's data now would lose it for good.
                return { ok: false, error: { code: 'diaryNotSynced', message: 'Your diary is not saved to the cloud yet (no diary passphrase on this device). Set one first, or remove anyway.' }, status: set({}) };
            }
            if (wipe && getUser() && engine.pending() > 0 && !(payload && payload.force)) {
                // Last try to save waiting changes to the cloud before they are removed from this device.
                const r = await run();
                if (!r.ok || engine.pending() > 0) {
                    return { ok: false, error: { code: 'unsynced', message: 'Some changes have not reached the cloud yet. Connect and try again, or remove them anyway.' }, status: set({}) };
                }
            }
            scheduler.stop();
            for (let i = 0; i < 100 && scheduler.isRunning(); i++) await new Promise(r => setTimeout(r, 100)); // let a running cycle finish
            engine.stop({ wipe });
            enabledCache = false;
            const res = await auth.api.signOut(); // listener above then sees no session
            set({ state: 'off', error: null, needsDecision: false });
            if (wipe) send('sync:applied', ['*']);
            diary.clear();
            return { ok: true, status, auth: res && res.status };
        },
        async setDiaryPassphrase(passphrase) {
            const u = getUser();
            if (!u) return { ok: false, error: { code: 'auth', message: 'Sign in first.' }, status: set({}) };
            try {
                const res = await diary.setPassphrase(u.userId, passphrase);
                if (res.ok) { set({}); scheduler.now(); }
                return { ...res, status: set({}) };
            } catch (e) {
                const err = mapCloudError(e);
                return { ok: false, error: { code: err.code, message: err.message }, status: set({}) };
            }
        },
        clearDiaryPassphrase() { diary.clear(); return set({}); },
        async resetDiaryCloud() {
            if (!getUser()) return { ok: false, error: { code: 'auth', message: 'Sign in first.' }, status: set({}) };
            try { await diary.resetCloud(); return { ok: true, status: set({}) }; } catch (e) {
                const err = mapCloudError(e);
                return { ok: false, error: { code: err.code, message: err.message }, status: set({}) };
            }
        },
        getVaultConflict() {
            const pick = (v, source) => ({ salt_pin: v.salt_pin, wrapped_pin: v.wrapped_pin, salt_rec: v.salt_rec, wrapped_rec: v.wrapped_rec, auto_lock_min: v.auto_lock_min, source });
            const c = diary.vaultConflict();
            if (c) return pick(c, 'cloud');
            const o = diary.vaultOffer();
            return o ? pick(o, 'offer') : null;
        },
        async resolveVaultConflict(opts) {
            const adopted = opts && opts.adopted === 'offer' ? 'offer' : 'cloud';
            const done = diary.resolveVaultConflict({ adopted });
            if (done) { await diary.refreshOffer(); scheduler.now(); }
            return done ? set({}) : { ...set({}), refused: true };
        },
        pushSettings(data, at) {
            const queued = settings.queue(db, data, at);
            if (queued && getUser()) scheduler.nudge();
            return queued;
        },
        getSettings: () => settings.remote(db),
        deviceId: () => db.getSyncState('device_id'),
        /** A local write went through dbQuery: sync soon. Cheap when sync is off. */
        nudge: () => { if (enabledCache || getUser()) scheduler.nudge(); },
        scheduler,
    };

    auth.onSessionChange(onSession);
    if (getUser()) { scheduler.start(); } else if (engine.isEnabled()) { engine.stop({ wipe: false }); enabledCache = false; }
    set({});

    // Browser stand-ins for the desktop's network poll / visible-window checks (main.js has no focus triggers of its own):
    // coming back online or returning to the tab syncs soon. Both are cheap no-ops while signed out.
    if (typeof window !== 'undefined' && window.addEventListener) {
        window.addEventListener('online', () => { if (getUser()) scheduler.now(); });
    }
    if (typeof document !== 'undefined' && document.addEventListener) {
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && getUser()) scheduler.nudge(); });
    }

    return controller;
};
