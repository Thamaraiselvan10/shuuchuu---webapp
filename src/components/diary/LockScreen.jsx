import React, { useEffect, useRef, useState } from 'react';
import { Delete, KeyRound, ArrowLeft, ArrowRight } from '../icons';

/*
 * Diary lock screen (DIARY-1, redesigned as a "journal cover" in DIARY-10).
 * The lock is the cover of your closed diary: a code-drawn notebook with a ribbon and a clasp.
 * Right PIN: the clasp springs open, then the diary appears. Wrong PIN: a gentle shake.
 * PIN pad or keyboard (4 to 8 digits), or recovery code + new PIN.
 * onUnlock(pin, onVerified) and onRecover(code, newPin) resolve true/false.
 */

const OPEN_MS = 520;
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const DiaryCover = ({ state }) => (
    <svg className={`dy-cover is-${state}`} width="104" height="82" viewBox="0 0 150 118" aria-hidden="true" focusable="false">
        <ellipse className="dy-cover-shadow" cx="75" cy="110" rx="52" ry="5" />
        {/* pages peeking out on the right */}
        <path className="dy-cover-pages" d="M38 14 H112 C116 14 118 16 118 20 V96 C118 100 116 102 112 102 H38 Z" />
        <path className="dy-cover-pageline" d="M114 24 V92 M116 28 V88" />
        {/* the cover */}
        <rect className="dy-cover-face" x="28" y="10" width="84" height="94" rx="9" />
        <path className="dy-cover-spine" d="M28 19 C28 14 32 10 37 10 H44 V104 H37 C32 104 28 100 28 95 Z" />
        <path className="dy-cover-stitch" d="M48 18 V96" />
        {/* label on the cover */}
        <rect className="dy-cover-label" x="56" y="30" width="40" height="22" rx="5" />
        <path className="dy-cover-labelline" d="M63 38 H89 M66 45 H86" />
        {/* ribbon bookmark */}
        <path className="dy-cover-ribbon" d="M66 102 V114 L70 110 L74 114 V102" />
        {/* the strap and clasp across the right edge */}
        <g className="dy-cover-strap">
            <path className="dy-cover-band" d="M100 54 H124 C127 54 129 56 129 59 V67 C129 70 127 72 124 72 H100 Z" />
            <rect className="dy-cover-clasp" x="96" y="51" width="16" height="24" rx="5" />
            <circle className="dy-cover-hole" cx="104" cy="61" r="2.4" />
            <path className="dy-cover-hole" d="M104 62 V67" />
        </g>
    </svg>
);

const LockScreen = ({ onUnlock, onRecover, notice = '' }) => {
    const [pin, setPin] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [mode, setMode] = useState('pin'); // pin | recover
    const [code, setCode] = useState('');
    const [newPin, setNewPin] = useState('');
    const [newPin2, setNewPin2] = useState('');
    const [cover, setCover] = useState('shut'); // shut | wrong | open
    const [pressed, setPressed] = useState(null); // key lit by the keyboard
    const pressTimer = useRef(null);

    const flash = (k) => {
        setPressed(k);
        clearTimeout(pressTimer.current);
        pressTimer.current = setTimeout(() => setPressed(null), 140);
    };
    useEffect(() => () => clearTimeout(pressTimer.current), []);

    const submit = async (value = pin) => {
        if (value.length < 4 || busy) return;
        setBusy(true);
        const ok = await onUnlock(value, () => {
            setCover('open');
            return reducedMotion() ? 0 : OPEN_MS;
        });
        setBusy(false);
        if (!ok) {
            setError('That PIN didn\'t work. Try again.');
            setPin('');
            setCover('wrong');
            setTimeout(() => setCover(c => (c === 'wrong' ? 'shut' : c)), 480);
        }
    };

    const press = (d) => { setError(''); setPin(p => (p.length < 8 ? p + d : p)); };
    const back = () => setPin(p => p.slice(0, -1));

    useEffect(() => {
        if (mode !== 'pin') return undefined;
        const onKey = (e) => {
            if (e.target.closest?.('input, textarea')) return;
            if (/^\d$/.test(e.key)) { press(e.key); flash(e.key); }
            else if (e.key === 'Backspace') { back(); flash('del'); }
            else if (e.key === 'Enter') { e.preventDefault(); flash('go'); submit(); } // always Open, even when a key has focus
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });

    const recover = async (e) => {
        e.preventDefault();
        if (!/^\d{4,8}$/.test(newPin)) { setError('The new PIN needs 4 to 8 digits.'); return; }
        if (newPin !== newPin2) { setError('The two PINs don\'t match.'); return; }
        setBusy(true);
        const ok = await onRecover(code, newPin);
        setBusy(false);
        if (!ok) setError('That recovery code didn\'t work. Check it and try again.');
    };

    const slots = Math.max(4, pin.length);
    const ready = pin.length >= 4;

    return (
        <div className="dy-lock">
            <div className={`dy-lock-card is-${mode}`}>
                <DiaryCover state={mode === 'pin' ? cover : 'shut'} />
                {mode === 'pin' ? (
                    <>
                        <h2>Welcome back</h2>
                        {/* One line: the instruction, or the error in its place (nothing else moves) */}
                        {error
                            ? <p className="dy-lock-error" role="alert">{error}</p>
                            : <p className="dy-lock-sub">Type or tap your PIN to open your pages.</p>}
                        {notice && <p className="dy-lock-notice" role="status">{notice}</p>}
                        <div
                            className={`dy-pin-slots ${cover === 'wrong' ? 'is-wrong' : ''}`}
                            role="status" aria-label={pin.length ? `${pin.length} ${pin.length === 1 ? 'digit' : 'digits'} entered` : 'No digits entered'}
                        >
                            {Array.from({ length: slots }).map((_, i) => (
                                <span key={i} className={`${i < pin.length ? 'is-on' : ''} ${i === pin.length && !busy ? 'is-next' : ''}`} />
                            ))}
                        </div>
                        <div className="dy-pad" role="group" aria-label="PIN pad">
                            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => (
                                <button key={d} type="button" className={pressed === d ? 'is-pressed' : ''} onClick={() => press(d)}>{d}</button>
                            ))}
                            <button type="button" className={`is-quiet ${pressed === 'del' ? 'is-pressed' : ''}`} onClick={back} disabled={!pin.length} aria-label="Delete the last digit" title="Delete"><Delete size={18} /></button>
                            <button type="button" className={pressed === '0' ? 'is-pressed' : ''} onClick={() => press('0')}>0</button>
                            <button
                                type="button" className={`is-go ${ready ? 'is-ready' : ''} ${pressed === 'go' ? 'is-pressed' : ''}`}
                                onClick={() => submit()} disabled={!ready || busy}
                                aria-label="Open the diary" title={ready ? 'Open' : 'Enter at least 4 digits'}
                            >
                                {busy ? <span className="dy-go-spin" aria-hidden="true" /> : <ArrowRight size={20} strokeWidth={2.25} />}
                            </button>
                        </div>
                        <button type="button" className="dy-link" onClick={() => { setMode('recover'); setError(''); }}><KeyRound size={13} /> Forgot PIN? Use your recovery code</button>
                    </>
                ) : (
                    <form className="dy-recover" onSubmit={recover}>
                        <h2>Reset with your recovery code</h2>
                        <p>Enter the code you saved when you set up the lock, then choose a new PIN.</p>
                        <input className="gl-input dy-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" aria-label="Recovery code" autoFocus spellCheck={false} />
                        <div className="gl-form-row">
                            <input className="gl-input" type="password" inputMode="numeric" value={newPin} onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 8))} placeholder="New PIN" aria-label="New PIN" />
                            <input className="gl-input" type="password" inputMode="numeric" value={newPin2} onChange={(e) => setNewPin2(e.target.value.replace(/\D/g, '').slice(0, 8))} placeholder="Repeat new PIN" aria-label="Repeat new PIN" />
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
