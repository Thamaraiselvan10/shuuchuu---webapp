import React from 'react';
import { ArrowLeft } from '../icons';
import { CORNER_WORLDS } from '../../data/cornerWorlds';
import { ShapePreview } from './CornerScene';

/* Choose a world (GAME-7): a big live preview card per world. Every item still works in every world. */

export const WorldPicker = ({ onPick, onBack, current = null, compact = false }) => (
    <div className={compact ? 'cc-page is-compact' : 'cc-page'}>
        {!compact && <header className="cc-pagehead">
            <div>
                {onBack && <button type="button" className="cc-back" onClick={onBack}><ArrowLeft size={15} /> {current ? 'Back to your room' : 'My corners'}</button>}
                <h2>Choose a world</h2>
                <p>It sets the walls, the floor, the view outside and the light. You can change it later.</p>
            </div>
        </header>}
        <div className="cc-worlds" role="list">
            {CORNER_WORLDS.map(w => (
                <button key={w.id} type="button" role="listitem" className={`cc-world ${current === w.id ? 'is-current' : ''}`} onClick={() => onPick(w.id)} aria-label={`${w.name}. ${w.line}`}>
                    <span className="cc-world-pic"><ShapePreview shape="corner" world={w} /></span>
                    <span className="cc-world-text"><strong>{w.name}</strong><span>{w.line}</span></span>
                </button>
            ))}
        </div>
    </div>
);
