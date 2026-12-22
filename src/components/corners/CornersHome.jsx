import React from 'react';
import { Copy, Pencil, Plus, Trash2 } from '../icons';
import ActionMenu from '../ActionMenu';
import { cornerWorld } from '../../data/cornerWorlds';
import { cornerShape } from '../../data/cornerShapes';

/*
 * My corners (GAME-7): one card per room, with the picture saved the last time it was open (or the world's colours until
 * there is one), its name and world, and a "..." menu. "New corner" starts the world pick.
 */

const Pic = ({ corner, thumb }) => {
    const w = cornerWorld(corner.world);
    return thumb
        ? <img src={thumb} alt={`${corner.name || 'Your corner'}, as you left it`} draggable={false} />
        : (
            <span className="cc-pic-fallback" style={{ '--wall': w.wall, '--wall2': w.wall2, '--floor': w.floor, '--trim': w.trim }} aria-hidden="true">
                <i />
            </span>
        );
};

export const CornersHome = ({ corners, thumbs, onOpen, onNew, onRename, onDuplicate, onDelete }) => (
    <div className="cc-page">
        <header className="cc-pagehead">
            <div>
                <h2>My corners</h2>
                <p>{corners.length === 1 ? 'One room, waiting for you.' : `${corners.length} rooms, all saved as you go.`}</p>
            </div>
            <button type="button" className="tk-btn tk-btn-primary" onClick={onNew}><Plus size={15} /> New corner</button>
        </header>
        <div className="cc-corners">
            {corners.map(c => {
                const w = cornerWorld(c.world);
                const s = cornerShape(c.shape);
                const name = c.name || 'My corner';
                return (
                    <article key={c.id} className="cc-corner" aria-label={name}>
                        <button type="button" className="cc-corner-pic" onClick={() => onOpen(c.id)} aria-label={`Open ${name}`}>
                            <Pic corner={c} thumb={thumbs[c.id]} />
                        </button>
                        <div className="cc-corner-body">
                            <div className="cc-corner-text">
                                <strong title={name}>{name}</strong>
                                <span>{w.name} · {s.name}</span>
                            </div>
                            <ActionMenu label={`More for ${name}`} items={[
                                { label: 'Open', onSelect: () => onOpen(c.id) },
                                { label: 'Rename', icon: <Pencil size={15} />, onSelect: () => onRename(c) },
                                { label: 'Duplicate', icon: <Copy size={15} />, onSelect: () => onDuplicate(c) },
                                'divider',
                                { label: 'Delete', icon: <Trash2 size={15} />, danger: true, onSelect: () => onDelete(c) },
                            ]} />
                        </div>
                    </article>
                );
            })}
            <button type="button" className="cc-corner cc-corner-new" onClick={onNew}>
                <span className="cc-new-plus"><Plus size={26} /></span>
                <strong>New corner</strong>
                <span>Pick a world and a room</span>
            </button>
        </div>
    </div>
);
