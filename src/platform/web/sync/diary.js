/* Diary in the cloud, ciphertext only (SYNC-1 Step 4a-2). Browser port: storage is injected.
 *
 * Until a passphrase is set on this device the diary_entries table is skipped (status 'needsPassphrase').
 * The passphrase derives an AES-256 key (PBKDF2, per-user random salt). The salt and an encrypted check value live
 * in the cloud as one app_meta row (key 'diary_sync_params'): neither is secret, and they let a new device verify
 * the passphrase before anything is uploaded or overwritten. The derived key (never the passphrase) is kept in IndexedDB
 * as a non-extractable CryptoKey and removed on sign-out.
 *
 * What goes up for an entry: id, updated_at and ONE envelope holding every other column (dates, mood, text, and the
 * local PIN-vault `cipher` if the entry has one).
 *
 * diary_vault (Option A) follows the same rules: skipped until the passphrase is set, and the row only ever leaves
 * this PC sealed. The cloud table has no cipher column, so the envelope rides in `wrapped_pin`; the other NOT NULL
 * text columns are sent as '' and everything else as null. The bare PIN-wrapped key is never in a payload.
 * Conflicts (this PC already has a vault with another key): see judgeVault. */
import { SyncError } from './errors.js';
import { rowToCloud, rowFromCloud } from './coerce.js';
import * as C from './diaryCrypto.js';

export const PARAM_KEY = 'diary_sync_params';
export const MIN_LENGTH = 8;
const KEEP = ['id', 'updated_at'];
const VAULT_TEXT = ['salt_pin', 'wrapped_pin', 'salt_rec', 'wrapped_rec']; // NOT NULL in both databases
const CONFLICT_KEY = 'vault_conflict';

/** storage: { load() -> { userId, key, salt } | null (may be async), save(obj), clear() }. The caller awaits storage.load()
 * once and passes the result as `initial` (a CryptoKey, structured-cloned through IndexedDB). */
export const createDiary = ({ db, cloud, storage, initial = null }) => {
    let held = null; // { userId, key: CryptoKey, salt }
    if (initial && initial.key) held = { userId: initial.userId, key: initial.key, salt: initial.salt };

    const ready = (userId) => Boolean(held && userId && held.userId === userId);
    const hold = (userId, key, salt) => {
        held = { userId, key, salt };
        storage.save({ userId, key, salt });
    };
    const clear = () => { held = null; storage.clear(); try { db.setSyncState(CONFLICT_KEY, null); } catch { /* nothing stored */ } };

    const parse = (text) => { try { const p = JSON.parse(text); return p && p.salt ? p : null; } catch { return null; } };
    const localParams = () => { const r = db.getRow('app_meta', { key: PARAM_KEY }); return r ? parse(r.value) : null; };
    const cloudParams = async () => {
        const res = await cloud.pull({ app_meta: null }, 1000);
        const row = (res.app_meta || []).find(r => r.key === PARAM_KEY && !r.deleted_at);
        return row ? parse(row.value) : null;
    };

    const locked = () => db.allRows('diary_entries').filter(e => e.encrypted && e.cipher).length;
    const sameKey = (a, b) => a.salt_rec === b.salt_rec && a.wrapped_rec === b.wrapped_rec; // the data key stays the same across PIN changes

    /** What to do with a vault row from the cloud (already opened). Returns:
     *  'apply'    normal last-write-wins (no local vault, or the same data key: PIN change, auto-lock)
     *  'force'    another key, but this PC has no PIN-locked entries to lose: take the synced vault whatever the clock says
     *  'conflict' another key and this PC has locked entries: keep ours, remember the synced one (adopt later)
     *  'skip'     a delete that is not safe (locked entries here still need the vault) */
    const judgeVault = (remote, isDelete) => {
        const local = db.getRow('diary_vault', { id: remote.id });
        if (isDelete) return !local || locked() === 0 ? 'apply' : 'skip';
        if (!local || sameKey(local, remote)) return 'apply';
        return locked() === 0 ? 'force' : 'conflict';
    };
    const setConflict = (remote) => db.setSyncState(CONFLICT_KEY, remote ? JSON.stringify(remote) : null);
    const getConflict = () => { try { return JSON.parse(db.getSyncState(CONFLICT_KEY) || 'null'); } catch { return null; } };

    const codec = {
        async seal(tbl, row) {
            if (tbl === 'diary_vault') {
                if (!held) throw new SyncError('other', 'Diary passphrase is not set on this device.');
                const bundle = {};
                const out = {};
                for (const [k, v] of Object.entries(row)) {
                    if (KEEP.includes(k)) out[k] = v; else { bundle[k] = v; out[k] = VAULT_TEXT.includes(k) ? '' : null; }
                }
                out.wrapped_pin = await C.seal(held.key, JSON.stringify(bundle));
                return out;
            }
            if (tbl !== 'diary_entries') return row;
            if (!held) throw new SyncError('other', 'Diary passphrase is not set on this device.');
            const bundle = {};
            const out = {};
            for (const [k, v] of Object.entries(row)) {
                if (KEEP.includes(k)) out[k] = v; else { bundle[k] = v; out[k] = null; }
            }
            out.cipher = await C.seal(held.key, JSON.stringify(bundle));
            out.encrypted = 1;
            return out;
        },
        /** The local row for a cloud row, or null when it cannot be opened (never applied). */
        async open(tbl, row) {
            if (tbl === 'diary_vault') {
                if (!held || !C.isSealed(row.wrapped_pin)) return null; // a bare PIN-wrapped key is never accepted
                try {
                    const bundle = JSON.parse(await C.open(held.key, row.wrapped_pin));
                    const out = { ...row };
                    for (const k of Object.keys(out)) if (!KEEP.includes(k) && !['user_id', 'synced_at', 'deleted_at'].includes(k)) out[k] = null;
                    return { ...out, ...bundle, id: row.id, updated_at: row.updated_at };
                } catch { return null; }
            }
            if (tbl !== 'diary_entries') return row;
            if (!held || !C.isSealed(row.cipher)) return null;
            try {
                const bundle = JSON.parse(await C.open(held.key, row.cipher));
                const out = { ...row };
                for (const k of Object.keys(out)) if (!KEEP.includes(k) && !['user_id', 'synced_at', 'deleted_at'].includes(k)) out[k] = null;
                return { ...out, ...bundle, id: row.id, updated_at: row.updated_at };
            } catch { return null; }
        },
        /** Pull-time check for one cloud row of diary_vault. false: do not apply; 'force': apply without the clock; true: normal rules. */
        gate(tbl, row, isDelete) {
            if (tbl !== 'diary_vault') return true;
            const v = judgeVault(row, isDelete);
            if (v === 'conflict') { setConflict(row); return false; }
            if (v === 'skip') return false;
            if (v === 'force') setConflict(null);
            return v === 'force' ? 'force' : true;
        },
    };

    /** Before this cycle pushes: look at the cloud's vault so a different vault is never overwritten (push comes before pull).
     * Returns true when this PC's vault must be held back (conflict). */
    const reconcileVault = async () => {
        if (!held) return false;
        const res = await cloud.pull({ diary_vault: null }, 50);
        const raw = (res.diary_vault || []).find(r => !r.deleted_at);
        const opened = raw ? await codec.open('diary_vault', raw) : null;
        if (!opened) { if (getConflict()) setConflict(null); return false; } // no usable cloud vault: nothing to protect
        const v = judgeVault(opened, false);
        if (v === 'force') { db.applyRemote('diary_vault', [rowFromCloud('diary_vault', opened)], []); setConflict(null); return false; }
        if (v === 'conflict') { setConflict(opened); return true; }
        if (getConflict()) setConflict(null); // same key now (adopted, or the other device changed back)
        return false;
    };
    /** Set or enter the passphrase on this device. Wrong passphrase: { ok: false } and nothing is changed or uploaded. */
    const setPassphrase = async (userId, passphrase) => {
        if (!userId) return { ok: false, error: { code: 'auth', message: 'Sign in first.' } };
        if (typeof passphrase !== 'string' || passphrase.length < MIN_LENGTH) {
            return { ok: false, error: { code: 'weak_passphrase', message: `Use at least ${MIN_LENGTH} characters.` } };
        }
        const wrong = { ok: false, error: { code: 'wrong_passphrase', message: 'That is not the passphrase this diary was saved with.' } };
        let params = await cloudParams(); // throws a SyncError when offline: the passphrase cannot be checked
        if (params) {
            const key = await C.keyFromParams(passphrase, params);
            if (!key) return wrong;
            hold(userId, key, params.salt);
            return { ok: true, created: false };
        }
        const made = await C.makeParams(passphrase);
        db.db.run('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [PARAM_KEY, JSON.stringify(made.params)]);
        db.save();
        const row = db.getRow('app_meta', { key: PARAM_KEY });
        await cloud.push('app_meta', [rowToCloud('app_meta', row)]);
        params = await cloudParams(); // two devices may race: the cloud keeps one row, everyone uses that one
        if (params && params.salt !== made.params.salt) {
            const key = await C.keyFromParams(passphrase, params);
            if (!key) return wrong;
            hold(userId, key, params.salt);
            return { ok: true, created: false };
        }
        hold(userId, made.key, made.params.salt);
        return { ok: true, created: true };
    };

    /** After a pull: if another device replaced the params (reset, new passphrase), this key no longer fits. */
    const checkParams = () => {
        if (!held) return false;
        const p = localParams();
        if (p && p.salt !== held.salt) { clear(); return true; }
        return false;
    };

    /** Forgot the passphrase: remove the cloud diary copy and its params. The local diary is not touched. */
    const resetCloud = async () => {
        await cloud.purge('diary_entries');
        await cloud.purge('diary_vault');
        await cloud.purge('app_meta', 'key', PARAM_KEY);
        db.applyRemote('app_meta', [], [{ key: PARAM_KEY }]);
        setConflict(null);
        const forget = (key) => {
            try {
                const o = JSON.parse(db.getSyncState(key) || (key === 'bulk_pushed' ? '[]' : '{}'));
                if (Array.isArray(o)) db.setSyncState(key, JSON.stringify(o.filter(t => t !== 'diary_entries' && t !== 'diary_vault')));
                else { delete o.diary_entries; delete o.diary_vault; db.setSyncState(key, JSON.stringify(o)); }
            } catch { /* nothing stored */ }
        };
        forget('bulk_pushed'); forget('last_pull'); // the next passphrase uploads the whole local diary again
        clear();
    };

    return {
        codec, ready, clear, setPassphrase, checkParams, resetCloud, reconcileVault,
        /** The synced vault this PC did not take (it has its own PIN-locked entries), or null. */
        vaultConflict: () => getConflict(),
        /** Adopted (or dismissed): forget the conflict; the next cycle uploads this PC's vault again. */
        resolveVaultConflict: () => setConflict(null),
        /** 'off' signed out | 'needsPassphrase' | 'on' */
        status: (userId) => (!userId ? 'off' : ready(userId) ? 'on' : 'needsPassphrase'),
        heldFor: () => (held ? held.userId : null),
    };
};
