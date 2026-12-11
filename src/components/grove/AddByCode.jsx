import React, { useRef, useState } from 'react';
import { Check, WifiOff } from 'lucide-react';
import Modal from '../Modal';
import { social } from '../../platform';
import { normalizeCode, typingCode } from '../../utils/groveRules';
import { GroveFace } from './GroveParts';

/*
 * Add a friend by grove code (SOC-4). One input that takes SHU-7K3M-QX9P, 7K3MQX9P or lowercase (O becomes 0, I and L become 1).
 * The result shows name and face only, then [Grow with]. Not found, rate limited and offline each have a plain sentence.
 * Brief: docs/phase-one/briefs/friends.md Section 6.2
 */

const AddByCode = ({ isOpen, onClose, onGrow, offline }) => {
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [found, setFound] = useState(null);   // { userId, name, avatar, relation }
    const [done, setDone] = useState('');       // 'accepted' | 'pending' once asked
    const inputRef = useRef(null);

    const reset = () => { setText(''); setError(''); setFound(null); setDone(''); setBusy(false); };
    const close = () => { reset(); onClose(); };
    const valid = normalizeCode(text) !== null;

    const find = async (e) => {
        e.preventDefault();
        if (!valid || busy) return;
        setBusy(true); setError(''); setFound(null); setDone('');
        const out = await social.findByCode(text);
        setBusy(false);
        if (out?.ok) setFound(out.person);
        else setError(out?.error?.message || 'Could not look that up. Try again in a moment.');
    };

    const grow = async () => {
        if (!found || busy) return;
        setBusy(true);
        const out = await onGrow(found);
        setBusy(false);
        if (out?.ok) setDone(out.status === 'accepted' ? 'accepted' : 'pending');
        else setError(out?.error?.message || 'That did not work. Try again in a moment.');
    };

    const already = found && (found.relation === 'accepted' || found.relation === 'pending');

    return (
        <Modal isOpen={isOpen} onClose={close} title="Add a friend by grove code" size="sm" initialFocus={inputRef}>
            <form className="gv-add" onSubmit={find} data-testid="grove-add">
                <label className="gv-field">
                    <span>Their grove code</span>
                    <input
                        ref={inputRef} className="tk-input gv-code-input" value={text} placeholder="SHU-7K3M-QX9P" autoComplete="off" spellCheck={false}
                        aria-label="Their grove code" onChange={(e) => { setText(typingCode(e.target.value)); setError(''); setFound(null); setDone(''); }}
                    />
                </label>
                {offline && <p className="gv-note" role="status"><WifiOff size={13} /> You&apos;re offline. Adding a friend needs the internet; everything else works as usual.</p>}
                {error && <p className="gv-error" role="alert" data-testid="grove-add-error">{error}</p>}

                {found && (
                    <div className="gv-card gv-result" data-testid="grove-add-result">
                        <GroveFace value={found.avatar} name={found.name} size={44} />
                        <div className="gv-result-main"><strong>{found.name}</strong>
                            {done === 'accepted' && <span><Check size={13} /> You&apos;re growing with {found.name} now.</span>}
                            {done === 'pending' && <span>Requested. {found.name} chooses whether to say yes.</span>}
                            {!done && found.relation === 'accepted' && <span>You already grow with {found.name}.</span>}
                            {!done && found.relation === 'pending' && <span>Requested. Waiting for {found.name}.</span>}
                        </div>
                        {!done && !already && <button type="button" className="tk-btn tk-btn-primary" onClick={grow} disabled={busy || offline}>Grow with</button>}
                    </div>
                )}

                <div className="gv-row gv-add-actions">
                    {done || already ? (
                        <button type="button" className="tk-btn tk-btn-primary" onClick={close}>Done</button>
                    ) : (
                        <>
                            <button type="button" className="tk-btn tk-btn-ghost" onClick={close}>Cancel</button>
                            <button type="submit" className="tk-btn tk-btn-soft" disabled={!valid || busy || offline}>{busy && !found ? 'Looking…' : 'Find'}</button>
                        </>
                    )}
                </div>
            </form>
        </Modal>
    );
};

export default AddByCode;
