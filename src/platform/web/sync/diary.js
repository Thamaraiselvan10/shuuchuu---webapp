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
 * Conflicts (this PC already has a vault with another key): see judgeVault.
 *
 * Vault offers (DIARY-9): a device that is in conflict cannot upload its vault (the cloud has another one), so the other
 * device could never learn its PIN. It publishes an OFFER instead: app_meta row 'diary_vault_offer:<device id>' whose value is
 * ONE envelope (the same AES-256-GCM seal under the passphrase key) around { device_id, offered_at, vault }. The salt and
 * the wrapped keys are never in the row in clear, so rule 9 holds. The other device opens it, asks for that PIN, re-locks its
 * entries with that key, saves the vault and "wins locally" (sync_state vault_local_wins) so its vault may replace the
 * older cloud one. An app_meta row is used (not a second diary_vault row) because older builds treat an unknown vault id
 * as a vault and getVault reads LIMIT 1; older builds just keep the sealed text as an ordinary app_meta row.
 * Web: opening an envelope is async (WebCrypto), so vaultOffer() returns a cache that refreshOffer() recomputes. */
import { SyncError } from './errors.js';
import { rowToCloud, rowFromCloud } from './coerce.js';
import * as C from './diaryCrypto.js';

export const PARAM_KEY = 'diary_sync_params';
export const MIN_LENGTH = 8;
const KEEP = ['id', 'updated_at'];
const VAULT_TEXT = ['salt_pin', 'wrapped_pin', 'salt_rec', 'wrapped_rec']; // NOT NULL in both databases
const CONFLICT_KEY = 'vault_conflict';
const OFFER_PREFIX = 'diary_vault_offer:';
const LOCAL_WINS_KEY = 'vault_local_wins'; // salt_rec|wrapped_rec of a vault adopted from an offer (see judgeVault)
const VAULT_COLS = ['salt_pin', 'wrapped_pin', 'salt_rec', 'wrapped_rec', 'auto_lock_min'];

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
    let offerCache = null; // the newest openable offer from another device (see refreshOffer)
    const clear = () => { held = null; offerCache = null; storage.clear(); try { db.setSyncState(CONFLICT_KEY, null); } catch { /* nothing stored */ } };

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
     *  'mine'     another key, but this device just adopted its key from an offer and its vault is newer: keep ours, no conflict
     *  'skip'     a delete that is not safe (locked entries here still need the vault) */
    const fingerprint = (v) => `${v.salt_rec}|${v.wrapped_rec}`;
    /** This device adopted another device's vault from an offer and it is not in the cloud yet: it may replace the older cloud vault. */
    const localWins = (local, remote) => Boolean(local && db.getSyncState(LOCAL_WINS_KEY) === fingerprint(local) && (remote.updated_at || '') <= (local.updated_at || ''));
    const judgeVault = (remote, isDelete) => {
        const local = db.getRow('diary_vault', { id: remote.id });
        if (isDelete) return !local || locked() === 0 ? 'apply' : 'skip';
        if (!local || sameKey(local, remote)) return 'apply';
        if (localWins(local, remote)) return 'mine'; // adopted from an offer: the older cloud vault never comes back over it
        return locked() === 0 ? 'force' : 'conflict';
    };
    const setConflict = (remote) => db.setSyncState(CONFLICT_KEY, remote ? JSON.stringify(remote) : null);
    const getConflict = () => { try { return JSON.parse(db.getSyncState(CONFLICT_KEY) || 'null'); } catch { return null; } };

    const ownOfferKey = () => { const id = db.getSyncState('device_id'); return id ? OFFER_PREFIX + id : null; };
    const localVault = () => db.allRows('diary_vault')[0] || null;
    const openOffer = async (row) => {
        if (!held || !row || !C.isSealed(row.value)) return null;
        try {
            const o = JSON.parse(await C.open(held.key, row.value));
            return o && o.vault && o.vault.salt_rec && o.vault.wrapped_rec && o.vault.salt_pin && o.vault.wrapped_pin ? o : null;
        } catch { return null; }
    };
    /** Publish (or refresh) this device's vault as a sealed offer. Rewritten only when the vault changed. */
    const publishOffer = async () => {
        const key = ownOfferKey(), mine = localVault();
        if (!held || !key || !mine) return;
        const cur = await openOffer(db.getRow('app_meta', { key }));
        if (cur && VAULT_COLS.every(c => (cur.vault[c] ?? null) === (mine[c] ?? null))) return;
        const vault = Object.fromEntries(VAULT_COLS.map(c => [c, mine[c] ?? null]));
        const value = await C.seal(held.key, JSON.stringify({ device_id: db.getSyncState('device_id'), offered_at: new Date().toISOString(), vault }));
        db.db.run('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [key, value]);
        db.save();
    };
    /** No conflict any more (or the diary was reset): remove this device's own offer (the delete travels as a tombstone). */
    const dropOffer = () => {
        const key = ownOfferKey();
        if (!key || !db.getRow('app_meta', { key })) return;
        db.db.run('DELETE FROM app_meta WHERE key = ?', [key]);
        db.save();
    };
    /** Recompute the cached offer: the newest offer from ANOTHER device that this device can open and that has another key than the local vault. */
    const refreshOffer = async () => {
        const mine = localVault(), own = ownOfferKey();
        if (!held || !mine) { offerCache = null; return offerCache; }
        let best = null;
        for (const r of db.allRows('app_meta')) {
            if (typeof r.key !== 'string' || !r.key.startsWith(OFFER_PREFIX) || r.key === own) continue;
            const o = await openOffer(r);
            if (!o || sameKey(mine, o.vault)) continue;
            if (!best || String(o.offered_at || '') > String(best.offered_at || '')) best = o;
        }
        offerCache = best ? { ...best.vault } : null;
        return offerCache;
    };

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
            if (v === 'skip' || v === 'mine') return false;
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
        if (!opened) { if (getConflict()) setConflict(null); dropOffer(); await refreshOffer(); return false; } // no usable cloud vault: nothing to protect
        const v = judgeVault(opened, false);
        if (v === 'force') { db.applyRemote('diary_vault', [rowFromCloud('diary_vault', opened)], []); setConflict(null); dropOffer(); await refreshOffer(); return false; }
        if (v === 'conflict') { setConflict(opened); await publishOffer(); await refreshOffer(); return true; }
        if (v === 'mine') { if (getConflict()) setConflict(null); await refreshOffer(); return false; } // adopted from an offer: our vault replaces the cloud's
        if (getConflict()) setConflict(null); // same key now (adopted, or the other device changed back)
        const mine = localVault();
        if (mine && sameKey(mine, opened) && db.getSyncState(LOCAL_WINS_KEY)) db.setSyncState(LOCAL_WINS_KEY, null); // the cloud has our key: done
        dropOffer();
        await refreshOffer();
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
        dropOffer();
        db.setSyncState(LOCAL_WINS_KEY, null);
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
        /** The vault of another device (an offer) that this device could adopt, or null. Cached: refreshOffer() recomputes it (async). */
        vaultOffer: () => offerCache,
        refreshOffer,
        /** Adopted (or dismissed): forget the conflict; the next cycle uploads this device's vault again.
         * opts.adopted === 'offer': the caller already saved the offered vault here; it may now replace the older cloud vault.
         * Returns false (and changes nothing) when a conflict appeared since the caller looked. */
        resolveVaultConflict: (opts) => {
            if (opts && opts.adopted === 'offer') {
                if (getConflict()) return false;
                const mine = localVault();
                if (mine) db.setSyncState(LOCAL_WINS_KEY, fingerprint(mine));
                return true;
            }
            setConflict(null);
            return true;
        },
        /** 'off' signed out | 'needsPassphrase' | 'on' */
        status: (userId) => (!userId ? 'off' : ready(userId) ? 'on' : 'needsPassphrase'),
        heldFor: () => (held ? held.userId : null),
    };
};
