// WEB-ONLY. Sheets and menus shared by the notes list, the editor and the tablet pane:
// labels (pick / create / rename / delete), colour, link to goal or task, templates, inbox sorting, and the per-note action list.
import React, { useEffect, useState } from 'react';
import {
    Archive, ArchiveRestore, Check, CheckSquare, ChevronRight, FileDown, FileText, Inbox, Link2, Palette, Pin, PinOff, PenTool, Plus, RotateCcw,
    Tag, Target, Trash2,
} from '../../../../components/icons';
import { Sheet } from '../../components/Sheet';
import { ListRow, ListSection } from '../../components/ListRow';
import Field from '../../components/Field';
import Segmented from '../../components/Segmented';
import EmptyHero from '../../components/EmptyHero';
import SortInbox from '../../../../components/notes/SortInbox';
import NoteColorPicker from '../../../../components/notes/NoteColorPicker';
import NoteTasksPanel from '../../../../components/notes/NoteTasksPanel';
import { useMobileNav } from '../../hooks/useMobileNav';
import { NOTE_TEMPLATES, fillTemplate } from '../../../../data/noteTemplates';
import { Emoji } from '../../../../components/icons/Emoji';

/** The open/close state of every sheet the notes screens can show. One per screen instance. */
export function useNotesUi() {
    const [noteSheet, setNoteSheet] = useState(null);   // { type: 'labels' | 'color' | 'tasks' | 'link', id }
    const [labelEdit, setLabelEdit] = useState(null);   // { id | null, name, attachTo? }
    const [manage, setManage] = useState(false);
    const [templates, setTemplates] = useState(false);
    const [sortOpen, setSortOpen] = useState(null);     // { limit }
    return { noteSheet, setNoteSheet, labelEdit, setLabelEdit, manage, setManage, templates, setTemplates, sortOpen, setSortOpen, later };
}

/**
 * Opening a layer (sheet, dialog) from an action sheet's onSelect races the history pop of the action sheet itself
 * (its popstate would close the new layer). Waiting out the action sheet's exit (230 ms) avoids it.
 */
export const later = (fn) => setTimeout(fn, 320);

/** Long-press / "..." menu of one note. `onGone` runs after the note leaves the current screen (trash). */
export function noteActions({ note, data, ui, onGone, onOpenFocus }) {
    const trashed = Boolean(note.trashed_at);
    if (trashed) {
        return [
            { id: 'restore', label: 'Restore', icon: <RotateCcw size={20} />, onSelect: () => data.restoreNote(note) },
            { id: 'forever', label: 'Delete forever', icon: <Trash2 size={20} />, danger: true, onSelect: () => later(async () => { if (await data.deleteNoteForever(note)) onGone?.(); }) },
        ];
    }
    return [
        { id: 'pin', label: note.pinned ? 'Unpin' : 'Pin to top', icon: note.pinned ? <PinOff size={20} /> : <Pin size={20} />, onSelect: () => data.patchNote(note, { pinned: note.pinned ? 0 : 1 }) },
        { id: 'labels', label: 'Labels', icon: <Tag size={20} />, onSelect: () => later(() => ui.setNoteSheet({ type: 'labels', id: note.id })) },
        { id: 'color', label: 'Colour', icon: <Palette size={20} />, onSelect: () => later(() => ui.setNoteSheet({ type: 'color', id: note.id })) },
        { id: 'tasks', label: `Tasks${note.links.filter((l) => l.target_type === 'task').length ? ` (${note.links.filter((l) => l.target_type === 'task').length})` : ''}`, icon: <CheckSquare size={20} />, onSelect: () => later(() => ui.setNoteSheet({ type: 'tasks', id: note.id })) },
        { id: 'link', label: 'Link to a goal or task', icon: <Link2 size={20} />, onSelect: () => later(() => ui.setNoteSheet({ type: 'link', id: note.id })) },
        { id: 'pdf', label: 'Export as PDF', icon: <FileDown size={20} />, disabled: data.pdfBusy, onSelect: () => data.exportNotePdf(note) },
        onOpenFocus ? { id: 'focus', label: 'Focus mode', icon: <FileText size={20} />, onSelect: onOpenFocus } : { id: 'focus', hidden: true },
        note.inbox
            ? { id: 'sorted', label: 'Mark sorted', icon: <Check size={20} />, onSelect: () => data.patchNote(note, { inbox: 0 }) }
            : { id: 'inbox', label: 'Move to Inbox', icon: <Inbox size={20} />, onSelect: () => data.patchNote(note, { inbox: 1, archived: 0 }) },
        { id: 'archive', label: note.archived ? 'Unarchive' : 'Archive', icon: note.archived ? <ArchiveRestore size={20} /> : <Archive size={20} />, onSelect: async () => { await data.archiveNote(note); if (!note.archived) later(() => onGone?.()); } },
        { id: 'trash', label: 'Move to Trash', icon: <Trash2 size={20} />, danger: true, onSelect: async () => { await data.trashNote(note); later(() => onGone?.()); } },
    ];
}

/* ---------- Labels of one note ---------- */

function NoteLabelsSheet({ note, data, ui }) {
    const [name, setName] = useState('');
    const add = async () => {
        if (!name.trim()) return;
        await data.createLabel(name, note);
        setName('');
    };
    return (
        <Sheet open onClose={() => ui.setNoteSheet(null)} title="Labels" detents={['auto', 'large']}>
            <div className="mx-nt-sheet">
                {data.labels.length === 0 && <p className="mx-nt-hint">Labels work like folders, but a note can have several. Make the first one below.</p>}
                {data.labels.length > 0 && (
                    <ListSection>
                        {data.labels.map((l) => {
                            const on = note.labelIds.includes(l.id);
                            return (
                                <ListRow key={l.id} icon={<Tag size={17} />} title={l.name} onClick={() => data.toggleLabel(note, l.id)}
                                    trailing={<span className={`mx-nt-check${on ? ' is-on' : ''}`} aria-hidden="true">{on ? <Check size={16} strokeWidth={3} /> : null}</span>}
                                    role="checkbox" aria-checked={on} />
                            );
                        })}
                    </ListSection>
                )}
                <form className="mx-nt-addrow" onSubmit={(e) => { e.preventDefault(); add(); }}>
                    <Field aria-label="New label" placeholder="New label" value={name} maxLength={30} enterKeyHint="done" onChange={(e) => setName(e.target.value)} />
                    <button type="submit" className="mx-btn mx-btn-primary" disabled={!name.trim()}><Plus size={18} /> Add</button>
                </form>
            </div>
        </Sheet>
    );
}

/* ---------- Colour ---------- */

function ColorSheet({ note, data, ui }) {
    const close = () => ui.setNoteSheet(null);
    return (
        <Sheet open onClose={close} title="Colour" detents={['auto']}>
            <div className="mx-nt-sheet mx-nt-colorsheet">
                <NoteColorPicker value={note.color || ''} onPick={(c) => { data.patchNote(note, { color: c || null }); close(); }} onClose={close} />
            </div>
        </Sheet>
    );
}

/* ---------- Tasks linked to a note (NOTE-11) ---------- */

function TasksSheet({ note, data, ui }) {
    const nav = useMobileNav();
    const close = () => ui.setNoteSheet(null);
    return (
        <Sheet open onClose={close} title="Tasks" detents={['medium', 'large']}>
            <div className="mx-nt-sheet mx-nt-tasksheet">
                <NoteTasksPanel
                    note={note}
                    tasks={data.tasks}
                    selectionText=""
                    onClose={close}
                    onLink={(taskId) => data.linkTo(note, 'task', taskId)}
                    onUnlink={data.removeLink}
                    onOpenTasks={() => { close(); setTimeout(() => nav.push('/tasks'), 320); }}
                    onCreate={(taskData) => data.createTaskFromNote(note, taskData)}
                />
            </div>
        </Sheet>
    );
}

/* ---------- Link to a goal or task ---------- */

function LinkSheet({ note, data, ui }) {
    const [tab, setTab] = useState('goal');
    const [q, setQ] = useState('');
    const openTasks = data.tasks.filter((t) => t.status !== 'completed');
    const list = (tab === 'goal' ? data.activeGoals : openTasks).filter((x) => !q || x.title.toLowerCase().includes(q.toLowerCase())).slice(0, 40);
    return (
        <Sheet open onClose={() => ui.setNoteSheet(null)} title="Link this note" detents={['medium', 'large']}>
            <div className="mx-nt-sheet">
                <Segmented value={tab} onChange={setTab} aria-label="Link to" options={[{ value: 'goal', label: 'Goal' }, { value: 'task', label: 'Task' }]} />
                <Field aria-label={`Search ${tab === 'goal' ? 'goals' : 'open tasks'}`} placeholder={`Search ${tab === 'goal' ? 'goals' : 'open tasks'}`} value={q} onChange={(e) => setQ(e.target.value)} />
                {list.length === 0 ? <p className="mx-nt-hint">Nothing found.</p> : (
                    <ListSection>
                        {list.map((x) => (
                            <ListRow key={x.id} icon={tab === 'goal' ? <span aria-hidden="true"><Emoji e={x.emoji || '🎯'} /></span> : <CheckSquare size={17} />} title={x.title} subtitle={tab === 'task' ? x.category : undefined}
                                onClick={async () => { await data.linkTo(note, tab, x.id); ui.setNoteSheet(null); }} />
                        ))}
                    </ListSection>
                )}
                <p className="mx-nt-hint">Linked notes show on the goal&apos;s page. To link another note, type <b>[[</b> in the text.</p>
            </div>
        </Sheet>
    );
}

/* ---------- Label manager and editor ---------- */

function LabelEditSheet({ data, ui }) {
    const edit = ui.labelEdit;
    const [name, setName] = useState(edit?.name || '');
    useEffect(() => { setName(edit?.name || ''); }, [edit?.id, edit?.name]);
    const isNew = !edit?.id;
    const save = async () => {
        if (!name.trim()) return;
        if (isNew) {
            const id = await data.createLabel(name, edit.attachTo || null);
            if (id && edit.thenView) data.setView(`label:${id}`);
        } else await data.renameLabel(edit.id, name);
        ui.setLabelEdit(null);
    };
    const label = edit?.id ? data.labels.find((l) => l.id === edit.id) : null;
    return (
        <Sheet open={Boolean(edit)} onClose={() => ui.setLabelEdit(null)} title={isNew ? 'New label' : 'Rename label'} detents={['auto']}
            footer={(
                <div className="mx-nt-foot">
                    {!isNew && <button type="button" className="mx-btn mx-btn-danger" onClick={async () => { ui.setLabelEdit(null); if (label) await data.deleteLabel(label); }}><Trash2 size={18} /> Delete</button>}
                    <button type="button" className="mx-btn mx-btn-primary" disabled={!name.trim()} onClick={save}>{isNew ? 'Create label' : 'Save'}</button>
                </div>
            )}>
            <div className="mx-nt-sheet">
                <Field label="Name" value={name} maxLength={30} autoFocus enterKeyHint="done" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} />
                {!isNew && <p className="mx-nt-hint">Deleting a label only removes it from your notes. You can undo it for a few seconds.</p>}
            </div>
        </Sheet>
    );
}

function LabelManageSheet({ data, ui }) {
    return (
        <Sheet open={ui.manage} onClose={() => ui.setManage(false)} title="Labels" detents={['medium', 'large']}>
            <div className="mx-nt-sheet">
                {data.labels.length === 0
                    ? <EmptyHero icon={<Tag size={28} />} title="No labels yet" body="Labels work like folders, but a note can have several." action={{ label: 'New label', icon: <Plus size={18} />, onClick: () => ui.setLabelEdit({ id: null, name: '' }) }} />
                    : (
                        <>
                            <ListSection footer="Tap a label to rename or delete it.">
                                {data.labels.map((l) => (
                                    <ListRow key={l.id} icon={<Tag size={17} />} title={l.name} meta={data.labelCount(l.id)} chevron onClick={() => ui.setLabelEdit({ id: l.id, name: l.name })} />
                                ))}
                            </ListSection>
                            <button type="button" className="mx-btn mx-btn-ghost" onClick={() => ui.setLabelEdit({ id: null, name: '' })}><Plus size={18} /> New label</button>
                        </>
                    )}
            </div>
        </Sheet>
    );
}

/* ---------- New note: blank / sketch / templates ---------- */

function TemplatesSheet({ data, ui, onCreated }) {
    const make = async (o) => { ui.setTemplates(false); const id = await data.createNote(o); onCreated?.(id); };
    return (
        <Sheet open={ui.templates} onClose={() => ui.setTemplates(false)} title="New note" detents={['medium', 'large']}>
            <div className="mx-nt-sheet">
                <ListSection>
                    <ListRow icon={<FileText size={18} />} title="Blank note" onClick={() => make({})} />
                    <ListRow icon={<PenTool size={18} />} title="Sketch" subtitle="Draw with a finger or a pen" onClick={() => make({ title: 'Sketch', kind: 'sketch', sketch: '[]' })} />
                </ListSection>
                <ListSection title="From a template">
                    {NOTE_TEMPLATES.filter((t) => t.id !== 'blank').map((t) => (
                        <ListRow key={t.id} icon={<span aria-hidden="true"><Emoji e={t.emoji} /></span>} title={t.name} trailing={<ChevronRight size={18} className="mx-row-chev" />}
                            onClick={() => { const f = fillTemplate(t); make({ title: f.title, content: f.html }); }} />
                    ))}
                </ListSection>
            </div>
        </Sheet>
    );
}

/** Mounts every sheet; sheets that are closed render nothing. Pass the screen's `ui` and `data`. */
export default function NotesSheets({ data, ui, onCreated }) {
    const target = ui.noteSheet ? data.notes.find((n) => n.id === ui.noteSheet.id) : null;
    return (
        <>
            {target && ui.noteSheet.type === 'labels' && <NoteLabelsSheet note={target} data={data} ui={ui} />}
            {target && ui.noteSheet.type === 'color' && <ColorSheet note={target} data={data} ui={ui} />}
            {target && ui.noteSheet.type === 'tasks' && <TasksSheet note={target} data={data} ui={ui} />}
            {target && ui.noteSheet.type === 'link' && <LinkSheet note={target} data={data} ui={ui} />}
            <LabelManageSheet data={data} ui={ui} />
            <LabelEditSheet data={data} ui={ui} />
            <TemplatesSheet data={data} ui={ui} onCreated={onCreated} />
            <SortInbox
                isOpen={Boolean(ui.sortOpen)}
                limit={ui.sortOpen?.limit}
                onClose={() => ui.setSortOpen(null)}
                inbox={data.inboxNotes}
                labels={data.labels}
                goals={data.activeGoals}
                onKeep={data.sortKeep}
                onTask={data.sortTask}
                onArchive={data.sortArchive}
                onDelete={data.sortDelete}
                onCreateLabel={(name) => data.createLabel(name)}
            />
        </>
    );
}
