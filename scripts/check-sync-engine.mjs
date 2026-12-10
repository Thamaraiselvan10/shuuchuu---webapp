// SYNC-1 Step 4a-1/4a-2 check (web port): the sync engine with two device databases and a fake in-memory cloud.
// Covers: merge, deletes, failures, accounts, rewards across devices, diary ciphertext, settings, signed-out deletes.
// Port of the desktop check: devices are DatabaseManager + in-memory store (sql.js in Node), sync modules are loaded
// through Vite SSR, and the real src/platform/index.js is swapped for scripts/lib/platformStub.mjs.
// Run: npm run check:sync
import { startVite, loadSqlJs } from './lib/viteServer.mjs';

let failed = 0, total = 0;
const ok = (c, m) => { total++; if (c) console.log('  ok   ' + m); else { failed++; console.log('  FAIL ' + m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}${JSON.stringify(a) === JSON.stringify(b) ? '' : `  (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`}`);
const SQL = await loadSqlJs();
const { vite, close } = await startVite();

const { createEngine } = await vite.ssrLoadModule('/src/platform/web/sync/engine.js');
const { SyncError } = await vite.ssrLoadModule('/src/platform/web/sync/errors.js');
const { createDiary } = await vite.ssrLoadModule('/src/platform/web/sync/diary.js');
const { createMemoryStorage } = await vite.ssrLoadModule('/src/platform/web/sync/keystore.js');
const settingsSync = await vite.ssrLoadModule('/src/platform/web/sync/settings.js');
const { DatabaseManager, createMemoryStore } = await vite.ssrLoadModule('/src/platform/web/database.js');

async function openDevice() {
    const db = new DatabaseManager({ store: createMemoryStore() });
    const log = console.log; console.log = () => {}; // the manager logs every migration it applies
    try { await db.init({ SQL }); } finally { console.log = log; }
    return db;
}
const q = (m, sql, p = []) => { const s = m.db.prepare(sql); s.bind(p); const r = []; while (s.step()) r.push(s.getAsObject()); s.free(); return r; };

/** In-memory cloud with the same contract as sync/cloud.cjs. One user. */
const makeCloud = () => {
    const tables = new Map(); // tbl -> Map(keyText -> row)
    let tick = 0;
    const pushed = []; // tbl of every push call, to check what was (not) sent
    const c = {
        failNext: 0,
        tables, pushed,
        pk: (tbl, row) => JSON.stringify(tbl === 'note_labels' ? [row.note_id, row.label_id] : [row.id ?? row.key ?? row.article_id ?? row.species ?? row.patch_id ?? row.badge_id]),
        stamp: () => new Date(Date.UTC(2030, 0, 1) + (++tick) * 1000).toISOString().replace('Z', '+00:00'),
        check() { if (c.failNext > 0) { c.failNext--; throw new SyncError('offline', 'down'); } },
        async push(tbl, rows) {
            c.check(); pushed.push(tbl);
            const t = tables.get(tbl) || tables.set(tbl, new Map()).get(tbl);
            let n = 0;
            for (const r of rows) {
                const k = c.pk(tbl, r), cur = t.get(k);
                if (!cur || !cur.updated_at || r.updated_at > cur.updated_at) { t.set(k, { ...r, deleted_at: null, synced_at: c.stamp() }); n++; }
            }
            return n;
        },
        async del(tbl, keys, at) {
            c.check();
            const t = tables.get(tbl) || new Map();
            let n = 0;
            for (const key of keys) {
                const k = c.pk(tbl, key), cur = t.get(k);
                if (cur && (!cur.updated_at || cur.updated_at < at)) { t.set(k, { ...cur, deleted_at: at, updated_at: at, synced_at: c.stamp() }); n++; }
            }
            return n;
        },
        async pull(since, limit = 500) {
            c.check();
            const out = {};
            for (const tbl of Object.keys(since)) {
                const s = since[tbl] ? Date.parse(since[tbl]) : -Infinity;
                out[tbl] = [...(tables.get(tbl) || new Map()).values()].filter(r => Date.parse(r.synced_at) > s)
                    .sort((a, b) => Date.parse(a.synced_at) - Date.parse(b.synced_at)).slice(0, limit).map(r => ({ ...r, user_id: 'u1' }));
            }
            return out;
        },
        async pushSettings(data, at) {
            c.check();
            const t = tables.get('user_settings') || tables.set('user_settings', new Map()).get('user_settings');
            const cur = t.get('["me"]');
            if (cur && cur.updated_at >= at) return 0;
            t.set('["me"]', { data, updated_at: at, deleted_at: null, synced_at: c.stamp() });
            return 1;
        },
        async purge(tbl, col, val) {
            c.check();
            const t = tables.get(tbl);
            if (!t) return;
            for (const [k, r] of [...t]) if (!col || r[col] === val) t.delete(k);
        },
    };
    return c;
};

const makeDevice = async (name, cloud, user = { userId: 'u1', email: 'a@x.test' }) => {
    const db = await openDevice();
    const ctx = { user };
    const storage = createMemoryStorage();
    const diary = createDiary({ db, cloud, storage, initial: await storage.load() });
    const engine = createEngine({ db, cloud, getUser: () => ctx.user, diary });
    return { db, engine, ctx, diary, name, sync: () => engine.cycle() };
};
const title = (d, id) => q(d.db, 'SELECT title FROM tasks WHERE id = ?', [id])[0]?.title;
const T = (id, t, at) => `INSERT INTO tasks (id, title, created_at, updated_at) VALUES ('${id}', '${t}', '2026-01-01T00:00:00.000Z', '${at}')`;

// ---------- 1. first sync (never-synced devices) merges and keeps newer rows ----------
console.log('First sync merge');
const cloud = makeCloud();
const A = await makeDevice('A', cloud);
const B = await makeDevice('B', cloud);
A.db.db.run(T('t1', 'A-old', '2026-02-01T00:00:00.000Z')); A.db.db.run(T('t2', 'A-only', '2026-02-02T00:00:00.000Z'));
B.db.db.run(T('t1', 'B-new', '2026-03-01T00:00:00.000Z')); B.db.db.run(T('t3', 'B-only', '2026-03-02T00:00:00.000Z'));
eq(A.db.getSyncState('enabled'), '0', 'sync is off before the first cycle');
let r = await A.sync();
eq(r.status, 'ok', 'A first cycle ok');
eq(A.db.getSyncState('enabled'), '1', 'A enabled after first sync');
eq(A.db.getSyncState('user_id'), 'u1', 'A user_id stored');
await B.sync(); await A.sync();
for (const d of [A, B]) {
    eq(title(d, 't1'), 'B-new', 'newer row wins on first merge');
    eq([title(d, 't2'), title(d, 't3')], ['A-only', 'B-only'], 'both devices have the other one\'s rows');
}
eq([A.db.outboxCount(), B.db.outboxCount()], [0, 0], 'pulled rows did not echo into the outbox');
const tsA = q(A.db, "SELECT updated_at FROM tasks WHERE id = 't1'")[0].updated_at;
eq(tsA, '2026-03-01T00:00:00.000Z', 'pulled row keeps the cloud updated_at');

// ---------- 2. offline edits on both, last write wins both directions ----------
console.log('Offline edits converge');
A.db.db.run("UPDATE tasks SET title = 'A-edit', updated_at = '2026-05-01T00:00:00.000Z' WHERE id = 't2'");
B.db.db.run("UPDATE tasks SET title = 'B-edit', updated_at = '2026-06-01T00:00:00.000Z' WHERE id = 't2'");
A.db.db.run("UPDATE tasks SET title = 'A-late', updated_at = '2026-07-01T00:00:00.000Z' WHERE id = 't3'");
B.db.db.run("UPDATE tasks SET title = 'B-early', updated_at = '2026-06-15T00:00:00.000Z' WHERE id = 't3'");
await A.sync(); await B.sync(); await A.sync(); await B.sync();
for (const d of [A, B]) eq([title(d, 't2'), title(d, 't3')], ['B-edit', 'A-late'], 'newer edit wins in both directions');
eq([A.db.outboxCount(), B.db.outboxCount()], [0, 0], 'outboxes empty after converging');

// ---------- 3. deletes propagate ----------
console.log('Deletes');
A.db.db.run("DELETE FROM tasks WHERE id = 't3'");
ok(A.engine.pending() === 1, 'a delete is pending');
await A.sync(); await B.sync();
eq(title(B, 't3'), undefined, 'delete reached the other device');
eq(B.db.outboxCount(), 0, 'applied delete did not echo');
B.db.db.run(T('t9', 'tmp', '2026-04-01T00:00:00.000Z')); await B.sync(); await A.sync();
B.db.db.run("DELETE FROM tasks WHERE id = 't9'"); await B.sync(); await A.sync();
eq(title(A, 't9'), undefined, 'row created on B then deleted on B is gone on A');

// ---------- 4. outbox is cleared only after the cloud accepted it ----------
console.log('Failure keeps the outbox');
A.db.db.run("UPDATE tasks SET title = 'A-retry' WHERE id = 't2'");
cloud.failNext = 1;
let threw = null; try { await A.sync(); } catch (e) { threw = e; }
ok(threw && threw.code === 'offline', 'cycle throws a SyncError when the cloud fails');
eq(A.engine.pending(), 1, 'change is still queued after a failed push');
await A.sync();
eq(A.engine.pending(), 0, 'queue empty after a good cycle');
await B.sync();
eq(title(B, 't2'), 'A-retry', 'the retried change arrived');

// ---------- 5. diary: ciphertext only, passphrase gate; vault never leaves ----------
console.log('Diary');
const PASS = 'correct horse battery staple';
const diaryRows = () => [...(cloud.tables.get('diary_entries') || new Map()).values()];
A.db.db.run("INSERT INTO diary_entries (id, title, content, mood_score, entry_date, created_at) VALUES ('d1', 'secret title', 'my private words', 4, '2026-01-02', '2026-01-02T08:00:00.000Z')");
A.db.db.run("INSERT INTO diary_vault (id, salt_pin, wrapped_pin, salt_rec, wrapped_rec, created_at) VALUES ('vault', 'SALTPINX', 'WRAPPEDPINKEY', 'SALTRECX', 'WRAPPEDRECKEY', '2026-01-01T00:00:00.000Z')");
await A.sync();
eq(diaryRows().length, 0, 'no passphrase: nothing from the diary is uploaded');
ok(!cloud.tables.has('diary_vault') && !cloud.pushed.includes('diary_vault'), 'no passphrase: the vault is not uploaded either');
eq(A.diary.status('u1'), 'needsPassphrase', 'status needsPassphrase while signed in without a passphrase');
eq(A.diary.status(null), 'off', 'status off when signed out');
eq(A.engine.pending(), 0, 'diary changes waiting for a passphrase are not counted as pending');
ok(A.db.outboxCount() > 0, 'they stay queued for later');
eq((await A.diary.setPassphrase('u1', 'short')).error.code, 'weak_passphrase', 'a short passphrase is refused');
const made = await A.diary.setPassphrase('u1', PASS);
ok(made.ok && made.created, 'first passphrase creates the params');
eq(A.diary.status('u1'), 'on', 'status on after the passphrase');
await A.sync();
const sent = diaryRows();
eq(sent.length, 1, 'the entry is uploaded once the passphrase is set');
const wire = JSON.stringify([...cloud.tables.entries()].map(([t, m]) => [t, [...m.values()]]));
ok(!/secret title|my private words|2026-01-02|WRAPPEDPINKEY|WRAPPEDRECKEY|SALTPINX|SALTRECX/.test(wire), 'no diary plaintext (or any vault column) anywhere in the cloud');
ok(sent[0].cipher.startsWith('enc:v1:') && sent[0].title === null && sent[0].content === null && sent[0].mood_score === null, 'cloud row = id + updated_at + one envelope');
const vrow = [...(cloud.tables.get('diary_vault') || new Map()).values()];
ok(vrow.length === 1 && vrow[0].wrapped_pin.startsWith('enc:v1:') && vrow[0].salt_pin === '' && vrow[0].salt_rec === '' && vrow[0].wrapped_rec === '' && vrow[0].auto_lock_min === null && vrow[0].created_at === null, 'the vault is uploaded only as one envelope (other columns empty)');
const paramsRow = [...cloud.tables.get('app_meta').values()].find(r => r.key === 'diary_sync_params');
ok(paramsRow && JSON.parse(paramsRow.value).iter >= 310000, 'params (salt, iterations >= 310,000, check value) are in the cloud');
ok(!JSON.stringify(paramsRow).includes(PASS), 'the passphrase is not in the cloud');

// second device: wrong passphrase is rejected and changes nothing
await B.sync();
eq(q(B.db, 'SELECT COUNT(*) AS n FROM diary_entries')[0].n, 0, 'device without a passphrase gets no diary rows');
const bad = await B.diary.setPassphrase('u1', 'wrong passphrase here');
eq(bad.error && bad.error.code, 'wrong_passphrase', 'wrong passphrase is rejected');
eq(B.diary.status('u1'), 'needsPassphrase', 'still locked after a wrong passphrase');
eq(diaryRows().length, 1, 'the cloud diary was not overwritten');
const good = await B.diary.setPassphrase('u1', PASS);
ok(good.ok && !good.created, 'right passphrase unlocks (params are reused, not recreated)');
await B.sync();
eq(q(B.db, "SELECT title, content, mood_score, entry_date FROM diary_entries WHERE id = 'd1'")[0], { title: 'secret title', content: 'my private words', mood_score: 4, entry_date: '2026-01-02' }, 'second device reads the entry after decrypting');
B.db.db.run("UPDATE diary_entries SET content = 'edited on B' WHERE id = 'd1'");
await B.sync(); await A.sync();
eq(q(A.db, "SELECT content FROM diary_entries WHERE id = 'd1'")[0].content, 'edited on B', 'edits travel (encrypted) both ways');
ok(!JSON.stringify(diaryRows()).includes('edited on B'), 'the edit is ciphertext in the cloud too');

// an entry already sealed by the local PIN vault: uploaded only inside the envelope
A.db.db.run("INSERT INTO diary_entries (id, encrypted, cipher, entry_date, created_at) VALUES ('d2', 1, 'PINIV.PINCIPHERTEXT', '2026-01-03', '2026-01-03T08:00:00.000Z')");
await A.sync(); await B.sync();
ok(diaryRows().find(r => r.id === 'd2').cipher.startsWith('enc:v1:'), 'vault-sealed entry is wrapped again for the cloud');
eq(q(B.db, "SELECT cipher, encrypted FROM diary_entries WHERE id = 'd2'")[0], { cipher: 'PINIV.PINCIPHERTEXT', encrypted: 1 }, 'and comes back byte for byte (still sealed by the PIN vault)');

// a cloud row that is not ours (plaintext, or sealed under another key) is never applied
cloud.tables.get('diary_entries').set('["evil"]', { id: 'evil', title: 'plain', cipher: null, updated_at: '2031-01-01T00:00:00.000Z', synced_at: cloud.stamp() });
cloud.tables.get('diary_entries').set('["evil2"]', { id: 'evil2', cipher: 'enc:v1:AAAAAAAAAAAAAAAA:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', updated_at: '2031-01-01T00:00:00.000Z', synced_at: cloud.stamp() });
await B.sync();
eq(q(B.db, "SELECT COUNT(*) AS n FROM diary_entries WHERE id LIKE 'evil%'")[0].n, 0, 'plaintext or undecryptable cloud rows are skipped');
cloud.tables.get('diary_entries').delete('["evil"]'); cloud.tables.get('diary_entries').delete('["evil2"]');

// deletes carry no text; forgotten passphrase: cloud copy removed, local diary untouched, new passphrase re-uploads
A.db.db.run("DELETE FROM diary_entries WHERE id = 'd2'"); await A.sync(); await B.sync();
eq(q(B.db, "SELECT COUNT(*) AS n FROM diary_entries WHERE id = 'd2'")[0].n, 0, 'diary delete propagates');
await A.diary.resetCloud();
eq([diaryRows().length, [...cloud.tables.get('app_meta').values()].some(r => r.key === 'diary_sync_params')], [0, false], 'reset removes the cloud diary and its params');
eq(q(A.db, 'SELECT COUNT(*) AS n FROM diary_entries')[0].n, 1, 'reset leaves the local diary alone');
eq(A.diary.status('u1'), 'needsPassphrase', 'reset forgets the key on this device');
const NEWPASS = 'a brand new passphrase';
ok((await A.diary.setPassphrase('u1', NEWPASS)).created, 'a new passphrase starts a new set of params');
await A.sync();
eq(diaryRows().length, 1, 'the whole local diary is uploaded again under the new passphrase');
await B.sync();
eq(B.diary.status('u1'), 'needsPassphrase', 'another device drops its old key when the params change');
ok((await B.diary.setPassphrase('u1', NEWPASS)).ok, 'and accepts the new passphrase');
A.diary.clear();
eq(A.diary.status('u1'), 'needsPassphrase', 'clear (sign-out) removes the key');
ok((await A.diary.setPassphrase('u1', NEWPASS)).ok, 'key can be derived again from the passphrase');
await A.sync(); await B.sync();

// ---------- 5b. diary vault sync (Option A): the PIN-wrapped key only travels sealed in the passphrase envelope ----------
console.log('Diary vault sync');
const dv = await vite.ssrLoadModule('/src/services/diaryVault.js'); // the real WebCrypto vault
const VPASS = 'vault sync passphrase';
const cloudV = makeCloud();
const vcols = ['salt_pin', 'wrapped_pin', 'salt_rec', 'wrapped_rec'];
const vaultOf = (d) => q(d.db, "SELECT salt_pin, wrapped_pin, salt_rec, wrapped_rec FROM diary_vault WHERE id = 'vault'")[0] || null;
const putVault = (d, rec, at) => d.db.db.run(`INSERT OR REPLACE INTO diary_vault (id, salt_pin, wrapped_pin, salt_rec, wrapped_rec, auto_lock_min, created_at${at ? ', updated_at' : ''}) VALUES ('vault', ?, ?, ?, ?, 5, '2026-01-01T00:00:00.000Z'${at ? ', ?' : ''})`, [rec.salt_pin, rec.wrapped_pin, rec.salt_rec, rec.wrapped_rec, ...(at ? [at] : [])]);
const putEntry = (d, id, cipher) => d.db.db.run("INSERT INTO diary_entries (id, encrypted, cipher, entry_date, created_at) VALUES (?, 1, ?, '2026-02-01', '2026-02-01T08:00:00.000Z')", [id, cipher]);
const cloudVaultOf = (cl) => [...(cl.tables.get('diary_vault') || new Map()).values()].find(r => !r.deleted_at);
const cloudVault = () => [...(cloudV.tables.get('diary_vault') || new Map()).values()].find(r => !r.deleted_at);
const VA = await makeDevice('VA', cloudV), VB = await makeDevice('VB', cloudV), VC = await makeDevice('VC', cloudV), VE = await makeDevice('VE', cloudV);

const made1 = await dv.createVault('1234'); // device A: PIN 1234, one locked entry
putVault(VA, made1.record);
putEntry(VA, 'va1', await dv.encryptJSON({ title: 'locked title', content: 'locked body' }));
await VA.sync();
ok(!cloudV.tables.has('diary_vault') && !cloudV.pushed.includes('diary_vault'), 'vault: never pushed while no passphrase is set');
ok((await VA.diary.setPassphrase('u1', VPASS)).ok, 'vault: passphrase set on A');
await VA.sync();
const env1 = cloudVault();
ok(env1 && env1.wrapped_pin.startsWith('enc:v1:') && vcols.filter(c => c !== 'wrapped_pin').every(c => env1[c] === ''), 'vault: pushed as one envelope, other text columns empty');
const wireV = JSON.stringify([...cloudV.tables.entries()].map(([t, m]) => [t, [...m.values()]]));
ok(vcols.every(c => !wireV.includes(made1.record[c])), 'vault: no PIN-wrapped key, wrapped recovery key or salt in any cloud payload');
ok(!wireV.includes('locked title') && !wireV.includes('locked body'), 'vault: no entry text either');

await VB.sync(); // no passphrase yet: nothing arrives
eq(vaultOf(VB), null, 'vault: a device without the passphrase gets no vault');
ok((await VB.diary.setPassphrase('u1', VPASS)).ok, 'vault: passphrase set on B');
await VB.sync();
eq(vaultOf(VB), vaultOf(VA), 'vault: device B without a vault receives A\'s vault byte for byte');
const bRec = vaultOf(VB), bEntry = q(VB.db, "SELECT cipher FROM diary_entries WHERE id = 'va1'")[0].cipher;
dv.lock();
ok(!(await dv.unlockWithPin(bRec, '0000')), 'vault: a wrong PIN does not open it on B');
ok(await dv.unlockWithPin(bRec, '1234'), 'vault: the same PIN unlocks the synced vault on B');
eq((await dv.decryptJSON(bEntry)).title, 'locked title', 'vault: B opens the PIN-locked entry written on A');
eq(VB.diary.vaultConflict(), null, 'vault: no conflict when B had no vault');

// PIN change on A (same data key) reaches B
await dv.unlockWithPin(vaultOf(VA), '1234');
const re = await dv.rewrapPin('5678');
VA.db.db.run('UPDATE diary_vault SET salt_pin = ?, wrapped_pin = ?', [re.salt_pin, re.wrapped_pin]);
await VA.sync(); await VB.sync();
ok(await dv.unlockWithPin(vaultOf(VB), '5678') && !(await dv.unlockWithPin(vaultOf(VB), '1234')), 'vault: a PIN change on A follows to B');

// B-like device with its OWN vault and a locked entry: kept, flagged, never pushed
const madeC = await dv.createVault('9999');
putVault(VC, madeC.record);
putEntry(VC, 'vc1', await dv.encryptJSON({ title: 'C own entry' }));
const cloudBefore = JSON.stringify(cloudVault());
ok((await VC.diary.setPassphrase('u1', VPASS)).ok, 'vault: passphrase set on C');
await VC.sync();
eq(vaultOf(VC), { ...madeC.record }, 'vault conflict: C keeps its own vault (not silently replaced)');
eq(JSON.stringify(cloudVault()), cloudBefore, 'vault conflict: C does not overwrite the synced vault either');
ok(VC.diary.vaultConflict() && VC.diary.vaultConflict().wrapped_rec === made1.record.wrapped_rec, 'vault conflict: the synced vault is remembered for adopting');
eq(VC.engine.pending(), 0, 'vault conflict: the held vault is not counted as pending');
ok(await VC.diary.setPassphrase('u1', VPASS) && VC.diary.status('u1') === 'on', 'vault conflict: diary sync stays on');
ok(q(VC.db, "SELECT COUNT(*) AS n FROM diary_entries WHERE id = 'va1'")[0].n === 1, 'vault conflict: A\'s entry still arrives (locked until the PIN is adopted)');

// adopt: unlock with C's PIN, enter the synced PIN, re-lock C's entries with the synced key, take the synced vault
await dv.unlockWithPin(vaultOf(VC), '9999');
const conflict = VC.diary.vaultConflict();
const newKey = await dv.keyFromRecord(conflict, '5678');
ok(newKey && !(await dv.keyFromRecord(conflict, '1111')), 'vault adopt: only the synced PIN opens the synced vault');
for (const r of q(VC.db, 'SELECT id, cipher FROM diary_entries WHERE encrypted = 1')) {
    let o; try { o = await dv.decryptWith(dv.currentKey(), r.cipher); } catch { continue; }
    VC.db.db.run('UPDATE diary_entries SET cipher = ? WHERE id = ?', [await dv.encryptWith(newKey, o), r.id]);
}
putVault(VC, conflict); dv.useKey(newKey); VC.diary.resolveVaultConflict();
await VC.sync(); await VA.sync();
eq(VC.diary.vaultConflict(), null, 'vault adopt: conflict cleared');
dv.lock(); await dv.unlockWithPin(vaultOf(VC), '5678');
eq([(await dv.decryptJSON(q(VC.db, "SELECT cipher FROM diary_entries WHERE id = 'vc1'")[0].cipher)).title, (await dv.decryptJSON(q(VC.db, "SELECT cipher FROM diary_entries WHERE id = 'va1'")[0].cipher)).title], ['C own entry', 'locked title'], 'vault adopt: both C\'s entry and A\'s open with the synced PIN');
ok(await dv.unlockWithPin(vaultOf(VA), '5678'), 'vault adopt: A still unlocks with the same PIN');

// device with its own vault but nothing locked: takes the synced one even if its own looks newer
const madeE = await dv.createVault('4242');
putVault(VE, madeE.record, '2035-01-01T00:00:00.000Z');
ok((await VE.diary.setPassphrase('u1', VPASS)).ok, 'vault: passphrase set on E');
const cloudBeforeE = JSON.stringify(cloudVault());
await VE.sync();
eq(vaultOf(VE), vaultOf(VA), 'vault: a device with an empty own vault takes the synced one');
eq(JSON.stringify(cloudVault()), cloudBeforeE, 'vault: and did not overwrite it');

// DIARY-8: the vault is pulled before the entries, so a device with its own empty vault is never judged against entries that just arrived
const SYNC_ORDER = VA.db.constructor.SYNC_TABLES.map(t => t.table);
ok(SYNC_ORDER.indexOf('diary_vault') < SYNC_ORDER.indexOf('diary_entries'), 'vault order: diary_vault is synced before diary_entries');
const madeH = await dv.createVault('3131'); // B has its own vault with 0 entries; A's locked entry arrives in the same pull
const VH = await makeDevice('VH', cloudV);
putVault(VH, madeH.record, '2035-01-01T00:00:00.000Z');
ok((await VH.diary.setPassphrase('u1', VPASS)).ok, 'vault: passphrase set on H');
await VH.sync();
eq(vaultOf(VH), vaultOf(VA), 'vault force: own vault with 0 entries, the locked entries from A arrive in the same page: the synced vault is taken');
eq(VH.diary.vaultConflict(), null, 'vault force: and no conflict is left behind');
ok(q(VH.db, "SELECT COUNT(*) AS n FROM diary_entries WHERE id = 'va1'")[0].n === 1, 'vault force: the locked entry arrived');
await VH.sync();
eq(vaultOf(VH), vaultOf(VA), 'vault force: stays on the synced vault on the next cycle');

// a cloud vault that is not sealed (bare PIN-wrapped key) is never applied
const VF = await makeDevice('VF', cloudV); await VF.diary.setPassphrase('u1', VPASS);
cloudV.tables.get('diary_vault').set('["bare"]', { id: 'bare', salt_pin: 'a', wrapped_pin: 'BARE.KEY', salt_rec: 'b', wrapped_rec: 'c', updated_at: '2040-01-01T00:00:00.000Z', synced_at: cloudV.stamp() });
await VF.sync();
eq(q(VF.db, "SELECT COUNT(*) AS n FROM diary_vault WHERE id = 'bare'")[0].n, 0, 'vault: a plaintext cloud vault row is skipped');
cloudV.tables.get('diary_vault').delete('["bare"]');

// vault removed on A (protection turned off): entries become plain first, then the delete follows where it is safe
VA.db.db.run("UPDATE diary_entries SET encrypted = 0, cipher = NULL, title = 'now plain' WHERE id IN ('va1', 'vc1')");
VA.db.db.run('DELETE FROM diary_vault');
await VA.sync(); await VB.sync(); await VC.sync();
eq(vaultOf(VB), null, 'vault delete: B had no locked entries left, so its vault is removed too');
eq(q(VB.db, "SELECT title FROM diary_entries WHERE id = 'va1'")[0].title, 'now plain', 'vault delete: and its entries arrived as plain text');
ok(vaultOf(VC) !== null || q(VC.db, "SELECT COUNT(*) AS n FROM diary_entries WHERE encrypted = 1 AND cipher IS NOT NULL")[0].n === 0, 'vault delete: a device that still has locked entries never loses its vault');
const lockedGuard = await makeDevice('VG', cloudV); await lockedGuard.diary.setPassphrase('u1', VPASS);
putVault(lockedGuard, madeC.record); putEntry(lockedGuard, 'vg1', 'PIN.CIPHER');
await lockedGuard.sync();
eq(lockedGuard.diary.vaultConflict(), null, 'vault delete: nothing to compare once the cloud vault is gone');
ok(vaultOf(lockedGuard) !== null, 'vault delete: a deleted cloud vault never removes the vault of a device with locked entries');

// reset cloud diary removes the cloud vault row too
await VB.diary.resetCloud();
eq([...(cloudV.tables.get('diary_vault') || new Map()).values()].length, 0, 'reset: the cloud vault row is removed with the cloud diary');

// ---------- 5c. DIARY-9: vault offers (the main PC's PIN reaches the second PC, sealed) ----------
console.log('Diary vault offers');
{
    const c5 = makeCloud();
    const PM = await makeDevice('OM', c5), PS = await makeDevice('OS', c5);
    const madeY = await dv.createVault('1111'), madeX = await dv.createVault('2222'); // S wrote Y first (it is in the cloud); M has X
    const keyY = await dv.keyFromRecord(madeY.record, '1111'), keyX = await dv.keyFromRecord(madeX.record, '2222');
    putVault(PS, madeY.record); putEntry(PS, 'sy1', await dv.encryptWith(keyY, { title: 'S entry' }));
    putVault(PM, madeX.record); putEntry(PM, 'mx1', await dv.encryptWith(keyX, { title: 'M entry' }));
    ok((await PS.diary.setPassphrase('u1', VPASS)).ok, 'offer: passphrase set on S'); await PS.sync();
    ok((await PM.diary.setPassphrase('u1', VPASS)).ok, 'offer: passphrase set on M'); await PM.sync();
    ok(PM.diary.vaultConflict() !== null, 'offer: M is in conflict (the cloud vault is S\'s)');
    const offerKey = 'diary_vault_offer:' + PM.db.getSyncState('device_id');
    const offerRow = () => (c5.tables.get('app_meta') || new Map()).get(JSON.stringify([offerKey]));
    const row1 = offerRow();
    ok(row1 && !row1.deleted_at && row1.value.startsWith('enc:v1:'), 'offer: M published its vault as one sealed envelope');
    const wireOffer = JSON.stringify(row1);
    const wireAll5 = JSON.stringify([...c5.tables.entries()].map(([t, m]) => [t, [...m.values()]]));
    ok(vcols.every(c => !wireOffer.includes(madeX.record[c])) && !wireOffer.includes('salt_rec') && !wireOffer.includes('wrapped_pin'), 'offer: no clear salt or wrapped value in the offer\'s wire text');
    ok(vcols.every(c => !wireAll5.includes(madeX.record[c])), 'offer: M\'s PIN-wrapped key, recovery key and salts are in no cloud payload');
    eq(cloudVaultOf(c5) && cloudVaultOf(c5).wrapped_pin.startsWith('enc:v1:'), true, 'offer: the cloud still has one vault (not overwritten)');
    await PM.sync();
    eq(offerRow().updated_at, row1.updated_at, 'offer: not rewritten while the vault is unchanged');

    // an older build (no diary code, no passphrase) just keeps the sealed text as an ordinary app_meta row
    const OB = await makeDevice('OB', c5); await OB.sync();
    eq(q(OB.db, "SELECT value FROM app_meta WHERE key = ?", [offerKey])[0]?.value, row1.value, 'older build: the offer is only a sealed app_meta row (harmless)');
    eq(q(OB.db, 'SELECT COUNT(*) AS n FROM diary_vault')[0].n, 0, 'older build: and it is never a vault');
    await OB.diary.refreshOffer();
    eq(OB.diary.vaultOffer(), null, 'older build: nothing offered without the passphrase');

    await PS.sync();
    eq(PS.diary.vaultConflict(), null, 'offer: S has no conflict');
    await PS.diary.refreshOffer(); await OB.diary.refreshOffer(); await PM.diary.refreshOffer(); // web: the offer is a cache that a cycle (index.js) or this call refreshes
    const offer = PS.diary.vaultOffer();
    ok(offer && vcols.every(c => offer[c] === madeX.record[c]), 'offer: S sees M\'s vault as an offer');
    ok(!OB.diary.vaultOffer() && !PM.diary.vaultOffer(), 'offer: M never sees its own offer');

    // race guard: resolve refuses when a conflict appeared since the caller looked
    const spare = await makeDevice('OG', c5);
    spare.db.setSyncState('vault_conflict', JSON.stringify(madeY.record));
    eq(spare.diary.resolveVaultConflict({ adopted: 'offer' }), false, 'race guard: resolve refuses while a conflict is pending');
    eq(spare.db.getSyncState('vault_local_wins'), null, 'race guard: and sets no local-wins override');

    // S adopts: re-lock its entries with X, take the offered vault (newer than the cloud one), local wins
    for (const r of q(PS.db, 'SELECT id, cipher FROM diary_entries WHERE encrypted = 1')) {
        let o; try { o = await dv.decryptWith(keyY, r.cipher); } catch { continue; }
        PS.db.db.run('UPDATE diary_entries SET cipher = ? WHERE id = ?', [await dv.encryptWith(keyX, o), r.id]);
    }
    putVault(PS, offer, new Date(Date.now() + 5000).toISOString());
    eq(PS.diary.resolveVaultConflict({ adopted: 'offer' }), true, 'adopt: resolve accepted');
    await PS.sync();
    const cv = cloudVaultOf(c5);
    const opened = cv && await PS.diary.codec.open('diary_vault', cv);
    ok(opened && opened.wrapped_rec === madeX.record.wrapped_rec, 'adopt: S\'s vault replaced the older cloud vault (local wins)');
    eq(vaultOf(PS).wrapped_rec, madeX.record.wrapped_rec, 'adopt: S keeps the adopted vault (the older cloud vault did not come back)');
    eq(PS.diary.vaultConflict(), null, 'adopt: no conflict on S');
    await PS.sync();
    eq(PS.db.getSyncState('vault_local_wins'), null, 'adopt: the override is cleared once the cloud has the same key');

    await PM.sync();
    eq(PM.diary.vaultConflict(), null, 'adopt: M\'s conflict cleared');
    ok(offerRow() && offerRow().deleted_at, 'adopt: M\'s offer was deleted (tombstone)');
    eq(q(PM.db, 'SELECT COUNT(*) AS n FROM app_meta WHERE key = ?', [offerKey])[0].n, 0, 'adopt: and is gone from M');
    eq(vaultOf(PM).wrapped_rec, madeX.record.wrapped_rec, 'adopt: M still has its own vault');
    await PS.sync(); await PM.sync();
    const sy = q(PM.db, "SELECT cipher FROM diary_entries WHERE id = 'sy1'")[0], mx = q(PS.db, "SELECT cipher FROM diary_entries WHERE id = 'mx1'")[0];
    eq([sy && (await dv.decryptWith(keyX, sy.cipher)).title, mx && (await dv.decryptWith(keyX, mx.cipher)).title], ['S entry', 'M entry'], 'adopt: both PCs open each other\'s entries with the one PIN');
    await PS.diary.refreshOffer();
    eq(PS.diary.vaultOffer(), null, 'adopt: no offer left to show');
    await OB.sync();
    eq(q(OB.db, 'SELECT COUNT(*) AS n FROM app_meta WHERE key = ?', [offerKey])[0].n, 0, 'older build: the offer tombstone arrives too');
}

// ---------- 6. different account on this PC: ask, then wipeLocal / merge ----------
console.log('Another account');
const cloud2 = makeCloud();
await cloud2.push('tasks', [{ id: 'c1', title: 'cloud2', created_at: 'x', updated_at: '2026-08-01T00:00:00.000Z' }]);
const Cw = await makeDevice('Cwipe', cloud2, { userId: 'u1', email: 'a@x.test' });
Cw.db.db.run(T('l1', 'local', '2026-01-01T00:00:00.000Z'));
await Cw.sync();
cloud2.tables.get('tasks').delete('["l1"]'); // the second account's cloud only has c1
Cw.ctx.user = { userId: 'u2', email: 'b@x.test' };
r = await Cw.sync();
eq(r.status, 'needsDecision', 'user change asks first');
eq(title(Cw, 'l1'), 'local', 'nothing changed while waiting');
Cw.engine.decide('wipeLocal');
r = await Cw.sync();
eq(r.status, 'ok', 'cycle runs after the answer');
eq(q(Cw.db, 'SELECT id FROM tasks ORDER BY id').map(x => x.id), ['c1'], 'wipeLocal: only the cloud data remains');
eq(Cw.db.getSyncState('user_id'), 'u2', 'user_id switched');

const cloud3 = makeCloud();
const Cm = await makeDevice('Cmerge', cloud3);
Cm.db.db.run(T('m1', 'mine', '2026-01-01T00:00:00.000Z')); await Cm.sync();
Cm.ctx.user = { userId: 'u3', email: 'c@x.test' };
eq((await Cm.sync()).status, 'needsDecision', 'asks again for a third account');
Cm.engine.decide('merge'); await Cm.sync();
ok(cloud3.tables.get('tasks').size === 1, 'merge uploads this PC\'s rows to the new account');

// ---------- 7. stop (sign out) ----------
console.log('Stop');
A.db.db.run("UPDATE tasks SET title = 'x' WHERE id = 't2'");
A.engine.stop({ wipe: false });
eq(A.db.getSyncState('enabled'), '0', 'enabled=0 after sign out');
eq(title(A, 't2'), 'x', 'keep-data sign out keeps rows');
A.engine.stop({ wipe: true });
eq([q(A.db, 'SELECT COUNT(*) AS n FROM tasks')[0].n, A.db.outboxCount()], [0, 0], 'wipe leaves an empty local DB and queue');

// ---------- 8. deletes made while signed out reach the cloud at the next sign-in ----------
console.log('Signed-out deletes');
const cloud4 = makeCloud();
const D1 = await makeDevice('D1', cloud4), D2 = await makeDevice('D2', cloud4);
D1.db.db.run(T('s1', 'keep', '2026-01-01T00:00:00.000Z')); D1.db.db.run(T('s2', 'gone', '2026-01-01T00:00:00.000Z')); D1.db.db.run(T('s3', 'edit', '2026-01-01T00:00:00.000Z'));
await D1.sync(); await D2.sync();
D1.engine.stop({ wipe: false }); // signed out, data kept
D1.db.db.run("DELETE FROM tasks WHERE id = 's2'");
D1.db.db.run("UPDATE tasks SET title = 'edited offline', updated_at = '2031-01-01T00:00:00.000Z' WHERE id = 's3'");
eq(D1.db.getOutbox().map(e => `${e.op}:${e.pk}`), ['delete:{"id":"s2"}'], 'signed out: only the delete is remembered (edits are not queued)');
await D1.sync(); await D2.sync();
eq(title(D2, 's2'), undefined, 'the delete reached the cloud and the other device at the next sign-in');
eq(title(D2, 's1'), 'keep', 'other rows are untouched');
// a different account signs in: the old account's deletes are dropped
const cloud5 = makeCloud();
await cloud5.push('tasks', [{ id: 'z1', title: 'u2 task', created_at: 'x', updated_at: '2026-08-01T00:00:00.000Z' }, { id: 's1', title: 'u2 own', created_at: 'x', updated_at: '2026-08-01T00:00:00.000Z' }]);
D1.engine.stop({ wipe: false });
D1.db.db.run("DELETE FROM tasks WHERE id = 's1'");
ok(D1.db.outboxCount() === 1, 'delete recorded while signed out (same user so far)');
D1.ctx.user = { userId: 'u2', email: 'b@x.test' };
const dels = [];
const origDel = cloud5.del; cloud5.del = async (...a) => { dels.push(a); return origDel(...a); };
const D1b = createEngine({ db: D1.db, cloud: cloud5, getUser: () => D1.ctx.user, diary: D1.diary });
eq((await D1b.cycle()).status, 'needsDecision', 'another account asks first');
D1b.decide('merge'); await D1b.cycle();
eq(dels.length, 0, 'the previous account\'s delete was not sent to the new account');
eq(cloud5.tables.get('tasks').get('["s1"]').deleted_at, null, 'new account\'s own row with the same id survives');
// never-synced device records nothing
const N = await makeDevice('Nsync', makeCloud());
N.db.db.run(T('n1', 'x', '2026-01-01T00:00:00.000Z')); N.db.db.run("DELETE FROM tasks WHERE id = 'n1'");
eq(N.db.outboxCount(), 0, 'a PC that never synced queues nothing');

// ---------- 9. settings: last write wins, device-only keys stay home ----------
console.log('Settings');
const cloud6 = makeCloud();
const S1 = await makeDevice('S1', cloud6), S2 = await makeDevice('S2', cloud6);
await S1.sync(); await S2.sync();
ok(settingsSync.queue(S1.db, { theme: 'dark', sidebar: { mode: 'expanded' } }, '2031-01-01T00:00:00.000Z'), 'settings queued');
eq(S1.engine.pending(), 1, 'queued settings count as pending');
await S1.sync();
eq(S1.engine.pending(), 0, 'and are cleared once the cloud has them');
let out = await S2.sync();
ok(out.settings === true, 'the other device is told new settings arrived');
eq(settingsSync.remote(S2.db), { data: { theme: 'dark', sidebar: { mode: 'expanded' } }, updatedAt: '2031-01-01T00:00:00.000Z' }, 'and gets the payload');
out = await S2.sync();
ok(out.settings === false, 'nothing new on the next cycle');
settingsSync.queue(S2.db, { theme: 'light' }, '2030-06-01T00:00:00.000Z'); // older write loses
await S2.sync(); await S1.sync();
eq(settingsSync.remote(S1.db).data.theme, 'dark', 'an older settings write does not replace a newer one');
settingsSync.queue(S2.db, { theme: 'light' }, '2032-01-01T00:00:00.000Z');
await S2.sync(); out = await S1.sync();
eq(settingsSync.remote(S1.db).data.theme, 'light', 'a newer write wins on the other device');
ok(!settingsSync.queue(S2.db, { theme: 'x' }, '2031-01-01T00:00:00.000Z'), 'an older payload is not even queued');
const SS = await vite.ssrLoadModule('/src/utils/settingsSync.js');
const full = { theme: 'dark', shortcuts: { a: 1 }, playlist: [{ id: 1 }], currentTrack: { id: 1 }, aiEndpoint: 'http://x', notes: { captureHotkey: 'K', other: 1 }, sidebar: { pinned: true, mode: 'rail' } };
eq(SS.syncableSettings(full), { theme: 'dark', notes: { other: 1 }, sidebar: { mode: 'rail' } }, 'device-only keys are not sent');
const merged = SS.mergeRemoteSettings({ ...full, theme: 'light', notes: { captureHotkey: 'MINE', other: 0 }, sidebar: { pinned: false, mode: 'auto' } }, { theme: 'dark', shortcuts: { b: 2 }, notes: { captureHotkey: 'THEIRS', other: 5 }, sidebar: { pinned: true, mode: 'expanded' } });
eq([merged.theme, merged.shortcuts, merged.notes, merged.sidebar, merged.aiEndpoint], ['dark', { a: 1 }, { other: 5, captureHotkey: 'MINE' }, { mode: 'expanded', pinned: false }, 'http://x'], 'remote settings never overwrite this PC\'s device-only values');

// ---------- 10. rewards across devices (real rewardService, through the same SQL path as the app) ----------
console.log('Rewards across devices');
const cloud7 = makeCloud();
const R1 = await makeDevice('R1', cloud7), R2 = await makeDevice('R2', cloud7);
let cur = R1;
globalThis.__dev = { get db() { return cur.db; } }; // read by scripts/lib/platformStub.mjs (dbQuery / deviceId)
const { rewardService: rs } = await vite.ssrLoadModule('/src/services/rewardService.js');
const as = async (d, fn) => { cur = d; return fn(); };
const round = async (d) => { await as(d, () => rs.sync()); await d.sync(); };
const everyone = async () => { for (const d of [R1, R2, R1, R2, R1]) await round(d); };
const ledgerOf = (d) => q(d.db, 'SELECT * FROM reward_ledger ORDER BY created_at, seq');
const balance = (d) => q(d.db, 'SELECT COALESCE(SUM(coins), 0) AS c, COALESCE(SUM(xp), 0) AS x FROM reward_ledger')[0];
const rowsOf = (d, source, id) => ledgerOf(d).filter(r => r.source === source && (id === undefined || r.source_id === id)).length;
const at = (n) => new Date(Date.now() + n * 1000).toISOString();
const done = (d, id, taskId, title, when) => d.db.db.run('INSERT INTO task_completions (id, task_id, title, completed_at) VALUES (?, ?, ?, ?)', [id, taskId, title, when]);
await everyone(); // both have started_at, freezes, ...
const idR1 = R1.db.getSyncState('device_id'), idR2 = R2.db.getSyncState('device_id');
ok(idR1 !== idR2, 'two devices, two ids');

// a task done on one device is not paid again on the other
done(R1, 'c1', 'tX', 'Write the report', at(1));
await as(R1, () => rs.sync());
const paid = balance(R1).c;
ok(paid > 0 && rowsOf(R1, 'task', 'tX') === 1, 'device 1 pays the task once');
await everyone();
eq([rowsOf(R2, 'task', 'tX'), balance(R1), balance(R2)], [1, balance(R1), balance(R1)], 'device 2 pulled the payout and did not pay the same task again');
eq(q(R2.db, "SELECT COUNT(*) AS n FROM task_completions WHERE task_id = 'tX'")[0].n, 1, '(device 2 does have the completion)');

// each device verifies its own chain; a rewritten row is detected
eq([(await as(R1, () => rs.verify())).ok, (await as(R2, () => rs.verify())).ok], [true, true], 'every chain verifies on both devices');
R2.db.db.run("UPDATE reward_ledger SET coins = coins + 100 WHERE source = 'task' AND source_id = 'tX'");
const broken = await as(R2, () => rs.verify());
ok(!broken.ok, 'a changed row from the other device is detected');
R2.db.db.run("UPDATE reward_ledger SET coins = coins - 100 WHERE source = 'task' AND source_id = 'tX'");
ok((await as(R2, () => rs.verify())).ok, 'and verifies again when restored');
// legacy rows (no device_id) belong to this device
R1.db.db.run('UPDATE reward_ledger SET device_id = NULL');
ok((await as(R1, () => rs.verify())).ok, 'rows without a device_id verify as this device\'s own chain');
R1.db.db.run('UPDATE reward_ledger SET device_id = ? WHERE device_id IS NULL', [idR1]);

// undo / redo across devices keeps the net payout right
const unit = paid;
R1.db.db.run("DELETE FROM task_completions WHERE task_id = 'tX'");
await everyone();
eq([balance(R1).c, balance(R2).c], [0, 0], 'undo on device 1 takes the coins back everywhere');
done(R2, 'c2', 'tX', 'Write the report', at(2));
await everyone();
eq([balance(R1).c, balance(R2).c], [unit, unit], 'doing it again on device 2 gives them back once');
R2.db.db.run("DELETE FROM task_completions WHERE task_id = 'tX'");
await everyone();
eq([balance(R1).c, balance(R2).c], [0, 0], 'a second undo (on the other device) works too');
done(R1, 'c3', 'tX', 'Write the report', at(3));
await everyone();
eq([balance(R1).c, balance(R2).c], [unit, unit], 'and a second redo');

// the same task done on both devices while offline: paid twice, then one payout is cancelled (by the later row's device)
done(R1, 'c4', 'tY', 'Plan the week', at(10));
done(R2, 'c5', 'tY', 'Plan the week', at(11));
await as(R1, () => rs.sync()); await as(R2, () => rs.sync()); // neither has seen the other's payout
eq(rowsOf(R1, 'task', 'tY') + rowsOf(R2, 'task', 'tY'), 1 + 1, 'offline, each device paid it once (before they meet)');
const before = balance(R1).c;
await everyone();
const dups = ledgerOf(R1).filter(r => r.source === 'dup');
eq(dups.length, 1, 'after syncing, exactly one device cancelled the duplicate');
eq(dups[0].device_id, idR2, 'the one that sorts later (device 2, later time) cancels its own');
const unitY = balance(R1).c - 0 - (unit);
eq([balance(R1).c, balance(R2).c], [balance(R2).c, balance(R1).c], 'both devices agree on the balance');
ok(balance(R1).c < before + unitY * 2 + 1 && balance(R1).c === unit + unitY, 'the task counts once in the balance');

// an undo of that task is applied once even though both devices had paid it
R1.db.db.run("DELETE FROM task_completions WHERE task_id = 'tY'"); R2.db.db.run("DELETE FROM task_completions WHERE task_id = 'tY'");
await everyone();
eq([balance(R1).c, balance(R2).c], [unit, unit], 'undone on both devices at once: taken back exactly once');
done(R1, 'c6', 'tY', 'Plan the week', at(20));
await everyone();
eq([balance(R1).c, balance(R2).c], [unit + unitY, unit + unitY], 'and restored exactly once');

// daily cap across devices: 5 x 12 coins on each device on the same day
const focus = (d, i, base) => d.db.db.run("INSERT INTO pomodoro_sessions (id, task_id, start_at, end_at, duration_minutes, interrupted, type) VALUES (?, NULL, ?, ?, 60, 0, 'focus')", [`f${i}-${d.name}`, at(base + i), at(base + i)]);
const day = (await as(R1, async () => q(R1.db, 'SELECT day FROM reward_ledger LIMIT 1')[0].day));
const dayCoins = (d) => q(d.db, "SELECT COALESCE(SUM(coins),0) AS c FROM reward_ledger WHERE day = ?", [day])[0].c;
const coinsBefore = dayCoins(R1);
for (let i = 1; i <= 5; i++) focus(R1, i, 100);
for (let i = 1; i <= 5; i++) focus(R2, i, 200);
await as(R1, () => rs.sync()); await as(R2, () => rs.sync()); // offline: each is under its own cap
const solo = dayCoins(R1) - coinsBefore;
ok(solo > 0, 'device 1 earned focus coins on its own');
await everyone();
eq(dayCoins(R1), dayCoins(R2), 'devices agree on the day total');
const earned = q(R1.db, "SELECT COALESCE(SUM(coins),0) AS c FROM reward_ledger WHERE day = ? AND source IN ('task','lucky','focus','habit','quest','restart') AND coins > 0", [day])[0].c;
ok(earned > 60, 'sanity: together the devices earned more than the cap before reversals');
const capRows = q(R1.db, "SELECT * FROM reward_ledger WHERE source = 'cap'");
ok(capRows.length > 0 && capRows.every(r => r.device_id === idR2), 'only the device whose rows came later reversed (never both)');
const net = q(R1.db, "SELECT COALESCE(SUM(coins),0) AS c FROM reward_ledger WHERE day = ? AND source IN ('task','lucky','focus','habit','quest','restart','dup','cap','reverse','restore')", [day])[0].c;
eq(net, 60, 'the day nets exactly the cap across devices (every task is done again at this point)');
const caps1 = rowsOf(R1, 'cap');
await everyone(); await everyone();
eq([rowsOf(R1, 'cap'), rowsOf(R2, 'cap')], [caps1, caps1], 'more rounds change nothing (reversals are not repeated)');
eq([(await as(R1, () => rs.verify())).ok, (await as(R2, () => rs.verify())).ok], [true, true], 'chains still verify after dup and cap rows');

// garden_last_visit is this PC's own clock: never tracked, never uploaded
R1.db.db.run("INSERT OR REPLACE INTO reward_meta (key, value) VALUES ('garden_last_visit', '\"x\"')");
await everyone();
ok(![...(cloud7.tables.get('reward_meta') || new Map()).values()].some(r => r.key === 'garden_last_visit'), 'reward_meta garden_last_visit stays on this PC');
ok([...(cloud7.tables.get('reward_meta') || new Map()).values()].some(r => r.key === 'started_at'), 'other reward_meta keys do sync');

// ---------- 11. GOAL-5 goal covers ----------
console.log('Goal covers');
const cloud8 = makeCloud();
const G1 = await makeDevice('G1', cloud8), G2 = await makeDevice('G2', cloud8);
const gcols = q(G1.db, 'PRAGMA table_info(goals)').map(c => c.name);
ok(gcols.includes('cover') && gcols.includes('cover_pos'), 'goals has cover and cover_pos after the migration');
await G1.sync(); await G2.sync(); // both enabled, nothing pending
const img = 'data:image/webp;base64,AAAA';
G1.db.db.run("INSERT INTO goals (id, title, status, created_at, updated_at, cover, cover_pos) VALUES ('g1', 'Cover me', 'active', '2031-01-01T00:00:00.000Z', '2031-01-01T00:00:00.000Z', 'preset:sprout', NULL)");
G1.db.db.run("INSERT INTO goals (id, title, status, created_at, updated_at, cover, cover_pos) VALUES ('g2', 'Mine', 'active', '2031-01-01T00:00:00.000Z', '2031-01-01T00:00:00.000Z', '" + img + "', 37)");
await G1.sync(); await G2.sync();
eq(q(G2.db, "SELECT id, cover, cover_pos FROM goals ORDER BY id"), [{ id: 'g1', cover: 'preset:sprout', cover_pos: null }, { id: 'g2', cover: img, cover_pos: 37 }], 'cover and cover_pos travel to the other device');
G2.db.db.run("UPDATE goals SET cover = NULL, cover_pos = NULL, updated_at = '2031-02-01T00:00:00.000Z' WHERE id = 'g2'");
await G2.sync(); await G1.sync();
eq(q(G1.db, "SELECT cover, cover_pos FROM goals WHERE id = 'g2'"), [{ cover: null, cover_pos: null }], 'removing a cover syncs too');
// A cloud row from an older cloud (no cover columns) never wipes a local cover
G1.db.applyRemote('goals', [{ id: 'g1', title: 'Cover me', status: 'active', updated_at: '2031-03-01T00:00:00.000Z' }], []);
eq(q(G1.db, "SELECT cover FROM goals WHERE id = 'g1'")[0].cover, 'preset:sprout', 'a cloud row without the columns keeps the local cover');
// Transport: a cloud that does not have the columns yet is retried without them
{
    const { create } = await vite.ssrLoadModule('/src/platform/web/sync/cloud.js');
    const seen = [];
    const client = { rpc: async (fn, args) => { seen.push(Object.keys(args.rows[0])); return seen.length === 1 ? { error: { message: 'column "cover" of relation "goals" does not exist' } } : { data: 1 }; } };
    const t = create(() => client);
    eq(await t.push('goals', [{ id: 'g', title: 'x', cover: 'preset:river', cover_pos: 1 }]), 1, 'push succeeds when the cloud lacks the cover columns');
    eq(seen, [['id', 'title', 'cover', 'cover_pos'], ['id', 'title']], 'and the retry leaves the new columns out');
    const t2 = create(() => ({ rpc: async () => ({ error: { message: 'permission denied for table goals' } }) }));
    let code = null; try { await t2.push('goals', [{ id: 'g' }]); } catch (e) { code = e.code; }
    eq(code, 'other', 'other cloud errors are not swallowed');
}

await close();
console.log(failed ? `
${failed} of ${total} check(s) FAILED` : `
All ${total} sync engine checks passed`);
process.exit(failed ? 1 : 0);
