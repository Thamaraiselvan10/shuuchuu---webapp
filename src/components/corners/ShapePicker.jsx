import React, { useRef, useState } from 'react';
import { ArrowLeft } from '../icons';
import { CORNER_SHAPES, SHAPE_GROUPS, cornerShape } from '../../data/cornerShapes';
import { cornerWorld } from '../../data/cornerWorlds';
import { ShapePreview } from './CornerScene';

/* Choose your room (GAME-7): a card per shape, drawn in the chosen world's colours. */

export const ShapePicker = ({ world, decor = null, onPick, onBack, current = null, backLabel = 'Worlds', compact = false }) => {
    const w = cornerWorld(world);
    const [tab, setTab] = useState(() => (current ? cornerShape(current).group : 'one'));
    const tabRefs = useRef({});
    const TAB_LABEL = { one: '1 floor', two: '2 floors', three: '3 floors' };
    const onKey = (e) => {
        const i = SHAPE_GROUPS.findIndex(g => g.id === tab);
        const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? SHAPE_GROUPS.length - 1 : null;
        if (next == null) return;
        e.preventDefault();
        const g = SHAPE_GROUPS[(next + SHAPE_GROUPS.length) % SHAPE_GROUPS.length];
        setTab(g.id);
        tabRefs.current[g.id]?.focus();
    };
    return (
        <div className={compact ? 'cc-page is-compact' : 'cc-page'}>
            {!compact && <header className="cc-pagehead">
                <div>
                    <button type="button" className="cc-back" onClick={onBack}><ArrowLeft size={15} /> {backLabel}</button>
                    <h2>Choose your room</h2>
                    <p>{w.name}. Whatever you place stays when you change the shape later.</p>
                </div>
            </header>}
            <div className="cc-floortabs" role="tablist" aria-label="Number of floors" onKeyDown={onKey}>
                {SHAPE_GROUPS.map(g => (
                    <button key={g.id} type="button" role="tab" id={`cc-ft-${g.id}`} aria-selected={tab === g.id} aria-controls="cc-ft-panel" tabIndex={tab === g.id ? 0 : -1}
                        ref={(el) => { tabRefs.current[g.id] = el; }} className={tab === g.id ? 'is-on' : ''} onClick={() => setTab(g.id)}>{TAB_LABEL[g.id]}</button>
                ))}
            </div>
            <div className="cc-shapes" role="tabpanel" id="cc-ft-panel" aria-labelledby={`cc-ft-${tab}`}>
                {CORNER_SHAPES.filter(s => s.group === tab).map(s => (
                    <button key={s.id} type="button" role="listitem" className={`cc-shape ${current === s.id ? 'is-current' : ''}`} onClick={() => onPick(s.id)} aria-label={`${s.name}. ${s.line}`}>
                        <span className="cc-shape-pic"><ShapePreview shape={s} world={w} decor={decor} /></span>
                        <span className="cc-world-text"><strong>{s.name}</strong><span>{s.line}</span></span>
                    </button>
                ))}
            </div>
        </div>
    );
};
