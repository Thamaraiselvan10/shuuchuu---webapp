/* Settings sync (SYNC-1 Step 4a-2): one row per user in the cloud, last write wins by updated_at.
 * The renderer owns the settings (localStorage). It hands main a payload with `sync.pushSettings(data, updatedAt)`;
 * main keeps it in sync_state.settings_pending until the cloud accepted it, and keeps the newest remote payload in
 * sync_state.settings_remote for the renderer to apply. Device-only keys are dropped in the renderer
 * (src/utils/settingsSync.js) before anything is handed over. */

const read = (db, key) => { try { return JSON.parse(db.getSyncState(key) || 'null'); } catch { return null; } };

/** Renderer hands over its settings. Not newer than the last payload handed over is ignored. */
export const queue = (db, data, at) => {
    if (!data || typeof data !== 'object' || typeof at !== 'string') return false;
    const last = db.getSyncState('settings_last_at');
    if (last && last >= at) return false; // not newer than what was already handed over
    db.setSyncState('settings_last_at', at);
    db.setSyncState('settings_pending', JSON.stringify({ data, at }));
    return true;
};

/** Upload the queued payload. The cloud keeps the newer updated_at, so a stale one is a harmless no-op. */
export const pushStep = async (db, cloud) => {
    const p = read(db, 'settings_pending');
    if (!p) return 0;
    await cloud.pushSettings(p.data, p.at);
    const now = read(db, 'settings_pending');
    if (now && now.at === p.at) db.setSyncState('settings_pending', null);
    return 1;
};

/** Ask the cloud for a newer payload. Returns true when a payload newer than the last one is now stored. */
export const pullStep = async (db, cloud) => {
    const cursor = db.getSyncState('settings_cursor') || null;
    const res = await cloud.pull({ user_settings: cursor }, 1);
    const row = (res.user_settings || [])[0];
    if (!row) return false;
    db.setSyncState('settings_cursor', row.synced_at);
    if (row.deleted_at || !row.data) return false;
    const have = read(db, 'settings_remote');
    if (have && have.updatedAt >= (row.updated_at || '')) return false;
    db.setSyncState('settings_remote', JSON.stringify({ data: row.data, updatedAt: row.updated_at || '' }));
    return true;
};

export const remote = (db) => read(db, 'settings_remote');
/** New account on this PC: the old queue and cached remote payload are not this user's. */
export const forget = (db) => { for (const k of ['settings_pending', 'settings_remote', 'settings_cursor', 'settings_last_at']) db.setSyncState(k, null); };

