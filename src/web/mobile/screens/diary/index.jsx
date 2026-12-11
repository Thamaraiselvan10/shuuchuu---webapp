// WEB-ONLY. Diary on phones (list, entry, insights as pushed screens) and tablets (two panes).
// Logic: useDiaryData.js (mirrors src/pages/Diary.jsx). Leaf UI: components/diary/* (LockScreen, MoodBar, Stickers, VaultModal, DiaryPanels).
import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { BarChart3, FileDown, Lock, Settings2, ShieldCheck, Sticker, Trash2, Plus, BookOpen } from '../../../../components/icons';
import { format, parseISO } from 'date-fns';
import { Insights } from '../../../../components/diary/DiaryPanels';
import { FORMATS } from '../../../../data/diaryData';
import { dayKey } from '../../../../utils/diaryInsights';
import Screen from '../../components/Screen';
import EmptyHero from '../../components/EmptyHero';
import Segmented from '../../components/Segmented';
import { useMobileNav } from '../../hooks/useMobileNav';
import { useDiaryData } from './useDiaryData';
import {
    BackToRoutine, DiaryListBody, EntryEditor, LockPane, ProtectBanner, StickerSheet, SyncBanners, makePlacement, useDiaryActions, useDiaryDialogs,
} from './DiaryParts';
import '../../../../components/tasks/tasks.css';
import '../../../../components/goals/goals.css';
import '../../../../components/notes/notes.css';
import '../../../../components/diary/diary.css';
import './diary.css';
import { Emoji } from '../../../../components/icons/Emoji';

const ENTRY_URL = (id, from = '') => `/diary?entry=${encodeURIComponent(id)}${from ? `&from=${from}` : ''}`;

/** Menu shared by the list header (phone) and the tablet header. */
function useDiaryMenu(d, dlg, onInsights) {
    // Dialogs open once the action sheet's own history entry is gone (it pops right after closing and would close the dialog too).
    const later = (fn) => () => setTimeout(fn, 320);
    return [
        { id: 'insights', label: 'Insights', icon: <BarChart3 size={22} />, onClick: onInsights },
        { id: 'export', label: 'Export', icon: <FileDown size={22} />, onClick: later(dlg.openExport) },
        ...(d.vault
            ? [
                { id: 'lock', label: 'Lock now', icon: <Lock size={22} />, onClick: () => d.lockNow() },
                { id: 'privacy', label: 'Privacy settings', icon: <Settings2 size={22} />, onClick: later(dlg.openSettings) },
            ]
            : [{ id: 'protect', label: 'Protect with a PIN', icon: <ShieldCheck size={22} />, onClick: later(dlg.openSetup) }]),
        { id: 'maker', label: 'Make a sticker', icon: <Sticker size={22} />, onClick: later(dlg.openMaker) },
    ];
}

/* ---------- List ---------- */

function ListScreen() {
    const nav = useMobileNav();
    const { search: qs } = useLocation();
    const d = useDiaryData();
    const [search, setSearch] = useState('');
    const [moodFilter, setMoodFilter] = useState(0);
    const fromRoutine = useRef('');
    const open = (id) => nav.push(ENTRY_URL(id, fromRoutine.current));
    const actions = useDiaryActions(d, open);
    const dlg = useDiaryDialogs(d);

    // Deep link from Wellness' evening routine: /diary?new=evening&from=winddown (after unlocking, if protected, and once the list is in).
    // WELL-5: an evening entry for today that already exists is opened, never doubled.
    useEffect(() => {
        const p = new URLSearchParams(qs);
        const type = p.get('new');
        if (!type || !d.ready || d.locked || !d.entriesLoaded) return;
        fromRoutine.current = p.get('from') === 'winddown' ? 'winddown' : '';
        nav.replace('/diary');
        if (!FORMATS.some(f => f.id === type)) return;
        const today = d.entries.find(e => e.entry_type === type && e.entry_date === dayKey() && !e.locked && !e.broken);
        if (type === 'evening' && today) open(today.id);
        else actions.newEntry(type);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [qs, d.ready, d.locked, d.entriesLoaded]);

    const menu = useDiaryMenu(d, dlg, () => nav.push('/diary?view=insights'));
    const written = Object.keys(d.byDay).filter(k => k.startsWith(dayKey().slice(0, 7))).length;

    return (
        <Screen title="Diary" subtitle={d.ready && !d.locked ? `${written} day${written === 1 ? '' : 's'} written this month` : 'Private, just for you'}
            actions={d.locked || !d.ready ? [] : menu}
            fab={d.ready && !d.locked ? { label: 'New entry', icon: <Plus size={26} />, onClick: () => actions.chooseNew(), extended: d.entries.length === 0 } : undefined}>
            {!d.ready ? null : d.locked ? <LockPane d={d} /> : (
                <DiaryListBody d={d} onOpenEntry={open} actions={actions} search={search} setSearch={setSearch} moodFilter={moodFilter} setMoodFilter={setMoodFilter}
                    protect={<><SyncBanners d={d} /><ProtectBanner d={d} onProtect={dlg.openSetup} /></>} />
            )}
            {dlg.node}
        </Screen>
    );
}

/* ---------- Entry ---------- */

function EntryScreen({ id, from = '' }) {
    const nav = useMobileNav();
    const d = useDiaryData({ entryId: id });
    const [tray, setTray] = useState(false);
    const dlg = useDiaryDialogs(d, { onSticker: (sid) => sid && d.update(cur => ({ stickers: [...(cur.stickers || []), makePlacement('photo', sid)] })) });
    const missing = d.ready && !d.locked && !d.draft && d.entries.length >= 0 && !d.entries.some(e => e.id === id);
    const title = d.draft ? (d.draft.entry_date === dayKey() ? 'Today' : format(parseISO(d.draft.entry_date), 'EEE, MMM d')) : 'Entry';

    return (
        <Screen title={title} back tabBar={false} large={false} search={false}
            actions={d.draft ? [
                { id: 'stickers', icon: <Sticker size={22} />, label: 'Stickers', onClick: () => setTray(true) },
                { id: 'delete', icon: <Trash2 size={22} />, label: 'Delete entry', onClick: async () => { if (await d.removeEntry(d.draft)) nav.pop('/diary'); } },
            ] : []}>
            {!d.ready ? null : d.locked ? <LockPane d={d} /> : d.draft ? (
                <>
                    {from === 'winddown' && <BackToRoutine onClick={async () => { await d.flush(); nav.push('/wellness?winddown=1'); }} />}
                    <SyncBanners d={d} />
                    <EntryEditor key={d.draft.id} d={d} openTray={() => setTray(true)} />
                </>
            ) : missing ? (
                <EmptyHero art={<span className="mx-dy-art" aria-hidden="true"><Emoji e="📔" /></span>} title="That entry is gone" body="It may have been deleted on another device."
                    action={{ label: 'Back to the diary', onClick: () => nav.pop('/diary') }} />
            ) : null}
            <StickerSheet d={d} open={tray} onClose={() => setTray(false)} onMake={dlg.openMaker} />
            {dlg.node}
        </Screen>
    );
}

/* ---------- Insights ---------- */

function InsightsScreen() {
    const nav = useMobileNav();
    const d = useDiaryData();
    useEffect(() => { if (d.ready && !d.locked) d.loadSignals(); }, [d.ready, d.locked]); // eslint-disable-line react-hooks/exhaustive-deps
    const actions = useDiaryActions(d, (id) => nav.push(ENTRY_URL(id)));
    return (
        <Screen title="Insights" back large={false} search={false} tabBar={false}>
            {!d.ready ? null : d.locked ? <LockPane d={d} /> : (
                <div className="mx-dy-insights"><Insights entries={d.entries} signals={d.signals} onOpenDay={actions.openDay} /></div>
            )}
        </Screen>
    );
}

/* ---------- Screen (route /diary/*) ---------- */

export default function DiaryScreen() {
    const { search } = useLocation();
    const p = new URLSearchParams(search);
    if (p.get('entry')) return <EntryScreen id={p.get('entry')} from={p.get('from') || ''} />;
    if (p.get('view') === 'insights') return <InsightsScreen />;
    return <ListScreen />;
}

/* ---------- Tablet: list + entry ---------- */

export function Tablet() {
    const [sel, setSel] = useState(null);
    const [panel, setPanel] = useState('entry');
    const [search, setSearch] = useState('');
    const [moodFilter, setMoodFilter] = useState(0);
    const [tray, setTray] = useState(false);
    const d = useDiaryData({ entryId: sel });
    const open = (id) => { setSel(id); setPanel('entry'); };
    const actions = useDiaryActions(d, open);
    const dlg = useDiaryDialogs(d, { onSticker: (sid) => sid && d.update(cur => ({ stickers: [...(cur.stickers || []), makePlacement('photo', sid)] })) });
    const menu = useDiaryMenu(d, dlg, () => { d.flush(); d.loadSignals(); setPanel('insights'); });
    const { search: qs } = useLocation();
    const nav = useMobileNav();

    useEffect(() => {
        const type = new URLSearchParams(qs).get('new');
        if (!type || !d.ready || d.locked || !d.entriesLoaded) return;
        nav.replace('/diary');
        if (!FORMATS.some(f => f.id === type)) return;
        const today = d.entries.find(e => e.entry_type === type && e.entry_date === dayKey() && !e.locked && !e.broken);
        if (type === 'evening' && today) open(today.id);
        else actions.newEntry(type);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [qs, d.ready, d.locked, d.entriesLoaded]);

    if (!d.ready) return <div className="mx-dy-tablet" />;
    if (d.locked) return <div className="mx-dy-tablet is-locked"><LockPane d={d} />{dlg.node}</div>;

    return (
        <div className="mx-dy-tablet">
            <aside className="mx-dy-pane-list">
                <header className="mx-dy-pane-head">
                    <h1>Diary</h1>
                    <button type="button" className="mx-btn mx-btn-primary" onClick={() => actions.chooseNew()}><Plus size={18} /> New entry</button>
                </header>
                <div className="mx-dy-pane-scroll">
                    <DiaryListBody d={d} activeId={sel} onOpenEntry={open} actions={actions} search={search} setSearch={setSearch} moodFilter={moodFilter} setMoodFilter={setMoodFilter}
                        protect={<><SyncBanners d={d} /><ProtectBanner d={d} onProtect={dlg.openSetup} /></>} />
                </div>
            </aside>
            <main className="mx-dy-pane-main">
                <header className="mx-dy-pane-bar">
                    <Segmented value={panel} onChange={async (v) => { if (v === 'insights') { await d.flush(); d.loadSignals(); } setPanel(v); }} aria-label="View"
                        options={[{ value: 'entry', label: 'Entry' }, { value: 'insights', label: 'Insights' }]} />
                    <span className="mx-dy-pane-actions">
                        {menu.filter(m => m.id !== 'insights').map(m => (
                            <button key={m.id} type="button" className="mx-dy-icon" onClick={m.onClick} aria-label={m.label} title={m.label}>{m.icon}</button>
                        ))}
                        {d.draft && panel === 'entry' && (
                            <>
                                <button type="button" className="mx-dy-icon" onClick={() => setTray(true)} aria-label="Stickers" title="Stickers"><Sticker size={22} /></button>
                                <button type="button" className="mx-dy-icon" aria-label="Delete entry" title="Delete entry"
                                    onClick={async () => { if (await d.removeEntry(d.draft)) setSel(null); }}><Trash2 size={22} /></button>
                            </>
                        )}
                    </span>
                </header>
                <div className="mx-dy-pane-scroll is-entry">
                    {panel === 'insights' ? (
                        <Insights entries={d.entries} signals={d.signals} onOpenDay={actions.openDay} />
                    ) : d.draft ? (
                        <EntryEditor key={d.draft.id} d={d} openTray={() => setTray(true)} />
                    ) : (
                        <EmptyHero icon={<BookOpen size={30} />} title="Pick an entry or begin a new one" body="Even one line is worth it."
                            action={{ label: 'Free write', onClick: () => actions.newEntry('free') }} />
                    )}
                </div>
            </main>
            <StickerSheet d={d} open={tray} onClose={() => setTray(false)} onMake={dlg.openMaker} />
            {dlg.node}
        </div>
    );
}
