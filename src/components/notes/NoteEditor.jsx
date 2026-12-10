import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useEditor, useEditorState, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { TaskList, TaskItem } from '@tiptap/extension-list';
import { Placeholder, CharacterCount } from '@tiptap/extensions';
import Highlight from '@tiptap/extension-highlight';
import {
    Undo2, Redo2, Bold, Italic, Underline, Strikethrough, Highlighter, List, ListOrdered, ListChecks, Quote, Code2,
    Minus, Link2, PenTool, ArrowRightCircle, Heading1, Heading2, Heading3, Type, FileText,
} from 'lucide-react';
import { SketchNode } from './SketchNode';
import SketchModal from './SketchModal';
import { useSpellcheck } from '../../utils/spellcheck';

/*
 * Docs-style editor (NOTE-1) on TipTap.
 * Typing shortcuts: # ## ### - 1. [ ] > ``` ---. "/" opens the block menu,
 * "[[" opens a note picker and inserts a note:// link (NOTE-3 backlinks).
 */

const BLOCKS = [
    { id: 'p', label: 'Text', hint: 'Plain paragraph', icon: Type, run: (c) => c.setParagraph() },
    { id: 'h1', label: 'Heading 1', hint: '#', icon: Heading1, run: (c) => c.setHeading({ level: 1 }) },
    { id: 'h2', label: 'Heading 2', hint: '##', icon: Heading2, run: (c) => c.setHeading({ level: 2 }) },
    { id: 'h3', label: 'Heading 3', hint: '###', icon: Heading3, run: (c) => c.setHeading({ level: 3 }) },
    { id: 'ul', label: 'Bullet list', hint: '-', icon: List, run: (c) => c.toggleBulletList() },
    { id: 'ol', label: 'Numbered list', hint: '1.', icon: ListOrdered, run: (c) => c.toggleOrderedList() },
    { id: 'todo', label: 'Checklist', hint: '[ ]', icon: ListChecks, run: (c) => c.toggleTaskList() },
    { id: 'quote', label: 'Quote', hint: '>', icon: Quote, run: (c) => c.toggleBlockquote() },
    { id: 'code', label: 'Code block', hint: '```', icon: Code2, run: (c) => c.toggleCodeBlock() },
    { id: 'hr', label: 'Divider', hint: '---', icon: Minus, run: (c) => c.setHorizontalRule() },
    { id: 'sketch', label: 'Sketch', hint: 'Draw with the cursor or a pen', icon: PenTool, special: 'sketch' },
    { id: 'notelink', label: 'Link to a note', hint: '[[', icon: FileText, special: 'notelink' },
];

const ToolBtn = ({ on, disabled, onClick, title, children }) => (
    <button type="button" className={`nt-tb ${on ? 'is-on' : ''}`} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={onClick} title={title} aria-label={title} aria-pressed={on}>
        {children}
    </button>
);

const NoteEditor = ({ content, onChange, notes = [], currentId, onOpenNote, onSendTaskItem, placeholder = 'Start writing, or type / for blocks', allowNoteLinks = true, overlay = null, header = null }) => {
    const [menu, setMenu] = useState(null);           // { type: 'slash' | 'link', query, from, left, top, index }
    const [linkEdit, setLinkEdit] = useState(null);   // { href }
    const [sketch, setSketch] = useState(null);       // { pos?, attrs? } when open
    const spell = useSpellcheck();
    const menuRef = useRef(null);
    menuRef.current = menu;
    const dismissedAt = useRef(null);
    // The editor is created once per note; its handlers read the latest callbacks from here.
    const cb = useRef({});
    cb.current = { onChange, onOpenNote, onSendTaskItem, allowNoteLinks };

    const items = useMemo(() => {
        if (!menu) return [];
        const q = menu.query.trim().toLowerCase();
        if (menu.type === 'slash') return BLOCKS.filter(b => (allowNoteLinks || b.special !== 'notelink') && (!q || b.label.toLowerCase().includes(q) || b.id.includes(q)));
        return notes
            .filter(n => n.id !== currentId && !n.trashed_at)
            .filter(n => !q || (n.title || '').toLowerCase().includes(q) || (n.plain_text || '').toLowerCase().includes(q))
            .slice(0, 8);
    }, [menu, notes, currentId]);
    const itemsRef = useRef(items);
    itemsRef.current = items;

    const editor = useEditor({
        extensions: [
            StarterKit.configure({
                heading: { levels: [1, 2, 3] },
                link: { openOnClick: false, autolink: true, protocols: ['note'], HTMLAttributes: { rel: 'noopener noreferrer', target: null } },
            }),
            TaskList,
            TaskItem.configure({ nested: true }),
            Highlight.configure({ multicolor: false }),
            Placeholder.configure({ placeholder }),
            CharacterCount,
            SketchNode,
        ],
        content: content || '',
        autofocus: false,
        onUpdate: ({ editor: ed }) => {
            cb.current.onChange(ed.getHTML());
            detect(ed);
        },
        onSelectionUpdate: ({ editor: ed }) => detect(ed),
        editorProps: {
            attributes: { class: 'nt-prose', spellcheck: String(spell) },
            handleKeyDown: (view, event) => {
                const m = menuRef.current;
                if (!m) return false;
                const list = itemsRef.current;
                if (event.key === 'ArrowDown') { setMenu({ ...m, index: Math.min(list.length - 1, m.index + 1) }); return true; }
                if (event.key === 'ArrowUp') { setMenu({ ...m, index: Math.max(0, m.index - 1) }); return true; }
                if ((event.key === 'Enter' || event.key === 'Tab') && list.length) { choose(list[m.index] || list[0]); return true; }
                if (event.key === 'Escape') { dismissedAt.current = m.from; setMenu(null); return true; }
                return false;
            },
            handleClick: (view, pos, event) => {
                const a = event.target.closest?.('a');
                if (!a) return false;
                const href = a.getAttribute('href') || '';
                if (href.startsWith('note://')) { cb.current.onOpenNote?.(href.slice(7)); return true; }
                if (event.ctrlKey || event.metaKey) { window.open(href, '_blank'); return true; }
                return false;
            },
        },
    });

    const editorRef = useRef(null);
    editorRef.current = editor;

    // NOTE-13: follows Settings > Underline spelling mistakes, live
    useEffect(() => {
        if (editor && !editor.isDestroyed) editor.view.dom.setAttribute('spellcheck', String(spell));
    }, [editor, spell]);

    // Sketch blocks open the sketch pad here.
    useEffect(() => {
        if (editor) editor.storage.sketch.onEdit = ({ pos, attrs }) => setSketch({ pos, attrs });
    }, [editor]);

    function detect(ed) {
        const { selection } = ed.state;
        if (!selection.empty) { if (menuRef.current) setMenu(null); return; }
        const { $from } = selection;
        if ($from.parent.type.name === 'codeBlock') { if (menuRef.current) setMenu(null); return; }
        const before = $from.parent.textBetween(Math.max(0, $from.parentOffset - 60), $from.parentOffset, null, '￼');
        let m = cb.current.allowNoteLinks ? before.match(/\[\[([^\]\n]{0,40})$/) : null;
        let next = null;
        if (m) next = { type: 'link', query: m[1], from: $from.pos - m[0].length };
        else if ((m = before.match(/(?:^|\s)\/([a-z0-9 ]{0,20})$/i))) next = { type: 'slash', query: m[1], from: $from.pos - m[1].length - 1 };
        if (!next || dismissedAt.current === next.from) {
            if (!next) dismissedAt.current = null;
            if (menuRef.current) setMenu(null);
            return;
        }
        const c = ed.view.coordsAtPos(next.from);
        const prev = menuRef.current;
        setMenu({ ...next, left: c.left, top: c.bottom + 6, index: prev && prev.type === next.type && prev.from === next.from ? Math.min(prev.index, 50) : 0 });
    }

    function choose(item) {
        const m = menuRef.current;
        const ed = editorRef.current;
        if (!ed || !m || !item) return;
        const to = ed.state.selection.from;
        const chain = ed.chain().focus().deleteRange({ from: m.from, to });
        setMenu(null);
        if (m.type === 'link') {
            chain.insertContent([
                { type: 'text', text: item.title || 'Untitled note', marks: [{ type: 'link', attrs: { href: `note://${item.id}` } }] },
                { type: 'text', text: ' ' },
            ]).run();
            return;
        }
        if (item.special === 'sketch') { chain.run(); setSketch({}); return; }
        if (item.special === 'notelink') { chain.insertContent('[[').run(); return; }
        item.run(chain).run();
    }

    const state = useEditorState({
        editor,
        selector: ({ editor: ed }) => {
            if (!ed) return {};
            return {
                bold: ed.isActive('bold'),
                italic: ed.isActive('italic'),
                underline: ed.isActive('underline'),
                strike: ed.isActive('strike'),
                highlight: ed.isActive('highlight'),
                h1: ed.isActive('heading', { level: 1 }),
                h2: ed.isActive('heading', { level: 2 }),
                h3: ed.isActive('heading', { level: 3 }),
                ul: ed.isActive('bulletList'),
                ol: ed.isActive('orderedList'),
                todo: ed.isActive('taskList'),
                inTaskItem: ed.isActive('taskItem'),
                quote: ed.isActive('blockquote'),
                code: ed.isActive('codeBlock'),
                link: ed.isActive('link'),
                canUndo: ed.can().undo(),
                canRedo: ed.can().redo(),
                words: ed.storage.characterCount?.words?.() ?? 0,
            };
        },
    }) || {};

    if (!editor) return null;
    const c = () => editor.chain().focus();

    const blockValue = state.h1 ? 'h1' : state.h2 ? 'h2' : state.h3 ? 'h3' : 'p';
    const setBlock = (v) => {
        if (v === 'p') c().setParagraph().run();
        else c().setHeading({ level: Number(v[1]) }).run();
    };

    const openLink = () => setLinkEdit({ href: editor.getAttributes('link').href || '' });
    const applyLink = (href) => {
        const h = href.trim();
        if (!h) c().extendMarkRange('link').unsetLink().run();
        else c().extendMarkRange('link').setLink({ href: /^[a-z]+:\/\//i.test(h) || h.startsWith('note://') ? h : `https://${h}` }).run();
        setLinkEdit(null);
    };

    const sendTaskItem = () => {
        const { $from } = editor.state.selection;
        for (let d = $from.depth; d > 0; d--) {
            const node = $from.node(d);
            if (node.type.name === 'taskItem') {
                const text = node.textContent.trim();
                if (text) onSendTaskItem?.(text);
                return;
            }
        }
    };

    const saveSketch = ({ strokes, png }) => {
        const attrs = { strokes: JSON.stringify(strokes), png };
        if (sketch?.pos != null) {
            editor.chain().focus().command(({ tr }) => {
                tr.setNodeMarkup(sketch.pos, undefined, attrs);
                return true;
            }).run();
        } else {
            editor.chain().focus().insertSketch(attrs).run();
        }
        setSketch(null);
    };

    return (
        <div className="nt-editor">
            <div className="nt-toolbar" role="toolbar" aria-label="Formatting">
                <ToolBtn title="Undo (Ctrl+Z)" disabled={!state.canUndo} onClick={() => c().undo().run()}><Undo2 size={16} /></ToolBtn>
                <ToolBtn title="Redo (Ctrl+Y)" disabled={!state.canRedo} onClick={() => c().redo().run()}><Redo2 size={16} /></ToolBtn>
                <span className="nt-tb-sep" />
                <select className="nt-tb-select" value={blockValue} onChange={(e) => setBlock(e.target.value)} aria-label="Text style">
                    <option value="p">Normal text</option>
                    <option value="h1">Heading 1</option>
                    <option value="h2">Heading 2</option>
                    <option value="h3">Heading 3</option>
                </select>
                <span className="nt-tb-sep" />
                <ToolBtn title="Bold (Ctrl+B)" on={state.bold} onClick={() => c().toggleBold().run()}><Bold size={16} /></ToolBtn>
                <ToolBtn title="Italic (Ctrl+I)" on={state.italic} onClick={() => c().toggleItalic().run()}><Italic size={16} /></ToolBtn>
                <ToolBtn title="Underline (Ctrl+U)" on={state.underline} onClick={() => c().toggleUnderline().run()}><Underline size={16} /></ToolBtn>
                <ToolBtn title="Strikethrough" on={state.strike} onClick={() => c().toggleStrike().run()}><Strikethrough size={16} /></ToolBtn>
                <ToolBtn title="Highlight" on={state.highlight} onClick={() => c().toggleHighlight().run()}><Highlighter size={16} /></ToolBtn>
                <span className="nt-tb-sep" />
                <ToolBtn title="Bullet list" on={state.ul} onClick={() => c().toggleBulletList().run()}><List size={16} /></ToolBtn>
                <ToolBtn title="Numbered list" on={state.ol} onClick={() => c().toggleOrderedList().run()}><ListOrdered size={16} /></ToolBtn>
                <ToolBtn title="Checklist" on={state.todo} onClick={() => c().toggleTaskList().run()}><ListChecks size={16} /></ToolBtn>
                <ToolBtn title="Quote" on={state.quote} onClick={() => c().toggleBlockquote().run()}><Quote size={16} /></ToolBtn>
                <ToolBtn title="Code block" on={state.code} onClick={() => c().toggleCodeBlock().run()}><Code2 size={16} /></ToolBtn>
                <ToolBtn title="Divider" onClick={() => c().setHorizontalRule().run()}><Minus size={16} /></ToolBtn>
                <span className="nt-tb-sep" />
                <span className="nt-tb-linkwrap">
                    <ToolBtn title="Link (Ctrl+click opens it)" on={state.link} onClick={openLink}><Link2 size={16} /></ToolBtn>
                    {linkEdit && (
                        <form className="nt-linkpop" onSubmit={(e) => { e.preventDefault(); applyLink(e.currentTarget.elements.href.value); }}>
                            <input name="href" defaultValue={linkEdit.href} placeholder="Paste a link, or type [[ in the text for a note" autoFocus
                                onKeyDown={(e) => { if (e.key === 'Escape') setLinkEdit(null); }} onBlur={() => setTimeout(() => setLinkEdit(null), 150)} />
                            <button type="submit" className="tk-btn tk-btn-primary">Apply</button>
                        </form>
                    )}
                </span>
                <ToolBtn title="Sketch: draw with the cursor or a pen" onClick={() => setSketch({})}><PenTool size={16} /></ToolBtn>
                {state.inTaskItem && onSendTaskItem && (
                    <button type="button" className="nt-tb-task" onMouseDown={(e) => e.preventDefault()} onClick={sendTaskItem} title="Send this checklist line to Tasks">
                        <ArrowRightCircle size={15} /> Send to Tasks
                    </button>
                )}
            </div>

            <div className="nt-page-scroll" onClick={(e) => { if (e.target === e.currentTarget) editor.commands.focus('end'); }}>
                <div className="nt-sheet">
                    {header}
                    <EditorContent editor={editor} />
                    {overlay}
                </div>
            </div>

            <div className="nt-editor-foot">
                <span>{state.words || 0} word{state.words === 1 ? '' : 's'}</span>
                <span className="nt-hint">Type <kbd>/</kbd> for blocks{allowNoteLinks && <> · <kbd>[[</kbd> to link a note</>}</span>
            </div>

            {menu && items.length > 0 && (
                <div className="nt-menu" style={{ left: Math.min(menu.left, window.innerWidth - 300), top: Math.min(menu.top, window.innerHeight - 320) }} role="listbox">
                    <span className="nt-menu-title">{menu.type === 'slash' ? 'Insert block' : 'Link to a note'}</span>
                    {items.map((it, i) => {
                        const Icon = it.icon || FileText;
                        return (
                            <button
                                key={it.id}
                                type="button"
                                role="option"
                                aria-selected={i === menu.index}
                                className={`nt-menu-item ${i === menu.index ? 'is-on' : ''}`}
                                onMouseDown={(e) => { e.preventDefault(); choose(it); }}
                                onMouseEnter={() => setMenu(m => (m ? { ...m, index: i } : m))}
                            >
                                <Icon size={15} />
                                <span className="nt-menu-label">{menu.type === 'slash' ? it.label : (it.title || 'Untitled note')}</span>
                                <span className="nt-menu-hint">{menu.type === 'slash' ? it.hint : (it.plain_text || '').slice(0, 40)}</span>
                            </button>
                        );
                    })}
                </div>
            )}
            {menu && menu.type === 'link' && items.length === 0 && (
                <div className="nt-menu" style={{ left: menu.left, top: menu.top }}><span className="nt-menu-title">No notes match "{menu.query}"</span></div>
            )}

            <SketchModal
                isOpen={Boolean(sketch)}
                initialStrokes={sketch?.attrs?.strokes || '[]'}
                onClose={() => setSketch(null)}
                onSave={saveSketch}
            />
        </div>
    );
};

export default NoteEditor;
