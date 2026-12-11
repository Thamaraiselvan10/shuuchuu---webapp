/* Pull half of a sync cycle (SYNC-1 Step 4a-1): cloud -> local, last write wins per row. */
import { syncedTables, keyOf, keyText } from './tables.js';
import { rowFromCloud } from './coerce.js';

const PAGE = 500;
const OVERLAP_MS = 2000; // re-ask for the last 2 s each time: a row committed late is not missed; re-applying is a no-op

export const readCursors = (db) => { try { return JSON.parse(db.getSyncState('last_pull') || '{}') || {}; } catch { return {}; } };
export const writeCursors = (db, c) => db.setSyncState('last_pull', JSON.stringify(c));

/** Cursor to store after a pull: a little before the newest synced_at we saw. */
const withOverlap = (ts) => {
    const ms = Date.parse(ts);
    return Number.isFinite(ms) ? new Date(ms - OVERLAP_MS).toISOString() : ts;
};

/**
 * Decide what to do with one cloud row. Returns 'upsert' | 'delete' | null.
 * A pending local change for the same key always wins here (it is pushed next cycle and the cloud keeps the newer).
 */
export const decide = (db, tbl, remote, pending) => {
    const key = keyOf(db, tbl, remote);
    if (pending.has(`${tbl}|${keyText(db, tbl, key)}`)) return null;
    const local = db.getRow(tbl, key);
    // SOC-9 guard: a row of a shared goal belongs to Grove. The personal cloud never overwrites or deletes it.
    if (local && local.shared_id) return null;
    const rUp = remote.updated_at || '';
    if (remote.deleted_at) return local && (local.updated_at || '') <= rUp ? 'delete' : null;
    if (!local) return 'upsert';
    return rUp > (local.updated_at || '') ? 'upsert' : null;
};

/**
 * Pull every synced table (pages until a table runs dry), apply, then store the cursors.
 * Returns the names of tables whose local data actually changed.
 */
export const pullAll = async (db, cloud, ctx) => {
    const stored = readCursors(db);
    const live = { ...stored }; // real cursor while paging
    const changed = new Set();
    let todo = syncedTables(db, ctx).map(t => t.table);
    let guard = 0;
    const applyRows = async (tbl, rows) => {
        // Phase 1 (async): open every row. Diary rows arrive as ciphertext; one that cannot be opened is skipped, never applied.
        const opened = await Promise.all(rows.map(async (raw) => {
            // Safety net: a malformed cloud row (not an object) is skipped, never allowed to block the whole pull.
            if (!raw || typeof raw !== 'object' || Array.isArray(raw)) { console.warn(`[sync] skipped a malformed ${tbl} row from the cloud`); return null; }
            const r = ctx && ctx.codec && !raw.deleted_at ? await ctx.codec.open(tbl, raw) : raw;
            return r ? { raw, r } : null;
        }));
        // Phase 2 (synchronous, NO awaits): read pending, decide and apply in one go, so a local write
        // cannot slip in between "pending" and applyRemote.
        const pending = new Set(db.pendingMap().keys());
        const ups = [], dels = [];
        for (const item of opened) {
            if (!item) continue;
            const { raw, r } = item;
            // The vault has its own rules (another key here, delete safety): see sync/diary.js judgeVault.
            const g = ctx && ctx.codec && ctx.codec.gate ? ctx.codec.gate(tbl, r, Boolean(raw.deleted_at)) : true;
            if (!g) continue;
            const act = g === 'force' ? 'upsert' : decide(db, tbl, r, pending);
            if (act === 'upsert') ups.push(rowFromCloud(tbl, r));
            else if (act === 'delete') dels.push(keyOf(db, tbl, r));
        }
        if (ups.length || dels.length) {
            const out = db.applyRemote(tbl, ups, dels);
            if (out.upserted || out.deleted) changed.add(tbl);
        }
    };
    let lateVault = [];
    while (todo.length && guard++ < 200) {
        const since = Object.fromEntries(todo.map(t => [t, live[t] || null]));
        const res = await cloud.pull(since, PAGE);
        const next = [];
        for (const tbl of todo) {
            const rows = Array.isArray(res[tbl]) ? res[tbl] : [];
            if (!rows.length) continue;
            // DIARY-8: the vault is listed before the entries, so a replaced vault is judged against the entries this device had
            // before the pull. A vault DELETE waits until the entries of this page are applied (they may have just become plain).
            if (tbl === 'diary_vault') {
                await applyRows(tbl, rows.filter(r => !(r && r.deleted_at)));
                lateVault.push(...rows.filter(r => r && r.deleted_at));
            } else {
                await applyRows(tbl, rows);
            }
            const stamps = rows.map(r => r.synced_at).filter(Boolean);
            const last = stamps[stamps.length - 1];
            if (!last) continue;
            if (rows.length >= PAGE) {
                // Full page: go on from the last distinct stamp so rows sharing the last one are not skipped.
                const lower = [...stamps].reverse().find(s => s !== last);
                live[tbl] = lower || last;
                next.push(tbl);
            } else {
                live[tbl] = last;
            }
            stored[tbl] = withOverlap(live[tbl]);
        }
        if (lateVault.length) { await applyRows('diary_vault', lateVault); lateVault = []; }
        writeCursors(db, stored); // after each page is applied
        todo = next;
    }
    return [...changed];
};

