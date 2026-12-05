import React from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer } from '@tiptap/react';
import { Pencil, Trash2 } from 'lucide-react';

/*
 * A drawing block inside a note (NOTE-2). Saved in the note's HTML as
 * <figure data-sketch data-strokes="[...]"><img src="data:image/png..."></figure>
 * so it stays editable. Editing opens the sketch pad (handled by the page via
 * editor.storage.sketch.onEdit).
 */

const SketchView = ({ node, editor, getPos, deleteNode, selected }) => (
    <NodeViewWrapper className={`nt-sketch-block ${selected ? 'is-selected' : ''}`} data-drag-handle>
        {node.attrs.png ? <img src={node.attrs.png} alt="Sketch" draggable={false} /> : <div className="nt-sketch-empty">Empty sketch</div>}
        <div className="nt-sketch-actions" contentEditable={false}>
            <button type="button" onClick={() => editor.storage.sketch.onEdit?.({ pos: getPos(), attrs: node.attrs })}>
                <Pencil size={13} /> Edit sketch
            </button>
            <button type="button" onClick={deleteNode} aria-label="Remove sketch"><Trash2 size={13} /></button>
        </div>
    </NodeViewWrapper>
);

export const SketchNode = Node.create({
    name: 'sketch',
    group: 'block',
    atom: true,
    draggable: true,

    addStorage() {
        return { onEdit: null };
    },

    addAttributes() {
        return {
            png: {
                default: null,
                parseHTML: (el) => el.querySelector('img')?.getAttribute('src') || null,
                renderHTML: () => ({}),
            },
            strokes: {
                default: '[]',
                parseHTML: (el) => el.getAttribute('data-strokes') || '[]',
                renderHTML: (attrs) => ({ 'data-strokes': attrs.strokes }),
            },
        };
    },

    parseHTML() {
        return [{ tag: 'figure[data-sketch]' }];
    },

    renderHTML({ node, HTMLAttributes }) {
        return ['figure', mergeAttributes(HTMLAttributes, { 'data-sketch': '', class: 'nt-sketch' }), ['img', { src: node.attrs.png || '', alt: 'Sketch' }]];
    },

    addNodeView() {
        return ReactNodeViewRenderer(SketchView);
    },

    addCommands() {
        return {
            insertSketch: (attrs) => ({ commands }) => commands.insertContent({ type: this.name, attrs }),
        };
    },
});
