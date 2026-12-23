import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
    addDays, addMonths, endOfMonth, endOfWeek, format, isSameMonth, isToday, parseISO, startOfMonth, startOfWeek, subMonths,
} from 'date-fns';
import {
    Plus, ChevronDown, ChevronLeft, ChevronRight, Lock, ShieldCheck, Search, BarChart3, BookOpen, Sticker, Trash2,
    FileDown, Shuffle, Check, X, Mic, Settings2, RefreshCw, Moon,
} from '../components/icons';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import { deleteWithUndo } from '../utils/undo';
import NoteEditor from '../components/notes/NoteEditor';
import LockScreen from '../components/diary/LockScreen';
import { useSpellcheck } from '../utils/spellcheck';
import { VaultSetup, VaultSettings, SyncedPinForm } from '../components/diary/VaultModal';
import MoodBar from '../components/diary/MoodBar';
import { StickerLayer, StickerTray, StickerMaker, makePlacement } from '../components/diary/Stickers';
import { Insights, TodayCard, SupportCard, ExportModal } from '../components/diary/DiaryPanels';
import { diaryService } from '../services/diaryService';
import { calendarService } from '../services/calendarService';
import { htmlToText } from '../services/noteService';
import * as vaultApi from '../services/diaryVault';
import { onAppHidden, saveTextFile, exportPdf, sync, onSyncStatus } from '../platform';
import { useProfile } from '../context/ProfileContext';
import { FORMATS, MOODS, TEMPLATES, moodOf, promptFor } from '../data/diaryData';
import { daysWrittenThisMonth, needsSupport, yearStart, dayKey } from '../utils/diaryInsights';
import { expandEvents } from '../utils/calendarInsights';
import { buildMarkdown, buildHtml } from '../utils/diaryExport';
import '../components/tasks/tasks.css';
import '../components/goals/goals.css';
import '../components/notes/notes.css';
import '../components/diary/diary.css';
import { Emoji } from '../components/icons/Emoji';

/*
 * Diary (brief: docs/phase-one/briefs/diary.md).
 * A private, warm place to notice and name how life feels.
 */

const read = (k, f) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : f; } catch { return f; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } };

const PLACEHOLDERS = {
    free: 'Write whatever is on your mind. Nobody else will read this.',
    prompt: 'Start anywhere. A sentence is enough.',
    gratitude: 'Small things count: a warm cup of tea, a kind message…',
    evening: 'A few lines for each is plenty.',
};

/** The user's own words, without the template's headings ("Three good things", "Why it happened:"). */
const userText = (e) => {
    const tpl = new Set(htmlToText(TEMPLATES[e.entry_type] || '').split('\n').map(s => s.trim()).filter(Boolean));
    return htmlToText(e.content).split('\n').map(s => s.trim())
        .filter(s => s && !tpl.has(s))
        .map(s => s.replace(/^(\d\.|Why it happened:)\s*/, ''))
        .filter(Boolean)
        .join(' · ');
};

// DIARY-8: a locked or broken entry only looks empty (its text could not be opened). Never treat it as empty.
const isEmptyEntry = (e) => e && !e.locked && !e.broken && !e.mood_score && !(e.stickers || []).length && !e.title?.trim()
    && htmlToText(e.content).trim() === htmlToText(TEMPLATES[e.entry_type] || '').trim();

const Diary = () => {
    const spell = useSpellcheck(); // NOTE-13
    const { showToast } = useToast();
    const confirm = useConfirm();
    const { profile } = useProfile() || {};
    const [vault, setVault] = useState(undefined);          // undefined = loading, null = no lock
    const [unlocked, setUnlocked] = useState(vaultApi.isUnlocked());
    const [entries, setEntries] = useState([]);
    const [photos, setPhotos] = useState([]);
    const [draft, setDraft] = useState(null);
    const [editorKey, setEditorKey] = useState(0);
    const [saveState, setSaveState] = useState('saved');
    const [panel, setPanel] = useState('entry');            // entry | insights
    const [search, setSearch] = useState('');
    const [moodFilter, setMoodFilter] = useState(0);
    const [month, setMonth] = useState(() => new Date());
    const [newOpen, setNewOpen] = useState(false);
    const [trayOpen, setTrayOpen] = useState(false);
    const [makerOpen, setMakerOpen] = useState(false);
    const [setupOpen, setSetupOpen] = useState(false);
    const [syncedVault, setSyncedVault] = useState(false);   // another diary PIN can be adopted: the account's (this PC kept its own) or another PC's offer (DIARY-9)
    const [syncedOffer, setSyncedOffer] = useState(false);   // ...and it is another PC's offer, not the cloud's vault
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [lockNotice, setLockNotice] = useState('');         // shown on the lock screen (the diary PIN changed on another device)
    const [syncing, setSyncing] = useState(false);
    const [entriesLoaded, setEntriesLoaded] = useState(false);  // WELL-5: the deep link waits for the list
    const [fromRoutine, setFromRoutine] = useState(false);       // WELL-5: opened from the evening routine
    const navigate = useNavigate();
    const [exportOpen, setExportOpen] = useState(false);
    const [supportHidden, setSupportHidden] = useState({});
    const [signals, setSignals] = useState({});
    const [protectHidden, setProtectHidden] = useState(() => read('diary_protect_hidden', false));
    const draftRef = useRef(null);
    draftRef.current = draft;
    const pending = useRef(false);
    const timer = useRef(null);
    const lastActivity = useRef(Date.now());

    const locked = Boolean(vault) && !unlocked;

    /* ---------- Load ---------- */

    const load = useCallback(async () => {
        const v = await diaryService.getVault();
        // DIARY-8: the key in memory belongs to an older vault (sync replaced it from another device): lock, ask for that PIN.
        if (v && vaultApi.isUnlocked() && vaultApi.unlockedFor() !== vaultApi.vaultPrint(v)) {
            vaultApi.lock();
            setUnlocked(false);
            setDraft(null);
            setLockNotice('Your diary PIN changed on another device. Enter that PIN.');
        }
        setVault(v);
        sync.status().then(st => { setSyncedVault(Boolean(st?.vaultConflict || st?.vaultOffer)); setSyncedOffer(Boolean(!st?.vaultConflict && st?.vaultOffer)); });
        if (v && !vaultApi.isUnlocked()) { setEntries([]); setEntriesLoaded(false); return; }
        const [list, st] = await Promise.all([diaryService.getAll(), diaryService.getStickers()]);
        setEntries(list);
        setPhotos(st);
        setEntriesLoaded(true);
    }, []);
    useEffect(() => { load(); }, [load]);
    // DIARY-9: an offer from another PC arrives with a sync cycle; show the PIN form as soon as it is there.
    useEffect(() => onSyncStatus((st) => { setSyncedVault(Boolean(st?.vaultConflict || st?.vaultOffer)); setSyncedOffer(Boolean(!st?.vaultConflict && st?.vaultOffer)); }), []);

    // Deep link from Wellness' evening routine: /diary?new=evening (after unlocking, if protected).
    // WELL-5: an evening entry for today that already exists is opened, never doubled; &from=winddown shows the way back.
    const [params, setParams] = useSearchParams();
    useEffect(() => {
        const type = params.get('new');
        if (!type || vault === undefined || (vault && !unlocked) || !entriesLoaded) return;
        setParams({}, { replace: true });
        if (params.get('from') === 'winddown') setFromRoutine(true);
        if (!FORMATS.some(f => f.id === type)) return;
        const today = entries.find(e => e.entry_type === type && e.entry_date === dayKey() && !e.locked && !e.broken);
        if (type === 'evening' && today) select(today.id);
        else createEntry(type);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [params, vault, unlocked, entriesLoaded]);

    /* ---------- Save (autosave 700 ms after the last change) ---------- */

    const flush = useCallback(async () => {
        clearTimeout(timer.current);
        if (!pending.current || !draftRef.current) return;
        pending.current = false;
        const d = draftRef.current;
        try {
            await diaryService.save(d, { vault: Boolean(vault) });
        } catch (err) {
            if (err?.code === 'DIARY_LOCKED_ENTRY') { setSaveState('saved'); return; } // DIARY-8: never overwrite what this PC cannot open
            throw err;
        }
        const wordCount = (htmlToText(d.content).match(/\S+/g) || []).length;
        setEntries(prev => prev.map(e => (e.id === d.id ? { ...e, ...d, word_count: wordCount } : e)));
        setSaveState('saved');
    }, [vault]);

    const update = useCallback((patch, { save = true } = {}) => {
        setDraft(d => (d ? { ...d, ...patch } : d));
        if (!save) return;
        pending.current = true;
        setSaveState('saving');
        clearTimeout(timer.current);
        timer.current = setTimeout(flush, 700);
    }, [flush]);

    useEffect(() => () => { flush(); }, [flush]);

    /* ---------- Lock ---------- */

    const lockNow = useCallback(async () => {
        if (!vault || !vaultApi.isUnlocked()) return;
        await flush();
        vaultApi.lock();
        setUnlocked(false);
        setDraft(null);
        setEntries([]);
        setEntriesLoaded(false);
        setTrayOpen(false);
    }, [vault, flush]);

    // Auto-lock: after N quiet minutes, and when the app is minimized or hidden.
    useEffect(() => {
        if (!vault || !unlocked) return undefined;
        const mark = () => { lastActivity.current = Date.now(); };
        const events = ['pointerdown', 'keydown', 'mousemove', 'wheel'];
        events.forEach(ev => window.addEventListener(ev, mark, { passive: true }));
        const minutes = vault.auto_lock_min || 5;
        const t = setInterval(() => { if (Date.now() - lastActivity.current > minutes * 60000) lockNow(); }, 10000);
        const off = onAppHidden(() => lockNow());
        const onVis = () => { if (document.hidden) lockNow(); };
        document.addEventListener('visibilitychange', onVis);
        mark();
        return () => {
            events.forEach(ev => window.removeEventListener(ev, mark));
            clearInterval(t);
            off();
            document.removeEventListener('visibilitychange', onVis);
        };
    }, [vault, unlocked, lockNow]);

    // DIARY-10: onVerified lets the lock screen play its "clasp opens" moment before the diary appears.
    const unlock = async (pin, onVerified) => {
        const ok = await vaultApi.unlockWithPin(vault, pin);
        if (ok) {
            setLockNotice('');
            const wait = onVerified?.() || 0;
            if (wait) await new Promise(r => setTimeout(r, wait));
            setUnlocked(true);
            await load();
        }
        return ok;
    };
    const recover = async (code, newPin) => {
        const rec = await vaultApi.recoverWithCode(vault, code, newPin);
        if (!rec) return false;
        await diaryService.updateVault(rec);
        setLockNotice('');
        setUnlocked(true);
        await load();
        showToast('PIN reset. Welcome back.', 'success');
        return true;
    };
    const createVault = async (pin) => {
        await flush();
        const { record, recoveryCode } = await vaultApi.createVault(pin);
        await diaryService.saveVault({ ...record, auto_lock_min: 5 });
        const n = await diaryService.encryptAll();
        setUnlocked(true);
        await load();
        showToast(`Diary protected. ${n} entr${n === 1 ? 'y' : 'ies'} encrypted.`, 'success');
        return recoveryCode;
    };
    const changePin = async (pin) => {
        const rec = await vaultApi.rewrapPin(pin);
        await diaryService.updateVault(rec);
        await load();
    };
    const adoptSynced = async (syncedPin) => {
        await flush();
        const rec = await sync.getVaultConflict(); // read again right before acting: a conflict may have appeared since the banner showed
        if (!rec || !(await diaryService.adoptSyncedVault(rec, syncedPin))) return false;
        const res = await sync.resolveVaultConflict({ adopted: rec.source });
        if (res && res.refused) showToast('Your diary PIN changed again while you were entering it. Open the Diary again and re-enter the PIN.', 'error');
        else { await sync.now(); showToast('This PC now uses the PIN from your other devices.', 'success'); }
        setSyncedVault(false);
        await load();
        return !(res && res.refused);
    };
    const setAutoLock = async (min) => { await diaryService.updateVault({ auto_lock_min: min }); await load(); };
    const turnOff = async () => {
        await flush();
        await diaryService.decryptAll();
        vaultApi.lock();
        setUnlocked(false);
        setSettingsOpen(false);
        await load();
        showToast('Protection is off. Entries are stored without encryption.', 'info');
    };

    /* ---------- Entries ---------- */

    const select = async (id) => {
        await flush();
        const prev = draftRef.current;
        if (prev && prev.id !== id && isEmptyEntry(prev)) {
            try {
                await diaryService.delete(prev.id);
                setEntries(list => list.filter(e => e.id !== prev.id));
            } catch { /* locked on this PC: keep it */ }
        }
        const e = entries.find(x => x.id === id);
        setDraft(e ? { ...e } : null);
        setEditorKey(k => k + 1);
        setPanel('entry');
        setTrayOpen(false);
    };

    const createEntry = async (type, day = dayKey()) => {
        setNewOpen(false);
        await flush();
        const id = await diaryService.save({
            entry_date: day, entry_type: type, content: TEMPLATES[type] || '',
            prompt: type === 'prompt' ? promptFor(day) : '',
        }, { vault: Boolean(vault) });
        const list = await diaryService.getAll();
        setEntries(list);
        const prev = draftRef.current;
        if (prev && isEmptyEntry(prev)) { try { await diaryService.delete(prev.id); setEntries(l => l.filter(e => e.id !== prev.id)); } catch { /* locked on this PC: keep it */ } }
        const e = list.find(x => x.id === id);
        setDraft(e ? { ...e } : null);
        setEditorKey(k => k + 1);
        setPanel('entry');
        setMonth(parseISO(day));
    };

    // Costly (the writing is gone for good): confirm. A locked diary can't reach this at all.
    const removeEntry = async (e) => {
        const ok = await confirm({
            title: `Delete the entry from ${format(parseISO(e.entry_date), 'EEEE, MMM d')}?`,
            body: "The entry and its stickers are removed. This can't be undone.",
            tone: 'danger',
            confirmLabel: 'Delete entry',
            cancelLabel: 'Keep it',
        });
        if (!ok) return;
        try { await diaryService.delete(e.id); } catch (err) { showToast(err?.message || 'Could not delete the entry.', 'error'); return; }
        if (draft?.id === e.id) setDraft(null);
        setEntries(list => list.filter(x => x.id !== e.id));
        showToast('Entry deleted.', 'info');
    };

    // A photo sticker is small and reversible: delete at once, Undo restores the same id (so stickers placed in entries come back).
    const removeSticker = async (p) => {
        const captured = await diaryService.captureSticker(p.id);
        await deleteWithUndo({
            message: 'Sticker deleted.',
            remove: async () => { await diaryService.deleteSticker(p.id); setPhotos(await diaryService.getStickers()); },
            restore: async () => { await diaryService.restoreSticker(captured); setPhotos(await diaryService.getStickers()); },
        });
    };

    const openDay = (day, id) => {
        const match = id ? entries.find(e => e.id === id) : entries.find(e => e.entry_date === day);
        if (match) select(match.id);
        else createEntry('free', day);
    };

    /* ---------- Derived ---------- */

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return entries.filter(e => {
            if (moodFilter && e.mood_score !== moodFilter) return false;
            if (!q) return true;
            return (e.title || '').toLowerCase().includes(q) || htmlToText(e.content).toLowerCase().includes(q)
                || (e.emotions || []).some(x => x.includes(q)) || (e.tags || []).some(x => x.includes(q.replace('#', '')));
        });
    }, [entries, search, moodFilter]);

    const grouped = useMemo(() => {
        const map = new Map();
        filtered.forEach(e => {
            const k = (e.entry_date || '').slice(0, 7);
            if (!map.has(k)) map.set(k, []);
            map.get(k).push(e);
        });
        return [...map.entries()];
    }, [filtered]);

    const byDay = useMemo(() => {
        const m = {};
        entries.forEach(e => { (m[e.entry_date] ||= []).push(e); });
        return m;
    }, [entries]);

    const customTags = useMemo(() => [...new Set(entries.flatMap(e => e.tags || []))], [entries]);
    const orphanLocked = !vault && entries.some(e => e.locked); // encrypted rows arrived but their vault has not (yet)
    const syncNowAndReload = async () => { setSyncing(true); try { await sync.now(); await load(); } finally { setSyncing(false); } };
    const written = daysWrittenThisMonth(entries);
    const text = draft ? htmlToText(draft.content) : '';
    const showSupport = draft && !supportHidden[draft.id] && needsSupport(text);

    useEffect(() => {
        if (panel === 'insights' && !locked) diaryService.getSignals(yearStart()).then(setSignals);
    }, [panel, locked]);

    const loadDayContext = useCallback(async (day) => {
        const [ctx, evs] = await Promise.all([diaryService.getDayContext(day), calendarService.getEvents()]);
        const from = parseISO(day);
        const events = expandEvents(evs || [], from, addDays(from, 1)).map(o => o.title);
        return { ...ctx, events };
    }, []);

    /* ---------- Export ---------- */

    const exportDiary = async (scope, fmt, opts = {}) => {
        // Only while unlocked: locked entries (and everything, if the diary is locked) are never exported.
        if (locked || (vault && !vaultApi.isUnlocked())) { showToast('Unlock your diary to export it.', 'info'); return; }
        await flush();
        const nowKey = dayKey();
        const pool = entries.filter(e => !e.locked);
        const inScope = (e) => {
            if (scope === 'all') return true;
            if (scope === 'year') return e.entry_date.slice(0, 4) === nowKey.slice(0, 4);
            if (scope === 'month') return e.entry_date.slice(0, 7) === nowKey.slice(0, 7);
            if (scope === 'range') return e.entry_date >= opts.from && e.entry_date <= opts.to;
            return e.id === draftRef.current?.id;
        };
        let list = pool.filter(inScope);
        if (scope === 'current' && draftRef.current) list = [{ ...(pool.find(e => e.id === draftRef.current.id) || {}), ...draftRef.current }];
        list = list.filter(e => !isEmptyEntry(e));
        if (!list.length) { showToast('No entries to export for that choice.', 'info'); return; }
        if (fmt === 'pdf') {
            const { buildDiaryPdfHtml } = await import('../utils/diaryPdf'); // lazy: carries the PDF fonts
            const html = await buildDiaryPdfHtml({ entries: list, photos, name: profile?.name?.trim() || '', plain: Boolean(opts.plain) });
            const res = await exportPdf({ html, suggestedName: `My diary ${scope === 'current' ? list[0].entry_date : nowKey}.pdf` });
            if (res?.ok) { setExportOpen(false); showToast(`Saved ${list.length} entr${list.length === 1 ? 'y' : 'ies'}${res.path ? ` to ${res.path}` : ''}`, 'success'); }
            else if (!res?.cancelled) showToast(res?.error || 'Could not create the PDF.', 'error');
            return;
        }
        const content = fmt === 'md' ? buildMarkdown(list) : buildHtml(list);
        const res = await saveTextFile({
            defaultName: `diary-${scope}-${nowKey}.${fmt}`,
            content,
            filters: fmt === 'md' ? [{ name: 'Markdown', extensions: ['md'] }] : [{ name: 'Web page', extensions: ['html'] }],
            mime: fmt === 'md' ? 'text/markdown' : 'text/html',
        });
        if (res?.saved) { setExportOpen(false); showToast(`Saved ${list.length} entr${list.length === 1 ? 'y' : 'ies'}${res.filePath ? ` to ${res.filePath}` : ''}`, 'success'); }
    };

    /* ---------- Mini calendar ---------- */

    const calDays = useMemo(() => {
        const start = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });
        const end = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });
        const out = [];
        for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
        return out;
    }, [month]);

    /* ---------- Render ---------- */

    if (vault === undefined) return <div className="gl-page dy-page" />;

    if (locked) {
        return (
            <div className="gl-page dy-page is-locked">
                <LockScreen onUnlock={unlock} onRecover={recover} notice={lockNotice} />
            </div>
        );
    }

    const fmtInfo = draft ? FORMATS.find(f => f.id === draft.entry_type) : null;

    return (
        <div className="gl-page dy-page" spellCheck={spell}>
            {/* Left: calendar, search, timeline */}
            <aside className="dy-side">
                <div className="dy-side-head">
                    <h1 className="dy-title">Diary</h1>
                    <span className="dy-written">{written} day{written === 1 ? '' : 's'} written this month</span>
                </div>

                <div className="dy-new-wrap">
                    <button type="button" className="tk-btn tk-btn-primary dy-new" onClick={() => setNewOpen(o => !o)} aria-expanded={newOpen}>
                        <Plus size={15} /> New entry <ChevronDown size={13} />
                    </button>
                    {newOpen && (
                        <div className="nt-pop dy-new-pop" onMouseLeave={() => setNewOpen(false)}>
                            {FORMATS.map(f => (
                                <button key={f.id} type="button" onClick={() => createEntry(f.id)}>
                                    <span className="nt-pop-emoji"><Emoji e={f.emoji} /></span>
                                    <span className="dy-new-text"><strong>{f.label}</strong><em>{f.hint}</em></span>
                                </button>
                            ))}
                            <button type="button" disabled title="Voice entries arrive with the speech engine (VA-1)">
                                <Mic size={15} /> <span className="dy-new-text"><strong>Voice entry <span className="gl-soon">Soon</span></strong></span>
                            </button>
                        </div>
                    )}
                </div>

                <div className="dy-cal">
                    <div className="dy-cal-head">
                        <button type="button" className="tk-icon-btn" onClick={() => setMonth(m => subMonths(m, 1))} aria-label="Previous month"><ChevronLeft size={15} /></button>
                        <strong>{format(month, 'MMMM yyyy')}</strong>
                        <button type="button" className="tk-icon-btn" onClick={() => setMonth(m => addMonths(m, 1))} aria-label="Next month"><ChevronRight size={15} /></button>
                    </div>
                    <div className="dy-cal-grid">
                        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i} className="dy-cal-dow">{d}</span>)}
                        {calDays.map(d => {
                            const k = dayKey(d);
                            const list = byDay[k] || [];
                            const moods = list.map(e => e.mood_score).filter(Boolean);
                            const m = moods.length ? moodOf(moods.reduce((a, b) => a + b, 0) / moods.length) : null;
                            const future = d > new Date() && !isToday(d);
                            return (
                                <button
                                    key={k}
                                    type="button"
                                    className={`dy-cal-day ${isSameMonth(d, month) ? '' : 'is-out'} ${isToday(d) ? 'is-today' : ''} ${list.length ? 'has-entry' : ''} ${draft?.entry_date === k ? 'is-sel' : ''}`}
                                    style={m ? { '--dy-m': m.color } : undefined}
                                    disabled={future}
                                    onClick={() => openDay(k)}
                                    title={list.length ? `${list.length} entr${list.length === 1 ? 'y' : 'ies'}${m ? ` · ${m.label}` : ''}` : 'Write about this day'}
                                >
                                    {format(d, 'd')}
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="nt-search dy-search">
                    <Search size={14} />
                    <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search words, feelings, #tags" aria-label="Search diary" />
                    {search && <button type="button" onClick={() => setSearch('')} aria-label="Clear"><X size={13} /></button>}
                </div>
                <div className="dy-mood-filter" role="radiogroup" aria-label="Filter by mood">
                    {MOODS.map(m => (
                        <button key={m.score} type="button" role="radio" aria-checked={moodFilter === m.score} className={moodFilter === m.score ? 'is-on' : ''}
                            onClick={() => setMoodFilter(f => (f === m.score ? 0 : m.score))} title={`Only ${m.label} days`}><Emoji e={m.emoji} /></button>
                    ))}
                </div>

                <div className="dy-timeline">
                    {grouped.length === 0 && (
                        <p className="dy-empty-list">{entries.length ? 'No entries match.' : 'Your entries will collect here, one day at a time.'}</p>
                    )}
                    {grouped.map(([ym, list]) => (
                        <section key={ym}>
                            <span className="dy-tl-month">{format(parseISO(`${ym}-01`), 'MMMM yyyy')}</span>
                            <ul>
                                {list.map(e => {
                                    const m = moodOf(e.mood_score);
                                    const f = FORMATS.find(x => x.id === e.entry_type);
                                    const isLocked = e.locked || e.broken;
                                    return (
                                        <li key={e.id}>
                                            <button type="button" className={`dy-tl-item ${draft?.id === e.id ? 'is-on' : ''}`} onClick={() => select(e.id)} style={m ? { '--dy-m': m.color } : undefined}>
                                                <span className="dy-tl-date"><strong>{format(parseISO(e.entry_date), 'd')}</strong>{format(parseISO(e.entry_date), 'EEE')}</span>
                                                <span className="dy-tl-body">
                                                    <span className="dy-tl-title">{isLocked ? 'Locked entry' : e.title || (e.entry_type === 'prompt' && e.prompt) || userText(e).slice(0, 70) || f?.label}</span>
                                                    <span className="dy-tl-meta">{isLocked ? <><Lock size={11} /> {e.broken ? 'Locked with another PIN' : 'Locked on another device'}</> : <><Emoji e={f?.emoji} /> {[...(e.emotions || []).slice(0, 2), ...(e.tags || []).slice(0, 2).map(t => `#${t}`)].join(' · ') || `${e.word_count || 0} words`}</>}</span>
                                                </span>
                                                <span className="dy-tl-mood">{m?.emoji || ''}</span>
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        </section>
                    ))}
                </div>
            </aside>

            {/* Right: entry or insights */}
            <main className="dy-main">
                {fromRoutine && (
                    <button type="button" className="dy-back-routine" data-testid="diary-back-routine" onClick={async () => { await flush(); navigate('/wellness?winddown=1'); }}>
                        <ChevronLeft size={14} /> <Moon size={13} /> Back to evening routine
                    </button>
                )}
                <header className="dy-main-head">
                    <div className="gl-seg" role="radiogroup" aria-label="View">
                        <button type="button" role="radio" aria-checked={panel === 'entry'} className={`gl-seg-btn ${panel === 'entry' ? 'is-on' : ''}`} onClick={() => setPanel('entry')}><BookOpen size={14} /> Entry</button>
                        <button type="button" role="radio" aria-checked={panel === 'insights'} className={`gl-seg-btn ${panel === 'insights' ? 'is-on' : ''}`} onClick={async () => { await flush(); setPanel('insights'); }}><BarChart3 size={14} /> Insights</button>
                    </div>
                    <div className="dy-head-actions">
                        <button type="button" className="tk-btn tk-btn-ghost" onClick={async () => { await flush(); setExportOpen(true); }}><FileDown size={14} /> Export</button>
                        {vault ? (
                            <>
                                <button type="button" className="tk-icon-btn" onClick={() => setSettingsOpen(true)} title="Privacy settings"><Settings2 size={16} /></button>
                                <button type="button" className="tk-btn tk-btn-ghost" onClick={lockNow} title="Lock now"><Lock size={14} /> Lock</button>
                            </>
                        ) : !orphanLocked && (
                            <button type="button" className="tk-btn tk-btn-soft" onClick={() => setSetupOpen(true)}><ShieldCheck size={14} /> Protect</button>
                        )}
                    </div>
                </header>

                {orphanLocked && (
                    <div className="dy-protect dy-notice" role="status" data-testid="diary-orphan-banner">
                        <Lock size={16} />
                        <span>Some entries were locked on another device. Their key hasn't arrived yet.</span>
                        <button type="button" className="tk-btn tk-btn-soft" onClick={syncNowAndReload} disabled={syncing}>
                            <RefreshCw size={13} /> {syncing ? 'Syncing…' : 'Sync now'}
                        </button>
                    </div>
                )}

                {syncedVault && unlocked && (
                    <div className="dy-notice dy-notice-col" role="status" data-testid="diary-synced-banner">
                        <strong>{syncedOffer ? 'Your other PC uses a different diary PIN' : 'Some entries use another diary PIN'}</strong>
                        {syncedOffer && <span>Enter it to open its entries here. Your entries on this PC are re-locked with it.</span>}
                        <SyncedPinForm onAdopt={adoptSynced} />
                    </div>
                )}

                {!vault && !orphanLocked && !protectHidden && (
                    <div className="dy-protect">
                        <ShieldCheck size={16} />
                        <span>Make it truly private: lock your diary with a PIN and encrypt your entries.</span>
                        <button type="button" className="tk-btn tk-btn-soft" onClick={() => setSetupOpen(true)}>Protect</button>
                        <button type="button" className="tk-icon-btn" onClick={() => { write('diary_protect_hidden', true); setProtectHidden(true); }} aria-label="Hide"><X size={14} /></button>
                    </div>
                )}

                {panel === 'insights' ? (
                    <div className="dy-scroll"><Insights entries={entries} signals={signals} onOpenDay={openDay} /></div>
                ) : draft && (draft.locked || draft.broken) ? (
                    <div className="dy-cant-open" data-testid="diary-cant-open">
                        <span className="dy-lock-icon"><Lock size={24} /></span>
                        <h2>Can't open this entry on this PC</h2>
                        <p>
                            {draft.entry_date ? `Your entry from ${format(parseISO(draft.entry_date), 'EEEE, MMM d')} ` : 'This entry '}
                            {draft.broken ? 'was locked with a different diary PIN.' : 'was locked on another device, and its key is not here yet.'}
                            {' '}It is kept safe and untouched.
                        </p>
                        {syncedVault ? (
                            <SyncedPinForm onAdopt={adoptSynced} hint={syncedOffer ? "Your other PC uses a different diary PIN. Enter it to open this entry. Your entries on this PC are re-locked with it." : ''} />
                        ) : (
                            <>
                                <button type="button" className="tk-btn tk-btn-soft" onClick={syncNowAndReload} disabled={syncing}>
                                    <RefreshCw size={13} /> {syncing ? 'Syncing…' : 'Sync now'}
                                </button>
                                <p className="dy-hint">Open Shuuchuu once on the PC where you wrote this. After it syncs, you can enter that PC's PIN here.</p>
                            </>
                        )}
                    </div>
                ) : draft ? (
                    <div className="dy-entry">
                        <div className="dy-entry-main">
                            <div className="dy-entry-head">
                                <input type="date" className="dy-date" value={draft.entry_date} max={dayKey()}
                                    onChange={(e) => e.target.value && update({ entry_date: e.target.value })} aria-label="Entry date" />
                                <span className="dy-format"><Emoji e={fmtInfo?.emoji} /> {fmtInfo?.label}</span>
                                <span className={`nt-saved ${saveState}`}>{saveState === 'saving' ? 'Saving…' : <><Check size={12} /> {vault ? 'Saved, encrypted' : 'Saved'}</>}</span>
                                <span className="dy-entry-actions">
                                    <span className="dy-tray-wrap">
                                        <button type="button" className="tk-icon-btn" onClick={() => setTrayOpen(o => !o)} title="Stickers"><Sticker size={16} /></button>
                                        {trayOpen && (
                                            <StickerTray
                                                photos={photos}
                                                onClose={() => setTrayOpen(false)}
                                                onPick={(kind, value) => { update({ stickers: [...(draft.stickers || []), makePlacement(kind, value)] }); setTrayOpen(false); }}
                                                onMake={() => { setTrayOpen(false); setMakerOpen(true); }}
                                                onDeletePhoto={removeSticker}
                                            />
                                        )}
                                    </span>
                                    <button type="button" className="tk-icon-btn" onClick={() => removeEntry(draft)} title="Delete entry"><Trash2 size={16} /></button>
                                </span>
                            </div>
                            <input className="dy-entry-title" spellCheck={spell} value={draft.title} onChange={(e) => update({ title: e.target.value })}
                                placeholder={draft.entry_type === 'checkin' ? 'Quick check-in' : `${format(parseISO(draft.entry_date), 'EEEE')}${isToday(parseISO(draft.entry_date)) ? '' : `, ${format(parseISO(draft.entry_date), 'MMM d')}`} · give it a title (optional)`} maxLength={120} aria-label="Title" />

                            <MoodBar mood={draft.mood_score} emotions={draft.emotions || []} tags={draft.tags || []} customTags={customTags} onChange={(patch) => update(patch)} />

                            {showSupport && <SupportCard onDismiss={() => setSupportHidden(h => ({ ...h, [draft.id]: true }))} />}

                            {draft.entry_type === 'checkin' ? (
                                <div className="dy-checkin">
                                    <textarea className="gl-input" spellCheck={spell} rows={3} placeholder="A few words, if you want. That's it, you're done."
                                        value={htmlToText(draft.content)} onChange={(e) => update({ content: e.target.value ? `<p>${e.target.value.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>` : '' })} />
                                </div>
                            ) : (
                                <div className="dy-editor">
                                    <NoteEditor
                                        key={`${draft.id}-${editorKey}`}
                                        content={draft.content}
                                        allowNoteLinks={false}
                                        placeholder={PLACEHOLDERS[draft.entry_type] || PLACEHOLDERS.free}
                                        onChange={(html) => update({ content: html })}
                                        header={draft.entry_type === 'prompt' && draft.prompt ? (
                                            <div className="dy-prompt">
                                                <span><Emoji e="💭" /></span>
                                                <p>{draft.prompt}</p>
                                                <button type="button" className="tk-icon-btn" title="Another question" onClick={() => {
                                                    const n = (draft._shuffle || 0) + 1;
                                                    update({ prompt: promptFor(draft.entry_date, n), _shuffle: n });
                                                }}><Shuffle size={14} /></button>
                                            </div>
                                        ) : null}
                                        overlay={(draft.stickers || []).length ? (
                                            <StickerLayer placements={draft.stickers} photos={photos} onChange={(list, opt) => update({ stickers: list }, { save: !opt?.transient })} />
                                        ) : null}
                                    />
                                </div>
                            )}
                        </div>
                        <TodayCard
                            day={draft.entry_date}
                            load={loadDayContext}
                            onInsert={(summary) => {
                                update({ content: `${draft.content || ''}<p><em>That day: ${summary.replace(/</g, '&lt;')}</em></p>` });
                                setEditorKey(k => k + 1);
                            }}
                        />
                    </div>
                ) : (
                    <div className="dy-welcome">
                        <span className="dy-welcome-emoji"><Emoji e="📔" /></span>
                        <h2>{byDay[dayKey()] ? 'You wrote today. Want to add more?' : 'How was today?'}</h2>
                        <p>Pick a way in. Even one line is worth it.</p>
                        <div className="dy-formats">
                            {FORMATS.map(f => (
                                <button key={f.id} type="button" className="dy-format-card" onClick={() => createEntry(f.id)}>
                                    <span><Emoji e={f.emoji} /></span><strong>{f.label}</strong><em>{f.id === 'prompt' ? `“${promptFor(dayKey())}”` : f.hint}</em>
                                </button>
                            ))}
                        </div>
                    </div>
                )}
            </main>

            <VaultSetup isOpen={setupOpen} onClose={() => setSetupOpen(false)} onCreate={createVault} onDone={() => setSetupOpen(false)} />
            <VaultSettings isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} autoLock={vault?.auto_lock_min || 5} onAutoLock={setAutoLock} onChangePin={changePin} onTurnOff={turnOff} syncedVault={syncedVault && unlocked} onAdoptSynced={adoptSynced} />
            <ExportModal isOpen={exportOpen} onClose={() => setExportOpen(false)} onExport={exportDiary} hasCurrent={Boolean(draft)} today={dayKey()}
                counts={{
                    all: entries.length,
                    year: entries.filter(e => e.entry_date.slice(0, 4) === dayKey().slice(0, 4)).length,
                    month: entries.filter(e => e.entry_date.slice(0, 7) === dayKey().slice(0, 7)).length,
                }} />
            <StickerMaker isOpen={makerOpen} onClose={() => setMakerOpen(false)}
                onSave={async (src) => {
                    const id = await diaryService.addSticker(src);
                    setPhotos(await diaryService.getStickers());
                    setMakerOpen(false);
                    if (draftRef.current) update({ stickers: [...(draftRef.current.stickers || []), makePlacement('photo', id)] });
                    showToast('Sticker saved', 'success');
                }} />
        </div>
    );
};

export default Diary;
