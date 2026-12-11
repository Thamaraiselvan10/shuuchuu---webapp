/* Push half of a sync cycle (SYNC-1 Step 4a-1): local changes -> cloud. */
import { isSkipped } from './tables.js';
import { rowToCloud } from './coerce.js';

export const BATCH = 200;
const chunks = (list, n) => { const out = []; for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n)); return out; };

/** Outbox entries (latest op per key) for tables we sync. Skipped tables stay queued for later. */
export const pendingEntries = (db, ctx) => [...db.pendingMap().values()].filter(e => !isSkipped(e.tbl, ctx));

/** A local row as the cloud should get it (diary rows are sealed first: ciphertext only). */
const outRow = async (tbl, row, ctx) => rowToCloud(tbl, ctx && ctx.codec ? await ctx.codec.seal(tbl, row) : row);

/**
 * Upload everything in the outbox. The outbox ids of a batch are cleared only after the cloud accepted it.
 * Returns the number of changes sent.
 */
export const pushOutbox = async (db, cloud, ctx) => {
    const entries = pendingEntries(db, ctx);
    const upserts = new Map(); // tbl -> [{ row, ids }]
    const deletes = new Map(); // at -> Map(tbl -> [{ key, ids }])
    const gone = []; // ids with nothing to send
    for (const e of entries) {
        const row = db.getRow(e.tbl, e.pk);
        // SOC-9 guard: a row of a shared goal is never uploaded here. A queued delete for a key that turned shared still goes.
        if (row && row.shared_id && e.op !== 'delete') { gone.push(...e.ids); continue; }
        if (row && !(row.shared_id && e.op === 'delete')) {
            if (!upserts.has(e.tbl)) upserts.set(e.tbl, []);
            upserts.get(e.tbl).push({ row, ids: e.ids });
        } else if (e.op === 'delete') {
            if (!deletes.has(e.at)) deletes.set(e.at, new Map());
            const byTbl = deletes.get(e.at);
            if (!byTbl.has(e.tbl)) byTbl.set(e.tbl, []);
            byTbl.get(e.tbl).push({ key: e.pk, ids: e.ids });
        } else {
            gone.push(...e.ids); // upsert of a row that no longer exists and was never marked deleted
        }
    }
    let sent = 0;
    for (const [tbl, items] of upserts) {
        for (const batch of chunks(items, BATCH)) {
            await cloud.push(tbl, await Promise.all(batch.map(i => outRow(tbl, i.row, ctx))));
            db.clearOutbox(batch.flatMap(i => i.ids));
            sent += batch.length;
        }
    }
    for (const [at, byTbl] of deletes) {
        for (const [tbl, items] of byTbl) {
            for (const batch of chunks(items, BATCH)) {
                await cloud.del(tbl, batch.map(i => rowToCloud(tbl, i.key)), at);
                db.clearOutbox(batch.flatMap(i => i.ids));
                sent += batch.length;
            }
        }
    }
    if (gone.length) db.clearOutbox(gone);
    return sent;
};

/**
 * Full upload of one table (first sync, or first time after a table was left out). The cloud keeps the newer
 * row by updated_at, so this can never overwrite newer cloud data with older local data.
 */
export const pushAll = async (db, cloud, tbl, ctx) => {
    const rows = db.allRows(tbl);
    for (const batch of chunks(rows, BATCH)) await cloud.push(tbl, await Promise.all(batch.map(r => outRow(tbl, r, ctx))));
    return rows.length;
};

