// WEB-ONLY. Diary building blocks shared by the phone screens and the tablet two-pane.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    addDays, addMonths, endOfMonth, endOfWeek, format, isSameMonth, isToday, parseISO, startOfMonth, startOfWeek, subMonths,
} from 'date-fns';
import {
    CalendarDays, Check, ChevronLeft, ChevronRight, Lock, Mic, RefreshCw, Search, ShieldCheck, Shuffle, Trash2, X, ChevronDown, Moon,
} from '../../../../components/icons';
import LockScreen from '../../../../components/diary/LockScreen';
import { VaultSetup, VaultSettings, SyncedPinForm } from '../../../../components/diary/VaultModal';
import MoodBar from '../../../../components/diary/MoodBar';
import { StickerLayer, StickerTray, StickerMaker, makePlacement } from '../../../../components/diary/Stickers';
import { TodayCard, SupportCard, ExportModal } from '../../../../components/diary/DiaryPanels';
import NoteEditor from '../../../../components/notes/NoteEditor';
import { htmlToText } from '../../../../services/noteService';
import { FORMATS, MOODS, moodOf, promptFor } from '../../../../data/diaryData';
import { dayKey } from '../../../../utils/diaryInsights';
import { useActionSheet } from '../../components/ActionSheet';
import { Sheet } from '../../components/Sheet';
import { ListRow, ListSection } from '../../components/ListRow';
import SwipeRow from '../../components/SwipeRow';
import EmptyHero from '../../components/EmptyHero';
import { userText } from './useDiaryData';
import { useSpellcheck } from '../../../../utils/spellcheck';
import { Emoji } from '../../../../components/icons/Emoji';

const PLACEHOLDERS = {
    free: 'Write whatever is on your mind. Nobody else will read this.',
    prompt: 'Start anywhere. A sentence is enough.',
    gratitude: 'Small things count: a warm cup of tea, a kind message…',
    evening: 'A few lines for each is plenty.',
};

/* ---------- Lock ---------- */

export function LockPane({ d }) {
    return (
        <div className="mx-dy-lock">
            <LockScreen onUnlock={d.unlock} onRecover={d.recover} notice={d.lockNotice} />
        </div>
    );
}

/* ---------- Dialogs: protect, privacy, export, sticker maker ---------- */

/** State + nodes for the vault / export / sticker-maker dialogs (existing leaf modals; they become sheets on phones). */
export function useDiaryDialogs(d, { onSticker } = {}) {
    const [setup, setSetup] = useState(false);
    const [settings, setSettings] = useState(false);
    const [exp, setExp] = useState(false);
    const [maker, setMaker] = useState(false);
    const node = (
        <>
            <VaultSetup isOpen={setup} onClose={() => setSetup(false)} onCreate={d.createVault} onDone={() => setSetup(false)} />
            <VaultSettings isOpen={settings} onClose={() => setSettings(false)} autoLock={d.vault?.auto_lock_min || 5} onAutoLock={d.setAutoLock}
                onChangePin={d.changePin} onTurnOff={async () => { await d.turnOff(); setSettings(false); }}
                syncedVault={d.syncedVault && d.unlocked} onAdoptSynced={d.adoptSynced} />
            <ExportModal isOpen={exp} onClose={() => setExp(false)} counts={d.exportCounts} hasCurrent={Boolean(d.draft)} today={dayKey()}
                onExport={async (scope, fmt, opts) => { if (await d.exportDiary(scope, fmt, opts)) setExp(false); }} />
            <StickerMaker isOpen={maker} onClose={() => setMaker(false)}
                onSave={async (src) => { const id = await d.saveSticker(src); setMaker(false); onSticker?.(id); }} />
        </>
    );
    return {
        node,
        openSetup: () => setSetup(true),
        openSettings: () => setSettings(true),
        openExport: async () => { await d.flush(); setExp(true); },
        openMaker: () => setMaker(true),
    };
}

/* ---------- Actions: open a day, new entry ---------- */

/** `openEntry(id)` is host specific (push a screen / select a pane). */
export function useDiaryActions(d, openEntry) {
    const { choose } = useActionSheet();
    const newEntry = async (type, day = dayKey()) => { const id = await d.createEntry(type, day); openEntry(id); };
    // The sheet's own history entry is popped after it closes; navigating from an async handler right away would race that pop.
    // So act on the RESOLVED choice (after the exit animation), not on onSelect.
    const chooseNew = async (day) => {
        const picked = await choose({
            title: day && day !== dayKey() ? `New entry for ${format(parseISO(day), 'EEE, MMM d')}` : 'New entry',
            actions: [
                ...FORMATS.map(f => ({ id: f.id, label: `${f.label}`, icon: <span className="mx-dy-emoji" aria-hidden="true"><Emoji e={f.emoji} /></span> })),
                { id: 'voice', label: 'Voice entry (Soon)', icon: <Mic size={18} />, disabled: true },
            ],
        });
        if (picked && FORMATS.some(f => f.id === picked.id)) await newEntry(picked.id, day || dayKey());
    };
    const openDay = async (day, id) => {
        const list = d.byDay[day] || [];
        if (id) return openEntry(id);
        if (list.length === 0) return newEntry('free', day);
        if (list.length === 1) return openEntry(list[0].id);
        const picked = await choose({
            title: format(parseISO(day), 'EEEE, MMM d'),
            actions: [
                ...list.map(e => ({ id: e.id, label: e.title || FORMATS.find(f => f.id === e.entry_type)?.label || 'Entry', icon: <span className="mx-dy-emoji" aria-hidden="true"><Emoji e={moodOf(e.mood_score)?.emoji || '📔'} /></span> })),
                { id: '__add', label: 'Write another entry' },
            ],
        });
        if (!picked) return undefined;
        return picked.id === '__add' ? chooseNew(day) : openEntry(picked.id);
    };
    return { newEntry, chooseNew, openDay };
}

/* ---------- Month: strip + full calendar sheet ---------- */

const DOW = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function dayMood(list) {
    const moods = list.map(e => e.mood_score).filter(Boolean);
    return moods.length ? moodOf(moods.reduce((a, b) => a + b, 0) / moods.length) : null;
}

function MonthGrid({ month, byDay, selected, onPick }) {
    const days = useMemo(() => {
        const start = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });
        const end = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });
        const out = [];
        for (let x = start; x <= end; x = addDays(x, 1)) out.push(x);
        return out;
    }, [month]);
    return (
        <div className="mx-dy-grid">
            {DOW.map((x, i) => <span key={i} className="mx-dy-dow">{x}</span>)}
            {days.map(x => {
                const k = dayKey(x);
                const list = byDay[k] || [];
                const m = dayMood(list);
                const future = x > new Date() && !isToday(x);
                return (
                    <button key={k} type="button" disabled={future}
                        className={`mx-dy-cell${isSameMonth(x, month) ? '' : ' is-out'}${isToday(x) ? ' is-today' : ''}${list.length ? ' has-entry' : ''}${selected === k ? ' is-sel' : ''}`}
                        style={m ? { '--dy-m': m.color } : undefined} onClick={() => onPick(k)}
                        aria-label={`${format(x, 'EEEE, MMMM d')}${list.length ? `, ${list.length} entr${list.length === 1 ? 'y' : 'ies'}` : ', write about this day'}`}>
                        {format(x, 'd')}
                    </button>
                );
            })}
        </div>
    );
}

export function MonthStrip({ d, onPickDay, selected }) {
    const [month, setMonth] = useState(() => new Date());
    const [open, setOpen] = useState(false);
    const rail = useRef(null);
    const days = useMemo(() => {
        const out = [];
        for (let x = startOfMonth(month); x <= endOfMonth(month); x = addDays(x, 1)) out.push(x);
        return out;
    }, [month]);
    useEffect(() => {
        const el = rail.current;
        if (!el) return;
        const t = el.querySelector('.is-today') || el.querySelector('.is-sel');
        if (t) el.scrollLeft = Math.max(0, t.offsetLeft - el.clientWidth / 2 + t.clientWidth / 2);
        else el.scrollLeft = 0;
    }, [month]);
    const written = useMemo(() => {
        const key = format(month, 'yyyy-MM');
        return Object.keys(d.byDay).filter(k => k.startsWith(key)).length;
    }, [d.byDay, month]);
    return (
        <section className="mx-dy-month" aria-label="Month">
            <div className="mx-dy-month-head">
                <button type="button" className="mx-dy-icon" onClick={() => setMonth(m => subMonths(m, 1))} aria-label="Previous month"><ChevronLeft size={20} /></button>
                <button type="button" className="mx-dy-month-title" onClick={() => setOpen(true)} aria-label="Open the month calendar">
                    <strong>{format(month, 'MMMM yyyy')}</strong>
                    <span>{written} day{written === 1 ? '' : 's'} written</span>
                    <CalendarDays size={16} aria-hidden="true" />
                </button>
                <button type="button" className="mx-dy-icon" onClick={() => setMonth(m => addMonths(m, 1))} aria-label="Next month"><ChevronRight size={20} /></button>
            </div>
            <div className="mx-dy-rail" ref={rail}>
                {days.map(x => {
                    const k = dayKey(x);
                    const list = d.byDay[k] || [];
                    const m = dayMood(list);
                    const future = x > new Date() && !isToday(x);
                    return (
                        <button key={k} type="button" disabled={future} onClick={() => onPickDay(k)}
                            className={`mx-dy-day${isToday(x) ? ' is-today' : ''}${list.length ? ' has-entry' : ''}${selected === k ? ' is-sel' : ''}`}
                            style={m ? { '--dy-m': m.color } : undefined}
                            aria-label={`${format(x, 'EEEE, MMMM d')}${list.length ? `, ${list.length} entr${list.length === 1 ? 'y' : 'ies'}` : ''}`}>
                            <em>{format(x, 'EEEEE')}</em>
                            <strong>{format(x, 'd')}</strong>
                            <i aria-hidden="true" />
                        </button>
                    );
                })}
            </div>
            <Sheet open={open} onClose={() => setOpen(false)} title={format(month, 'MMMM yyyy')} detents={['auto']}
                headerRight={null}>
                <div className="mx-dy-sheetcal">
                    <div className="mx-dy-month-head">
                        <button type="button" className="mx-dy-icon" onClick={() => setMonth(m => subMonths(m, 1))} aria-label="Previous month"><ChevronLeft size={20} /></button>
                        <strong>{format(month, 'MMMM yyyy')}</strong>
                        <button type="button" className="mx-dy-icon" onClick={() => setMonth(m => addMonths(m, 1))} aria-label="Next month"><ChevronRight size={20} /></button>
                    </div>
                    <MonthGrid month={month} byDay={d.byDay} selected={selected} onPick={(k) => { setOpen(false); setTimeout(() => onPickDay(k), 260); }} />
                    <p className="mx-dy-hint">Tap a day to read it, or to write about it.</p>
                </div>
            </Sheet>
        </section>
    );
}

/* ---------- The entry list ---------- */

export function DiaryListBody({ d, activeId, onOpenEntry, actions, search, setSearch, moodFilter, setMoodFilter, protect }) {
    const { choose } = useActionSheet();

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return d.entries.filter(e => {
            if (moodFilter && e.mood_score !== moodFilter) return false;
            if (!q) return true;
            return (e.title || '').toLowerCase().includes(q) || htmlToText(e.content).toLowerCase().includes(q)
                || (e.emotions || []).some(x => x.includes(q)) || (e.tags || []).some(x => x.includes(q.replace('#', '')));
        });
    }, [d.entries, search, moodFilter]);

    const grouped = useMemo(() => {
        const map = new Map();
        filtered.forEach(e => {
            const k = (e.entry_date || '').slice(0, 7);
            if (!map.has(k)) map.set(k, []);
            map.get(k).push(e);
        });
        return [...map.entries()];
    }, [filtered]);

    const rowMenu = async (e) => {
        const picked = await choose({
            title: format(parseISO(e.entry_date), 'EEEE, MMM d'),
            actions: [
                { id: 'open', label: 'Open' },
                { id: 'del', label: 'Delete entry', icon: <Trash2 size={18} />, danger: true },
            ],
        });
        if (picked?.id === 'open') onOpenEntry(e.id);
        else if (picked?.id === 'del') d.removeEntry(e);
    };

    const selectedDay = activeId ? d.entries.find(e => e.id === activeId)?.entry_date : undefined;

    return (
        <>
            {protect}
            <div className="mx-dy-search">
                <Search size={17} aria-hidden="true" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search words, feelings, #tags" aria-label="Search diary" enterKeyHint="search" />
                {search && <button type="button" onClick={() => setSearch('')} aria-label="Clear search"><X size={16} /></button>}
            </div>
            <div className="mx-dy-moodf" role="radiogroup" aria-label="Filter by mood">
                {MOODS.map(m => (
                    <button key={m.score} type="button" role="radio" aria-checked={moodFilter === m.score} className={moodFilter === m.score ? 'is-on' : ''}
                        style={{ '--dy-m': m.color }} onClick={() => setMoodFilter(moodFilter === m.score ? 0 : m.score)} aria-label={`Only ${m.label} days`}>
                        <span aria-hidden="true"><Emoji e={m.emoji} /></span>
                    </button>
                ))}
            </div>
            <MonthStrip d={d} onPickDay={(k) => actions.openDay(k)} selected={selectedDay} />

            {grouped.length === 0 && (
                d.entries.length ? (
                    <p className="mx-dy-none">No entries match.</p>
                ) : (
                    <EmptyHero art={<span className="mx-dy-art" aria-hidden="true"><Emoji e="📔" /></span>} title="How was today?" body="Pick a way in. Even one line is worth it."
                        action={{ label: 'Free write', onClick: () => actions.newEntry('free') }} />
                )
            )}
            {d.entries.length === 0 && (
                <ListSection title="Ways to begin">
                    {FORMATS.map(f => (
                        <ListRow key={f.id} leading={<span className="mx-dy-fmt" aria-hidden="true"><Emoji e={f.emoji} /></span>} title={f.label}
                            subtitle={f.id === 'prompt' ? `“${promptFor(dayKey())}”` : f.hint} chevron onClick={() => actions.newEntry(f.id)} />
                    ))}
                </ListSection>
            )}
            {grouped.map(([ym, list]) => (
                <ListSection key={ym} title={format(parseISO(`${ym}-01`), 'MMMM yyyy')} className="mx-dy-section">
                    {list.map(e => {
                        const m = moodOf(e.mood_score);
                        const f = FORMATS.find(x => x.id === e.entry_type);
                        const isLocked = e.locked || e.broken;
                        const title = isLocked ? 'Locked entry' : e.title || (e.entry_type === 'prompt' && e.prompt) || userText(e).slice(0, 80) || f?.label;
                        const meta = [...(e.emotions || []).slice(0, 2), ...(e.tags || []).slice(0, 2).map(t => `#${t}`)].join(' · ') || `${e.word_count || 0} words`;
                        return (
                            <SwipeRow key={e.id} fullSwipeCommits="none" onTap={() => onOpenEntry(e.id)} onLongPress={() => rowMenu(e)}
                                trailing={[{ id: 'delete', label: 'Delete', icon: <Trash2 size={20} />, color: 'var(--danger)', onCommit: () => d.removeEntry(e) }]}>
                                <div className={`mx-dy-row${activeId === e.id ? ' is-on' : ''}`} style={m ? { '--dy-m': m.color } : undefined}>
                                    <span className="mx-dy-date"><strong>{format(parseISO(e.entry_date), 'd')}</strong><em>{format(parseISO(e.entry_date), 'EEE')}</em></span>
                                    <span className="mx-dy-body">
                                        <span className="mx-dy-title">{title}</span>
                                        <span className="mx-dy-meta">{isLocked ? <><Lock size={11} aria-hidden="true" /> {e.broken ? 'Locked with another PIN' : 'Locked on another device'}</> : <><Emoji e={f?.emoji} /> {meta}{(e.stickers || []).length ? ` · ${(e.stickers || []).length} sticker${(e.stickers || []).length === 1 ? '' : 's'}` : ''}</>}</span>
                                    </span>
                                    <span className="mx-dy-mood" aria-label={m ? `Mood: ${m.label}` : undefined}>{m?.emoji || ''}</span>
                                </div>
                            </SwipeRow>
                        );
                    })}
                </ListSection>
            ))}
        </>
    );
}

/** Banner offering the PIN lock (same wording and the same `diary_protect_hidden` flag as desktop). */
export function ProtectBanner({ d, onProtect }) {
    if (d.vault || d.protectHidden || d.orphanLocked) return null;
    return (
        <div className="mx-dy-protect">
            <div className="mx-dy-protect-top">
                <ShieldCheck size={20} aria-hidden="true" />
                <span>Make it truly private: lock your diary with a PIN and encrypt your entries.</span>
                <button type="button" className="mx-dy-icon" onClick={d.hideProtect} aria-label="Hide this"><X size={16} /></button>
            </div>
            <button type="button" className="mx-btn mx-btn-primary mx-dy-protect-btn" onClick={onProtect}>Protect with a PIN</button>
        </div>
    );
}

/** DIARY-8/9: encrypted rows without their vault, and "another device uses a different PIN". Shown above the list or the entry. */
export function SyncBanners({ d }) {
    return (
        <>
            {d.orphanLocked && (
                <div className="mx-dy-notice" role="status" data-testid="diary-orphan-banner">
                    <Lock size={18} aria-hidden="true" />
                    <span>Some entries were locked on another device. Their key hasn't arrived yet.</span>
                    <button type="button" className="mx-btn mx-btn-ghost" onClick={d.syncNowAndReload} disabled={d.syncing}>
                        <RefreshCw size={14} /> {d.syncing ? 'Syncing…' : 'Sync now'}
                    </button>
                </div>
            )}
            {d.syncedVault && d.unlocked && (
                <div className="mx-dy-notice is-col" role="status" data-testid="diary-synced-banner">
                    <strong>{d.syncedOffer ? 'Your other device uses a different diary PIN' : 'Some entries use another diary PIN'}</strong>
                    {d.syncedOffer && <span>Enter it to open its entries here. Your entries on this device are re-locked with it.</span>}
                    <SyncedPinForm onAdopt={d.adoptSynced} />
                </div>
            )}
        </>
    );
}

/** Read-only panel for an entry this device cannot open (locked elsewhere, or with another PIN). */
export function CantOpen({ d }) {
    const { draft } = d;
    return (
        <div className="mx-dy-cant" data-testid="diary-cant-open">
            <span className="mx-dy-cant-icon"><Lock size={24} aria-hidden="true" /></span>
            <h2>Can't open this entry on this device</h2>
            <p>
                {draft.entry_date ? `Your entry from ${format(parseISO(draft.entry_date), 'EEEE, MMM d')} ` : 'This entry '}
                {draft.broken ? 'was locked with a different diary PIN.' : 'was locked on another device, and its key is not here yet.'}
                {' '}It is kept safe and untouched.
            </p>
            {d.syncedVault ? (
                <SyncedPinForm onAdopt={d.adoptSynced} hint={d.syncedOffer ? 'Your other device uses a different diary PIN. Enter it to open this entry. Your entries on this device are re-locked with it.' : ''} />
            ) : (
                <>
                    <button type="button" className="mx-btn mx-btn-ghost" onClick={d.syncNowAndReload} disabled={d.syncing}>
                        <RefreshCw size={14} /> {d.syncing ? 'Syncing…' : 'Sync now'}
                    </button>
                    <p className="mx-dy-hint">Open Shuuchuu once on the device where you wrote this. After it syncs, you can enter that device's PIN here.</p>
                </>
            )}
        </div>
    );
}

/** WELL-5: the way back to the evening routine when the entry was opened from it. */
export function BackToRoutine({ onClick }) {
    return (
        <button type="button" className="mx-dy-back-routine" data-testid="diary-back-routine" onClick={onClick}>
            <ChevronLeft size={14} aria-hidden="true" /> <Moon size={13} aria-hidden="true" /> Back to evening routine
        </button>
    );
}

/* ---------- The entry ---------- */

export function EntryEditor({ d, openTray }) {
    const { draft } = d;
    const spell = useSpellcheck(); // NOTE-13
    const [moodOpen, setMoodOpen] = useState(() => !draft?.mood_score);
    if (!draft) return null;
    if (draft.locked || draft.broken) return <CantOpen d={d} />;
    const fmtInfo = FORMATS.find(f => f.id === draft.entry_type);
    const m = moodOf(draft.mood_score);
    const summary = [m ? m.label : 'Tap to set your mood', ...(draft.emotions || []).slice(0, 3)].join(' · ');
    return (
        <div className="mx-dy-entry">
            <div className="mx-dy-entry-head">
                <input type="date" className="mx-dy-date-input" value={draft.entry_date} max={dayKey()}
                    onChange={(e) => e.target.value && d.update({ entry_date: e.target.value })} aria-label="Entry date" />
                <span className="mx-dy-format"><Emoji e={fmtInfo?.emoji} /> {fmtInfo?.label}</span>
                <span className={`mx-dy-saved ${d.saveState}`} role="status">{d.saveState === 'saving' ? 'Saving…' : <><Check size={13} /> {d.vault ? 'Saved, encrypted' : 'Saved'}</>}</span>
            </div>
            <input className="mx-dy-title-input" spellCheck={spell} value={draft.title} onChange={(e) => d.update({ title: e.target.value })} maxLength={120} aria-label="Title"
                placeholder={draft.entry_type === 'checkin' ? 'Quick check-in' : `${format(parseISO(draft.entry_date), 'EEEE')}${isToday(parseISO(draft.entry_date)) ? '' : `, ${format(parseISO(draft.entry_date), 'MMM d')}`} · give it a title (optional)`} />

            <div className="mx-dy-moodwrap">
                <button type="button" className="mx-dy-moodtoggle" aria-expanded={moodOpen} onClick={() => setMoodOpen(o => !o)}>
                    <span className="mx-dy-moodface" aria-hidden="true"><Emoji e={m?.emoji || '🙂'} /></span>
                    <span className="mx-dy-moodsum"><strong>How was it?</strong><em>{summary}</em></span>
                    <ChevronDown size={18} className={moodOpen ? 'is-open' : ''} aria-hidden="true" />
                </button>
                {moodOpen && <MoodBar mood={draft.mood_score} emotions={draft.emotions || []} tags={draft.tags || []} customTags={d.customTags} onChange={(patch) => d.update(patch)} />}
            </div>

            {d.showSupport && <SupportCard onDismiss={() => d.setSupportHidden(h => ({ ...h, [draft.id]: true }))} />}

            {draft.entry_type === 'checkin' ? (
                <div className="mx-dy-checkin">
                    <textarea className="gl-input" spellCheck={spell} rows={4} placeholder="A few words, if you want. That's it, you're done." aria-label="A few words"
                        value={htmlToText(draft.content)} onChange={(e) => d.update({ content: e.target.value ? `<p>${e.target.value.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>` : '' })} />
                </div>
            ) : (
                <div className="dy-editor mx-dy-editor">
                    <NoteEditor
                        key={`${draft.id}-${d.editorKey}`}
                        content={draft.content}
                        allowNoteLinks={false}
                        placeholder={PLACEHOLDERS[draft.entry_type] || PLACEHOLDERS.free}
                        onChange={(html) => d.update({ content: html })}
                        header={draft.entry_type === 'prompt' && draft.prompt ? (
                            <div className="dy-prompt">
                                <span><Emoji e="💭" /></span>
                                <p>{draft.prompt}</p>
                                <button type="button" className="tk-icon-btn" aria-label="Another question" onClick={() => {
                                    const n = (draft._shuffle || 0) + 1;
                                    d.update({ prompt: promptFor(draft.entry_date, n), _shuffle: n });
                                }}><Shuffle size={16} /></button>
                            </div>
                        ) : null}
                        overlay={(draft.stickers || []).length ? (
                            <StickerLayer placements={draft.stickers} photos={d.photos} onChange={(list, opt) => d.update({ stickers: list }, { save: !opt?.transient })} />
                        ) : null}
                    />
                </div>
            )}

            <TodayCard day={draft.entry_date} load={d.loadDayContext}
                onInsert={(summaryText) => {
                    d.update({ content: `${draft.content || ''}<p><em>That day: ${summaryText.replace(/</g, '&lt;')}</em></p>` });
                    d.setEditorKey(k => k + 1);
                }} />
            <button type="button" className="mx-dy-stickerbtn" onClick={openTray}>Add a sticker</button>
        </div>
    );
}

/** Sticker tray as a sheet (uses the existing tray, restyled for touch by diary.css). */
export function StickerSheet({ d, open, onClose, onMake }) {
    return (
        <Sheet open={open} onClose={onClose} title="Stickers" detents={['auto', 'full']}>
            <div className="mx-dy-tray">
                <StickerTray photos={d.photos} onClose={onClose}
                    onPick={(kind, value) => { d.update(cur => ({ stickers: [...(cur.stickers || []), makePlacement(kind, value)] })); onClose(); }}
                    onMake={() => { onClose(); setTimeout(onMake, 260); }}
                    onDeletePhoto={d.removeSticker} />
            </div>
        </Sheet>
    );
}

export { makePlacement };
