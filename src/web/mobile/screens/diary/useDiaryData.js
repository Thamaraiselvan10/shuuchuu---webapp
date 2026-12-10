// MIRRORS src/pages/Diary.jsx @ 0f89363
// Phone/tablet data layer for the Diary. Same services (diaryService, diaryVault, calendarService), same storage keys
// (diary_protect_hidden), same rules as the desktop page:
//  - entries are only ever loaded while the vault is unlocked; locking clears every plaintext copy held in memory
//  - the editor draft is flushed (encrypted by diaryService when a vault exists) BEFORE the vault locks
//  - auto-lock after N quiet minutes and whenever the app is hidden (visibilitychange + platform onAppHidden)
// Phone differences: the list and an entry are separate stack frames (two hook instances), so lock/changes are broadcast with a
// window event, and only the TOP frame runs the auto-lock watcher (so a flush is never raced by a second instance locking).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { addDays, format, parseISO } from 'date-fns';
import { useToast } from '../../../../context/ToastContext';
import { useConfirm } from '../../../../context/ConfirmContext';
import { deleteWithUndo } from '../../../../utils/undo';
import { diaryService } from '../../../../services/diaryService';
import { calendarService } from '../../../../services/calendarService';
import { htmlToText } from '../../../../services/noteService';
import * as vaultApi from '../../../../services/diaryVault';
import { onAppHidden, saveTextFile, exportPdf, sync, onSyncStatus } from '../../../../platform';
import { useProfile } from '../../../../context/ProfileContext';
import { TEMPLATES, promptFor } from '../../../../data/diaryData';
import { needsSupport, yearStart, dayKey } from '../../../../utils/diaryInsights';
import { expandEvents } from '../../../../utils/calendarInsights';
import { buildMarkdown, buildHtml } from '../../../../utils/diaryExport';
import { useFrame } from '../../hooks/useStack';

const EVENT = 'shuuchuu:mx-diary';
const emit = (type, from) => window.dispatchEvent(new CustomEvent(EVENT, { detail: { type, from } }));

const read = (k, f) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : f; } catch { return f; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } };

/** The user's own words, without the template's headings. */
export const userText = (e) => {
    const tpl = new Set(htmlToText(TEMPLATES[e.entry_type] || '').split('\n').map(s => s.trim()).filter(Boolean));
    return htmlToText(e.content).split('\n').map(s => s.trim())
        .filter(s => s && !tpl.has(s))
        .map(s => s.replace(/^(\d\.|Why it happened:)\s*/, ''))
        .filter(Boolean)
        .join(' · ');
};

// DIARY-8: a locked or broken entry only looks empty (its text could not be opened). Never treat it as empty.
export const isEmptyEntry = (e) => e && !e.locked && !e.broken && !e.mood_score && !(e.stickers || []).length && !e.title?.trim()
    && htmlToText(e.content).trim() === htmlToText(TEMPLATES[e.entry_type] || '').trim();

/**
 * @param {{ entryId?: string|null, active?: boolean }} opts  entryId = the entry to edit (controlled by the URL / tablet pane).
 */
export function useDiaryData({ entryId = null, active = true } = {}) {
    const { showToast } = useToast();
    const confirm = useConfirm();
    const frame = useFrame();
    const { profile } = useProfile() || {};
    const me = useRef(Math.random().toString(36).slice(2)).current;

    const [vault, setVault] = useState(undefined);           // undefined = loading, null = no lock
    const [unlocked, setUnlocked] = useState(vaultApi.isUnlocked());
    const [entries, setEntries] = useState([]);
    const [photos, setPhotos] = useState([]);
    const [draft, setDraft] = useState(null);
    const [editorKey, setEditorKey] = useState(0);
    const [saveState, setSaveState] = useState('saved');
    const [syncedVault, setSyncedVault] = useState(false);    // another diary PIN can be adopted: the account's, or another device's offer (DIARY-9)
    const [syncedOffer, setSyncedOffer] = useState(false);    // ...and it is another device's offer, not the cloud's vault
    const [lockNotice, setLockNotice] = useState('');         // shown on the lock screen (the diary PIN changed on another device)
    const [syncing, setSyncing] = useState(false);
    const [entriesLoaded, setEntriesLoaded] = useState(false); // WELL-5: the deep link waits for the list
    const [supportHidden, setSupportHidden] = useState({});
    const [signals, setSignals] = useState({});
    const [protectHidden, setProtectHidden] = useState(() => read('diary_protect_hidden', false));
    const draftRef = useRef(null);
    draftRef.current = draft;
    const vaultRef = useRef(vault);
    vaultRef.current = vault;
    // Entries may be read when there is no PIN at all, or the vault is unlocked.
    const canRead = () => !vaultRef.current || vaultApi.isUnlocked();
    const pending = useRef(false);
    const timer = useRef(null);
    const lastActivity = useRef(Date.now());
    const loaded = useRef(false);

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
        sync.status().then(st => { setSyncedVault(Boolean(st?.vaultConflict || st?.vaultOffer)); setSyncedOffer(Boolean(!st?.vaultConflict && st?.vaultOffer)); }).catch(() => {});
        if (v && !vaultApi.isUnlocked()) { setEntries([]); setEntriesLoaded(false); loaded.current = true; return; }
        const [list, st] = await Promise.all([diaryService.getAll(), diaryService.getStickers()]);
        setEntries(list);
        setPhotos(st);
        setEntriesLoaded(true);
        loaded.current = true;
    }, []);
    useEffect(() => { load(); }, [load]);
    // DIARY-9: an offer from another device arrives with a sync cycle; show the PIN form as soon as it is there.
    useEffect(() => onSyncStatus((st) => { setSyncedVault(Boolean(st?.vaultConflict || st?.vaultOffer)); setSyncedOffer(Boolean(!st?.vaultConflict && st?.vaultOffer)); }), []);

    /* ---------- Save (autosave 700 ms after the last change) ---------- */

    const flush = useCallback(async () => {
        clearTimeout(timer.current);
        if (!pending.current || !draftRef.current) return;
        pending.current = false;
        const d = draftRef.current;
        try {
            await diaryService.save(d, { vault: Boolean(vault) });
        } catch (err) {
            if (err?.code === 'DIARY_LOCKED_ENTRY') { setSaveState('saved'); return; } // DIARY-8: never overwrite what this device cannot open
            throw err;
        }
        const wordCount = (htmlToText(d.content).match(/\S+/g) || []).length;
        setEntries(prev => prev.map(e => (e.id === d.id ? { ...e, ...d, word_count: wordCount } : e)));
        setSaveState('saved');
        emit('changed', me);
    }, [vault, me]);
    const flushRef = useRef(flush);
    flushRef.current = flush;

    const update = useCallback((patch, { save = true } = {}) => {
        setDraft(d => (d ? { ...d, ...(typeof patch === 'function' ? patch(d) : patch) } : d));
        if (!save) return;
        pending.current = true;
        setSaveState('saving');
        clearTimeout(timer.current);
        timer.current = setTimeout(flush, 700);
    }, [flush]);

    /* ---------- Selection (controlled by entryId) ---------- */

    const discardIfEmpty = useCallback(async (e) => {
        if (e && isEmptyEntry(e)) {
            try {
                await diaryService.delete(e.id);
                setEntries(list => list.filter(x => x.id !== e.id));
                emit('changed', me);
            } catch { /* locked on this device: keep it */ }
        }
    }, [me]);

    useEffect(() => {
        if (!loaded.current || locked || vault === undefined) return;
        const cur = draftRef.current;
        if (!entryId) {
            if (cur) { (async () => { await flushRef.current(); await discardIfEmpty(draftRef.current); setDraft(null); })(); }
            return;
        }
        if (cur?.id === entryId) return;
        const e = entries.find(x => x.id === entryId);
        if (!e) return;
        (async () => {
            await flushRef.current();
            const prev = draftRef.current;
            if (prev && prev.id !== entryId) await discardIfEmpty(prev);
            setDraft({ ...e });
            setEditorKey(k => k + 1);
        })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [entryId, entries, locked, vault]);

    // Leaving the screen: write what is pending, drop an entry that was opened and never touched.
    useEffect(() => () => {
        (async () => {
            await flushRef.current();
            const d = draftRef.current;
            if (d && isEmptyEntry(d)) { try { await diaryService.delete(d.id); emit('changed', me); } catch { /* locked on this device: keep it */ } }
        })();
    }, [me]);

    /* ---------- Lock ---------- */

    const lockNow = useCallback(async ({ silent = false } = {}) => {
        if (!vault || !vaultApi.isUnlocked()) return;
        await flush();
        vaultApi.lock();
        setUnlocked(false);
        setDraft(null);
        setEntries([]);
        setEntriesLoaded(false);
        if (!silent) emit('lock', me);
    }, [vault, flush, me]);

    // Other instances (list under an entry, tablet panes) follow a lock / a change.
    useEffect(() => {
        const on = (ev) => {
            const { type, from } = ev.detail || {};
            if (from === me) return;
            if (type === 'lock') { setUnlocked(false); setDraft(null); setEntries([]); setEntriesLoaded(false); }
            else if (type === 'unlock') { setUnlocked(true); load(); }
            else if (type === 'vault') { load(); }
            else if (type === 'changed' && active && loaded.current && canRead()) { diaryService.getAll().then(setEntries).catch(() => {}); }
        };
        window.addEventListener(EVENT, on);
        return () => window.removeEventListener(EVENT, on);
    }, [me, active, load]);

    // Coming back to the list (entry frame popped): refresh.
    useEffect(() => {
        if (active && frame.isTop && loaded.current && canRead()) diaryService.getAll().then(setEntries).catch(() => {});
    }, [active, frame.isTop]);

    // Auto-lock: after N quiet minutes, and when the app is minimized or hidden. Only the top frame watches.
    const watching = active && frame.isTop;
    useEffect(() => {
        if (!vault || !unlocked || !watching) return undefined;
        const mark = () => { lastActivity.current = Date.now(); };
        const events = ['pointerdown', 'keydown', 'mousemove', 'wheel', 'touchstart'];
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
    }, [vault, unlocked, watching, lockNow]);

    const unlock = async (pin) => {
        const ok = await vaultApi.unlockWithPin(vault, pin);
        if (ok) { setLockNotice(''); setUnlocked(true); await load(); emit('unlock', me); }
        return ok;
    };
    const recover = async (code, newPin) => {
        const rec = await vaultApi.recoverWithCode(vault, code, newPin);
        if (!rec) return false;
        await diaryService.updateVault(rec);
        setLockNotice('');
        setUnlocked(true);
        await load();
        emit('unlock', me);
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
        emit('vault', me);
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
        else { await sync.now(); showToast('This device now uses the PIN from your other devices.', 'success'); }
        setSyncedVault(false);
        await load();
        emit('vault', me);
        return !(res && res.refused);
    };
    const setAutoLock = async (min) => { await diaryService.updateVault({ auto_lock_min: min }); await load(); emit('vault', me); };
    const turnOff = async () => {
        await flush();
        await diaryService.decryptAll();
        vaultApi.lock();
        setUnlocked(false);
        await load();
        emit('vault', me);
        showToast('Protection is off. Entries are stored without encryption.', 'info');
    };
    const hideProtect = () => { write('diary_protect_hidden', true); setProtectHidden(true); };

    /* ---------- Entries ---------- */

    /** Creates and returns the new entry id (the caller navigates to it). */
    const createEntry = useCallback(async (type, day = dayKey()) => {
        await flush();
        const id = await diaryService.save({
            entry_date: day, entry_type: type, content: TEMPLATES[type] || '',
            prompt: type === 'prompt' ? promptFor(day) : '',
        }, { vault: Boolean(vault) });
        const list = await diaryService.getAll();
        setEntries(list);
        emit('changed', me);
        return id;
    }, [flush, vault, me]);

    // Costly (the writing is gone for good): confirm. Resolves true when deleted.
    const removeEntry = async (e) => {
        const ok = await confirm({
            title: `Delete the entry from ${format(parseISO(e.entry_date), 'EEEE, MMM d')}?`,
            body: "The entry and its stickers are removed. This can't be undone.",
            tone: 'danger',
            confirmLabel: 'Delete entry',
            cancelLabel: 'Keep it',
        });
        if (!ok) return false;
        pending.current = false;
        clearTimeout(timer.current);
        await diaryService.delete(e.id);
        if (draftRef.current?.id === e.id) setDraft(null);
        setEntries(list => list.filter(x => x.id !== e.id));
        emit('changed', me);
        showToast('Entry deleted.', 'info');
        return true;
    };

    // A photo sticker is small and reversible: delete at once, Undo restores the same id.
    const removeSticker = async (p) => {
        const captured = await diaryService.captureSticker(p.id);
        await deleteWithUndo({
            message: 'Sticker deleted.',
            remove: async () => { await diaryService.deleteSticker(p.id); setPhotos(await diaryService.getStickers()); },
            restore: async () => { await diaryService.restoreSticker(captured); setPhotos(await diaryService.getStickers()); },
        });
    };

    const saveSticker = async (src, { place = true } = {}) => {
        const id = await diaryService.addSticker(src);
        setPhotos(await diaryService.getStickers());
        showToast('Sticker saved', 'success');
        return place ? id : null;
    };

    /* ---------- Derived ---------- */

    const byDay = useMemo(() => {
        const m = {};
        entries.forEach(e => { (m[e.entry_date] ||= []).push(e); });
        return m;
    }, [entries]);
    const customTags = useMemo(() => [...new Set(entries.flatMap(e => e.tags || []))], [entries]);
    const text = draft ? htmlToText(draft.content) : '';
    const showSupport = Boolean(draft && !supportHidden[draft.id] && needsSupport(text));

    const orphanLocked = !vault && entries.some(e => e.locked); // encrypted rows arrived but their vault has not (yet)
    const syncNowAndReload = async () => { setSyncing(true); try { await sync.now(); await load(); } finally { setSyncing(false); } };

    const loadSignals = useCallback(() => diaryService.getSignals(yearStart()).then(setSignals), []);

    const loadDayContext = useCallback(async (day) => {
        const [ctx, evs] = await Promise.all([diaryService.getDayContext(day), calendarService.getEvents()]);
        const from = parseISO(day);
        const events = expandEvents(evs || [], from, addDays(from, 1)).map(o => o.title);
        return { ...ctx, events };
    }, []);

    /* ---------- Export ---------- */

    const exportDiary = async (scope, fmt, opts = {}) => {
        // Only while unlocked: locked entries (and everything, if the diary is locked) are never exported.
        if (locked || (vault && !vaultApi.isUnlocked())) { showToast('Unlock your diary to export it.', 'info'); return false; }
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
        if (!list.length) { showToast('No entries to export for that choice.', 'info'); return false; }
        if (fmt === 'pdf') {
            const { buildDiaryPdfHtml } = await import('../../../../utils/diaryPdf'); // lazy: carries the PDF fonts
            const html = await buildDiaryPdfHtml({ entries: list, photos, name: profile?.name?.trim() || '', plain: Boolean(opts.plain) });
            const res = await exportPdf({ html, suggestedName: `My diary ${scope === 'current' ? list[0].entry_date : nowKey}.pdf` });
            if (res?.ok) { showToast(`Saved ${list.length} entr${list.length === 1 ? 'y' : 'ies'}${res.path ? ` to ${res.path}` : ''}`, 'success'); return true; }
            if (!res?.cancelled) showToast(res?.error || 'Could not create the PDF.', 'error');
            return false;
        }
        const content = fmt === 'md' ? buildMarkdown(list) : buildHtml(list);
        const res = await saveTextFile({
            defaultName: `diary-${scope}-${nowKey}.${fmt}`,
            content,
            filters: fmt === 'md' ? [{ name: 'Markdown', extensions: ['md'] }] : [{ name: 'Web page', extensions: ['html'] }],
            mime: fmt === 'md' ? 'text/markdown' : 'text/html',
        });
        if (res?.saved) showToast(`Saved ${list.length} entr${list.length === 1 ? 'y' : 'ies'}${res.filePath ? ` to ${res.filePath}` : ''}`, 'success');
        return Boolean(res?.saved);
    };
    const exportCounts = {
        all: entries.length,
        year: entries.filter(e => e.entry_date.slice(0, 4) === dayKey().slice(0, 4)).length,
        month: entries.filter(e => e.entry_date.slice(0, 7) === dayKey().slice(0, 7)).length,
    };

    return {
        vault, unlocked, locked, ready: vault !== undefined, entries, photos, draft, editorKey, setEditorKey, saveState, syncedVault, syncedOffer, lockNotice, syncing, orphanLocked, syncNowAndReload, entriesLoaded, signals,
        protectHidden, hideProtect, byDay, customTags, showSupport, supportHidden, setSupportHidden,
        flush, update, lockNow, unlock, recover, createVault, changePin, adoptSynced, setAutoLock, turnOff,
        createEntry, removeEntry, removeSticker, saveSticker, loadSignals, loadDayContext, exportDiary, exportCounts, reload: load,
    };
}
