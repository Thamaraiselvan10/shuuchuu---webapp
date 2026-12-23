import React from 'react';
import { Calendar, Check, CheckSquare, ChevronRight, FileText, Heart, Plus, Repeat, Target, Trophy } from '../icons';

/* Where an extension plugs in, as the same icons the sidebar uses (titles say the name). */
const SECTION_ICON = { Tasks: CheckSquare, Calendar, Goals: Target, Habits: Repeat, Notes: FileText, Wellness: Heart, Momentum: Trophy };

/**
 * EXT-3: one extension as a compact tile. Its own colour, the name, one promise, "works with" as small section icons,
 * the private "I'd use this" toggle and Details. The whole tile opens the detail sheet.
 */
const ExtensionCard = ({ ext, shelfLabel, interested, onToggle, onOpen }) => {
    const Icon = ext.icon;
    return (
        <li
            className={`ex-tile ${interested ? 'is-interested' : ''}`}
            style={{ '--ex-hue': ext.hue }}
            onClick={(e) => { if (!e.target.closest('button')) onOpen(ext); }}
        >
            <div className="ex-tile-top">
                <span className="ex-tile-icon" aria-hidden="true"><Icon size={22} /></span>
                <span className="ex-tile-works" aria-label={`Works with ${ext.plugsInto.join(', ')}`}>
                    {ext.plugsInto.map(p => {
                        const S = SECTION_ICON[p];
                        return S ? <span key={p} className="ex-tile-work" title={`Works with ${p}`}><S size={13} /></span> : null;
                    })}
                </span>
            </div>
            {shelfLabel && <span className="ex-tile-shelf">{shelfLabel}</span>}
            <h3 className="ex-tile-name">{ext.name}</h3>
            <p className="ex-tile-promise">{ext.promise}</p>
            <div className="ex-tile-foot">
                <button type="button" role="switch" aria-checked={interested} className={`ex-use ${interested ? 'is-on' : ''}`} onClick={() => onToggle(ext.id)}>
                    {interested ? <Check size={13} strokeWidth={3} /> : <Plus size={13} strokeWidth={2.5} />}
                    I'd use this
                </button>
                <button type="button" className="ex-see" onClick={() => onOpen(ext)}>Details <ChevronRight size={14} /></button>
            </div>
        </li>
    );
};

export default ExtensionCard;
