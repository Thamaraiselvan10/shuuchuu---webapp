// WEB-ONLY. The notes list content (search, capture, chips, banners, rows or board). Used by the phone list screen and the tablet left pane.
import React, { useRef, useState } from 'react';
import { formatDistanceToNowStrict, parseISO } from 'date-fns';
import {
    Archive, ArrowDownUp, FileText, Inbox, Mic, PenTool, Pin, PinOff, Plus, Search, Send, Sparkles, Tag, Trash2, X, RotateCcw, ArchiveRestore, Check,
} from '../../../../components/icons';
import ChipRow, { Chip } from '../../components/ChipRow';
import EmptyHero from '../../components/EmptyHero';
import SwipeRow from '../../components/SwipeRow';
import { useActionSheet } from '../../components/ActionSheet';
import { useLongPress } from '../../hooks/useLongPress';
import { SORTS, INBOX_NUDGE, ago, firstImage, snippet } from './useNotesData';
import { noteActions, later } from './NotesSheets';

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

function LabelChip({ label, count, active, onClick, onMenu }) {
    const lp = useLongPress(onMenu);
    return <Chip active={active} icon={<Tag size={14} />} count={count || undefined} onClick={onClick} {...lp}>{label.name}</Chip>;
}

function NoteBody({ n, labels, q }) {
    const img = firstImage(n.content);
    const chips = n.labelIds.map((id) => labels.find((l) => l.id === id)).filter(Boolean);
    return (
        <>
            <span className="mx-nt-top">
                {n.pinned ? <Pin size={13} className="mx-nt-pin" aria-label="Pinned" /> : null}
                {n.kind === 'sketch' && <PenTool size={13} className="mx-nt-kind" aria-label="Sketch" />}
                <span className="mx-nt-title-line"><Highlight text={n.title || 'Untitled'} q={q} /></span>
                <span className="mx-nt-date">{ago(n.updated_at)}</span>
            </span>
            {n.plain_text ? <span className="mx-nt-snip"><Preview text={snippet(n.plain_text, q)} q={q} /></span>
                : img ? <img className="mx-nt-img" src={img} alt="" loading="lazy" /> : <span className="mx-nt-snip is-empty">No text</span>}
            {chips.length > 0 && <span className="mx-nt-labels">{chips.map((l) => <span key={l.id}>{l.name}</span>)}</span>}
        </>
    );
}

function NoteRow({ n, data, ui, onOpen, selected }) {
    const { choose } = useActionSheet();
    const q = data.search.trim();
    const menu = () => choose({ title: n.title || 'Untitled', actions: noteActions({ note: n, data, ui }) });
    const view = data.view;
    const leading = n.trashed_at
        ? [{ id: 'restore', label: 'Restore', icon: <RotateCcw size={20} />, color: 'var(--mx-success)', onCommit: () => data.restoreNote(n) }]
        : n.archived
            ? [{ id: 'unarchive', label: 'Unarchive', icon: <ArchiveRestore size={20} />, color: 'var(--mx-success)', onCommit: () => data.archiveNote(n), remove: view === 'archive' }]
            : [{ id: 'pin', label: n.pinned ? 'Unpin' : 'Pin', icon: n.pinned ? <PinOff size={20} /> : <Pin size={20} />, color: 'var(--primary-color)', onCommit: () => data.patchNote(n, { pinned: n.pinned ? 0 : 1 }) }];
    const trailing = n.trashed_at
        ? [{ id: 'forever', label: 'Delete', icon: <Trash2 size={20} />, color: 'var(--danger)', onCommit: () => data.deleteNoteForever(n) }]
        : [
            { id: 'trash', label: 'Trash', icon: <Trash2 size={20} />, color: 'var(--danger)', remove: true, onCommit: () => data.trashNote(n) },
            ...(n.archived ? [] : [{ id: 'archive', label: 'Archive', icon: <Archive size={20} />, color: '#7d8a9c', remove: true, onCommit: () => data.archiveNote(n) }]),
        ];
    return (
        <SwipeRow leading={leading} trailing={trailing} fullSwipeCommits="none" onTap={() => onOpen(n.id)} onLongPress={menu}>
            <div className={`mx-row mx-nt-row${n.color ? ` nt-c gl-c-${n.color}` : ''}${selected ? ' is-selected' : ''}`} role="button" tabIndex={0} data-note={n.id}
                onKeyDown={(e) => { if (e.key === 'Enter') onOpen(n.id); }}>
                <span className="mx-row-main"><NoteBody n={n} labels={data.labels} q={q} /></span>
            </div>
        </SwipeRow>
    );
}

function NoteCard({ n, data, ui, onOpen, selected }) {
    const { choose } = useActionSheet();
    const q = data.search.trim();
    const lp = useLongPress(() => choose({ title: n.title || 'Untitled', actions: noteActions({ note: n, data, ui }) }));
    const img = firstImage(n.content);
    return (
        <button type="button" className={`mx-nt-card${n.color ? ` nt-c gl-c-${n.color}` : ''}${selected ? ' is-selected' : ''}`} data-note={n.id} onClick={() => onOpen(n.id)} {...lp}>
            {n.pinned ? <Pin size={14} className="mx-nt-card-pin" aria-label="Pinned" /> : null}
            {img && <img src={img} alt="" className="mx-nt-card-img" loading="lazy" />}
            <strong className="mx-nt-card-title"><Highlight text={n.title || 'Untitled'} q={q} /></strong>
            {n.plain_text && <span className="mx-nt-card-text"><Preview text={snippet(n.plain_text, q, 200)} q={q} /></span>}
            <span className="mx-nt-card-foot">
                {n.labelIds.map((id) => data.labels.find((l) => l.id === id)).filter(Boolean).slice(0, 2).map((l) => <span key={l.id} className="mx-nt-card-label">{l.name}</span>)}
                <span className="mx-nt-card-date">{ago(n.updated_at)}</span>
            </span>
        </button>
    );
}

export function SortButton({ data }) {
    const { choose } = useActionSheet();
    const cur = SORTS.find((s) => s.id === data.sort);
    return (
        <button type="button" className="mx-nt-sortbtn" aria-label={`Sort: ${cur?.label}`} onClick={() => choose({
            title: 'Sort notes by',
            actions: SORTS.map((s) => ({ id: s.id, label: s.label, icon: data.sort === s.id ? <Check size={20} /> : <span style={{ width: 20 }} />, onSelect: () => data.setSort(s.id) })),
        })}>
            <ArrowDownUp size={18} />
        </button>
    );
}

/** capture: ref the screen can focus (?capture=1). */
export default function NotesListView({ data, ui, onOpen, selectedId, captureRef, onSortInbox }) {
    const { choose } = useActionSheet();
    const [capture, setCapture] = useState('');
    const [busy, setBusy] = useState(false);
    const own = useRef(null);
    const ref = captureRef || own;
    const { view, search, counts, shown, labels, loaded, layout } = data;
    const sorting = (limit) => (onSortInbox ? onSortInbox(limit) : ui.setSortOpen({ limit }));

    const submit = async (e) => {
        e.preventDefault();
        if (busy || !capture.trim()) return;
        setBusy(true);
        try { if (await data.submitCapture(capture)) setCapture(''); } finally { setBusy(false); }
    };
    const labelMenu = (l) => choose({
        title: l.name,
        actions: [
            { id: 'open', label: 'Show notes', icon: <FileText size={20} />, onSelect: () => { data.setSearch(''); data.setView(`label:${l.id}`); } },
            { id: 'rename', label: 'Rename', icon: <Tag size={20} />, onSelect: () => later(() => ui.setLabelEdit({ id: l.id, name: l.name })) },
            { id: 'delete', label: 'Delete label', icon: <Trash2 size={20} />, danger: true, onSelect: () => data.deleteLabel(l) },
        ],
    });
    const pick = (id) => { data.setSearch(''); data.setView(id); };
    const chips = [
        { id: 'inbox', label: 'Inbox', count: counts.inbox || undefined, icon: <Inbox size={14} /> },
        { id: 'all', label: 'All notes', count: counts.all || undefined },
        { id: 'sketches', label: 'Sketches', count: counts.sketches || undefined, icon: <PenTool size={14} /> },
        { id: 'archive', label: 'Archive', count: counts.archive || undefined, icon: <Archive size={14} /> },
        { id: 'trash', label: 'Trash', count: counts.trash || undefined, icon: <Trash2 size={14} /> },
    ];
    const showBoard = layout === 'board';

    return (
        <div className="mx-nt-list" data-view={view}>
            <div className="mx-nt-search">
                <Search size={18} aria-hidden="true" />
                <input type="search" value={search} onChange={(e) => data.setSearch(e.target.value)} placeholder="Search notes and labels" aria-label="Search all notes and labels" enterKeyHint="search" />
                {search && <button type="button" className="mx-nt-clear" onClick={() => data.setSearch('')} aria-label="Clear search"><X size={16} /></button>}
                <SortButton data={data} />
            </div>

            {view !== 'trash' && view !== 'archive' && (
                <form className="mx-nt-capture" onSubmit={submit}>
                    <Inbox size={18} aria-hidden="true" />
                    <input ref={ref} value={capture} onChange={(e) => setCapture(e.target.value)} placeholder="Capture to Inbox" aria-label="Quick capture" enterKeyHint="send" />
                    {capture.trim()
                        ? <button type="submit" className="mx-nt-send" aria-label="Save to Inbox" disabled={busy}><Send size={18} /></button>
                        : <button type="button" className="mx-nt-mic" disabled aria-label="Voice capture, coming soon" title="Voice capture arrives with the speech engine"><Mic size={18} /><span>Soon</span></button>}
                </form>
            )}

            <ChipRow className="mx-nt-chips" aria-label="Notes views">
                {chips.map((c) => <Chip key={c.id} active={view === c.id && !search} icon={c.icon} count={c.count} onClick={() => pick(c.id)}>{c.label}</Chip>)}
                {labels.map((l) => <LabelChip key={l.id} label={l} count={data.labelCount(l.id)} active={view === `label:${l.id}` && !search} onClick={() => pick(`label:${l.id}`)} onMenu={() => labelMenu(l)} />)}
                <Chip onClick={() => ui.setLabelEdit({ id: null, name: '', thenView: true })} icon={<Plus size={14} />} aria-label="New label">Label</Chip>
            </ChipRow>

            {view === 'inbox' && !search && counts.inbox > INBOX_NUDGE && (
                <div className="mx-nt-banner"><span>Your Inbox has {counts.inbox} notes. Sort 5 in about 2 minutes?</span><button type="button" className="mx-btn mx-btn-ghost" onClick={() => sorting(5)}>Sort 5</button></div>
            )}
            {view === 'inbox' && !search && counts.inbox > 0 && counts.inbox <= INBOX_NUDGE && (
                <div className="mx-nt-banner"><span>Captures wait here until you decide where they go.</span><button type="button" className="mx-btn mx-btn-primary" onClick={() => sorting(null)}>Sort inbox</button></div>
            )}
            {view !== 'inbox' && !search && counts.inbox > 0 && (
                <button type="button" className="mx-nt-inboxbar" onClick={() => sorting(null)}><Inbox size={18} /><span>{counts.inbox} in your Inbox</span><b>Sort</b></button>
            )}
            {view === 'trash' && counts.trash > 0 && (
                <div className="mx-nt-banner"><span>Notes stay here for 30 days, then they&apos;re deleted.</span><button type="button" className="mx-btn mx-btn-danger" onClick={() => data.emptyTrash()}>Empty trash</button></div>
            )}
            {data.resurface && (view === 'all' || view === 'inbox') && (
                <div className="mx-nt-resurface">
                    <button type="button" onClick={() => onOpen(data.resurface.id)}>
                        <span className="mx-nt-eyebrow"><Sparkles size={13} /> From your notes · {formatDistanceToNowStrict(parseISO(data.resurface.updated_at))} ago</span>
                        <strong>{data.resurface.title || 'Untitled'}</strong>
                        <span className="mx-nt-resnip">{snippet(data.resurface.plain_text, '', 110)}</span>
                    </button>
                    <button type="button" className="mx-nt-resx" onClick={data.hideResurface} aria-label="Hide for today"><X size={16} /></button>
                </div>
            )}

            {loaded && shown.length === 0 ? (
                search ? <EmptyHero icon={<Search size={28} />} title="No matches" body={`No notes match "${search}".`} />
                    : view === 'inbox' ? <EmptyHero icon={<Inbox size={28} />} title="Inbox zero" body="Capture anything with the box above. Sort it when you are ready." />
                        : view === 'trash' ? <EmptyHero icon={<Trash2 size={28} />} title="Trash is empty" body="Deleted notes wait here for 30 days." />
                            : view === 'archive' ? <EmptyHero icon={<Archive size={28} />} title="Nothing archived" body="Archive notes you are done with but want to keep." />
                                : <EmptyHero icon={<FileText size={28} />} title="No notes here yet" body="Write something down, or sketch an idea." />
            ) : showBoard ? (
                <div className="mx-nt-board">{shown.map((n) => <NoteCard key={n.id} n={n} data={data} ui={ui} onOpen={onOpen} selected={selectedId === n.id} />)}</div>
            ) : (
                <div className="mx-section-card mx-nt-rows">{shown.map((n) => <NoteRow key={n.id} n={n} data={data} ui={ui} onOpen={onOpen} selected={selectedId === n.id} />)}</div>
            )}
        </div>
    );
}
