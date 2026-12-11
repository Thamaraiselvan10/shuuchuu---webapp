import React, { useState } from 'react';
import { Check, Leaf } from 'lucide-react';
import Modal from '../Modal';
import { useGrove } from '../../context/GroveContext';
import { groveService, profileLeafTarget } from '../../services/groveService';
import { LEAF_WORDS, LEAF_WORD_IDS } from '../../utils/groveRules';

/*
 * Leaves (SOC-7): one-tap kindness with four preset words, no free text. One per thing: once sent, the button says "Sent"
 * and pressing it again changes nothing. Offline, the leaf waits on this PC ("Will send when you're online") and goes out
 * on reconnect. If the friend turned leaves off, it is dropped quietly: you still see "Sent". No coins (D-30).
 * Brief: docs/phase-one/briefs/friends.md
 */

/** The four words in a small dialog. Opened from the PersonRow menu and from the PersonCard button. */
export const LeafPicker = ({ person, isOpen, onClose, kind = 'profile', targetId }) => {
    const grove = useGrove();
    const target = targetId || profileLeafTarget();
    const [state, setState] = useState(null);           // null | 'sent' | 'queued'
    const [busy, setBusy] = useState(false);
    const already = state || (person && groveService.leafSent(person.userId, kind, target) ? 'sent' : null);
    const close = () => { setState(null); onClose(); };

    const send = async (word) => {
        if (busy || already || !person) return;
        setBusy(true);
        const out = await grove.sendLeaf(person, word, { kind, targetId: target });
        setBusy(false);
        if (out?.ok) setState(out.state === 'queued' ? 'queued' : 'sent');
    };

    return (
        <Modal isOpen={isOpen && Boolean(person)} onClose={close} title={person ? `Send ${person.name} a leaf` : 'Send a leaf'} size="sm">
            <div className="gv-leaf" data-testid="leaf-picker">
                {already ? (
                    <p className="gv-leaf-done" role="status" data-testid="leaf-done">
                        <Check size={16} /> {already === 'queued' ? "Will send when you're online." : 'Sent'}
                    </p>
                ) : (
                    <>
                        <p className="gv-note">One kind word. {person?.name} sees it in their bell.</p>
                        <div className="gv-leaf-words">
                            {LEAF_WORD_IDS.map((w) => (
                                <button key={w} type="button" className="tk-btn tk-btn-soft" disabled={busy} onClick={() => send(w)}>{LEAF_WORDS[w]}</button>
                            ))}
                        </div>
                    </>
                )}
                <div className="gv-row"><button type="button" className="tk-btn tk-btn-ghost" onClick={close}>{already ? 'Done' : 'Cancel'}</button></div>
            </div>
        </Modal>
    );
};

/** "Send a leaf" on a person card. Becomes "Sent" (or "Waiting to send") for the same day; a second press only reopens the note. */
export const LeafButton = ({ person }) => {
    const [open, setOpen] = useState(false);
    const [, bump] = useState(0);
    const sent = groveService.leafSent(person.userId, 'profile', profileLeafTarget());
    return (
        <>
            <button type="button" className="tk-btn tk-btn-soft" data-testid="leaf-button" onClick={() => setOpen(true)}>
                {sent ? <><Check size={14} /> Sent</> : <><Leaf size={14} /> Send a leaf</>}
            </button>
            <LeafPicker person={person} isOpen={open} onClose={() => { setOpen(false); bump((n) => n + 1); }} />
        </>
    );
};
