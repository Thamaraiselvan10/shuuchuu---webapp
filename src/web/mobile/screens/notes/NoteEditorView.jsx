// WEB-ONLY. The note editor body: title, chips, TipTap editor (toolbar docked above the keyboard) or sketch pad, backlinks, trash banner.
// Used by the phone editor screen and the tablet right pane. The caller supplies the top bar (back button etc.) through `bar`.
import React, { useEffect, useRef, useState } from 'react';
import { CheckSquare, Check, Inbox, MoreHorizontal, Pin, PinOff, Tag, Target, CalendarDays, X, Minimize2, RotateCcw, Trash2, FileText } from '../../../../components/icons';
import NoteEditor from '../../../../components/notes/NoteEditor';
import SketchPad, { strokesToPng } from '../../../../components/notes/SketchPad';
import { useActionSheet } from '../../components/ActionSheet';
import { IconButton } from '../../components/AppBar';
import EmptyHero from '../../components/EmptyHero';
import { useToast } from '../../../../context/ToastContext';
import { noteActions } from './NotesSheets';
import { useSpellcheck } from '../../../../utils/spellcheck';

export function LinkChips({ note, data, nav }) {
    const labels = note.labelIds.map((id) => data.labels.find((l) => l.id === id)).filter(Boolean);
    const links = note.links.map((l) => {
        if (l.target_type === 'goal') {
            const g = data.goals.find((x) => x.id === l.target_id);
            return { id: l.id, icon: <Target size={14} />, label: g ? `${g.emoji || '🎯'} ${g.title}` : 'Goal (deleted)', go: g ? () => nav.push(`/goals/${g.id}`) : null };
        }
        if (l.target_type === 'task') {
            const t = data.tasks.find((x) => x.id === l.target_id);
            return { id: l.id, icon: <CheckSquare size={14} />, label: t ? t.title : 'Task (done or removed)', go: () => nav.push('/tasks'), done: t?.status === 'completed' };
        }
        if (l.target_type === 'event') {
            const ev = data.events.find((x) => x.id === l.target_id);
            return { id: l.id, icon: <CalendarDays size={14} />, label: ev ? ev.title : 'Event', go: () => nav.push('/calendar') };
        }
        return null;
    }).filter(Boolean);
    if (!note.inbox && !labels.length && !links.length) return null;
    return (
        <div className="mx-nt-chips-row">
            {note.inbox ? (
                <button type="button" className="mx-nt-pill is-inbox" onClick={() => data.patchNote(note, { inbox: 0 })}>
                    <Inbox size={14} /> In Inbox · Mark sorted
                </button>
            ) : null}
            {labels.map((l) => (
                <span key={l.id} className="mx-nt-pill"><Tag size={13} /> {l.name}
                    <button type="button" className="mx-nt-pill-x" onClick={() => data.toggleLabel(note, l.id)} aria-label={`Remove ${l.name}`}><X size={13} /></button>
                </span>
            ))}
            {links.map((ch) => (
                <span key={ch.id} className={`mx-nt-pill is-link${ch.done ? ' is-done' : ''}`}>
                    <button type="button" className="mx-nt-pill-go" onClick={ch.go || undefined}>{ch.icon} <span>{ch.label}</span></button>
                    <button type="button" className="mx-nt-pill-x" onClick={() => data.removeLink(ch)} aria-label="Remove link"><X size={13} /></button>
                </span>
            ))}
        </div>
    );
}

/** Shared top-right controls: save state, pin and the "..." menu. */
export function EditorBarTools({ note, data, ui, onGone, onFocus }) {
    const { choose } = useActionSheet();
    if (!note) return null;
    const trashed = Boolean(note.trashed_at);
    return (
        <>
            <span className={`mx-nt-saved ${data.saveState}`} role="status" aria-live="polite">
                {data.saveState === 'saving' ? 'Saving…' : <><Check size={13} strokeWidth={3} /> Saved</>}
            </span>
            {!trashed && (
                <IconButton icon={note.pinned ? <PinOff size={21} /> : <Pin size={21} />} label={note.pinned ? 'Unpin' : 'Pin to top'} active={Boolean(note.pinned)} aria-pressed={Boolean(note.pinned)}
                    onClick={() => data.patchNote(note, { pinned: note.pinned ? 0 : 1 })} />
            )}
            <IconButton icon={<MoreHorizontal size={22} />} label="More actions" onClick={() => choose({ title: note.title || 'Untitled', actions: noteActions({ note, data, ui, onGone, onOpenFocus: onFocus }) })} />
        </>
    );
}

export default function NoteEditorView({ data, id, nav, ui, focusMode, onExitFocus, onGone, missing }) {
    const { showToast } = useToast();
    const spell = useSpellcheck(); // NOTE-13
    const note = data.notes.find((n) => n.id === id) || null;
    const [titleKey] = useState(0);
    const mounted = useRef(true);

    // An empty note left behind is removed (desktop does the same when you switch away from it). Debounced so StrictMode remounts don't trigger it.
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
            setTimeout(() => { if (!mounted.current) data.dropIfEmpty(id); }, 60);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]);

    if (!data.loaded) return <div className="mx-nt-loading" aria-busy="true" />;
    if (!note) {
        return missing || (
            <EmptyHero icon={<FileText size={28} />} title="That note was deleted" body="It may have been removed on another device." action={{ label: 'Back to notes', onClick: () => nav.pop('/notes') }} />
        );
    }

    const trashed = Boolean(note.trashed_at);
    const backlinks = data.live.filter((n) => n.id !== note.id && (n.content || '').includes(`note://${note.id}`));

    const header = (
        <div className="mx-nt-head">
            <input
                key={`${note.id}${titleKey}`}
                className="mx-nt-title"
                defaultValue={note.title}
                placeholder="Untitled"
                enterKeyHint="next"
                spellCheck={spell}
                onChange={(e) => data.queueSave(note.id, { title: e.target.value })}
                disabled={trashed}
                aria-label="Title"
            />
            <LinkChips note={note} data={data} nav={nav} />
        </div>
    );

    return (
        <div className={`mx-nt-editor${focusMode ? ' is-focus' : ''}${note.kind === 'sketch' ? ' is-sketch' : ''}`}>
            {trashed && (
                <div className="mx-nt-trashbar">
                    <span>This note is in the Trash.</span>
                    <button type="button" className="mx-btn mx-btn-ghost" onClick={() => data.restoreNote(note)}><RotateCcw size={16} /> Restore</button>
                    <button type="button" className="mx-btn mx-btn-danger" onClick={async () => { if (await data.deleteNoteForever(note)) onGone?.(); }}><Trash2 size={16} /> Delete forever</button>
                </div>
            )}
            {note.kind === 'sketch' ? (
                <div className="mx-nt-sketch">
                    {header}
                    <SketchPad
                        key={note.id}
                        initialStrokes={note.sketch || '[]'}
                        onChange={(strokes) => {
                            const png = strokesToPng(strokes);
                            data.queueSave(note.id, { sketch: JSON.stringify(strokes), content: `<p><img src="${png}" alt="Sketch"></p>` });
                        }}
                    />
                </div>
            ) : (
                <NoteEditor
                    key={note.id}
                    content={note.content}
                    currentId={note.id}
                    notes={data.live}
                    header={header}
                    overlay={backlinks.length > 0 ? (
                        <div className="mx-nt-backlinks">
                            <span className="mx-nt-eyebrow">Mentioned in</span>
                            <div>{backlinks.map((b) => <button key={b.id} type="button" onClick={() => nav.push(`/notes?note=${b.id}`)}><FileText size={14} /> {b.title || 'Untitled'}</button>)}</div>
                        </div>
                    ) : null}
                    onChange={(html) => data.queueSave(note.id, { content: html })}
                    onOpenNote={(nid) => { const n = data.notes.find((x) => x.id === nid); if (n) nav.push(`/notes?note=${nid}`); else showToast('That note was deleted.', 'info'); }}
                    onSendTaskItem={(text) => data.sendTaskItem(note, text)}
                />
            )}
            {focusMode && (
                <button type="button" className="mx-nt-exitfocus" onClick={onExitFocus} aria-label="Exit focus mode"><Minimize2 size={18} /></button>
            )}
        </div>
    );
}
