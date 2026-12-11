/* Thin transport over the authenticated Supabase client (SYNC-1 Step 4a-1). The client and
 * its tokens never reach the UI. The engine talks to this contract only, so tests pass a fake cloud:
 *
 *   pull(since, limit)        since = { table: cursor|null, ... } -> { table: [rows with synced_at, deleted_at...] }
 *   push(tbl, rows)           upsert full rows; the cloud keeps the newer updated_at -> number written
 *   del(tbl, keys, at)        soft delete keys (array of natural-key objects) at time `at` -> number
 *   pushSettings(data, at)    one settings row per user -> number
 *   purge(tbl, col?, val?)    HARD delete the caller's rows (diary reset only: diary_entries, diary_vault, or one app_meta key)
 *
 * Every method rejects with a SyncError (code offline | auth | unreachable | other). Cloud functions are the
 * public.sync_* ones described in docs/phase-one/SUPABASE_SETUP.md. */
import { SyncError, mapCloudError } from './errors.js';

const PURGEABLE = ['diary_entries', 'diary_vault', 'app_meta'];

// GOAL-5: goals.cover and goals.cover_pos exist locally from this version, but the cloud columns only after the
// migration in docs/phase-one/SUPABASE_SETUP.md ("Goal covers") has been applied. Until then a push that the cloud
// rejects because of these columns is retried without them (covers stay on this device; everything else syncs).
// SOC-1: habits.shared_habit_id (habit buddies) follows the same rule.
const NEW_COLUMNS = { goals: ['cover', 'cover_pos'], habits: ['shared_habit_id'] };
const stripNew = (tbl, rows) => (NEW_COLUMNS[tbl] ? rows.map(r => { const o = { ...r }; for (const c of NEW_COLUMNS[tbl]) delete o[c]; return o; }) : rows);
const missesNewColumn = (tbl, e) => Boolean(NEW_COLUMNS[tbl]) && NEW_COLUMNS[tbl].some(c => new RegExp('\\b' + c + '\\b', 'i').test(String((e && e.raw) || '')));

/** getClient() -> supabase client or null (signed out). */
export const create = (getClient) => {
    const missingColumns = new Set();
    const rpc = async (fn, args) => {
        const client = getClient();
        if (!client) throw new SyncError('auth', 'Not signed in.');
        let res;
        try { res = await client.rpc(fn, args); } catch (e) { const m = mapCloudError(e); m.raw = String(e && (e.message || e.details) || ''); throw m; }
        if (res && res.error) { const m = mapCloudError(res.error); m.raw = `${res.error.message || ''} ${res.error.details || ''}`; throw m; }
        return res ? res.data : null;
    };
    return {
        pull: async (since, limit = 500) => (await rpc('sync_pull', { since, lim: limit })) || {},
        push: async (tbl, rows) => {
            if (missingColumns.has(tbl)) rows = stripNew(tbl, rows);
            try { return (await rpc('sync_push', { tbl, rows })) || 0; } catch (e) {
                if (!missesNewColumn(tbl, e)) throw e;
                missingColumns.add(tbl); // remembered until the page reloads, so a migrated cloud is picked up on the next load
                return (await rpc('sync_push', { tbl, rows: stripNew(tbl, rows) })) || 0;
            }
        },
        del: async (tbl, keys, at) => (await rpc('sync_delete', { tbl, keys, at })) || 0,
        pushSettings: async (data, at) => (await rpc('sync_push_settings', { d: data, at })) || 0,
        purge: async (tbl, col, val) => {
            if (!PURGEABLE.includes(tbl) || (tbl === 'app_meta' && !col)) throw new SyncError('other', `Cannot purge ${tbl}.`);
            const client = getClient();
            if (!client) throw new SyncError('auth', 'Not signed in.');
            try {
                const q = client.from(tbl).delete();
                const { error } = await (col ? q.eq(col, val) : q.not(tbl === 'app_meta' ? 'key' : 'id', 'is', null)); // RLS limits it to the caller's rows
                if (error) throw mapCloudError(error);
            } catch (e) { throw mapCloudError(e); }
        },
    };
};

/** The real transport: the client of the signed-in account (from auth.js). */
export const createDefault = (auth) => create(() => auth.getSyncSession()?.client || null);
