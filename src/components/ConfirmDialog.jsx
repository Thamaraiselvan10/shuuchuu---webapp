import React, { useEffect, useId, useRef, useState } from 'react';
import { Trash2, HelpCircle } from 'lucide-react';
import Modal from './Modal';
import './tasks/tasks.css';
import './goals/goals.css';
import './ConfirmDialog.css';

/*
 * The one confirmation dialog (UI-1, docs/phase-one/briefs/dialogs.md).
 * Used through useConfirm() (context/ConfirmContext.jsx). Costly actions only:
 * small, reversible ones use an Undo toast (utils/undo.js).
 *
 * options: title, body (string or node), tone 'danger' | 'neutral', confirmLabel, cancelLabel,
 *   alternative { label, onSelect(value?), choices?: [{ value, label }], choiceLabel?, choicePlaceholder? },
 *   alternatives [alternative, ...] (several gentler paths, e.g. "This event" / "This and following"),
 *   typeToConfirm (a word the person must type before the confirm button works).
 *
 * Focus starts on the safe button (or the typing field). Enter never confirms a danger action:
 * the confirm button is never the default focus, and the dialog has no Enter handler of its own.
 */
const ConfirmDialog = ({ options, onResult }) => {
    const {
        title, body, tone = 'neutral', confirmLabel = 'Confirm', cancelLabel = 'Cancel',
        alternative = null, alternatives = null, typeToConfirm = null,
    } = options;
    const alts = (alternatives || (alternative ? [alternative] : [])).filter(Boolean);
    const picker = alts.find(a => a.choices?.length) || null;
    const uid = useId();
    const titleId = `confirm-title-${uid}`;
    const bodyId = `confirm-body-${uid}`;
    const cancelRef = useRef(null);
    const typeRef = useRef(null);
    const [typed, setTyped] = useState('');
    const [choice, setChoice] = useState('');

    useEffect(() => { setTyped(''); setChoice(''); }, [options]);

    const danger = tone === 'danger';
    const typedOk = !typeToConfirm || typed.trim().toLowerCase() === String(typeToConfirm).toLowerCase();
    const hasChoices = Boolean(picker);

    const done = (value) => onResult(value);
    const pickAlternative = (alt) => {
        alt.onSelect?.(alt === picker ? choice : undefined);
        done(false);
    };

    return (
        <Modal
            isOpen
            onClose={() => done(false)}
            size="sm"
            hideHeader
            labelledBy={titleId}
            initialFocus={typeToConfirm ? typeRef : cancelRef}
            className="cf-modal"
        >
            <div className="cf" aria-describedby={body ? bodyId : undefined}>
                <span className={`cf-icon ${danger ? 'is-danger' : ''}`} aria-hidden="true">
                    {danger ? <Trash2 size={18} /> : <HelpCircle size={18} />}
                </span>
                <div className="cf-text">
                    <h2 id={titleId} className="cf-title">{title}</h2>
                    {body && <div id={bodyId} className="cf-body">{body}</div>}
                </div>

                {typeToConfirm && (
                    <label className="cf-type">
                        <span>Type <strong>{typeToConfirm}</strong> to continue</span>
                        <input
                            ref={typeRef}
                            className="gl-input"
                            value={typed}
                            onChange={(e) => setTyped(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
                            autoComplete="off"
                            spellCheck={false}
                        />
                    </label>
                )}

                {hasChoices && (
                    <label className="cf-type">
                        <span>{picker.choiceLabel || 'Move to'}</span>
                        <select className="gl-input" value={choice} onChange={(e) => setChoice(e.target.value)}>
                            <option value="">{picker.choicePlaceholder || 'Choose one'}</option>
                            {picker.choices.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                        </select>
                    </label>
                )}

                <div className="cf-actions">
                    {alts.map(alt => (
                        <button
                            key={alt.label}
                            type="button"
                            className="tk-btn tk-btn-soft"
                            onClick={() => pickAlternative(alt)}
                            disabled={alt === picker && !choice}
                        >
                            {alt.label}
                        </button>
                    ))}
                    <button ref={cancelRef} type="button" className="tk-btn tk-btn-ghost" onClick={() => done(false)}>
                        {cancelLabel}
                    </button>
                    <button
                        type="button"
                        className={`tk-btn ${danger ? 'tk-btn-danger' : 'tk-btn-primary'}`}
                        onClick={() => done(true)}
                        disabled={!typedOk}
                    >
                        {confirmLabel}
                    </button>
                </div>
            </div>
        </Modal>
    );
};

export default ConfirmDialog;
