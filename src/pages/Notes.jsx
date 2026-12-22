import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { differenceInCalendarDays, format, formatDistanceToNowStrict, isToday, parseISO } from 'date-fns';
import {
    Inbox, FileText, PenTool, Archive, Trash2, Tag, Plus, Search, LayoutList, LayoutGrid, Pin, PinOff, Palette, Link2,
    Maximize2, Minimize2, ArchiveRestore, RotateCcw, ArrowLeft, X, Keyboard, Mic, Sparkles, ChevronDown, Pencil, Check,
    Target, CheckSquare, CalendarDays, FileDown,
} from '../components/icons';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import { deleteWithUndo } from '../utils/undo';
import { useTasks } from '../context/TasksContext';
import { useGoals } from '../context/GoalsContext';
import { useSettings } from '../context/SettingsContext';
import { noteService, captureToNote, htmlToText } from '../services/noteService';
import { calendarService } from '../services/calendarService';
import { onNotesChanged, onSyncApplied, setCaptureHotkey, capabilities, exportPdf } from '../platform';
import { goalStatus } from '../utils/goalInsights';
import { NOTE_TEMPLATES, fillTemplate } from '../data/noteTemplates';
import Modal from '../components/Modal';
import NoteEditor from '../components/notes/NoteEditor';
import SketchPad, { strokesToPng } from '../components/notes/SketchPad';
import SortInbox from '../components/notes/SortInbox';
import NoteColorPicker from '../components/notes/NoteColorPicker';
import NoteTasksPanel from '../components/notes/NoteTasksPanel';
import '../components/tasks/tasks.css';
import '../components/goals/goals.css';
import '../components/notes/notes.css';
import { Emoji } from '../components/icons/Emoji';

/*
 * Notes (brief: docs/phase-one/briefs/notes.md).
 * Capture fast into one Inbox, write in a Docs-like editor, organize with
 * labels, connect with links, and find things again.
 */

export const DEFAULT_CAPTURE_HOTKEY = 'CommandOrControl+Shift+Space';
const SORTS = [{ id: 'edited', label: 'Last edited' }, { id: 'created', label: 'Created' }, { id: 'title', label: 'Title' }];
const INBOX_NUDGE = 10;

const read = (k, f) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : f; } catch { return f; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } };
const todayKey = () => new Date().toISOString().slice(0, 10);
const prettyKeys = (acc) => String(acc || '').replace('CommandOrControl', 'Ctrl').split('+').join(' + ');
const firstImage = (html) => (String(html || '').match(/<img[^>]+src="([^"]+)"/) || [])[1] || null;
const ago = (iso) => {
    const d = iso ? parseISO(iso) : null;
    if (!d) return '';
    if (isToday(d)) return format(d, 'h:mm a');
    if (differenceInCalendarDays(new Date(), d) < 7) return format(d, 'EEE');
    return format(d, 'MMM d');
};

const Highlight = ({ text, q }) => {
    if (!q) return text;
    const i = text.toLowerCase().indexOf(q.toLowerCase());
    if (i === -1) return text;
    return <>{text.slice(0, i)}<mark>{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</>;
};

/** NOTE-9: a long address in a preview shows as its domain plus an ellipsis; the full address is the tooltip. */
const URL_RE = /(https?:\/\/[^\s<>"']+)/g;
const shortUrl = (u) => {
    try {
        const x = new URL(u);
        const host = x.hostname.replace(/^www\./, '');
        return x.pathname.length > 1 || x.search || x.hash ? `${host}…` : host;
    } catch { return u.length > 28 ? `${u.slice(0, 27)}…` : u; }
};
const Preview = ({ text, q }) => text.split(URL_RE).map((part, i) => (
    i % 2 === 1
        ? <span key={i} className="nt-url" title={part}>{shortUrl(part.replace(/[.,;:!?)\]]+$/, ''))}</span>
        : <Highlight key={i} text={part} q={q} />
));

/** Snippet around the first match (or the start). */
const snippet = (text, q, len = 120) => {
    const t = (text || '').replace(/\s+/g, ' ').trim();
    if (!q) return t.slice(0, len);
    const i = t.toLowerCase().indexOf(q.toLowerCase());
    if (i < 0) return t.slice(0, len);
    const start = Math.max(0, i - 40);
    return `${start > 0 ? '…' : ''}${t.slice(start, start + len)}`;
};

/* ---------- Capture hotkey recorder ---------- */

const KEY_NAMES = { ' ': 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Escape: 'Esc', Enter: 'Return' };
const HotkeySetting = ({ value, onChange }) => {
    const [listening, setListening] = useState(false);
    const [msg, setMsg] = useState('');
    useEffect(() => {
        if (!listening) return undefined;
        const onKey = async (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (e.key === 'Escape') { setListening(false); return; }
            if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
            if (!e.ctrlKey && !e.altKey && !e.metaKey) { setMsg('Use Ctrl or Alt with a key.'); return; }
            const key = KEY_NAMES[e.key] || (e.key.length === 1 ? e.key.toUpperCase() : e.key);
            const acc = [e.ctrlKey || e.metaKey ? 'CommandOrControl' : null, e.altKey ? 'Alt' : null, e.shiftKey ? 'Shift' : null, key].filter(Boolean).join('+');
            setListening(false);
            const ok = await onChange(acc);
            setMsg(ok ? '' : `${prettyKeys(acc)} is taken by another app. Try another.`);
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [listening, onChange]);

    return (
        <div className="nt-hotkey">
            <span className="nt-hotkey-label"><Keyboard size={13} /> Capture from anywhere</span>
            <button type="button" className={`nt-hotkey-btn ${listening ? 'is-listening' : ''}`} onClick={() => { setMsg(''); setListening(true); }} title="Click, then press a new shortcut">
                {listening ? 'Press keys… (Esc cancels)' : prettyKeys(value)}
            </button>
            {msg && <span className="nt-hotkey-msg">{msg}</span>}
        </div>
    );
};

/* ---------- Page ---------- */

const Notes = () => {
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const { showToast } = useToast();
    const confirm = useConfirm();
    const { tasks, addTask } = useTasks();
    const { goals } = useGoals();
    const { settings, updateSettings } = useSettings();
    const spell = settings.writing?.spellcheck === true; // NOTE-13
    const hotkey = settings.notes?.captureHotkey || DEFAULT_CAPTURE_HOTKEY;

    const [notes, setNotes] = useState([]);
    const [labels, setLabels] = useState([]);
    const [events, setEvents] = useState([]);
    const [loaded, setLoaded] = useState(false);
    const [view, setView] = useState(() => read('notes_view', 'all'));
    const [layout, setLayout] = useState(() => read('notes_layout', 'list'));
    const [sort, setSort] = useState(() => read('notes_sort', 'edited'));
    const [selectedId, setSelectedId] = useState(null);
    const [search, setSearch] = useState('');
    const [focusMode, setFocusMode] = useState(false);
    const [capture, setCapture] = useState('');
    const [sortOpen, setSortOpen] = useState(null);       // { limit }
    const [linkOpen, setLinkOpen] = useState(false);
    const [pdfBusy, setPdfBusy] = useState(false);
    const [pop, setPop] = useState(null);                 // 'labels' | 'color' | 'tasks' | 'new'
    const [selText, setSelText] = useState('');            // text selected in the note when Tasks was pressed (NOTE-11)
    const [saveState, setSaveState] = useState('saved');
    const [labelEdit, setLabelEdit] = useState(null);     // { id, name } | { id: null, name }
    const [resurfaceHidden, setResurfaceHidden] = useState(() => read('notes_resurface_hidden', null) === todayKey());
    const pending = useRef(null);
    const timer = useRef(null);
    const captureRef = useRef(null);

    useEffect(() => write('notes_view', view), [view]);
    useEffect(() => write('notes_layout', layout), [layout]);
    useEffect(() => write('notes_sort', sort), [sort]);

    const load = useCallback(async () => {
        const [n, l] = await Promise.all([noteService.getAll(), noteService.getLabels()]);
        // Words typed in the last 600 ms are not saved yet: keep them on top of what was just read, so a reload never shows the older text.
        const p = pending.current;
        setNotes(p ? n.map(x => (x.id === p.id ? { ...x, ...p } : x)) : n);
        setLabels(l);
        setLoaded(true);
    }, []);
    useEffect(() => { load(); calendarService.getEvents().then(e => setEvents(e || [])); }, [load]);
    useEffect(() => onNotesChanged(load), [load]);
    // Cloud sync brought notes in: refresh the list in place. The layout does not remount this page on sync (useSyncBridge),
    // so the open note, the cursor and any unsaved typing stay where they are.
    useEffect(() => onSyncApplied((tables) => {
        if (Array.isArray(tables) && tables.some(t => ['notes', 'labels', 'note_labels', 'note_links', 'stickers'].includes(t))) load();
    }), [load]);

    // Open a note from a link elsewhere (/notes?note=<id>).
    useEffect(() => {
        const id = params.get('note');
        if (!id || !loaded) return;
        const n = notes.find(x => x.id === id);
        if (n) {
            setView(n.trashed_at ? 'trash' : n.archived ? 'archive' : 'all');
            setSelectedId(id);
        }
        setParams({}, { replace: true });
    }, [params, loaded, notes, setParams]);

    // /notes?capture=1 (from the command palette, NAV-2) jumps to the Inbox capture box.
    useEffect(() => {
        if (params.get('capture') !== '1' || !loaded) return;
        setParams({}, { replace: true });
        setView('all');
        setTimeout(() => captureRef.current?.focus(), 80);
    }, [params, loaded, setParams]);

    /* ---------- Saving (autosave 600 ms after typing stops) ---------- */

    const flush = useCallback(async () => {
        clearTimeout(timer.current);
        const p = pending.current;
        if (!p) return;
        pending.current = null;
        const { id, ...updates } = p;
        await noteService.update(id, updates);
        setNotes(prev => prev.map(n => (n.id === id ? {
            ...n, ...updates,
            plain_text: 'content' in updates ? htmlToText(updates.content) : n.plain_text,
            updated_at: new Date().toISOString(),
        } : n)));
        setSaveState('saved');
    }, []);

    const queueSave = useCallback((id, patch) => {
        pending.current = { ...(pending.current?.id === id ? pending.current : {}), id, ...patch };
        setSaveState('saving');
        clearTimeout(timer.current);
        timer.current = setTimeout(flush, 600);
    }, [flush]);

    useEffect(() => () => { flush(); }, [flush]);

    const selected = notes.find(n => n.id === selectedId) || null;

    /** Switch notes; an empty note left behind is removed so it doesn't clutter the list. */
    const select = async (id) => {
        await flush();
        const prev = notes.find(n => n.id === selectedId);
        if (prev && prev.id !== id && prev.kind !== 'sketch' && !prev.title?.trim() && !htmlToText(prev.content).trim() && !firstImage(prev.content) && !prev.links.length) {
            await noteService.deleteForever(prev.id);
            setNotes(list => list.filter(n => n.id !== prev.id));
        }
        setSelectedId(id);
    };

    /* ---------- Views ---------- */

    const live = notes.filter(n => !n.trashed_at);
    const counts = {
        inbox: live.filter(n => n.inbox && !n.archived).length,
        all: live.filter(n => !n.archived).length,
        sketches: live.filter(n => !n.archived && (n.kind === 'sketch' || /data-sketch/.test(n.content || ''))).length,
        archive: live.filter(n => n.archived).length,
        trash: notes.filter(n => n.trashed_at).length,
    };
    const labelCount = (id) => live.filter(n => !n.archived && n.labelIds.includes(id)).length;

    const shown = useMemo(() => {
        const q = search.trim().toLowerCase();
        let list;
        if (q) {
            list = live.filter(n => (n.title || '').toLowerCase().includes(q) || (n.plain_text || '').toLowerCase().includes(q)
                || n.labelIds.some(id => labels.find(l => l.id === id)?.name.toLowerCase().includes(q)));
        } else if (view === 'inbox') list = live.filter(n => n.inbox && !n.archived);
        else if (view === 'sketches') list = live.filter(n => !n.archived && (n.kind === 'sketch' || /data-sketch/.test(n.content || '')));
        else if (view === 'archive') list = live.filter(n => n.archived);
        else if (view === 'trash') list = notes.filter(n => n.trashed_at);
        else if (view.startsWith('label:')) list = live.filter(n => !n.archived && n.labelIds.includes(view.slice(6)));
        else list = live.filter(n => !n.archived);
        const by = {
            edited: (a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''),
            created: (a, b) => (b.created_at || '').localeCompare(a.created_at || ''),
            title: (a, b) => (a.title || '').localeCompare(b.title || '', undefined, { sensitivity: 'base' }),
        }[sort];
        return [...list].sort((a, b) => (view !== 'trash' ? (b.pinned || 0) - (a.pinned || 0) : 0) || by(a, b));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [notes, labels, view, sort, search]);

    const viewTitle = search.trim() ? 'Search results'
        : view === 'inbox' ? 'Inbox' : view === 'sketches' ? 'Sketches' : view === 'archive' ? 'Archive' : view === 'trash' ? 'Trash'
            : view.startsWith('label:') ? (labels.find(l => l.id === view.slice(6))?.name || 'Label') : 'All notes';

    const resurface = useMemo(() => {
        if (resurfaceHidden || search) return null;
        const pool = live.filter(n => !n.archived && !n.inbox && n.updated_at && differenceInCalendarDays(new Date(), parseISO(n.updated_at)) >= 14 && (n.title || n.plain_text));
        if (!pool.length) return null;
        const seed = todayKey().split('-').reduce((s, x) => s * 31 + Number(x), 7);
        return pool[seed % pool.length];
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [notes, resurfaceHidden, search]);

    /* ---------- Create ---------- */

    const createNote = async ({ title = '', content = '', kind = 'note', sketch = null } = {}) => {
        await flush();
        const labelIds = view.startsWith('label:') ? [view.slice(6)] : [];
        const id = await noteService.create({ title, content, kind, sketch, labelIds });
        await load();
        if (['trash', 'archive', 'inbox'].includes(view) || (view === 'sketches' && kind !== 'sketch')) setView('all');
        setSearch('');
        setSelectedId(id);
        setPop(null);
    };

    const submitCapture = async () => {
        const t = capture.trim();
        if (!t) return;
        const { title, content } = captureToNote(t);
        await noteService.create({ title, content, inbox: 1 });
        setCapture('');
        await load();
        showToast('Saved to Inbox. Sort it later.', 'success');
    };

    /* ---------- Note actions ---------- */

    const patchNote = async (note, updates, { touch = false, reload = true } = {}) => {
        await noteService.update(note.id, updates, { touch });
        if (reload) await load();
    };

    // Trash is already reversible; the toast makes it one click (UI-1).
    const trashNote = async (note) => {
        await flush();
        await deleteWithUndo({
            message: 'Moved to Trash. Kept for 30 days.',
            remove: async () => {
                await noteService.trash(note.id);
                if (selectedId === note.id) setSelectedId(null);
                await load();
            },
            restore: async () => { await noteService.restore(note.id); await load(); },
        });
    };

    // Costly: gone for good, so confirm. Keep in Trash is the gentler path.
    const deleteNoteForever = async (note) => {
        const ok = await confirm({
            title: `Delete “${note.title?.trim() || 'Untitled'}” forever?`,
            body: "It is removed from the Trash, with its labels and links. This can't be undone.",
            tone: 'danger',
            confirmLabel: 'Delete forever',
            cancelLabel: 'Keep in Trash',
        });
        if (!ok) return;
        await noteService.deleteForever(note.id);
        setSelectedId(null);
        await load();
        showToast('Note deleted forever.', 'info');
    };

    const emptyTrash = async () => {
        const n = notes.filter(x => x.trashed_at).length;
        if (!n) return;
        const ok = await confirm({
            title: 'Empty the Trash?',
            body: `${n} ${n === 1 ? 'note' : 'notes'} will be deleted forever. This can't be undone.`,
            tone: 'danger',
            confirmLabel: 'Empty trash',
            cancelLabel: 'Keep in Trash',
        });
        if (!ok) return;
        await noteService.emptyTrash();
        setSelectedId(null);
        await load();
        showToast('Trash emptied.', 'info');
    };

    const removeLink = async (chip) => {
        const captured = await noteService.captureLink(chip.id);
        await deleteWithUndo({
            message: 'Link removed.',
            remove: async () => { await noteService.removeLink(chip.id); await load(); },
            restore: async () => { await noteService.restoreCaptured(captured); await load(); },
        });
    };

    /** NOTE-12: export the open note as a PDF (includes edits not yet auto-saved). */
    const exportNotePdf = async (note) => {
        setPdfBusy(true);
        try {
            const live = pending.current?.id === note.id ? { ...note, ...pending.current } : note;
            const names = (note.labelIds || []).map(id => labels.find(l => l.id === id)?.name).filter(Boolean);
            const { buildNotePdfHtml, notePdfName } = await import('../utils/notePdf'); // lazy: carries the PDF fonts
            const res = await exportPdf({ html: await buildNotePdfHtml(live, names), suggestedName: notePdfName(live) });
            if (res?.ok) showToast(res.path ? `Saved PDF to ${res.path}` : 'PDF ready', 'success');
            else if (!res?.cancelled) showToast(res?.error || 'Could not create the PDF.', 'error');
        } finally { setPdfBusy(false); }
    };

    const archiveNote = async (note) => {
        await flush();
        await patchNote(note, { archived: note.archived ? 0 : 1, inbox: 0 });
        if (!note.archived && selectedId === note.id && view !== 'archive') setSelectedId(null);
        showToast(note.archived ? 'Back in your notes' : 'Archived', 'info');
    };

    const toggleLabel = async (note, labelId) => {
        const next = note.labelIds.includes(labelId) ? note.labelIds.filter(x => x !== labelId) : [...note.labelIds, labelId];
        await noteService.setNoteLabels(note.id, next);
        await load();
    };

    const sendTaskItem = async (text) => {
        if (!selected) return;
        const task = await addTask({ title: text, category: 'Inbox', priority: 1, description: `From note "${selected.title || 'Untitled'}".` });
        if (task?.id) await noteService.addLink(selected.id, 'task', task.id);
        await load();
        showToast(`Sent to Tasks (Inbox): ${text}`, 'success');
    };

    // NOTE-11: make a task from this note and link it (note_links). Returns nothing; the panel closes its form.
    const createTaskFromNote = async (data) => {
        if (!selected) return;
        const created = await addTask(data);
        await noteService.addLink(selected.id, 'task', created.id);
        await load();
        showToast(`Task created and linked: ${data.title.length > 32 ? `${data.title.slice(0, 31)}…` : data.title}`, 'success');
    };

    const linkTo = async (type, id) => {
        if (!selected) return;
        await noteService.addLink(selected.id, type, id);
        await load();
        setLinkOpen(false);
    };

    /* ---------- Labels ---------- */

    const saveLabel = async () => {
        const name = labelEdit?.name.trim();
        if (!name) { setLabelEdit(null); return; }
        if (labelEdit.id) await noteService.renameLabel(labelEdit.id, name);
        else {
            const id = await noteService.createLabel(name);
            if (labelEdit.attachTo) await noteService.setNoteLabels(labelEdit.attachTo.id, [...labelEdit.attachTo.labelIds, id]);
        }
        setLabelEdit(null);
        await load();
    };

    // Small and reversible: the label is removed from its notes, and Undo puts it back on the same ones.
    const deleteLabel = async (label) => {
        const captured = await noteService.captureLabel(label.id);
        const n = captured.find(c => c.table === 'note_labels')?.rows.length || 0;
        await deleteWithUndo({
            message: `Label "${label.name}" deleted${n ? `, removed from ${n} ${n === 1 ? 'note' : 'notes'}` : ''}.`,
            remove: async () => {
                await noteService.deleteLabel(label.id);
                if (view === `label:${label.id}`) setView('all');
                await load();
            },
            restore: async () => { await noteService.restoreCaptured(captured); await load(); },
        });
    };

    /* ---------- Inbox sorting ---------- */

    const inboxNotes = useMemo(() => live.filter(n => n.inbox && !n.archived).sort((a, b) => (a.created_at || '').localeCompare(b.created_at || '')), [notes]); // eslint-disable-line react-hooks/exhaustive-deps
    const activeGoals = goals.filter(g => goalStatus(g) === 'active');

    const sortKeep = async (note, { labelIds, goalId }) => {
        await noteService.setNoteLabels(note.id, labelIds);
        if (goalId) await noteService.addLink(note.id, 'goal', goalId);
        await noteService.update(note.id, { inbox: 0 }, { touch: false });
        await load();
    };
    const sortTask = async (note, { labelIds, goalId }) => {
        const task = await addTask({ title: note.title || snippet(note.plain_text, '', 80) || 'Untitled', description: note.plain_text || '', category: 'Inbox', priority: 1 });
        await noteService.setNoteLabels(note.id, labelIds);
        if (task?.id) await noteService.addLink(note.id, 'task', task.id);
        if (goalId) await noteService.addLink(note.id, 'goal', goalId);
        await noteService.update(note.id, { inbox: 0, archived: 1 }, { touch: false });
        await load();
    };
    const sortArchive = async (note) => { await noteService.update(note.id, { inbox: 0, archived: 1 }, { touch: false }); await load(); };
    const sortDelete = (note) => trashNote(note);

    /* ---------- Hotkey ---------- */

    const changeHotkey = useCallback(async (acc) => {
        const ok = await setCaptureHotkey(acc);
        if (ok) {
            updateSettings({ notes: { ...(settings.notes || {}), captureHotkey: acc } });
            showToast(`Capture shortcut: ${prettyKeys(acc)}`, 'success');
        } else {
            await setCaptureHotkey(hotkey); // keep the old one working
        }
        return ok;
    }, [settings.notes, hotkey, updateSettings, showToast]);

    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape' && focusMode) setFocusMode(false); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [focusMode]);

    /* ---------- Render helpers ---------- */

    const linkChips = (note) => note.links.map(l => {
        if (l.target_type === 'goal') {
            const g = goals.find(x => x.id === l.target_id);
            return { id: l.id, icon: <Target size={12} />, label: g ? `${g.title}` : 'Goal (deleted)', go: g ? () => navigate(`/goals/${g.id}`) : null };
        }
        if (l.target_type === 'task') {
            const t = tasks.find(x => x.id === l.target_id);
            return { id: l.id, icon: <CheckSquare size={12} />, label: t ? t.title : 'Task (done or removed)', go: () => navigate('/tasks'), done: t?.status === 'completed' };
        }
        if (l.target_type === 'event') {
            const ev = events.find(x => x.id === l.target_id);
            return { id: l.id, icon: <CalendarDays size={12} />, label: ev ? ev.title : 'Event', go: () => navigate('/calendar') };
        }
        return null;
    }).filter(Boolean);

    const backlinks = selected ? live.filter(n => n.id !== selected.id && (n.content || '').includes(`note://${selected.id}`)) : [];
    const selectedTaskCount = selected ? selected.links.filter(l => l.target_type === 'task').length : 0;
    const editing = Boolean(selected);
    const showBoardGrid = layout === 'board' && !selected;

    const NavItem = ({ id, icon, label, count, extra }) => (
        <button type="button" className={`nt-nav-item ${view === id && !search ? 'is-on' : ''}`} onClick={() => { setSearch(''); setView(id); }}>
            {icon}<span className="nt-nav-label">{label}</span>{extra}{count > 0 && <span className="nt-nav-count">{count}</span>}
        </button>
    );

    const NoteRow = ({ n }) => {
        const img = firstImage(n.content);
        return (
            <li>
                <button type="button" className={`nt-row ${selectedId === n.id ? 'is-on' : ''} ${n.color ? `nt-c gl-c-${n.color}` : ''}`} onClick={() => select(n.id)}>
                    <span className="nt-row-top">
                        <span className="nt-row-title" title={n.title || 'Untitled'}><Highlight text={n.title || 'Untitled'} q={search.trim()} /></span>
                        {n.kind === 'sketch' && <PenTool size={12} className="nt-row-kind" aria-hidden="true" />}
                        {n.pinned ? <Pin size={12} className="nt-row-pin" aria-label="Pinned" /> : null}
                        <span className="nt-row-date">{ago(n.updated_at)}</span>
                    </span>
                    {n.plain_text ? <span className="nt-row-snip"><Preview text={snippet(n.plain_text, search.trim())} q={search.trim()} /></span>
                        : img ? <img className="nt-row-img" src={img} alt="" /> : <span className="nt-row-snip is-empty">No text</span>}
                    {n.labelIds.length > 0 && (
                        <span className="nt-row-labels">{n.labelIds.map(id => labels.find(l => l.id === id)).filter(Boolean).map(l => <span key={l.id}>{l.name}</span>)}</span>
                    )}
                </button>
            </li>
        );
    };

    const NoteCard = ({ n }) => {
        const img = firstImage(n.content);
        return (
            <button type="button" className={`nt-card ${n.color ? `nt-c gl-c-${n.color}` : ''}`} onClick={() => select(n.id)}>
                {n.pinned ? <Pin size={13} className="nt-card-pin" /> : null}
                {img && <img src={img} alt="" className="nt-card-img" />}
                <strong className="nt-card-title"><Highlight text={n.title || 'Untitled'} q={search.trim()} /></strong>
                {n.plain_text && <span className="nt-card-text"><Preview text={snippet(n.plain_text, search.trim(), 260)} q={search.trim()} /></span>}
                <span className="nt-card-foot">
                    {n.labelIds.map(id => labels.find(l => l.id === id)).filter(Boolean).map(l => <span key={l.id} className="nt-card-label">{l.name}</span>)}
                    <span className="nt-card-date">{ago(n.updated_at)}</span>
                </span>
            </button>
        );
    };

    /* ---------- Render ---------- */

    return (
        <div spellCheck={spell} className={`gl-page nt-page ${focusMode ? 'is-focus' : ''} layout-${layout} ${selected ? 'has-sel' : ''}`}>
            {/* Left: navigation */}
            <nav className="nt-nav" aria-label="Notes">
                <NavItem id="inbox" icon={<Inbox size={16} />} label="Inbox" count={counts.inbox}
                    extra={counts.inbox > 0 && <span className="nt-nav-sort" role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); setSortOpen({ limit: null }); }}>Sort</span>} />
                <NavItem id="all" icon={<FileText size={16} />} label="All notes" count={counts.all} />
                <NavItem id="sketches" icon={<PenTool size={16} />} label="Sketches" count={counts.sketches} />

                <div className="nt-nav-head">
                    <span className="tk-eyebrow">Labels</span>
                    <button type="button" className="tk-icon-btn" onClick={() => setLabelEdit({ id: null, name: '' })} aria-label="New label" title="New label"><Plus size={14} /></button>
                </div>
                {labels.length === 0 && !labelEdit && <p className="nt-nav-hint">Labels work like folders, but a note can have several.</p>}
                {labels.map(l => (
                    labelEdit?.id === l.id ? (
                        <input key={l.id} className="gl-input nt-label-input" value={labelEdit.name} autoFocus maxLength={30}
                            onChange={(e) => setLabelEdit({ ...labelEdit, name: e.target.value })}
                            onKeyDown={(e) => { if (e.key === 'Enter') saveLabel(); if (e.key === 'Escape') setLabelEdit(null); }} onBlur={saveLabel} />
                    ) : (
                        <div key={l.id} className="nt-label-row">
                            <NavItem id={`label:${l.id}`} icon={<Tag size={15} />} label={l.name} count={labelCount(l.id)} />
                            <span className="nt-label-actions">
                                <button type="button" onClick={() => setLabelEdit({ id: l.id, name: l.name })} aria-label={`Rename ${l.name}`}><Pencil size={12} /></button>
                                <button type="button" onClick={() => deleteLabel(l)} aria-label={`Delete ${l.name}`}><X size={12} /></button>
                            </span>
                        </div>
                    )
                ))}
                {labelEdit && !labelEdit.id && !labelEdit.attachTo && (
                    <input className="gl-input nt-label-input" value={labelEdit.name} autoFocus maxLength={30} placeholder="Label name"
                        onChange={(e) => setLabelEdit({ ...labelEdit, name: e.target.value })}
                        onKeyDown={(e) => { if (e.key === 'Enter') saveLabel(); if (e.key === 'Escape') setLabelEdit(null); }} onBlur={saveLabel} />
                )}

                <div className="nt-nav-sep" />
                <NavItem id="archive" icon={<Archive size={16} />} label="Archive" count={counts.archive} />
                <NavItem id="trash" icon={<Trash2 size={16} />} label="Trash" count={counts.trash} />

                <div className="nt-nav-bottom">
                    {capabilities.captureHotkey && <HotkeySetting value={hotkey} onChange={changeHotkey} />}
                    <button type="button" className="nt-voice" disabled title="Voice capture arrives with the speech engine (VA-1)"><Mic size={13} /> Voice capture <span className="gl-soon">Soon</span></button>
                </div>
            </nav>

            {/* Middle: list (or the board grid) */}
            <section className={`nt-list ${showBoardGrid ? 'is-board' : ''}`} aria-label={viewTitle}>
                <header className="nt-list-head">
                    <div className="nt-list-titlerow">
                        <h1 className="nt-list-title">{viewTitle}</h1>
                        <div className="nt-list-tools">
                            <div className="gl-seg" role="radiogroup" aria-label="Layout">
                                <button type="button" role="radio" aria-checked={layout === 'list'} className={`gl-seg-btn ${layout === 'list' ? 'is-on' : ''}`} onClick={() => setLayout('list')} title="List"><LayoutList size={14} /></button>
                                <button type="button" role="radio" aria-checked={layout === 'board'} className={`gl-seg-btn ${layout === 'board' ? 'is-on' : ''}`} onClick={() => { setLayout('board'); }} title="Board"><LayoutGrid size={14} /></button>
                            </div>
                            <div className="nt-new-wrap">
                                <button type="button" className="tk-btn tk-btn-primary" onClick={() => setPop(pop === 'new' ? null : 'new')} aria-expanded={pop === 'new'}>
                                    <Plus size={15} /> New <ChevronDown size={13} />
                                </button>
                                {pop === 'new' && (
                                    <div className="nt-pop nt-new-pop" onMouseLeave={() => setPop(null)}>
                                        <button type="button" onClick={() => createNote()}><FileText size={15} /> Blank note</button>
                                        <button type="button" onClick={() => createNote({ title: 'Sketch', kind: 'sketch', sketch: '[]' })}><PenTool size={15} /> Sketch</button>
                                        <span className="nt-pop-sub">From a template</span>
                                        {NOTE_TEMPLATES.filter(t => t.id !== 'blank').map(t => (
                                            <button key={t.id} type="button" onClick={() => { const f = fillTemplate(t); createNote({ title: f.title, content: f.html }); }}>
                                                <span className="nt-pop-emoji"><Emoji e={t.emoji} /></span> {t.name}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                    <div className="nt-search">
                        <Search size={14} />
                        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search notes" aria-label="Search all notes and labels" title="Searches all notes and labels" />
                        {search && <button type="button" onClick={() => setSearch('')} aria-label="Clear search"><X size={13} /></button>}
                        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
                            {SORTS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
                        </select>
                    </div>
                    {view !== 'trash' && view !== 'archive' && (
                        <div className="nt-capture">
                            <Inbox size={14} />
                            <input
                                ref={captureRef}
                                value={capture}
                                onChange={(e) => setCapture(e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Enter') submitCapture(); }}
                                placeholder="Quick capture to Inbox"
                                aria-label="Quick capture"
                            />
                            {capture.trim() && <kbd>Enter</kbd>}
                        </div>
                    )}
                </header>

                <div className="nt-list-body">
                    {view === 'inbox' && !search && counts.inbox > INBOX_NUDGE && (
                        <div className="nt-banner">
                            <span>Your Inbox has {counts.inbox} notes. Sort 5 in about 2 minutes?</span>
                            <button type="button" className="tk-btn tk-btn-soft" onClick={() => setSortOpen({ limit: 5 })}>Sort 5</button>
                        </div>
                    )}
                    {view === 'inbox' && !search && counts.inbox > 0 && counts.inbox <= INBOX_NUDGE && (
                        <div className="nt-banner is-quiet">
                            <span>Captures wait here until you decide where they go.</span>
                            <button type="button" className="tk-btn tk-btn-soft" onClick={() => setSortOpen({ limit: null })}>Sort inbox</button>
                        </div>
                    )}
                    {view === 'trash' && counts.trash > 0 && (
                        <div className="nt-banner is-quiet">
                            <span>Notes stay here for 30 days, then they're deleted.</span>
                            <button type="button" className="tk-btn tk-btn-ghost cl-danger-text" onClick={emptyTrash}>Empty trash</button>
                        </div>
                    )}
                    {resurface && (view === 'all' || view === 'inbox') && (
                        <div className="nt-resurface">
                            <span className="tk-eyebrow"><Sparkles size={12} /> From your notes · {formatDistanceToNowStrict(parseISO(resurface.updated_at))} ago</span>
                            <button type="button" onClick={() => select(resurface.id)}>
                                <strong>{resurface.title || 'Untitled'}</strong>
                                <span>{snippet(resurface.plain_text, '', 110)}</span>
                            </button>
                            <button type="button" className="tk-icon-btn nt-resurface-x" onClick={() => { write('notes_resurface_hidden', todayKey()); setResurfaceHidden(true); }} aria-label="Hide for today"><X size={13} /></button>
                        </div>
                    )}

                    {loaded && shown.length === 0 ? (
                        <div className="nt-empty">
                            {search ? <p>No notes match "{search}".</p>
                                : view === 'inbox' ? <><span><Emoji e="📥" /></span><p><strong>Inbox zero.</strong> Capture anything with the box above or {prettyKeys(hotkey)} from anywhere.</p></>
                                    : view === 'trash' ? <p>Trash is empty.</p>
                                        : view === 'archive' ? <p>Nothing archived. Archive notes you're done with but want to keep.</p>
                                            : <><span><Emoji e="📝" /></span><p>No notes here yet.</p><button type="button" className="tk-btn tk-btn-primary" onClick={() => createNote()}><Plus size={14} /> New note</button></>}
                        </div>
                    ) : showBoardGrid ? (
                        <div className="nt-board">{shown.map(n => <NoteCard key={n.id} n={n} />)}</div>
                    ) : (
                        <ul className="nt-rows">{shown.map(n => <NoteRow key={n.id} n={n} />)}</ul>
                    )}
                </div>
            </section>

            {/* Right: editor */}
            <section className={`nt-detail ${showBoardGrid ? 'is-hidden' : ''}`} aria-label="Note">
                {editing ? (
                    <>
                        <header className="nt-detail-head">
                            {/* WEB-MOBILE: back to the list on phones (single-pane); hidden on desktop by src/web/mobile/notes.css */}
                            {layout !== 'board' && !focusMode && (
                                <button type="button" className="tk-icon-btn nt-back-m" onClick={() => select(null)} aria-label="Back to notes"><ArrowLeft size={17} /></button>
                            )}
                            {layout === 'board' && !focusMode && (
                                <button type="button" className="tk-icon-btn" onClick={() => select(null)} aria-label="Back to board"><ArrowLeft size={17} /></button>
                            )}
                            <input
                                key={selected.id}
                                className="nt-title"
                                spellCheck={spell}
                                defaultValue={selected.title}
                                placeholder="Untitled"
                                onChange={(e) => {
                                    const v = e.target.value;
                                    setNotes(prev => prev.map(n => (n.id === selected.id ? { ...n, title: v } : n)));
                                    queueSave(selected.id, { title: v });
                                }}
                                disabled={Boolean(selected.trashed_at)}
                                aria-label="Title"
                            />
                            <span className={`nt-saved ${saveState}`}>{saveState === 'saving' ? 'Saving…' : <><Check size={12} /> Saved</>}</span>
                            {selected.trashed_at ? (
                                <>
                                    <button type="button" className="tk-btn tk-btn-ghost" onClick={async () => { await noteService.restore(selected.id); await load(); }}><RotateCcw size={14} /> Restore</button>
                                    <button type="button" className="tk-btn tk-btn-ghost cl-danger-text" onClick={() => deleteNoteForever(selected)}><Trash2 size={14} /> Delete forever</button>
                                </>
                            ) : (
                                <div className="nt-actions">
                                    <button type="button" className="tk-icon-btn" onClick={() => patchNote(selected, { pinned: selected.pinned ? 0 : 1 })} title={selected.pinned ? 'Unpin' : 'Pin to top'} aria-pressed={Boolean(selected.pinned)}>
                                        {selected.pinned ? <PinOff size={16} /> : <Pin size={16} />}
                                    </button>
                                    <span className="nt-pop-wrap">
                                        <button type="button" className="tk-icon-btn" onClick={() => setPop(pop === 'labels' ? null : 'labels')} title="Labels"><Tag size={16} /></button>
                                        {pop === 'labels' && (
                                            <div className="nt-pop" onMouseLeave={() => setPop(null)}>
                                                <span className="nt-pop-sub">Labels</span>
                                                {labels.map(l => (
                                                    <label key={l.id} className="cl-check nt-pop-check">
                                                        <input type="checkbox" checked={selected.labelIds.includes(l.id)} onChange={() => toggleLabel(selected, l.id)} /> {l.name}
                                                    </label>
                                                ))}
                                                <input className="gl-input" placeholder="New label, press Enter" maxLength={30}
                                                    onKeyDown={async (e) => {
                                                        if (e.key !== 'Enter' || !e.currentTarget.value.trim()) return;
                                                        const id = await noteService.createLabel(e.currentTarget.value);
                                                        await noteService.setNoteLabels(selected.id, [...selected.labelIds, id]);
                                                        e.currentTarget.value = '';
                                                        await load();
                                                    }} />
                                            </div>
                                        )}
                                    </span>
                                    <span className="nt-pop-wrap">
                                        <button type="button" className="tk-icon-btn" onClick={() => setPop(pop === 'color' ? null : 'color')} title="Color"><Palette size={16} /></button>
                                        {pop === 'color' && (
                                            <NoteColorPicker
                                                value={selected.color || ''}
                                                onPick={(c) => { patchNote(selected, { color: c || null }); setPop(null); }}
                                                onClose={() => setPop(null)}
                                            />
                                        )}
                                    </span>
                                    <span className="nt-pop-wrap">
                                        <button type="button" className={`nt-tasks-btn ${selectedTaskCount ? 'has-links' : ''}`} aria-haspopup="dialog" aria-expanded={pop === 'tasks'}
                                            onMouseDown={() => setSelText((window.getSelection()?.toString() || '').trim())}
                                            onClick={() => setPop(pop === 'tasks' ? null : 'tasks')} title="Tasks linked to this note">
                                            <CheckSquare size={15} /> Tasks{selectedTaskCount > 0 && <span className="nt-tasks-count">{selectedTaskCount}</span>}
                                        </button>
                                        {pop === 'tasks' && (
                                            <NoteTasksPanel
                                                note={selected}
                                                tasks={tasks}
                                                selectionText={selText}
                                                onClose={() => setPop(null)}
                                                onLink={async (taskId) => { await noteService.addLink(selected.id, 'task', taskId); await load(); }}
                                                onUnlink={removeLink}
                                                onOpenTasks={() => navigate('/tasks')}
                                                onCreate={createTaskFromNote}
                                            />
                                        )}
                                    </span>
                                    <button type="button" className="tk-icon-btn" onClick={() => setLinkOpen(true)} title="Link to a goal or task"><Link2 size={16} /></button>
                                    <button type="button" className="tk-icon-btn" onClick={() => setFocusMode(f => !f)} title={focusMode ? 'Exit focus mode (Esc)' : 'Focus mode'}>
                                        {focusMode ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                                    </button>
                                    <button type="button" className="tk-icon-btn" onClick={() => exportNotePdf(selected)} title="Export as PDF" aria-label="Export as PDF" disabled={pdfBusy}><FileDown size={16} /></button>
                                    <button type="button" className="tk-icon-btn" onClick={() => archiveNote(selected)} title={selected.archived ? 'Unarchive' : 'Archive'}>
                                        {selected.archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
                                    </button>
                                    <button type="button" className="tk-icon-btn" onClick={() => trashNote(selected)} title="Move to Trash"><Trash2 size={16} /></button>
                                </div>
                            )}
                        </header>

                        {(selected.inbox || selected.labelIds.length > 0 || selected.links.length > 0) && (
                            <div className="nt-chips">
                                {selected.inbox ? (
                                    <button type="button" className="nt-chip is-inbox" onClick={() => patchNote(selected, { inbox: 0 })} title="Mark as sorted">
                                        <Inbox size={12} /> In Inbox · Mark sorted
                                    </button>
                                ) : null}
                                {selected.labelIds.map(id => labels.find(l => l.id === id)).filter(Boolean).map(l => (
                                    <span key={l.id} className="nt-chip"><Tag size={11} /> {l.name}
                                        <button type="button" onClick={() => toggleLabel(selected, l.id)} aria-label={`Remove ${l.name}`}><X size={11} /></button>
                                    </span>
                                ))}
                                {linkChips(selected).map(ch => (
                                    <span key={ch.id} className={`nt-chip is-link ${ch.done ? 'is-done' : ''}`}>
                                        <button type="button" className="nt-chip-go" onClick={ch.go || undefined}>{ch.icon} {ch.label}</button>
                                        <button type="button" onClick={() => removeLink(ch)} aria-label="Remove link"><X size={11} /></button>
                                    </span>
                                ))}
                            </div>
                        )}

                        {selected.kind === 'sketch' ? (
                            <div className="nt-sketch-note">
                                <SketchPad
                                    key={selected.id}
                                    initialStrokes={selected.sketch || '[]'}
                                    onChange={(strokes) => {
                                        const png = strokesToPng(strokes);
                                        queueSave(selected.id, { sketch: JSON.stringify(strokes), content: `<p><img src="${png}" alt="Sketch"></p>` });
                                    }}
                                />
                            </div>
                        ) : (
                            <NoteEditor
                                key={selected.id}
                                content={selected.content}
                                currentId={selected.id}
                                notes={live}
                                onChange={(html) => queueSave(selected.id, { content: html })}
                                onOpenNote={(id) => { const n = notes.find(x => x.id === id); if (n) { if (n.trashed_at) setView('trash'); select(id); } else showToast('That note was deleted.', 'info'); }}
                                onSendTaskItem={sendTaskItem}
                            />
                        )}

                        {backlinks.length > 0 && (
                            <footer className="nt-backlinks">
                                <span className="tk-eyebrow">Mentioned in</span>
                                <div>{backlinks.map(b => <button key={b.id} type="button" onClick={() => select(b.id)}><FileText size={12} /> {b.title || 'Untitled'}</button>)}</div>
                            </footer>
                        )}
                    </>
                ) : (
                    <div className="nt-placeholder">
                        <span><Emoji e="🗒️" /></span>
                        <h2>Pick a note, or start one</h2>
                        <p>Capture now and sort later. Press <kbd>{prettyKeys(hotkey)}</kbd> anywhere in Windows for a quick note.</p>
                        <div className="gl-empty-actions">
                            <button type="button" className="tk-btn tk-btn-primary" onClick={() => createNote()}><Plus size={14} /> New note</button>
                            <button type="button" className="tk-btn tk-btn-ghost" onClick={() => createNote({ title: 'Sketch', kind: 'sketch', sketch: '[]' })}><PenTool size={14} /> New sketch</button>
                        </div>
                    </div>
                )}
            </section>

            <SortInbox
                isOpen={Boolean(sortOpen)}
                limit={sortOpen?.limit}
                onClose={() => setSortOpen(null)}
                inbox={inboxNotes}
                labels={labels}
                goals={activeGoals}
                onKeep={sortKeep}
                onTask={sortTask}
                onArchive={sortArchive}
                onDelete={sortDelete}
                onCreateLabel={async (name) => { const id = await noteService.createLabel(name); await load(); return id; }}
            />

            <LinkPicker isOpen={linkOpen} onClose={() => setLinkOpen(false)} goals={activeGoals} tasks={tasks.filter(t => t.status !== 'completed')} onPick={linkTo} />
        </div>
    );
};

/* ---------- Link picker (goal / task) ---------- */

const LinkPicker = ({ isOpen, onClose, goals, tasks, onPick }) => {
    const [tab, setTab] = useState('goal');
    const [q, setQ] = useState('');
    useEffect(() => { if (isOpen) { setQ(''); } }, [isOpen]);
    const list = (tab === 'goal' ? goals : tasks).filter(x => !q || x.title.toLowerCase().includes(q.toLowerCase())).slice(0, 30);
    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Link this note" maxWidth="460px">
            <div className="gl-form">
                <div className="gl-seg" role="radiogroup" aria-label="Link to">
                    <button type="button" role="radio" aria-checked={tab === 'goal'} className={`gl-seg-btn ${tab === 'goal' ? 'is-on' : ''}`} onClick={() => setTab('goal')}><Target size={14} /> Goal</button>
                    <button type="button" role="radio" aria-checked={tab === 'task'} className={`gl-seg-btn ${tab === 'task' ? 'is-on' : ''}`} onClick={() => setTab('task')}><CheckSquare size={14} /> Task</button>
                </div>
                <input className="gl-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${tab === 'goal' ? 'goals' : 'open tasks'}`} autoFocus />
                <ul className="nt-linklist">
                    {list.length === 0 && <li className="gl-hint">Nothing found.</li>}
                    {list.map(x => (
                        <li key={x.id}>
                            <button type="button" onClick={() => onPick(tab, x.id)}>
                                {tab === 'goal' ? <Emoji e={x.emoji || '🎯'} /> : <CheckSquare size={14} />} <span>{x.title}</span>
                                {tab === 'task' && x.category && <em>{x.category}</em>}
                            </button>
                        </li>
                    ))}
                </ul>
                <p className="gl-hint">Linked notes show on the goal's page. To link another note, type <kbd>[[</kbd> in the text.</p>
            </div>
        </Modal>
    );
};

export default Notes;
