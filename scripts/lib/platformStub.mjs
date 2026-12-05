// Stand-in for src/platform/index.js in Node checks (see scripts/lib/viteServer.mjs).
// Only what the src/ services import: dbQuery and deviceId, served from globalThis.__dev.db (a DatabaseManager).
// Everything else the real platform exports is a harmless no-op so any service can be loaded.
const dev = () => {
    const d = globalThis.__dev;
    if (!d || !d.db) throw new Error('platformStub: set globalThis.__dev = { db } first');
    return d.db;
};
export const dbQuery = async (sql, params = []) => dev().query(sql, params);
export const deviceId = async () => dev().getSyncState('device_id') || null;

const noop = () => {};
export const isDesktop = () => false;
export const capabilities = { miniTimer: false, captureHotkey: false, launchAtLogin: false, openDataFolder: false, alwaysOnTop: false, tray: false, localDatabase: true, accounts: false, backup: false, nativeNotifications: false };
export const claimSingleTab = async () => true;
export const isDevBuild = () => false;
export const sendNativeNotification = noop;
export const onNavigate = () => noop;
export const onAppHidden = () => noop;
export const onSyncSettings = () => noop;
export const onSyncStatus = () => noop;
export const onSyncApplied = () => noop;
export const onSyncNeedsDecision = () => noop;
export const onAuthChanged = () => noop;
export const authAvailable = () => false;
