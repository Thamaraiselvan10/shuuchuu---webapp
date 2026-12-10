import React, { useEffect, useState } from 'react';
import { Lock, Delete, KeyRound, ArrowLeft } from 'lucide-react';

/*
 * Diary lock screen (DIARY-1). PIN pad, or recovery code + new PIN.
 * onUnlock(pin) and onRecover(code, newPin) resolve true/false.
 */
const LockScreen = ({ onUnlock, onRecover, notice = '' }) => {
    const [pin, setPin] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [mode, setMode] = useState('pin'); // pin | recover
    const [code, setCode] = useState('');
    const [newPin, setNewPin] = useState('');
    const [newPin2, setNewPin2] = useState('');

    const submit = async (value = pin) => {
        if (value.length < 4 || busy) return;
        setBusy(true);
        const ok = await onUnlock(value);
        setBusy(false);
        if (!ok) { setError('That PIN didn\'t work. Try again.'); setPin(''); }
    };

    useEffect(() => {
        if (mode !== 'pin') return undefined;
        const onKey = (e) => {
            if (/^\d$/.test(e.key)) { setError(''); setPin(p => (p.length < 8 ? p + e.key : p)); }
            else if (e.key === 'Backspace') setPin(p => p.slice(0, -1));
            else if (e.key === 'Enter') submit();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });

    const press = (d) => { setError(''); setPin(p => (p.length < 8 ? p + d : p)); };

    const recover = async (e) => {
        e.preventDefault();
        if (!/^\d{4,8}$/.test(newPin)) { setError('The new PIN needs 4 to 8 digits.'); return; }
        if (newPin !== newPin2) { setError('The two PINs don\'t match.'); return; }
        setBusy(true);
        const ok = await onRecover(code, newPin);
        setBusy(false);
        if (!ok) setError('That recovery code didn\'t work. Check it and try again.');
    };

    return (
        <div className="dy-lock">
            <div className="dy-lock-card">
                <span className="dy-lock-icon"><Lock size={26} /></span>
                {mode === 'pin' ? (
                    <>
                        <h2>Your diary is locked</h2>
                        <p>Enter your PIN to open it.</p>
                        {notice && <p className="dy-lock-notice" role="status">{notice}</p>}
                        <div className="dy-pin-dots" aria-label={`${pin.length} digits entered`}>
                            {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => <span key={i} className={i < pin.length ? 'is-on' : ''} />)}
                        </div>
                        {error && <p className="dy-lock-error" role="alert">{error}</p>}
                        <div className="dy-pad">
                            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => (
                                <button key={d} type="button" onClick={() => press(d)}>{d}</button>
                            ))}
                            <button type="button" onClick={() => setPin(p => p.slice(0, -1))} aria-label="Delete"><Delete size={18} /></button>
                            <button type="button" onClick={() => press('0')}>0</button>
                            <button type="button" className="is-go" onClick={() => submit()} disabled={pin.length < 4 || busy}>{busy ? '…' : 'Open'}</button>
                        </div>
                        <button type="button" className="dy-link" onClick={() => { setMode('recover'); setError(''); }}><KeyRound size={13} /> Forgot PIN? Use your recovery code</button>
                    </>
                ) : (
                    <form className="dy-recover" onSubmit={recover}>
                        <h2>Reset with recovery code</h2>
                        <p>Enter the code you saved when you set up the lock, then choose a new PIN.</p>
                        <input className="gl-input dy-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" autoFocus spellCheck={false} />
                        <div className="gl-form-row">
                            <input className="gl-input" type="password" inputMode="numeric" value={newPin} onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 8))} placeholder="New PIN" />
                            <input className="gl-input" type="password" inputMode="numeric" value={newPin2} onChange={(e) => setNewPin2(e.target.value.replace(/\D/g, '').slice(0, 8))} placeholder="Repeat new PIN" />
                        </div>
                        {error && <p className="dy-lock-error" role="alert">{error}</p>}
                        <div className="gl-confirm-actions">
                            <button type="button" className="tk-btn tk-btn-ghost" onClick={() => { setMode('pin'); setError(''); }}><ArrowLeft size={14} /> Back</button>
                            <button type="submit" className="tk-btn tk-btn-primary" disabled={busy || !code.trim()}>{busy ? 'Checking…' : 'Reset PIN and open'}</button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
};

export default LockScreen;
