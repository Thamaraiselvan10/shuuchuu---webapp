import React from 'react';
import { Check, ChevronRight } from '../icons';

/**
 * One extension on a shelf (EXT-1, redesigned minimal): icon, name, one promise, where it plugs in as a single quiet line.
 * The whole card opens the detail sheet (features, preview). The only action is the private "I'd use this" toggle.
 */
const ExtensionCard = ({ ext, interested, onToggle, onOpen }) => {
    const Icon = ext.icon;
    return (
        <li
            className={`ex-card ${interested ? 'is-interested' : ''}`}
            onClick={(e) => { if (!e.target.closest('button')) onOpen(ext); }}
        >
            <div className="ex-card-head">
                <span className="ex-icon" aria-hidden="true"><Icon size={20} /></span>
                <span className="ex-card-title">
                    <h3 className="ex-name">{ext.name}</h3>
                    <span className="ex-soon">Coming soon</span>
                </span>
            </div>
            <p className="ex-promise">{ext.promise}</p>
            <p className="ex-where">Works with {ext.plugsInto.join(', ')}</p>
            <div className="ex-card-foot">
                <button type="button" role="switch" aria-checked={interested} className={`ex-use ${interested ? 'is-on' : ''}`} onClick={() => onToggle(ext.id)}>
                    {interested ? <Check size={13} strokeWidth={3} /> : null}
                    I'd use this
                </button>
                <button type="button" className="ex-see" onClick={() => onOpen(ext)}>Details <ChevronRight size={14} /></button>
            </div>
        </li>
    );
};

export default ExtensionCard;
