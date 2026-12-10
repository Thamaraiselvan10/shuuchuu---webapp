import React, { useRef, useState } from 'react';
import { Check, ImagePlus, RotateCcw } from 'lucide-react';
import Modal from '../Modal';
import { useToast } from '../../context/ToastContext';
import { COVERS, resolveCover } from '../../data/goalCovers';
import { coverFromFile } from '../../utils/coverImage';
import { CoverScene } from './GoalCover';

/**
 * GOAL-5: pick a cover for a goal. Presets apply at once. "Upload your own image" resizes and compresses the file
 * here in the renderer, then shows it with a focal-point slider before it is saved.
 * onSave({ cover, cover_pos }) -> Promise. cover null means "use the default for this goal".
 */
const CoverPicker = ({ isOpen, onClose, goal, onSave }) => {
    const { showToast } = useToast();
    const fileRef = useRef(null);
    const [busy, setBusy] = useState(false);
    const [draft, setDraft] = useState(null); // { src, pos } while adjusting an uploaded picture
    const current = resolveCover(goal);

    const close = () => { setDraft(null); onClose(); };

    const apply = async (cover, pos) => {
        setBusy(true);
        try { await onSave({ cover, cover_pos: pos }); close(); } finally { setBusy(false); }
    };

    const onFile = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setBusy(true);
        try {
            const out = await coverFromFile(file);
            setDraft({ src: out.dataUrl, pos: 50 });
        } catch (err) {
            showToast(err?.message || 'That picture could not be used as a cover.', 'info');
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={close} title="Goal cover" size="lg">
            {draft ? (
                <div className="gl-cp">
                    <div className="gl-cp-preview">
                        <img src={draft.src} alt="Preview of your cover" style={{ objectPosition: `50% ${draft.pos}%` }} />
                    </div>
                    <label className="gl-cp-pos">
                        <span>Focal point: which part stays in view</span>
                        <input type="range" min="0" max="100" value={draft.pos} onChange={(e) => setDraft({ ...draft, pos: Number(e.target.value) })} aria-label="Vertical focal point" />
                    </label>
                    <div className="gl-cp-foot">
                        <button type="button" className="tk-btn tk-btn-ghost" onClick={() => setDraft(null)} disabled={busy}>Back</button>
                        <button type="button" className="tk-btn tk-btn-primary" onClick={() => apply(draft.src, draft.pos)} disabled={busy}>Use this image</button>
                    </div>
                </div>
            ) : (
                <div className="gl-cp">
                    <ul className="gl-cp-grid" role="list">
                        {COVERS.map((c) => {
                            const on = current.kind === 'preset' && current.chosen && current.id === c.id;
                            return (
                                <li key={c.id}>
                                    <button type="button" className={`gl-cp-item ${on ? 'is-on' : ''}`} aria-pressed={on} aria-label={`${c.label} cover`} disabled={busy} onClick={() => apply(`preset:${c.id}`, null)}>
                                        <span className="gl-cp-thumb"><CoverScene id={c.id} />{on && <span className="gl-cp-check"><Check size={13} strokeWidth={3} /></span>}</span>
                                        <span className="gl-cp-name">{c.label}</span>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                    <div className="gl-cp-foot">
                        <button type="button" className="tk-btn tk-btn-ghost" onClick={() => apply(null, null)} disabled={busy || (current.kind === 'preset' && !current.chosen)}>
                            <RotateCcw size={14} /> Remove cover
                        </button>
                        <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} data-testid="cover-file" />
                        <button type="button" className="tk-btn tk-btn-primary" onClick={() => fileRef.current?.click()} disabled={busy}>
                            <ImagePlus size={14} /> Upload your own image
                        </button>
                    </div>
                    <p className="gl-hint">Pictures are shrunk on this PC and kept with the goal. Remove cover goes back to the one picked for you.</p>
                </div>
            )}
        </Modal>
    );
};

export default CoverPicker;
