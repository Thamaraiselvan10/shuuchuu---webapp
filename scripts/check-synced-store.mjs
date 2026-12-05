// SYNC-2 check: src/services/syncedStore.js with three device databases and a fake in-memory cloud.
// Covers: profile/theme/categories travel through app_meta state:* rows, last write wins, a never-edited value loses to the
// cloud, first-run migration, focus history merge, subscribers hear remote changes, device-only keys never leave.
// Plain Node, in-memory databases only. Run: npm run check:store
import { startVite, loadSqlJs } from './lib/viteServer.mjs';

let failed = 0;
const ok = (c, m) => { if (c) console.log('  ok   ' + m); else { failed++; console.log('  FAIL ' + m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}${JSON.stringify(a) === JSON.stringify(b) ? '' : `  (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`}`);
// Web port: the browser database (src/platform/web/database.js) with an in-memory store, and the ESM sync modules.
const { load, close } = await startVite();
const { createSyncedStore, SYNCED_KEYS } = await load('/src/services/syncedStore.js');
const { syncableSettings, mergeRemoteSettings } = await load('/src/utils/settingsSync.js');
const { DatabaseManager, createMemoryStore } = await load('/src/platform/web/database.js');
const { createEngine } = await load('/src/platform/web/sync/engine.js');
const { createDiary } = await load('/src/platform/web/sync/diary.js');
const { createMemoryStorage } = await load('/src/platform/web/sync/keystore.js');
const SQL = await loadSqlJs();

async function openDevice() {
    const db = new DatabaseManager({ store: createMemoryStore() });
    const log = console.log; console.log = () => {};
    try { await db.init({ SQL }); } finally { console.log = log; }
    return db;
}
const q = (m, sql, p = []) => { const s = m.db.prepare(sql); s.bind(p); const r = []; while (s.step()) r.push(s.getAsObject()); s.free(); return r; };

const makeCloud = () => {
    const tables = new Map();
    let tick = 0;
    const c = {
        tables,
        pk: (tbl, row) => JSON.stringify([row.id ?? row.key ?? row.article_id ?? row.species ?? row.patch_id ?? row.badge_id]),
        stamp: () => new Date(Date.UTC(2030, 0, 1) + (++tick) * 1000).toISOString().replace('Z', '+00:00'),
        async push(tbl, rows) {
            const t = tables.get(tbl) || tables.set(tbl, new Map()).get(tbl);
            let n = 0;
            for (const r of rows) {
                const k = c.pk(tbl, r), cur = t.get(k);
                if (!cur || !cur.updated_at || Date.parse(r.updated_at) > Date.parse(cur.updated_at)) { t.set(k, { ...r, deleted_at: null, synced_at: c.stamp() }); n++; }
            }
            return n;
        },
        async del() { return 0; },
        async pull(since, limit = 500) {
            const out = {};
            for (const tbl of Object.keys(since)) {
                const s = since[tbl] ? Date.parse(since[tbl]) : -Infinity;
                out[tbl] = [...(tables.get(tbl) || new Map()).values()].filter(r => Date.parse(r.synced_at) > s)
                    .sort((a, b) => Date.parse(a.synced_at) - Date.parse(b.synced_at)).slice(0, limit).map(r => ({ ...r, user_id: 'u1' }));
            }
            return out;
        },
        async pushSettings() { return 1; },
        async purge() {},
    };
    return c;
};

/** One simulated PC: its own database, its own localStorage, its own clock, a store wired to them. */
const makeDevice = async (name, cloud, preset = {}) => {
    const db = await openDevice(name);
    const ctx = { user: { userId: 'u1', email: 'a@x.test' } };
    const engine = createEngine({ db, cloud, getUser: () => ctx.user, diary: createDiary({ db, cloud, storage: createMemoryStorage(), initial: null }) });
    const mem = new Map(Object.entries(preset));
    const storage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => { mem.set(k, String(v)); }, removeItem: k => { mem.delete(k); } };
    const clock = { t: 0 };
    const query = async (sql, params = []) => {
        if (/^\s*select/i.test(sql)) return q(db, sql, params);
        db.db.run(sql, params); return [];
    };
    const store = createSyncedStore({ storage, query, onApplied: () => () => {}, now: () => new Date(Date.UTC(2031, 0, 1, 0, 0, clock.t)).toISOString(), flushDelay: 1e6 });
    const events = [];
    SYNCED_KEYS.forEach(k => store.subscribe(k, e => events.push(e)));
    // A sync cycle, then the store re-reads what the cloud applied (sync:applied does this in the app).
    const cycle = async () => { await store.flush(); await engine.cycle(); await store.refresh(); await store.flush(); };
    return { name, db, store, storage, clock, events, cycle, engine };
};
const rowsOf = (cloud) => [...(cloud.tables.get('app_meta') || new Map()).values()].filter(r => !r.deleted_at);

const cloud = makeCloud();
const A = await makeDevice('A', cloud);
const B = await makeDevice('B', cloud);

console.log('Profile, theme and categories travel');
A.clock.t = 10;
A.store.set('user-profile', { name: 'Asha', bio: 'builder', mission: 'ship', values: ['calm'] });
A.store.setRaw('theme', 'light');
A.store.setRaw('accent', 'rose');
A.store.set('task_categories_v2', [{ name: 'Work', icon: 'lucide:Briefcase' }]);
await A.cycle(); await B.cycle();
eq(B.store.get('user-profile').name, 'Asha', 'profile name reaches the other device');
eq([B.store.getRaw('theme'), B.store.getRaw('accent')], ['light', 'rose'], 'theme and accent reach the other device');
eq(B.store.get('task_categories_v2'), [{ name: 'Work', icon: 'lucide:Briefcase' }], 'categories reach the other device');
ok(B.events.some(e => e.key === 'theme' && e.remote), 'subscribers are told about a remote change (open UI updates)');
ok(!A.events.some(e => e.remote), 'the device that made the change gets no remote event');
eq(B.db.outboxCount(), 0, 'applied rows do not echo back to the cloud');

console.log('Last write wins');
A.clock.t = 20; B.clock.t = 30;
A.store.setRaw('theme', 'dark');
B.store.setRaw('theme', 'system');
A.store.set('user-profile', { ...A.store.get('user-profile'), bio: 'older edit' });
B.clock.t = 25; // B edits the profile before A's edit at 20? no: 25 is later than 20
B.store.set('user-profile', { ...B.store.get('user-profile'), bio: 'newer edit' });
await A.cycle(); await B.cycle(); await A.cycle(); await B.cycle();
eq([A.store.getRaw('theme'), B.store.getRaw('theme')], ['system', 'system'], 'the later theme change wins on both devices');
eq([A.store.get('user-profile').bio, B.store.get('user-profile').bio], ['newer edit', 'newer edit'], 'the later profile edit wins on both devices');

console.log('A value never edited here loses to the cloud');
const C = await makeDevice('C', cloud, { theme: 'dark', accent: 'blue', 'user-profile': JSON.stringify({ name: 'Default' }) });
await C.cycle(); await C.cycle();
eq([C.store.getRaw('theme'), C.store.getRaw('accent')], ['system', 'rose'], 'old local defaults (no change time) give way to the cloud values');
eq(C.store.get('user-profile').name, 'Asha', 'the cloud profile replaces a never-edited local one');

console.log('First-run migration');
const D = await makeDevice('D', cloud, { focus_daily_goal: '2', 'syncedStore:at': '{}' });
await D.cycle(); await D.cycle(); await A.cycle(); // (in the app the start-up refresh queues the upload, the next cycle sends it)
eq(A.store.getRaw('focus_daily_goal'), '2', 'a value that only existed in localStorage is uploaded and reaches other devices');
const row = rowsOf(cloud).find(r => r.key === 'state:focus_daily_goal');
ok(row && Date.parse(row.updated_at) === 0, 'the migrated row carries the oldest time, so any real edit beats it');
A.clock.t = 40; A.store.setRaw('focus_daily_goal', '3');
await A.cycle(); await D.cycle();
eq(D.store.getRaw('focus_daily_goal'), '3', 'a real edit beats the migrated value');

console.log('Focus history merges per day');
A.clock.t = 50; B.clock.t = 51;
A.store.set('focus_history', [{ date: '2031-01-01', minutes: 30 }]);
B.store.set('focus_history', [{ date: '2031-01-01', minutes: 20 }, { date: '2031-01-02', minutes: 10 }]);
await A.cycle(); await B.cycle(); await A.cycle(); await B.cycle(); await A.cycle(); await B.cycle();
const want = [{ date: '2031-01-01', minutes: 30 }, { date: '2031-01-02', minutes: 10 }];
eq([A.store.get('focus_history'), B.store.get('focus_history')], [want, want], 'larger total per day, both days kept, on both devices');

console.log('Device-only keys never leave');
for (const k of ['focus_isActive', 'focus_mode', 'focus_endTime', 'focus_timeLeft', 'focus_session_start', 'focus_session_type', 'desktop_window_positions', 'task_window_prefs_v2', 'shortcuts', 'calendar_view']) {
    ok(!SYNCED_KEYS.includes(k), `${k} is not in the synced list`);
}
A.store.setRaw('focus_mode', 'running');
await A.cycle(); await B.cycle();
eq(B.store.getRaw('focus_mode'), null, 'a running timer on A never shows up on B');
ok(rowsOf(cloud).filter(r => String(r.key).startsWith('state:')).every(r => SYNCED_KEYS.includes(String(r.key).slice(6))), 'the cloud holds state:* rows only for allow-listed keys');
// a stray state:* row for a key outside the list (hostile or from a newer app) is ignored
cloud.tables.get('app_meta').set('["state:focus_mode"]', { key: 'state:focus_mode', value: 'running', updated_at: '2040-01-01T00:00:00.000Z', deleted_at: null, synced_at: cloud.stamp() });
await B.cycle();
eq(B.store.getRaw('focus_mode'), null, 'an unknown state:* row is ignored');
A.db.db.run("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('local_x', '1')");
A.db.db.run("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('onboarding', '{}')");
await A.cycle();
ok(!rowsOf(cloud).some(r => r.key === 'local_x' || r.key === 'onboarding'), 'local_* and onboarding rows still stay on this PC');

console.log('Settings (work hours, focus lengths) travel in app-settings; device-only parts do not');
const s = { timer: { focus: 50, shortBreak: 10 }, calendar: { workStart: '08:00', workEnd: '16:30' }, shortcuts: { a: 1 }, playlist: [1], aiEndpoint: 'x', sidebar: { mode: 'rail', pinned: true }, notes: { captureHotkey: 'k' } };
const up = syncableSettings(s);
eq([up.timer.focus, up.calendar.workStart, up.calendar.workEnd], [50, '08:00', '16:30'], 'focus lengths and work hours are in the uploaded settings');
eq([up.shortcuts, up.playlist, up.aiEndpoint, up.sidebar.pinned, up.notes.captureHotkey], [undefined, undefined, undefined, undefined, undefined], 'shortcuts, music, aiEndpoint, sidebar.pinned, capture hotkey are left out');
eq(mergeRemoteSettings({ sidebar: { mode: 'expanded', pinned: true }, shortcuts: { mine: 1 } }, s).shortcuts, { mine: 1 }, 'a remote copy never overwrites this PC\'s shortcuts');

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll synced store checks passed');
await close();
process.exit(failed ? 1 : 0);
