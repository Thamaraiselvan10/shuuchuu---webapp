import { v4 as uuidv4 } from 'uuid';
import { dbQuery } from "../platform";
import { captureRows, restoreRows } from './restoreService';
import { htmlToText } from './noteService';
import { encryptJSON, decryptJSON, isUnlocked, keyFromRecord, currentKey, useKey, decryptWith, encryptWith } from './diaryVault';

/*
 * Diary data (brief: docs/phase-one/briefs/diary.md).
 * When the vault exists, the private fields of every entry live only in
 * `cipher` (AES-GCM); title/content/emotions/tags/stickers columns stay empty.
 * Date, type, mood score and word count stay plain (no text).
 */

const now = () => new Date().toISOString();
const PRIVATE = ['title', 'content', 'prompt', 'emotions', 'tags', 'stickers'];
const parse = (v, fallback) => {
    if (Array.isArray(v)) return v;
    try { const x = JSON.parse(v); return Array.isArray(x) ? x : fallback; } catch { return fallback; }
};
const words = (html) => (htmlToText(html).match(/\S+/g) || []).length;
const dayOf = (iso) => {
    const d = new Date(iso || Date.now());
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const toEntry = (row, priv) => ({
    id: row.id,
    entry_date: row.entry_date || dayOf(row.created_at),
    entry_type: row.entry_type || 'free',
    mood_score: row.mood_score ?? null,
    word_count: row.word_count || 0,
    encrypted: Boolean(row.encrypted),
    created_at: row.created_at,
    updated_at: row.updated_at,
    title: priv.title || '',
    content: priv.content || '',
    prompt: priv.prompt || '',
    emotions: parse(priv.emotions, []),
    tags: parse(priv.tags, []),
    stickers: parse(priv.stickers, []),
});

export const diaryService = {
    /* ---------- Vault ---------- */
    getVault: async () => (await dbQuery('SELECT * FROM diary_vault LIMIT 1'))?.[0] || null,

    saveVault: async (record) => {
        await dbQuery('DELETE FROM diary_vault');
        await dbQuery(
            'INSERT INTO diary_vault (id, salt_pin, wrapped_pin, salt_rec, wrapped_rec, auto_lock_min, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
            ['vault', record.salt_pin, record.wrapped_pin, record.salt_rec, record.wrapped_rec, record.auto_lock_min ?? 5, now()]
        );
    },

    /** Sync Option A: this PC has its own PIN, the synced diary has another. Needs the diary unlocked with this PC's PIN.
     * Re-locks this PC's entries with the synced key (entries already under it are left alone), then takes the synced vault.
     * Resolves false for a wrong synced PIN (nothing changed). */
    adoptSyncedVault: async (record, syncedPin) => {
        const newKey = await keyFromRecord(record, syncedPin);
        const oldKey = currentKey();
        if (!newKey || !oldKey) return false;
        const rows = (await dbQuery('SELECT id, cipher FROM diary_entries WHERE encrypted = 1 AND cipher IS NOT NULL')) || [];
        for (const r of rows) {
            let obj;
            try { obj = await decryptWith(oldKey, r.cipher); } catch { continue; } // already under the synced key
            await dbQuery('UPDATE diary_entries SET cipher = ? WHERE id = ?', [await encryptWith(newKey, obj), r.id]);
        }
        await diaryService.saveVault(record);
        useKey(newKey, record);
        return true;
    },

    updateVault: async (patch) => {
        const cols = Object.keys(patch).filter(k => ['salt_pin', 'wrapped_pin', 'auto_lock_min'].includes(k));
        if (!cols.length) return;
        await dbQuery(`UPDATE diary_vault SET ${cols.map(c => `${c} = ?`).join(', ')}`, cols.map(c => patch[c]));
    },

    /* ---------- Entries ---------- */

    /** All entries, decrypted when unlocked. Locked encrypted entries come back with `locked: true`. */
    getAll: async () => {
        const rows = (await dbQuery('SELECT * FROM diary_entries')) || [];
        const out = [];
        for (const r of rows) {
            if (r.encrypted && r.cipher) {
                if (!isUnlocked()) { out.push({ ...toEntry(r, {}), locked: true }); continue; }
                try {
                    out.push(toEntry(r, await decryptJSON(r.cipher)));
                } catch {
                    out.push({ ...toEntry(r, {}), locked: true, broken: true });
                }
            } else {
                out.push(toEntry(r, r));
            }
        }
        return out.sort((a, b) => (b.entry_date || '').localeCompare(a.entry_date || '') || (b.created_at || '').localeCompare(a.created_at || ''));
    },

    /** DIARY-8: throws DIARY_LOCKED_ENTRY when the stored row is PIN-encrypted and the key in memory cannot open it.
     * Saving or deleting such a row would overwrite or erase the only copy (and sync it everywhere). */
    assertOpenable: async (id) => {
        if (!id) return;
        const row = (await dbQuery('SELECT encrypted, cipher FROM diary_entries WHERE id = ?', [id]))?.[0];
        if (!row || !row.encrypted || !row.cipher) return;
        let ok = isUnlocked();
        if (ok) { try { await decryptJSON(row.cipher); } catch { ok = false; } }
        if (!ok) throw Object.assign(new Error("This entry is locked with a PIN this PC doesn't have, so it can't be changed."), { code: 'DIARY_LOCKED_ENTRY' });
    },

    /** Create or update. `entry` has the private fields plus entry_date, entry_type, mood_score. */
    save: async (entry, { vault }) => {
        if (entry.id) await diaryService.assertOpenable(entry.id);
        const id = entry.id || uuidv4();
        const priv = {
            title: entry.title || '',
            content: entry.content || '',
            prompt: entry.prompt || '',
            emotions: JSON.stringify(entry.emotions || []),
            tags: JSON.stringify(entry.tags || []),
            stickers: JSON.stringify(entry.stickers || []),
        };
        const plain = {
            entry_date: entry.entry_date || dayOf(),
            entry_type: entry.entry_type || 'free',
            mood_score: entry.mood_score ?? null,
            word_count: words(entry.content),
        };
        let cols;
        if (vault) {
            const cipher = await encryptJSON(priv);
            cols = { ...plain, encrypted: 1, cipher, title: null, content: null, prompt: null, emotions: null, tags: null, stickers: null, mood: null };
        } else {
            cols = { ...plain, ...priv, encrypted: 0, cipher: null };
        }
        const exists = entry.id && (await dbQuery('SELECT id FROM diary_entries WHERE id = ?', [entry.id]))?.length;
        if (exists) {
            const keys = Object.keys(cols);
            await dbQuery(`UPDATE diary_entries SET ${keys.map(k => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, [...keys.map(k => cols[k]), now(), id]);
        } else {
            const keys = ['id', ...Object.keys(cols), 'created_at', 'updated_at'];
            const vals = [id, ...Object.values(cols), now(), now()];
            await dbQuery(`INSERT INTO diary_entries (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`, vals);
        }
        return id;
    },

    delete: async (id) => {
        await diaryService.assertOpenable(id);
        return dbQuery('DELETE FROM diary_entries WHERE id = ?', [id]);
    },

    /** Encrypt every plain entry (after the vault is created and unlocked). */
    encryptAll: async () => {
        const rows = (await dbQuery('SELECT * FROM diary_entries WHERE encrypted = 0 OR encrypted IS NULL')) || [];
        for (const r of rows) {
            const e = toEntry(r, r);
            await diaryService.save({ ...e, id: r.id }, { vault: true });
        }
        return rows.length;
    },

    /** Decrypt everything back to plain text and remove the vault (turn protection off). */
    decryptAll: async () => {
        const all = await diaryService.getAll();
        if (all.some(e => e.locked)) throw new Error('Unlock first');
        for (const e of all) await diaryService.save(e, { vault: false });
        await dbQuery('DELETE FROM diary_vault');
    },

    /* ---------- Stickers ---------- */
    getStickers: async () => (await dbQuery('SELECT * FROM stickers ORDER BY created_at DESC')) || [],
    addSticker: async (src, name = 'My sticker') => {
        const id = uuidv4();
        await dbQuery('INSERT INTO stickers (id, name, src, kind, created_at) VALUES (?, ?, ?, ?, ?)', [id, name, src, 'photo', now()]);
        return id;
    },
    captureSticker: (id) => captureRows([['stickers', 'id = ?', [id]]]),
    restoreSticker: (captured) => restoreRows(captured),
    deleteSticker: (id) => dbQuery('DELETE FROM stickers WHERE id = ?', [id]),

    /* ---------- Context from the rest of the app (local only) ---------- */

    /** What happened on a day (yyyy-MM-dd): for the "Today in Shuuchuu" card. */
    getDayContext: async (day) => {
        const from = new Date(`${day}T00:00:00`).toISOString();
        const to = new Date(new Date(`${day}T00:00:00`).getTime() + 864e5).toISOString();
        const [tasks, sessions, habits, steps] = await Promise.all([
            dbQuery('SELECT title FROM task_completions WHERE completed_at >= ? AND completed_at < ? ORDER BY completed_at', [from, to]),
            dbQuery("SELECT COALESCE(SUM(duration_minutes), 0) AS m, COUNT(*) AS n FROM pomodoro_sessions WHERE type = 'focus' AND start_at >= ? AND start_at < ?", [from, to]),
            dbQuery(`SELECT h.title FROM habit_logs l JOIN habits h ON h.id = l.habit_id
                     WHERE (l.day = ? OR (l.day IS NULL AND l.completed_at >= ? AND l.completed_at < ?)) AND (l.kind IS NULL OR l.kind != 'skip')`, [day, from, to]),
            dbQuery('SELECT title FROM goal_steps WHERE done = 1 AND done_by IS NULL AND done_at >= ? AND done_at < ?', [from, to]),
        ]);
        return {
            tasks: (tasks || []).map(t => t.title),
            focusMinutes: Number(sessions?.[0]?.m) || 0,
            sessions: Number(sessions?.[0]?.n) || 0,
            habits: (habits || []).map(h => h.title),
            steps: (steps || []).map(s => s.title),
        };
    },

    /** Per-day signals since a date, for "better days" insights. */
    getSignals: async (fromDay) => {
        const from = new Date(`${fromDay}T00:00:00`).toISOString();
        const [focus, tasks, habits] = await Promise.all([
            dbQuery("SELECT start_at, duration_minutes FROM pomodoro_sessions WHERE type = 'focus' AND start_at >= ?", [from]),
            dbQuery('SELECT completed_at FROM task_completions WHERE completed_at >= ?', [from]),
            dbQuery("SELECT day, completed_at, kind FROM habit_logs WHERE (kind IS NULL OR kind != 'skip') AND completed_at >= ?", [from]),
        ]);
        const by = {};
        const bump = (day, k, n = 1) => { by[day] ||= { focus: 0, tasks: 0, habits: 0 }; by[day][k] += n; };
        (focus || []).forEach(r => bump(dayOf(r.start_at), 'focus', Number(r.duration_minutes) || 0));
        (tasks || []).forEach(r => bump(dayOf(r.completed_at), 'tasks'));
        (habits || []).forEach(r => bump(r.day || dayOf(r.completed_at), 'habits'));
        return by;
    },
};
