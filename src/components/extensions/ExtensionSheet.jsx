import React from 'react';
import { Check } from '../icons';
import Modal from '../Modal';

/** Detail sheet: what the extension adds, a simple mock of how it would look, and the same toggle. */
const ExtensionSheet = ({ ext, interested, onToggle, onClose }) => {
    if (!ext) return null;
    const Icon = ext.icon;
    return (
        <Modal isOpen onClose={onClose} title={ext.name} maxWidth="560px">
            <div className="ex-sheet" style={{ "--ex-hue": ext.hue }}>
                <p className="ex-sheet-lede"><span className="ex-icon" aria-hidden="true"><Icon size={18} /></span>{ext.promise}</p>
                <p className="ex-sheet-detail">{ext.detail}</p>

                <div className="ex-mock" role="img" aria-label={`A mock preview of ${ext.name}. It is not working yet.`}>
                    <div className="ex-mock-bar"><i /><i /><i /><span>{ext.mock.title}</span><em>Preview</em></div>
                    <ul>
                        {ext.mock.rows.map(([a, b]) => <li key={a}><span>{a}</span><strong>{b}</strong></li>)}
                    </ul>
                </div>

                <div className="ex-plugs">
                    <span className="ex-plugs-label">Plugs into</span>
                    {ext.plugsInto.map(p => <span key={p} className="ex-chip">{p}</span>)}
                </div>

                <div className="ex-sheet-foot">
                    <span className="ex-badge">Coming soon</span>
                    <button type="button" role="switch" aria-checked={interested} className={`ex-use ${interested ? 'is-on' : ''}`} onClick={() => onToggle(ext.id)}>
                        <span className="ex-use-box" aria-hidden="true">{interested && <Check size={12} strokeWidth={3} />}</span>
                        I'd use this
                    </button>
                </div>
            </div>
        </Modal>
    );
};

export default ExtensionSheet;
