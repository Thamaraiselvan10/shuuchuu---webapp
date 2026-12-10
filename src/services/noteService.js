import { v4 as uuidv4 } from 'uuid';
import { dbQuery } from "../platform";
import { captureRows, restoreRows } from './restoreService';

/*
 * Notes data (brief: docs/phase-one/briefs/notes.md).
 * notes: content (HTML from the editor) + plain_text (search), inbox, pinned,
 * archived, trashed_at (30-day Trash), kind (note | sketch), sketch (JSON).
 * labels + note_labels (Keep-style), note_links (to task | goal | event).
 * Note-to-note links are note://<id> hrefs inside the content.
 */

const TRASH_DAYS = 30;
const now = () => new Date().toISOString();
const FIELDS = ['title', 'content', 'plain_text', 'color', 'pinned', 'archived', 'trashed_at', 'inbox', 'kind', 'sketch'];

/** Strip HTML to text (for search and snippets). */
export const htmlToText = (html) => String(html || '')
    // Older notes (the previous editor) used <div> for lines.
    .replace(/<(br|div|\/p|\/div|\/h[1-6]|\/li|\/blockquote|\/pre|hr)(\s[^>]*)?\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Plain text (from capture) -> simple HTML paragraphs. */
export const textToHtml = (text) => String(text || '')
    .split(/\n+/)
    .filter(Boolean)
    .map(line => `<p>${escapeHtml(line)}</p>`)
    .join('');

/** A capture: first line = title (max 80 chars), the rest = body. */
export const captureToNote = (text) => {
    const lines = String(text || '').trim().split('\n');
    let title = lines[0].trim();
    let rest = lines.slice(1).join('\n').trim();
    if (title.length > 80) {
        rest = `${title}${rest ? `\n${rest}` : ''}`;
        title = `${title.slice(0, 77).trimEnd()}…`;
    }
    return { title, content: textToHtml(rest) };
};

let pinsMigrated = false;
const migrateLocalPins = async () => {
    if (pinsMigrated) return;
    pinsMigrated = true;
    try {
        const raw = localStorage.getItem('pinned_notes');
        if (!raw) return;
        const ids = JSON.parse(raw);
        if (Array.isArray(ids)) {
            for (const id of ids) await dbQuery('UPDATE notes SET pinned = 1 WHERE id = ?', [id]);
        }
        localStorage.removeItem('pinned_notes');
        localStorage.removeItem('note_draft');
    } catch {
        // nothing to move
    }
};

export const noteService = {
    /** Every note (including archived and trashed) with its label ids and links. Purges old Trash first. */
    getAll: async () => {
        await migrateLocalPins();
        const cutoff = new Date(Date.now() - TRASH_DAYS * 864e5).toISOString();
        const old = await dbQuery('SELECT id FROM notes WHERE trashed_at IS NOT NULL AND trashed_at < ?', [cutoff]);
        for (const n of old || []) await noteService.deleteForever(n.id);

        const [notes, nl, links] = await Promise.all([
            dbQuery('SELECT * FROM notes ORDER BY updated_at DESC'),
            dbQuery('SELECT * FROM note_labels'),
            dbQuery('SELECT * FROM note_links ORDER BY created_at ASC'),
        ]);
        const labelsBy = {};
        for (const r of nl || []) (labelsBy[r.note_id] ||= []).push(r.label_id);
        const linksBy = {};
        for (const r of links || []) (linksBy[r.note_id] ||= []).push(r);
        return (notes || []).map(n => ({
            ...n,
            kind: n.kind || 'note',
            plain_text: n.plain_text ?? htmlToText(n.content),
            labelIds: labelsBy[n.id] || [],
            links: linksBy[n.id] || [],
        }));
    },

    create: async ({ title = '', content = '', inbox = 0, kind = 'note', sketch = null, color = null, labelIds = [] } = {}) => {
        const id = uuidv4();
        const ts = now();
        await dbQuery(
            `INSERT INTO notes (id, title, content, plain_text, color, pinned, archived, trashed_at, inbox, kind, sketch, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, 0, 0, NULL, ?, ?, ?, ?, ?)`,
            [id, title, content, htmlToText(content), color, inbox ? 1 : 0, kind, sketch, ts, ts]
        );
        for (const lid of labelIds) await dbQuery('INSERT OR IGNORE INTO note_labels (note_id, label_id) VALUES (?, ?)', [id, lid]);
        return id;
    },

    /** Partial update. Pass { touch: false } to keep updated_at (e.g. pin, color). */
    update: async (id, updates, { touch = true } = {}) => {
        const data = { ...updates };
        if ('content' in data) data.plain_text = htmlToText(data.content);
        const cols = Object.keys(data).filter(k => FIELDS.includes(k));
        if (!cols.length) return;
        const sets = cols.map(c => `${c} = ?`);
        const vals = cols.map(c => data[c]);
        if (touch) { sets.push('updated_at = ?'); vals.push(now()); }
        await dbQuery(`UPDATE notes SET ${sets.join(', ')} WHERE id = ?`, [...vals, id]);
    },

    trash: (id) => noteService.update(id, { trashed_at: now(), pinned: 0 }, { touch: false }),
    restore: (id) => noteService.update(id, { trashed_at: null }, { touch: false }),

    deleteForever: async (id) => {
        await dbQuery('DELETE FROM note_labels WHERE note_id = ?', [id]);
        await dbQuery('DELETE FROM note_links WHERE note_id = ?', [id]);
        await dbQuery('DELETE FROM notes WHERE id = ?', [id]);
    },

    emptyTrash: async () => {
        const rows = await dbQuery('SELECT id FROM notes WHERE trashed_at IS NOT NULL');
        for (const r of rows || []) await noteService.deleteForever(r.id);
    },

    // ---------- Labels ----------
    getLabels: async () => (await dbQuery('SELECT * FROM labels ORDER BY name COLLATE NOCASE ASC')) || [],

    createLabel: async (name, color = null) => {
        const id = uuidv4();
        await dbQuery('INSERT INTO labels (id, name, color, created_at) VALUES (?, ?, ?, ?)', [id, name.trim(), color, now()]);
        return id;
    },

    renameLabel: (id, name) => dbQuery('UPDATE labels SET name = ? WHERE id = ?', [name.trim(), id]),

    deleteLabel: async (id) => {
        await dbQuery('DELETE FROM note_labels WHERE label_id = ?', [id]);
        await dbQuery('DELETE FROM labels WHERE id = ?', [id]);
    },

    /** The label and its note_labels rows, for Undo (UI-1). */
    captureLabel: (id) => captureRows([['labels', 'id = ?', [id]], ['note_labels', 'label_id = ?', [id]]]),
    captureLink: (id) => captureRows([['note_links', 'id = ?', [id]]]),
    restoreCaptured: (captured) => restoreRows(captured),

    setNoteLabels: async (noteId, labelIds) => {
        await dbQuery('DELETE FROM note_labels WHERE note_id = ?', [noteId]);
        for (const lid of labelIds) await dbQuery('INSERT OR IGNORE INTO note_labels (note_id, label_id) VALUES (?, ?)', [noteId, lid]);
    },

    // ---------- Links (task | goal | event) ----------
    addLink: async (noteId, targetType, targetId) => {
        const existing = await dbQuery('SELECT id FROM note_links WHERE note_id = ? AND target_type = ? AND target_id = ?', [noteId, targetType, targetId]);
        if (existing?.length) return existing[0].id;
        const id = uuidv4();
        await dbQuery('INSERT INTO note_links (id, note_id, target_type, target_id, created_at) VALUES (?, ?, ?, ?, ?)', [id, noteId, targetType, targetId, now()]);
        return id;
    },

    removeLink: (id) => dbQuery('DELETE FROM note_links WHERE id = ?', [id]),

    /** Notes linked to a goal / task / event (not trashed). */
    notesFor: async (targetType, targetId) => (await dbQuery(
        `SELECT n.id, n.title, n.plain_text, n.updated_at FROM note_links l JOIN notes n ON n.id = l.note_id
         WHERE l.target_type = ? AND l.target_id = ? AND n.trashed_at IS NULL ORDER BY n.updated_at DESC`,
        [targetType, targetId]
    )) || [],

    /** NOTE-11: every live note linked to a task, for the note count on task rows. [{ task_id, note_id, title }] */
    taskLinks: async () => (await dbQuery(
        `SELECT l.target_id AS task_id, n.id AS note_id, n.title AS title FROM note_links l JOIN notes n ON n.id = l.note_id
         WHERE l.target_type = 'task' AND n.trashed_at IS NULL ORDER BY l.created_at ASC`
    )) || [],

    /** Create a note already linked to something (Goals, Calendar). Returns its id. */
    createLinked: async ({ title, content, targetType, targetId }) => {
        const id = await noteService.create({ title, content });
        await noteService.addLink(id, targetType, targetId);
        return id;
    },
};
