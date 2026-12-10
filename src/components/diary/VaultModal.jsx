import React, { useEffect, useState } from 'react';
import { ShieldCheck, Copy, Check, Lock } from 'lucide-react';
import Modal from '../Modal';

/*
 * Set up the privacy lock (PIN -> recovery code), or manage it
 * (change PIN, auto-lock minutes, turn off).
 * Setup: onCreate(pin) resolves the recovery code; onDone() after the user saved it.
 */
export const VaultSetup = ({ isOpen, onClose, onCreate, onDone }) => {
    const [step, setStep] = useState(0);
    const [pin, setPin] = useState('');
    const [pin2, setPin2] = useState('');
    const [code, setCode] = useState('');
    const [saved, setSaved] = useState(false);
    const [copied, setCopied] = useState(false);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        setStep(0); setPin(''); setPin2(''); setCode(''); setSaved(false); setCopied(false); setError(''); setBusy(false);
    }, [isOpen]);

    const create = async (e) => {
        e.preventDefault();
        if (!/^\d{4,8}$/.test(pin)) { setError('Use 4 to 8 digits.'); return; }
        if (pin !== pin2) { setError('The two PINs don\'t match.'); return; }
        setBusy(true);
        const c = await onCreate(pin);
        setBusy(false);
        setCode(c);
        setStep(2);
    };

    const copy = async () => {
        try { await navigator.clipboard.writeText(code); setCopied(true); } catch { /* clipboard blocked */ }
    };

    return (
        <Modal isOpen={isOpen} onClose={step === 2 ? () => {} : onClose} title="Protect your diary" maxWidth="500px">
            <div className="gl-form dy-vault">
                {step === 0 && (
                    <>
                        <span className="dy-vault-icon"><ShieldCheck size={28} /></span>
                        <p className="gl-lead">A PIN locks the diary, and your entries are <strong>encrypted</strong> on this computer. Even someone who copies the app's files can't read them.</p>
                        <ul className="dy-vault-points">
                            <li>It locks itself after a few quiet minutes and when you minimize the app.</li>
                            <li>You'll get a <strong>recovery code</strong> once. Keep it somewhere safe.</li>
                            <li>If you lose both the PIN and the code, the entries can't be recovered. That is what makes it private.</li>
                        </ul>
                        <div className="gl-confirm-actions">
                            <button type="button" className="tk-btn tk-btn-ghost" onClick={onClose}>Not now</button>
                            <button type="button" className="tk-btn tk-btn-primary" onClick={() => setStep(1)}><Lock size={14} /> Choose a PIN</button>
                        </div>
                    </>
                )}
                {step === 1 && (
                    <form onSubmit={create} className="gl-form">
                        <p className="gl-lead">Choose a PIN (4 to 8 digits).</p>
                        <div className="gl-form-row">
                            <input className="gl-input dy-pin-input" type="password" inputMode="numeric" autoFocus value={pin}
                                onChange={(e) => { setError(''); setPin(e.target.value.replace(/\D/g, '').slice(0, 8)); }} placeholder="PIN" aria-label="PIN" />
                            <input className="gl-input dy-pin-input" type="password" inputMode="numeric" value={pin2}
                                onChange={(e) => { setError(''); setPin2(e.target.value.replace(/\D/g, '').slice(0, 8)); }} placeholder="Repeat PIN" aria-label="Repeat PIN" />
                        </div>
                        {error && <p className="dy-lock-error" role="alert">{error}</p>}
                        <div className="gl-confirm-actions">
                            <button type="button" className="tk-btn tk-btn-ghost" onClick={() => setStep(0)}>Back</button>
                            <button type="submit" className="tk-btn tk-btn-primary" disabled={busy || pin.length < 4}>{busy ? 'Encrypting…' : 'Lock my diary'}</button>
                        </div>
                    </form>
                )}
                {step === 2 && (
                    <>
                        <p className="gl-lead">Your recovery code. It's shown <strong>only this once</strong>.</p>
                        <div className="dy-code-box">
                            <code>{code}</code>
                            <button type="button" className="tk-btn tk-btn-ghost" onClick={copy}>{copied ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy</>}</button>
                        </div>
                        <p className="gl-hint">Write it on paper or save it in a password manager. Anyone with this code can reset your PIN.</p>
                        <label className="cl-check"><input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} /> I saved my recovery code somewhere safe</label>
                        <div className="gl-confirm-actions">
                            <button type="button" className="tk-btn tk-btn-primary" disabled={!saved} onClick={onDone}>Done</button>
                        </div>
                    </>
                )}
            </div>
        </Modal>
    );
};

/** DIARY-8: "Enter the PIN from your other device" (adopt the synced vault). Used in the banner and the can't-open panel. */
export const SyncedPinForm = ({ onAdopt, hint = '' }) => {
    const [pin, setPin] = useState('');
    const [msg, setMsg] = useState('');
    const [busy, setBusy] = useState(false);
    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        const done = await onAdopt(pin);
        setBusy(false);
        if (!done) { setMsg('That is not the PIN from your other devices.'); setPin(''); }
    };
    return (
        <form className="dy-synced-pin" onSubmit={submit}>
            {hint && <p className="dy-hint">{hint}</p>}
            <input className="gl-input" type="password" inputMode="numeric" value={pin} aria-label="PIN from your other device"
                onChange={(e) => { setMsg(''); setPin(e.target.value.replace(/\D/g, '').slice(0, 8)); }} placeholder="PIN from your other device" />
            <button type="submit" className="tk-btn tk-btn-soft" disabled={pin.length < 4 || busy}>Enter the PIN from your other device</button>
            {msg && <span className="dy-lock-error" role="alert">{msg}</span>}
        </form>
    );
};

export const VaultSettings = ({ isOpen, onClose, autoLock, onAutoLock, onChangePin, onTurnOff, syncedVault = false, onAdoptSynced }) => {
    const [pin, setPin] = useState('');
    const [pin2, setPin2] = useState('');
    const [msg, setMsg] = useState('');
    const [confirmOff, setConfirmOff] = useState(false);
    const [syncPin, setSyncPin] = useState('');
    const [syncMsg, setSyncMsg] = useState('');
    useEffect(() => { if (isOpen) { setPin(''); setPin2(''); setMsg(''); setConfirmOff(false); setSyncPin(''); setSyncMsg(''); } }, [isOpen]);

    const adopt = async (e) => {
        e.preventDefault();
        const done = await onAdoptSynced(syncPin);
        if (!done) setSyncMsg('That is not the PIN from your other devices.');
    };

    const change = async (e) => {
        e.preventDefault();
        if (!/^\d{4,8}$/.test(pin)) { setMsg('Use 4 to 8 digits.'); return; }
        if (pin !== pin2) { setMsg('The two PINs don\'t match.'); return; }
        await onChangePin(pin);
        setPin(''); setPin2('');
        setMsg('PIN changed. Your recovery code still works.');
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Diary privacy" maxWidth="480px">
            <div className="gl-form">
                {syncedVault && (
                    <form className="gl-field" onSubmit={adopt} data-testid="diary-synced-vault">
                        <span className="gl-label">This PC has its own diary PIN</span>
                        <p className="gl-hint">Your other devices use a different PIN, so entries from them stay locked here. Enter that PIN to use it on this PC too. Your entries here are kept and locked again with it.</p>
                        <input className="gl-input" type="password" inputMode="numeric" value={syncPin} onChange={(e) => setSyncPin(e.target.value.replace(/\D/g, '').slice(0, 8))} placeholder="PIN from your other devices" />
                        <button type="submit" className="tk-btn tk-btn-ghost" disabled={syncPin.length < 4}>Use that PIN here</button>
                        {syncMsg && <p className="gl-hint">{syncMsg}</p>}
                    </form>
                )}
                <div className="gl-field">
                    <label className="gl-label" htmlFor="dy-autolock">Lock automatically after</label>
                    <select id="dy-autolock" className="gl-input" value={autoLock} onChange={(e) => onAutoLock(Number(e.target.value))}>
                        {[1, 2, 5, 10, 15, 30].map(m => <option key={m} value={m}>{m} minute{m === 1 ? '' : 's'} without activity</option>)}
                    </select>
                    <p className="gl-hint">It also locks when you minimize or hide the app.</p>
                </div>
                <form className="gl-field" onSubmit={change}>
                    <span className="gl-label">Change PIN</span>
                    <div className="gl-form-row">
                        <input className="gl-input" type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))} placeholder="New PIN" />
                        <input className="gl-input" type="password" inputMode="numeric" value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, '').slice(0, 8))} placeholder="Repeat" />
                    </div>
                    <button type="submit" className="tk-btn tk-btn-ghost" disabled={pin.length < 4}>Change PIN</button>
                    {msg && <p className="gl-hint">{msg}</p>}
                </form>
                <div className="gl-field dy-danger-zone">
                    <span className="gl-label">Turn off protection</span>
                    <p className="gl-hint">Removes the PIN and stores your entries without encryption again.</p>
                    {confirmOff ? (
                        <div className="gl-confirm-actions">
                            <button type="button" className="tk-btn tk-btn-ghost" onClick={() => setConfirmOff(false)}>Keep protection</button>
                            <button type="button" className="tk-btn gl-btn-danger" onClick={onTurnOff}>Turn off and decrypt</button>
                        </div>
                    ) : (
                        <button type="button" className="tk-btn tk-btn-ghost cl-danger-text" onClick={() => setConfirmOff(true)}>Turn off…</button>
                    )}
                </div>
            </div>
        </Modal>
    );
};
