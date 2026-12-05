/* Which tables the engine moves (SYNC-1 Step 4a-1). */

/** Never uploaded or downloaded, whatever else happens. Empty now: diary_vault joined the diary tables (Option A).
 * (Rewards are synced since 4a-2: see rewardService, per-device hash chain and cross-device cap.) */
export const SKIP = new Set();
/** Move only once a diary passphrase is set on this device (ctx.diaryReady), and only as ciphertext (ctx.codec).
 * diary_vault holds the PIN-wrapped diary key: it leaves this PC only sealed inside the passphrase envelope. */
export const DIARY = 'diary_entries';
export const VAULT = 'diary_vault';
export const DIARY_TABLES = new Set([DIARY, VAULT]);

// ctx.vaultHold: the cloud has a vault with another key and this PC has PIN-locked entries, so ours stays home.
export const isSkipped = (tbl, ctx) => SKIP.has(tbl) || (DIARY_TABLES.has(tbl) && !(ctx && ctx.diaryReady)) || (tbl === VAULT && Boolean(ctx && ctx.vaultHold));
export const syncedTables = (db, ctx) => db.constructor.SYNC_TABLES.filter(t => !isSkipped(t.table, ctx));
export const keyCols = (db, tbl) => db.constructor.SYNC_TABLES.find(t => t.table === tbl).key;
export const keyOf = (db, tbl, row) => Object.fromEntries(keyCols(db, tbl).map(k => [k, row[k]]));
/** Stable text id of a natural key, same shape as the outbox pk. */
export const keyText = (db, tbl, obj) => JSON.stringify(Object.fromEntries(keyCols(db, tbl).map(k => [k, obj[k]])));

