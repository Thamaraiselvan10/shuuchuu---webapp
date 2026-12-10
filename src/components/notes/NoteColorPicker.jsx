import React, { useEffect, useRef } from 'react';

/*
 * NOTE-10: the note colour popover. Nine round swatches in one row; each has its name as a tooltip,
 * the chosen one has an accent ring, arrow keys move between them, and it closes on pick, Esc or a click outside.
 * (The old swatches lost their fill to the generic `.nt-pop > button` rule, so only the outline of "none" showed.)
 */
export const NOTE_COLOR_LIST = [
    { id: '', name: 'No colour' }, { id: 'amber', name: 'Amber' }, { id: 'coral', name: 'Coral' }, { id: 'rose', name: 'Rose' },
    { id: 'violet', name: 'Violet' }, { id: 'blue', name: 'Blue' }, { id: 'teal', name: 'Teal' }, { id: 'green', name: 'Green' },
    { id: 'slate', name: 'Slate' },
];

const NoteColorPicker = ({ value = '', onPick, onClose }) => {
    const rootRef = useRef(null);

    useEffect(() => {
        const down = (e) => { if (!rootRef.current?.contains(e.target)) onClose(); };
        document.addEventListener('mousedown', down);
        const sel = rootRef.current?.querySelector('[aria-checked="true"]') || rootRef.current?.querySelector('button');
        sel?.focus();
        return () => document.removeEventListener('mousedown', down);
    }, [onClose]);

    const onKeyDown = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return; }
        const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!dir) return;
        e.preventDefault();
        const btns = Array.from(rootRef.current.querySelectorAll('button'));
        const i = btns.indexOf(document.activeElement);
        btns[(i + dir + btns.length) % btns.length]?.focus();
    };

    return (
        <div ref={rootRef} className="nt-pop nt-colors" role="radiogroup" aria-label="Note colour" onKeyDown={onKeyDown}>
            {NOTE_COLOR_LIST.map((c) => (
                <button
                    key={c.id || 'none'}
                    type="button"
                    role="radio"
                    aria-checked={value === c.id}
                    aria-label={c.name}
                    title={c.name}
                    className={`nt-swatch ${c.id ? `gl-c-${c.id}` : 'is-none'} ${value === c.id ? 'is-on' : ''}`}
                    onClick={() => onPick(c.id)}
                />
            ))}
        </div>
    );
};

export default NoteColorPicker;
