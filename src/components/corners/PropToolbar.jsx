import React from 'react';
import { ArrowDown, ArrowUp, Copy, FlipHorizontal, Palette, RotateCcw, RotateCw, Trash2, X } from '../icons';

/*
 * The floating toolbar for the selected thing (GAME-7): turn (Q / E), mirror, swap colour, raise and lower
 * (wall things), duplicate, delete. Sits at the bottom of the stage like the other game toolbars (gm-toolbar).
 */

export const PropToolbar = ({ item, row, onTurn, onMirror, onSwap, onRaise, onDuplicate, onDelete, onClose }) => {
    const wall = item.kind === 'wall';
    const variants = item.variants?.length || 1;
    const vName = item.variants?.[((Number(row.variant) || 0) % variants + variants) % variants]?.name;
    return (
        <div className="gm-toolbar cc-bar" role="toolbar" aria-label={item.name}>
            <span className="gm-hint cc-bar-name" title={item.name}>{item.name}</span>
            {!wall && (
                <>
                    <button type="button" aria-label="Rotate item left" title="Rotate left 15 degrees (Q)" onClick={() => onTurn(-1)}><RotateCcw size={15} /></button>
                    <button type="button" aria-label="Rotate item right" title="Rotate right 15 degrees (E)" onClick={() => onTurn(1)}><RotateCw size={15} /></button>
                </>
            )}
            <button type="button" aria-label="Mirror" title="Mirror" className={Number(row.mirror) ? 'is-on' : ''} aria-pressed={Boolean(Number(row.mirror))} onClick={onMirror}><FlipHorizontal size={15} /></button>
            {variants > 1 && <button type="button" aria-label="Swap colour" title={`Swap colour (now ${vName})`} onClick={onSwap}><Palette size={15} /></button>}
            {wall && (
                <>
                    <button type="button" aria-label="Raise" title="Raise" onClick={() => onRaise(1)}><ArrowUp size={15} /></button>
                    <button type="button" aria-label="Lower" title="Lower" onClick={() => onRaise(-1)}><ArrowDown size={15} /></button>
                </>
            )}
            <button type="button" aria-label="Duplicate" title="Duplicate (Ctrl+D)" onClick={onDuplicate}><Copy size={15} /></button>
            <button type="button" aria-label="Delete" title="Delete (Delete key)" className="cc-danger" onClick={onDelete}><Trash2 size={15} /></button>
            <button type="button" aria-label="Done" title="Deselect (Esc)" onClick={onClose}><X size={15} /></button>
        </div>
    );
};
