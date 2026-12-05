/* One sync cycle (SYNC-1 Step 4a-1): push local changes, then pull the cloud's. No Electron in here, so
 * scripts/check-sync-engine.mjs can run two "devices" against a fake cloud.
 *
 *   createEngine({ db, cloud, getUser, diary })   getUser() -> { userId, email } | null; diary = sync/diary.js (optional)
 *   engine.cycle()    -> { status: 'ok', pushed, applied: [tables], settings: boolean } | { status: 'needsDecision', email }
 *                        throws SyncError (offline | auth | unreachable | other)
 *   engine.decide(choice)   'merge' | 'wipeLocal' (answer to needsDecision; the next cycle uses it)
 *   engine.stop({ wipe })   sync off for this PC: enabled = 0 (and with wipe, synced rows + outbox are removed)
 *   engine.pending()        changes waiting to be uploaded
 */
import { SyncError } from './errors.js';
import { syncedTables } from './tables.js';
import * as settings from './settings.js';
import { pushOutbox, pushAll, pendingEntries } from './push.js';
import { pullAll, writeCursors } from './pull.js';

// Stand-in for util.inspect: Error objects stringify to '{}', so list their useful fields.
const inspect = (e) => {
    try {
        if (e && typeof e === 'object') return JSON.stringify({ name: e.name, message: e.message, code: e.code, status: e.status, details: e.details, hint: e.hint, ...e });
        return String(e);
    } catch { return String(e); }
};

export const createEngine = ({ db, cloud, getUser, diary = null }) => {
    let decision = null; // 'merge' | 'wipeLocal' once the person answered

    const bulkDone = () => { try { return new Set(JSON.parse(db.getSyncState('bulk_pushed') || '[]')); } catch { return new Set(); } };
    const setBulk = (set) => db.setSyncState('bulk_pushed', JSON.stringify([...set]));

    /** First sync of this account on this PC. Resets what "already uploaded/pulled" means. */
    const begin = (user, userChanged) => {
        if (userChanged && decision === 'wipeLocal') db.wipeSynced();
        // Deletes recorded while signed out belong to the previous account: drop them. (Same user: they are pushed.)
        if (userChanged) {
            db.clearOutbox([...db.pendingMap().values()].filter(e => e.op === 'delete').flatMap(e => e.ids));
            settings.forget(db);
            db.setSyncState('user_id', user.userId);
        }
        writeCursors(db, {});
        setBulk(new Set());
        db.setSyncState('user_id', user.userId); // from now on deletes made while signed out are remembered
        db.setSyncState('enabled', '1'); // from here on edits are queued, so nothing made during the upload is lost
    };

    /** What the diary may do this cycle: only once this device holds the key for this account. */
    const ctxFor = (user) => ({
        diaryReady: Boolean(diary && user && diary.ready(user.userId)),
        codec: diary ? diary.codec : null,
        vaultHold: Boolean(diary && diary.vaultConflict()),
    });

    // Diagnostics: tag which stage failed, so a thrown non-Error (no .message) still says where it came from.
    const stage = async (name, fn) => {
        try { return await fn(); } catch (e) {
            if (e instanceof SyncError && e.code !== 'other') throw e;
            const w = new Error(`[${name}] ${e?.message || inspect(e)}`);
            if (e?.stack) w.stack = `${w.message}
${e.stack}`;
            w.cause = e;
            throw w;
        }
    };

    const cycle = async () => {
        const user = getUser();
        if (!user) throw new SyncError('auth', 'Not signed in.');
        const stored = db.getSyncState('user_id');
        const userChanged = Boolean(stored) && stored !== user.userId;
        if (userChanged && !decision) return { status: 'needsDecision', email: user.email || null };
        if (db.getSyncState('enabled') !== '1' || userChanged) await stage('begin', () => begin(user, userChanged));
        decision = null;
        if (diary) await stage('diary.checkParams', () => diary.checkParams()); // another device replaced the diary passphrase: ask again here
        const ctx = ctxFor(user);
        // A different vault in the cloud must not be overwritten by this PC's (push comes first): see diary.reconcileVault.
        if (diary && ctx.diaryReady) ctx.vaultHold = await stage('diary.reconcileVault', () => diary.reconcileVault());

        // 1. Full upload of any table not yet uploaded (first sync, or a table that was left out until now).
        const done = bulkDone();
        for (const { table } of syncedTables(db, ctx)) {
            if (done.has(table)) continue;
            await stage(`pushAll:${table}`, () => pushAll(db, cloud, table, ctx));
            done.add(table);
            setBulk(done);
        }
        // 2. Then what changed since.
        const pushed = await stage('pushOutbox', () => pushOutbox(db, cloud, ctx)) + await stage('settings.push', () => settings.pushStep(db, cloud));
        // 3. Then the cloud's changes.
        const applied = await stage('pull', () => pullAll(db, cloud, ctx));
        const settingsChanged = await stage('settings.pull', () => settings.pullStep(db, cloud));
        if (diary && diary.checkParams()) { /* key dropped; the diary pauses until the passphrase is entered again */ }
        db.setSyncState('user_id', user.userId);
        db.setSyncState('last_synced_at', new Date().toISOString());
        return { status: 'ok', pushed, applied, settings: settingsChanged };
    };

    return {
        cycle,
        decide(choice) { decision = choice === 'wipeLocal' ? 'wipeLocal' : 'merge'; },
        hasDecision: () => decision !== null,
        pending: () => { const u = getUser(); return pendingEntries(db, ctxFor(u)).length + (db.getSyncState('settings_pending') ? 1 : 0); },
        isEnabled: () => db.getSyncState('enabled') === '1',
        lastSyncedAt: () => db.getSyncState('last_synced_at'),
        /** Turn sync off on this PC. wipe: remove synced rows and the queue (nothing is queued by the wipe). */
        stop({ wipe = false } = {}) {
            decision = null;
            if (wipe) { db.wipeSynced(); db.setSyncState('user_id', null); }
            db.setSyncState('enabled', '0');
            setBulk(new Set());
            writeCursors(db, {});
        },
    };
};

