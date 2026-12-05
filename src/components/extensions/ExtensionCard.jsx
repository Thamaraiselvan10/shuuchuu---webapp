import React from 'react';
import { Check, ChevronRight } from 'lucide-react';

/** One extension on a shelf. The only action is the private "I'd use this" toggle (EXT-1). */
const ExtensionCard = ({ ext, interested, onToggle, onOpen }) => {
    const Icon = ext.icon;
    return (
        <li className={`ex-card ${interested ? 'is-interested' : ''}`}>
            <div className="ex-card-top">
                <span className="ex-icon" aria-hidden="true"><Icon size={20} /></span>
                <span className="ex-badge">Coming soon</span>
            </div>
            <h3 className="ex-name">{ext.name}</h3>
            <p className="ex-promise">{ext.promise}</p>

            <div className="ex-plugs" aria-label="Plugs into">
                <span className="ex-plugs-label">Plugs into</span>
                {ext.plugsInto.map(p => <span key={p} className="ex-chip">{p}</span>)}
            </div>

            <ul className="ex-features">
                {ext.features.map(f => <li key={f}>{f}</li>)}
            </ul>

            <div className="ex-card-foot">
                <button type="button" role="switch" aria-checked={interested} className={`ex-use ${interested ? 'is-on' : ''}`} onClick={() => onToggle(ext.id)}>
                    <span className="ex-use-box" aria-hidden="true">{interested && <Check size={12} strokeWidth={3} />}</span>
                    I'd use this
                </button>
                <button type="button" className="ex-see" onClick={() => onOpen(ext)}>See what it adds <ChevronRight size={14} /></button>
            </div>
        </li>
    );
};

export default ExtensionCard;
