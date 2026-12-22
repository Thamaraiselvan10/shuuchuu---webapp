// MIRRORS src/pages/Notes.jsx @ 0f89363
// WEB-ONLY. Notes data + handlers for the phone/tablet screens. Same services (noteService, calendarService, addTask, deleteWithUndo)
// and the same storage keys as the desktop page (notes_view, notes_layout, notes_sort, notes_resurface_hidden). No new keys.
// A phone has two mounted instances while an editor is pushed (the list frame below it), so writes broadcast
// a window event and every instance reloads (debounced).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { differenceInCalendarDays, format, isToday, parseISO } from 'date-fns';
import { useToast } from '../../../../context/ToastContext';
import { useConfirm } from '../../../../context/ConfirmContext';
import { deleteWithUndo } from '../../../../utils/undo';
import { useTasks } from '../../../../context/TasksContext';
import { useGoals } from '../../../../context/GoalsContext';
import { noteService, captureToNote, htmlToText } from '../../../../services/noteService';
import { calendarService } from '../../../../services/calendarService';
import { onNotesChanged, onSyncApplied, exportPdf } from '../../../../platform';
import { goalStatus } from '../../../../utils/goalInsights';
import { useFrame } from '../../hooks/useStack';

export const NOTE_COLORS = ['', 'amber', 'coral', 'rose', 'violet', 'blue', 'teal', 'green', 'slate'];
export const SORTS = [{ id: 'edited', label: 'Last edited' }, { id: 'created', label: 'Created' }, { id: 'title', label: 'Title' }];
export const INBOX_NUDGE = 10;
const BUS = 'shuuchuu:mx-notes-changed';

const read = (k, f) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : f; } catch { return f; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } };
const todayKey = () => new Date().toISOString().slice(0, 10);

export const firstImage = (html) => (String(html || '').match(/<img[^>]+src="([^"]+)"/) || [])[1] || null;
export const ago = (iso) => {
    const d = iso ? parseISO(iso) : null;
    if (!d) return '';
    if (isToday(d)) return format(d, 'h:mm a');
    if (differenceInCalendarDays(new Date(), d) < 7) return format(d, 'EEE');
    return format(d, 'MMM d');
};
/** Snippet around the first match (or the start). */
export const snippet = (text, q, len = 120) => {
    const t = (text || '').replace(/\s+/g, ' ').trim();
    if (!q) return t.slice(0, len);
    const i = t.toLowerCase().indexOf(q.toLowerCase());
    if (i < 0) return t.slice(0, len);
    const start = Math.max(0, i - 40);
    return `${start > 0 ? '…' : ''}${t.slice(start, start + len)}`;
};
export const isSketch = (n) => n.kind === 'sketch' || /data-sketch/.test(n.content || '');
export const isEmptyNote = (n) => n && n.kind !== 'sketch' && !n.title?.trim() && !htmlToText(n.content).trim() && !firstImage(n.content) && !(n.links || []).length;

export function useNotesData() {
    const { showToast } = useToast();
    const confirm = useConfirm();
    const { tasks, addTask } = useTasks();
    const { goals } = useGoals();
    const frame = useFrame();

    const [notes, setNotes] = useState([]);
    const [labels, setLabels] = useState([]);
    const [events, setEvents] = useState([]);
    const [loaded, setLoaded] = useState(false);
    const [view, setView] = useState(() => read('notes_view', 'all'));
    const [layout, setLayout] = useState(() => read('notes_layout', 'list'));
    const [sort, setSort] = useState(() => read('notes_sort', 'edited'));
    const [search, setSearch] = useState('');
    const [saveState, setSaveState] = useState('saved');
    const [pdfBusy, setPdfBusy] = useState(false);
    const [resurfaceHidden, setResurfaceHidden] = useState(() => read('notes_resurface_hidden', null) === todayKey());
    const pending = useRef(null);
    const timer = useRef(null);
    const alive = useRef(true);

    useEffect(() => write('notes_view', view), [view]);
    useEffect(() => write('notes_layout', layout), [layout]);
    useEffect(() => write('notes_sort', sort), [sort]);

    const load = useCallback(async () => {
        const [n, l] = await Promise.all([noteService.getAll(), noteService.getLabels()]);
        if (!alive.current) return;
        // Words typed in the last 600 ms are not saved yet: keep them on top of what was just read (mirror of the desktop page).
        const p = pending.current;
        setNotes(p ? n.map((x) => (x.id === p.id ? { ...x, ...p } : x)) : n);
        setLabels(l);
        setLoaded(true);
    }, []);
    const broadcast = useCallback(() => window.dispatchEvent(new CustomEvent(BUS, { detail: { from: pending } })), []);
    useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
    useEffect(() => { load(); calendarService.getEvents().then((e) => { if (alive.current) setEvents(e || []); }); }, [load]);
    useEffect(() => onNotesChanged(load), [load]);
    // Cloud sync brought notes in: refresh the list in place (mirror of the desktop page).
    useEffect(() => onSyncApplied((tables) => {
        if (Array.isArray(tables) && tables.some((t) => ['notes', 'labels', 'note_labels', 'note_links', 'stickers'].includes(t))) load();
    }), [load]);
    useEffect(() => {
        let t = null;
        const on = (e) => { if (e.detail?.from === pending) return; clearTimeout(t); t = setTimeout(load, 250); };
        window.addEventListener(BUS, on);
        return () => { clearTimeout(t); window.removeEventListener(BUS, on); };
    }, [load]);
    // A frame that comes back to the top (editor popped) shows fresh data.
    useEffect(() => { if (frame.isTop && loaded) load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [frame.isTop]);

    /* ---------- Saving (autosave 600 ms after typing stops) ---------- */

    const flush = useCallback(async () => {
        clearTimeout(timer.current);
        const p = pending.current;
        if (!p) return;
        pending.current = null;
        const { id, ...updates } = p;
        await noteService.update(id, updates);
        if (alive.current) {
            setNotes((prev) => prev.map((n) => (n.id === id ? {
                ...n, ...updates,
                plain_text: 'content' in updates ? htmlToText(updates.content) : n.plain_text,
                updated_at: new Date().toISOString(),
            } : n)));
            setSaveState('saved');
        }
        broadcast();
    }, [broadcast]);

    const queueSave = useCallback((id, patch) => {
        pending.current = { ...(pending.current?.id === id ? pending.current : {}), id, ...patch };
        setSaveState('saving');
        clearTimeout(timer.current);
        timer.current = setTimeout(flush, 600);
    }, [flush]);

    useEffect(() => () => { flush(); }, [flush]);
    useEffect(() => {
        // Never lose typing when the app is backgrounded or the tab closes.
        const f = () => { if (document.visibilityState === 'hidden') flush(); };
        document.addEventListener('visibilitychange', f);
        window.addEventListener('pagehide', flush);
        return () => { document.removeEventListener('visibilitychange', f); window.removeEventListener('pagehide', flush); };
    }, [flush]);

    /* ---------- Views ---------- */

    const live = useMemo(() => notes.filter((n) => !n.trashed_at), [notes]);
    const counts = useMemo(() => ({
        inbox: live.filter((n) => n.inbox && !n.archived).length,
        all: live.filter((n) => !n.archived).length,
        sketches: live.filter((n) => !n.archived && isSketch(n)).length,
        archive: live.filter((n) => n.archived).length,
        trash: notes.filter((n) => n.trashed_at).length,
    }), [live, notes]);
    const labelCount = (id) => live.filter((n) => !n.archived && n.labelIds.includes(id)).length;

    const shown = useMemo(() => {
        const q = search.trim().toLowerCase();
        let list;
        if (q) {
            list = live.filter((n) => (n.title || '').toLowerCase().includes(q) || (n.plain_text || '').toLowerCase().includes(q)
                || n.labelIds.some((id) => labels.find((l) => l.id === id)?.name.toLowerCase().includes(q)));
        } else if (view === 'inbox') list = live.filter((n) => n.inbox && !n.archived);
        else if (view === 'sketches') list = live.filter((n) => !n.archived && isSketch(n));
        else if (view === 'archive') list = live.filter((n) => n.archived);
        else if (view === 'trash') list = notes.filter((n) => n.trashed_at);
        else if (view.startsWith('label:')) list = live.filter((n) => !n.archived && n.labelIds.includes(view.slice(6)));
        else list = live.filter((n) => !n.archived);
        const by = {
            edited: (a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''),
            created: (a, b) => (b.created_at || '').localeCompare(a.created_at || ''),
            title: (a, b) => (a.title || '').localeCompare(b.title || '', undefined, { sensitivity: 'base' }),
        }[sort];
        return [...list].sort((a, b) => (view !== 'trash' ? (b.pinned || 0) - (a.pinned || 0) : 0) || by(a, b));
    }, [notes, live, labels, view, sort, search]);

    const viewTitle = search.trim() ? 'Search results'
        : view === 'inbox' ? 'Inbox' : view === 'sketches' ? 'Sketches' : view === 'archive' ? 'Archive' : view === 'trash' ? 'Trash'
            : view.startsWith('label:') ? (labels.find((l) => l.id === view.slice(6))?.name || 'Label') : 'All notes';

    const resurface = useMemo(() => {
        if (resurfaceHidden || search) return null;
        const pool = live.filter((n) => !n.archived && !n.inbox && n.updated_at && differenceInCalendarDays(new Date(), parseISO(n.updated_at)) >= 14 && (n.title || n.plain_text));
        if (!pool.length) return null;
        const seed = todayKey().split('-').reduce((s, x) => s * 31 + Number(x), 7);
        return pool[seed % pool.length];
    }, [live, resurfaceHidden, search]);
    const hideResurface = () => { write('notes_resurface_hidden', todayKey()); setResurfaceHidden(true); };

    /* ---------- Create ---------- */

    const createNote = async ({ title = '', content = '', kind = 'note', sketch = null } = {}) => {
        await flush();
        const labelIds = view.startsWith('label:') ? [view.slice(6)] : [];
        const id = await noteService.create({ title, content, kind, sketch, labelIds });
        await load();
        if (['trash', 'archive', 'inbox'].includes(view) || (view === 'sketches' && kind !== 'sketch')) setView('all');
        setSearch('');
        broadcast();
        return id;
    };

    const submitCapture = async (text) => {
        const t = (text || '').trim();
        if (!t) return false;
        const { title, content } = captureToNote(t);
        await noteService.create({ title, content, inbox: 1 });
        await load();
        broadcast();
        showToast('Saved to Inbox. Sort it later.', 'success');
        return true;
    };

    /* ---------- Note actions ---------- */

    const patchNote = async (note, updates, { touch = false, reload = true } = {}) => {
        await noteService.update(note.id, updates, { touch });
        if (reload) await load();
        broadcast();
    };

    // Trash is already reversible; the toast makes it one tap.
    const trashNote = async (note) => {
        await flush();
        await deleteWithUndo({
            message: 'Moved to Trash. Kept for 30 days.',
            remove: async () => { await noteService.trash(note.id); await load(); broadcast(); },
            restore: async () => { await noteService.restore(note.id); await load(); broadcast(); },
        });
    };

    const restoreNote = async (note) => { await noteService.restore(note.id); await load(); broadcast(); };

    // Costly: gone for good, so confirm. Returns true when deleted.
    const deleteNoteForever = async (note) => {
        const ok = await confirm({
            title: `Delete “${note.title?.trim() || 'Untitled'}” forever?`,
            body: "It is removed from the Trash, with its labels and links. This can't be undone.",
            tone: 'danger',
            confirmLabel: 'Delete forever',
            cancelLabel: 'Keep in Trash',
        });
        if (!ok) return false;
        await noteService.deleteForever(note.id);
        await load();
        broadcast();
        showToast('Note deleted forever.', 'info');
        return true;
    };

    const emptyTrash = async () => {
        const n = notes.filter((x) => x.trashed_at).length;
        if (!n) return false;
        const ok = await confirm({
            title: 'Empty the Trash?',
            body: `${n} ${n === 1 ? 'note' : 'notes'} will be deleted forever. This can't be undone.`,
            tone: 'danger',
            confirmLabel: 'Empty trash',
            cancelLabel: 'Keep in Trash',
        });
        if (!ok) return false;
        await noteService.emptyTrash();
        await load();
        broadcast();
        showToast('Trash emptied.', 'info');
        return true;
    };

    const removeLink = async (chip) => {
        const captured = await noteService.captureLink(chip.id);
        await deleteWithUndo({
            message: 'Link removed.',
            remove: async () => { await noteService.removeLink(chip.id); await load(); broadcast(); },
            restore: async () => { await noteService.restoreCaptured(captured); await load(); broadcast(); },
        });
    };

    const archiveNote = async (note) => {
        await flush();
        await patchNote(note, { archived: note.archived ? 0 : 1, inbox: 0 });
        showToast(note.archived ? 'Back in your notes' : 'Archived', 'info');
    };

    const toggleLabel = async (note, labelId) => {
        const next = note.labelIds.includes(labelId) ? note.labelIds.filter((x) => x !== labelId) : [...note.labelIds, labelId];
        await noteService.setNoteLabels(note.id, next);
        await load();
        broadcast();
    };

    const sendTaskItem = async (note, text) => {
        if (!note) return;
        const task = await addTask({ title: text, category: 'Inbox', priority: 1, description: `From note "${note.title || 'Untitled'}".` });
        if (task?.id) await noteService.addLink(note.id, 'task', task.id);
        await load();
        broadcast();
        showToast(`Sent to Tasks (Inbox): ${text}`, 'success');
    };

    const linkTo = async (note, type, id) => {
        await noteService.addLink(note.id, type, id);
        await load();
        broadcast();
    };

    /** NOTE-12: export the open note as a PDF (includes edits not yet auto-saved). */
    const exportNotePdf = async (note) => {
        setPdfBusy(true);
        try {
            const live = pending.current?.id === note.id ? { ...note, ...pending.current } : note;
            const names = (note.labelIds || []).map((lid) => labels.find((l) => l.id === lid)?.name).filter(Boolean);
            const { buildNotePdfHtml, notePdfName } = await import('../../../../utils/notePdf'); // lazy: carries the PDF fonts
            const res = await exportPdf({ html: await buildNotePdfHtml(live, names), suggestedName: notePdfName(live) });
            if (res?.ok) showToast(res.path ? `Saved PDF to ${res.path}` : 'PDF ready', 'success');
            else if (!res?.cancelled) showToast(res?.error || 'Could not create the PDF.', 'error');
        } finally { setPdfBusy(false); }
    };

    // NOTE-11: make a task from this note and link it (note_links).
    const createTaskFromNote = async (note, taskData) => {
        const created = await addTask(taskData);
        await noteService.addLink(note.id, 'task', created.id);
        await load();
        broadcast();
        showToast(`Task created and linked: ${taskData.title.length > 32 ? `${taskData.title.slice(0, 31)}…` : taskData.title}`, 'success');
    };

    /* ---------- Labels ---------- */

    const createLabel = async (name, attachTo = null) => {
        const n = name.trim();
        if (!n) return null;
        const id = await noteService.createLabel(n);
        if (attachTo) await noteService.setNoteLabels(attachTo.id, [...attachTo.labelIds, id]);
        await load();
        broadcast();
        return id;
    };
    const renameLabel = async (id, name) => {
        const n = name.trim();
        if (!n) return;
        await noteService.renameLabel(id, n);
        await load();
        broadcast();
    };
    // Small and reversible: the label is removed from its notes, and Undo puts it back on the same ones.
    const deleteLabel = async (label) => {
        const captured = await noteService.captureLabel(label.id);
        const n = captured.find((c) => c.table === 'note_labels')?.rows.length || 0;
        await deleteWithUndo({
            message: `Label "${label.name}" deleted${n ? `, removed from ${n} ${n === 1 ? 'note' : 'notes'}` : ''}.`,
            remove: async () => {
                await noteService.deleteLabel(label.id);
                if (view === `label:${label.id}`) setView('all');
                await load();
                broadcast();
            },
            restore: async () => { await noteService.restoreCaptured(captured); await load(); broadcast(); },
        });
    };

    /* ---------- Inbox sorting ---------- */

    const inboxNotes = useMemo(() => live.filter((n) => n.inbox && !n.archived).sort((a, b) => (a.created_at || '').localeCompare(b.created_at || '')), [live]);
    const activeGoals = useMemo(() => goals.filter((g) => goalStatus(g) === 'active'), [goals]);

    const sortKeep = async (note, { labelIds, goalId }) => {
        await noteService.setNoteLabels(note.id, labelIds);
        if (goalId) await noteService.addLink(note.id, 'goal', goalId);
        await noteService.update(note.id, { inbox: 0 }, { touch: false });
        await load();
        broadcast();
    };
    const sortTask = async (note, { labelIds, goalId }) => {
        const task = await addTask({ title: note.title || snippet(note.plain_text, '', 80) || 'Untitled', description: note.plain_text || '', category: 'Inbox', priority: 1 });
        await noteService.setNoteLabels(note.id, labelIds);
        if (task?.id) await noteService.addLink(note.id, 'task', task.id);
        if (goalId) await noteService.addLink(note.id, 'goal', goalId);
        await noteService.update(note.id, { inbox: 0, archived: 1 }, { touch: false });
        await load();
        broadcast();
    };
    const sortArchive = async (note) => { await noteService.update(note.id, { inbox: 0, archived: 1 }, { touch: false }); await load(); broadcast(); };
    const sortDelete = (note) => trashNote(note);

    /** Remove a note the person left empty (desktop does this when you switch away from it). */
    const dropIfEmpty = async (id) => {
        await flush();
        const n = (await noteService.getAll()).find((x) => x.id === id);
        if (n && isEmptyNote(n)) {
            await noteService.deleteForever(id);
            broadcast();
            return true;
        }
        return false;
    };

    return {
        notes, live, labels, events, tasks, goals, loaded, view, setView, layout, setLayout, sort, setSort, search, setSearch,
        saveState, counts, labelCount, shown, viewTitle, resurface, hideResurface, inboxNotes, activeGoals,
        load, flush, queueSave, createNote, submitCapture, patchNote, trashNote, restoreNote, deleteNoteForever, emptyTrash, removeLink,
        archiveNote, toggleLabel, sendTaskItem, linkTo, exportNotePdf, pdfBusy, createTaskFromNote, createLabel, renameLabel, deleteLabel,
        sortKeep, sortTask, sortArchive, sortDelete, dropIfEmpty,
    };
}
