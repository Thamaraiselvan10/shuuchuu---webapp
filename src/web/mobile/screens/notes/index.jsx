// WEB-ONLY. Notes for phones (list, then a pushed editor) and tablets (two panes). Logic lives in useNotesData (mirrors pages/Notes.jsx).
// URLs match desktop: /notes, /notes?note=<id>, /notes?capture=1.
import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, FileText, LayoutGrid, LayoutList, Maximize2, PenTool, Plus, Tag, Trash2 } from '../../../../components/icons';
import Screen from '../../components/Screen';
import { IconButton } from '../../components/AppBar';
import EmptyHero from '../../components/EmptyHero';
import { useActionSheet } from '../../components/ActionSheet';
import { useMobileNav } from '../../hooks/useMobileNav';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { useNotesData } from './useNotesData';
import NotesSheets, { useNotesUi, later } from './NotesSheets';
import NotesListView from './NotesListView';
import NoteEditorView, { EditorBarTools } from './NoteEditorView';
import '../../../../components/tasks/tasks.css';
import '../../../../components/goals/goals.css';
import '../../../../components/notes/notes.css';
import './notes.css';

const noteIdOf = (search) => new URLSearchParams(search).get('note');
const wantsCapture = (search) => new URLSearchParams(search).get('capture') === '1';

/* ---------- Phone: list ---------- */

function NotesListScreen() {
    const data = useNotesData();
    const ui = useNotesUi();
    const nav = useMobileNav();
    const { search } = useLocation();
    const captureRef = useRef(null);

    // /notes?capture=1 (command palette) jumps to the capture box.
    useEffect(() => {
        if (!wantsCapture(search) || !data.loaded) return;
        nav.replace('/notes');
        data.setView('all');
        setTimeout(() => captureRef.current?.focus(), 380);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search, data.loaded]);

    const open = (id) => nav.push(`/notes?note=${id}`);
    const create = async (o) => { const id = await data.createNote(o); open(id); };
    const newSketch = () => create({ title: 'Sketch', kind: 'sketch', sketch: '[]' });
    const isTrash = data.view === 'trash';

    const actions = [
        { id: 'layout', icon: data.layout === 'board' ? <LayoutList size={22} /> : <LayoutGrid size={22} />, label: data.layout === 'board' ? 'Show as list' : 'Show as board', onClick: () => data.setLayout(data.layout === 'board' ? 'list' : 'board') },
        { id: 'sketch', icon: <PenTool size={22} />, label: 'New sketch', onClick: newSketch },
        { id: 'template', icon: <FileText size={22} />, label: 'New from a template', onClick: () => later(() => ui.setTemplates(true)) },
        { id: 'labels', icon: <Tag size={22} />, label: 'Manage labels', onClick: () => later(() => ui.setManage(true)) },
        { id: 'empty', icon: <Trash2 size={22} />, label: 'Empty trash', hidden: !isTrash || data.counts.trash === 0, onClick: () => later(() => data.emptyTrash()) },
    ];

    return (
        <Screen
            title="Notes" subtitle={data.search ? 'Search results' : data.viewTitle} className="mx-nt-screen-list" actions={actions}
            fab={{
                icon: <Plus size={26} />, label: 'New note', onClick: () => create(),
                extended: data.loaded && data.counts.all === 0 && data.view === 'all' && !data.search,
                longPressActions: [
                    { label: 'Sketch', icon: <PenTool size={20} />, onSelect: () => later(newSketch) },
                    { label: 'From a template', icon: <FileText size={20} />, onSelect: () => later(() => ui.setTemplates(true)) },
                ],
            }}
        >
            <NotesListView data={data} ui={ui} onOpen={open} captureRef={captureRef} />
            <NotesSheets data={data} ui={ui} onCreated={open} />
        </Screen>
    );
}

/* ---------- Phone: editor ---------- */

function NoteEditorScreen({ id }) {
    const data = useNotesData();
    const ui = useNotesUi();
    const nav = useMobileNav();
    const [focus, setFocus] = useState(false);
    const note = data.notes.find((n) => n.id === id) || null;
    useKeyboardInset();
    const gone = () => nav.pop('/notes');

    return (
        <Screen appBar={false} tabBar={false} padded={false} className={`mx-nt-screen${focus ? ' is-focus' : ''}`}>
            {!focus && (
                <header className="mx-nt-bar">
                    <IconButton icon={<ChevronLeft size={26} />} label="Back to notes" onClick={() => nav.pop('/notes')} />
                    <span className="mx-nt-bar-sp" />
                    <EditorBarTools note={note} data={data} ui={ui} onGone={gone} onFocus={() => setFocus(true)} />
                </header>
            )}
            <NoteEditorView data={data} id={id} nav={nav} ui={ui} focusMode={focus} onExitFocus={() => setFocus(false)} onGone={gone} />
            <NotesSheets data={data} ui={ui} />
        </Screen>
    );
}

export default function NotesScreen() {
    const { search } = useLocation();
    const id = noteIdOf(search);
    return id ? <NoteEditorScreen key={id} id={id} /> : <NotesListScreen />;
}

/* ---------- Tablet: list pane + editor pane ---------- */

export function Tablet() {
    const data = useNotesData();
    const ui = useNotesUi();
    const nav = useMobileNav();
    const { choose } = useActionSheet();
    const { search } = useLocation();
    const [focus, setFocus] = useState(false);
    const captureRef = useRef(null);
    useKeyboardInset();
    const selectedId = noteIdOf(search);
    const selected = selectedId ? data.notes.find((n) => n.id === selectedId) || null : null;

    // /notes?capture=1 from the palette; ?note=<id> selects (and is kept in the URL so it can be shared and survives rotation).
    useEffect(() => {
        if (!wantsCapture(search) || !data.loaded) return;
        nav.replace('/notes');
        data.setView('all');
        setTimeout(() => captureRef.current?.focus(), 120);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search, data.loaded]);

    const select = (id) => nav.replace(id ? `/notes?note=${id}` : '/notes');
    const create = async (o) => { const id = await data.createNote(o); select(id); };
    const newMenu = () => choose({
        title: 'New',
        actions: [
            { id: 'blank', label: 'Blank note', icon: <FileText size={20} />, onSelect: () => later(() => create()) },
            { id: 'sketch', label: 'Sketch', icon: <PenTool size={20} />, onSelect: () => later(() => create({ title: 'Sketch', kind: 'sketch', sketch: '[]' })) },
            { id: 'tpl', label: 'From a template', icon: <FileText size={20} />, onSelect: () => later(() => ui.setTemplates(true)) },
        ],
    });

    return (
        <div className={`mx-nt-tablet${focus ? ' is-focus' : ''}`}>
            {!focus && (
                <section className="mx-nt-pane-list" aria-label="Notes">
                    <header className="mx-nt-pane-head">
                        <h1>Notes</h1>
                        <IconButton icon={data.layout === 'board' ? <LayoutList size={22} /> : <LayoutGrid size={22} />} label={data.layout === 'board' ? 'Show as list' : 'Show as board'} onClick={() => data.setLayout(data.layout === 'board' ? 'list' : 'board')} />
                        <IconButton icon={<Tag size={22} />} label="Manage labels" onClick={() => ui.setManage(true)} />
                        {data.view === 'trash' && data.counts.trash > 0 && <IconButton icon={<Trash2 size={22} />} label="Empty trash" onClick={() => data.emptyTrash()} />}
                        <button type="button" className="mx-btn mx-btn-primary mx-nt-newbtn" onClick={newMenu}><Plus size={18} /> New</button>
                    </header>
                    <div className="mx-nt-pane-scroll"><NotesListView data={data} ui={ui} onOpen={select} selectedId={selectedId} captureRef={captureRef} /></div>
                </section>
            )}
            <section className="mx-nt-pane-detail" aria-label="Note">
                {selectedId ? (
                    <>
                        {!focus && (
                            <header className="mx-nt-bar">
                                <span className="mx-nt-bar-sp" />
                                <EditorBarTools note={selected} data={data} ui={ui} onGone={() => select(null)} onFocus={() => setFocus(true)} />
                            </header>
                        )}
                        <NoteEditorView key={selectedId} data={data} id={selectedId} nav={{ ...nav, pop: () => select(null), push: (u) => (String(u).startsWith('/notes') ? nav.replace(u) : nav.push(u)) }} ui={ui}
                            focusMode={focus} onExitFocus={() => setFocus(false)} onGone={() => select(null)} />
                    </>
                ) : (
                    <EmptyHero icon={<Maximize2 size={28} />} title="Pick a note, or start one" body="Capture now and sort later." action={{ label: 'New note', icon: <Plus size={18} />, onClick: () => create() }} secondaryAction={{ label: 'New sketch', icon: <PenTool size={18} />, onClick: () => create({ title: 'Sketch', kind: 'sketch', sketch: '[]' }) }} />
                )}
            </section>
            <NotesSheets data={data} ui={ui} onCreated={select} />
        </div>
    );
}
