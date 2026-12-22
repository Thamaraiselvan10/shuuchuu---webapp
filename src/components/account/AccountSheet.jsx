import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Check, Eye, EyeOff } from '../icons';
import Modal from '../Modal';
import { auth } from '../../platform';
import { CODE_LENGTH, MIN_PASSWORD, STRENGTH_TEXT, clock, digitsOnly, isEmail, passwordStrength } from './accountRules';
import './account.css';

/*
 * Account sheet (AUTH-1). One calm card for: Sign in, Create account, Enter code, Forgot password
 * (email, code, new password) and the signed-in view. Codes, not links (a link cannot open a desktop app reliably).
 * It never closes by itself when the status changes: the person finishes the step they are on.
 * Brief: docs/phase-one/briefs/cloud-sync.md (Step 3)
 */

const TITLES = {
    signin: 'Sign in',
    signup: 'Create account',
    code: 'Enter your code',
    forgot: 'Reset your password',
    newpass: 'Choose a new password',
    account: 'Account',
};

/* ---------- Small pieces ---------- */

const Field = ({ label, hint, children, id }) => (
    <div className="acc-field">
        <label className="acc-label" htmlFor={id}>{label}</label>
        {children}
        {hint && <p className="acc-hint" id={`${id}-hint`}>{hint}</p>}
    </div>
);

const PasswordInput = ({ id, value, onChange, autoComplete, describedBy, placeholder, disabled }) => {
    const [show, setShow] = useState(false);
    return (
        <span className="acc-pw">
            <input
                id={id} className="acc-input" type={show ? 'text' : 'password'} value={value} autoComplete={autoComplete}
                onChange={(e) => onChange(e.target.value)} aria-describedby={describedBy} placeholder={placeholder}
                disabled={disabled} spellCheck={false} autoCapitalize="off"
            />
            <button type="button" className="acc-eye" onClick={() => setShow((s) => !s)} aria-pressed={show} aria-label={show ? 'Hide password' : 'Show password'}>
                {show ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
            </button>
        </span>
    );
};

const Strength = ({ id, password }) => {
    const level = passwordStrength(password);
    return (
        <div className="acc-strength" id={id}>
            <span className="acc-bars" aria-hidden="true">
                {[1, 2, 3].map((n) => <i key={n} className={level >= n ? `is-on lv-${level}` : ''} />)}
            </span>
            <span className="acc-hint">{STRENGTH_TEXT[level]}</span>
        </div>
    );
};

/** Six boxes. Typing moves on, Backspace moves back, paste (or autofill) fills them all. */
const CodeBoxes = ({ value, onChange, disabled, invalid }) => {
    const wrap = useRef(null);
    const boxes = () => [...(wrap.current?.querySelectorAll('input') || [])];
    const focusAt = (i) => { const el = boxes()[Math.max(0, Math.min(CODE_LENGTH - 1, i))]; if (el) { el.focus(); el.select(); } };

    const setFrom = (i, raw) => {
        const digits = String(raw || '').replace(/\D/g, '');
        if (!digits) return;
        const chars = value.padEnd(CODE_LENGTH, ' ').split('');
        digits.split('').forEach((d, k) => { if (i + k < CODE_LENGTH) chars[i + k] = d; });
        onChange(chars.join('').replace(/ /g, '').slice(0, CODE_LENGTH));
        focusAt(Math.min(i + digits.length, CODE_LENGTH - 1));
    };

    return (
        <div className="acc-code" ref={wrap} role="group" aria-label={`${CODE_LENGTH}-digit code`}>
            {Array.from({ length: CODE_LENGTH }, (_, i) => (
                <input
                    key={i}
                    className={`acc-box${invalid ? ' is-invalid' : ''}`}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete={i === 0 ? 'one-time-code' : 'off'}
                    aria-label={`Digit ${i + 1} of ${CODE_LENGTH}`}
                    maxLength={CODE_LENGTH}
                    value={value[i] || ''}
                    disabled={disabled}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                        const v = e.target.value;
                        if (!v) { onChange(value.slice(0, i) + value.slice(i + 1)); return; }
                        setFrom(i, v);
                    }}
                    onPaste={(e) => { e.preventDefault(); setFrom(0, e.clipboardData.getData('text')); }}
                    onKeyDown={(e) => {
                        if (e.key === 'Backspace' && !value[i] && i > 0) { e.preventDefault(); onChange(value.slice(0, i - 1)); focusAt(i - 1); }
                        else if (e.key === 'ArrowLeft') { e.preventDefault(); focusAt(i - 1); }
                        else if (e.key === 'ArrowRight') { e.preventDefault(); focusAt(i + 1); }
                    }}
                />
            ))}
        </div>
    );
};

/* ---------- The sheet ---------- */

const AccountSheet = ({ initialView, status, onClose, onSignOut }) => {
    const uid = useId();
    const [view, setView] = useState(initialView === 'auto' ? (status.signedIn ? 'account' : 'signin') : (initialView === 'account' && !status.signedIn ? 'signin' : initialView));
    const [purpose, setPurpose] = useState('signup'); // what the code is for: 'signup' | 'recovery'
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);   // { code, message }
    const [notice, setNotice] = useState('');
    const [resendAt, setResendAt] = useState(0);
    const [now, setNow] = useState(Date.now());
    const bodyRef = useRef(null);
    const lastTried = useRef('');

    const id = (name) => `${uid}-${name}`;
    const left = Math.max(0, Math.ceil((resendAt - now) / 1000));
    const offlineNow = typeof navigator !== 'undefined' && navigator.onLine === false;

    // The resend countdown ticks once a second, only while it is running.
    useEffect(() => {
        if (!resendAt || Date.now() >= resendAt) return undefined;
        const t = setInterval(() => { setNow(Date.now()); if (Date.now() >= resendAt) clearInterval(t); }, 500);
        return () => clearInterval(t);
    }, [resendAt]);

    const startCountdown = (secs) => { setNow(Date.now()); setResendAt(Date.now() + (secs || 60) * 1000); };

    const go = useCallback((next, opts = {}) => {
        setView(next);
        setError(null);
        setNotice(opts.notice || '');
        setCode('');
        lastTried.current = '';
        if (opts.purpose) setPurpose(opts.purpose);
    }, []);

    // Focus the first field of each view (the dialog also does this on open). Never steal focus from a field
    // the person is already typing in: a fast typist (or a password manager) would otherwise lose keystrokes
    // into the first field.
    useEffect(() => {
        const t = setTimeout(() => {
            const body = bodyRef.current;
            const active = document.activeElement;
            if (body && active && body.contains(active) && /^(INPUT|TEXTAREA)$/.test(active.tagName)) return;
            body?.querySelector('input:not([disabled])')?.focus();
        }, 30);
        return () => clearTimeout(t);
    }, [view]);

    const close = async () => {
        // A reset code was accepted but no new password chosen yet: leave nobody half signed in.
        if (view === 'newpass') await auth.signOut(true);
        onClose();
    };

    const fail = (res) => { setError(res.error || { code: 'unknown', message: 'Something went wrong. Please try again in a moment.' }); setNotice(''); };

    /* ----- actions ----- */

    const submitSignin = async (e) => {
        e.preventDefault();
        if (busy) return;
        if (!isEmail(email)) { setError({ code: 'invalid_email', message: 'Enter the email you signed up with.' }); return; }
        if (!password) { setError({ code: 'invalid_credentials', message: 'Enter your password.' }); return; }
        setBusy(true); setError(null);
        const res = await auth.signIn(email.trim(), password);
        setBusy(false);
        if (res.ok) { setPassword(''); go('account', { notice: 'You are signed in.' }); } else fail(res);
    };

    const submitSignup = async (e) => {
        e.preventDefault();
        if (busy) return;
        if (!isEmail(email)) { setError({ code: 'invalid_email', message: 'That does not look like an email address.' }); return; }
        if (password.length < MIN_PASSWORD) { setError({ code: 'weak_password', message: `Use at least ${MIN_PASSWORD} characters for your password.` }); return; }
        setBusy(true); setError(null);
        const res = await auth.signUp(email.trim(), password);
        setBusy(false);
        if (res.ok) { startCountdown(res.resendSeconds); go('code', { purpose: 'signup' }); } else fail(res);
    };

    const sendNewCode = async () => {
        if (busy || left > 0) return;
        setBusy(true); setError(null);
        const res = purpose === 'recovery' ? await auth.forgot(email.trim()) : await auth.resendSignup(email.trim());
        setBusy(false);
        if (res.ok) { startCountdown(res.resendSeconds); setNotice('A new code is on its way.'); setCode(''); lastTried.current = ''; } else fail(res);
    };

    // Sign-in said the email is not confirmed: send a code and go straight to the code step.
    const confirmFromSignin = async () => {
        if (busy) return;
        setBusy(true); setError(null);
        const res = await auth.resendSignup(email.trim());
        setBusy(false);
        if (res.ok) { startCountdown(res.resendSeconds); go('code', { purpose: 'signup' }); } else fail(res);
    };

    const verify = useCallback(async (digits) => {
        setBusy(true); setError(null); setNotice('');
        const res = purpose === 'recovery' ? await auth.verifyRecovery(email.trim(), digits) : await auth.verifySignup(email.trim(), digits);
        setBusy(false);
        if (res.ok) {
            setPassword('');
            if (purpose === 'recovery') go('newpass'); else go('account', { notice: 'Your account is ready. You are signed in.' });
        } else {
            fail(res);
            setCode('');
            lastTried.current = '';
            setTimeout(() => bodyRef.current?.querySelector('input')?.focus(), 20);
        }
    }, [purpose, email, go]);

    // Auto-submit at six digits (once per value).
    useEffect(() => {
        if (view !== 'code' || busy || code.length !== CODE_LENGTH || lastTried.current === code) return;
        lastTried.current = code;
        verify(code);
    }, [view, code, busy, verify]);

    const submitCodeForm = (e) => {
        e.preventDefault();
        if (code.length === CODE_LENGTH && !busy) { lastTried.current = code; verify(code); }
        else setError({ code: 'invalid_code', message: `Enter all ${CODE_LENGTH} digits.` });
    };

    const submitForgot = async (e) => {
        e.preventDefault();
        if (busy) return;
        if (!isEmail(email)) { setError({ code: 'invalid_email', message: 'Enter the email you signed up with.' }); return; }
        setBusy(true); setError(null);
        const res = await auth.forgot(email.trim());
        setBusy(false);
        if (res.ok) { startCountdown(res.resendSeconds); go('code', { purpose: 'recovery' }); } else fail(res);
    };

    const submitNewPass = async (e) => {
        e.preventDefault();
        if (busy) return;
        if (password.length < MIN_PASSWORD) { setError({ code: 'weak_password', message: `Use at least ${MIN_PASSWORD} characters for your password.` }); return; }
        setBusy(true); setError(null);
        const res = await auth.setNewPassword(password);
        setBusy(false);
        if (res.ok) { setPassword(''); go('account', { notice: 'Your password is changed. You are signed in.' }); } else fail(res);
    };

    const doSignOut = async () => {
        setBusy(true);
        const res = await onSignOut();
        setBusy(false);
        if (res.ok) onClose(); else if (!res.cancelled) fail(res);
    };

    /* ----- shared blocks ----- */

    const problem = (
        <div className="acc-live" aria-live="polite">
            {error && (
                <div className="acc-error" role="alert" data-code={error.code}>
                    <p>{error.message}</p>
                    {error.code === 'user_exists' && <button type="button" className="acc-link" onClick={() => go('signin')}>Sign in instead</button>}
                    {error.code === 'email_not_confirmed' && <button type="button" className="acc-link" onClick={confirmFromSignin} disabled={busy}>Send me a new code</button>}
                </div>
            )}
            {!error && notice && <p className="acc-notice" role="status">{notice}</p>}
            {!error && !notice && offlineNow && <p className="acc-notice" role="status">You're offline. Your data is safe on this PC; sign in when you're connected.</p>}
        </div>
    );

    const emailField = (autoFocus) => (
        <Field label="Email" id={id('email')}>
            <input
                id={id('email')} className="acc-input" type="email" value={email} autoComplete="email" spellCheck={false}
                autoCapitalize="off" placeholder="you@example.com" disabled={busy} autoFocus={autoFocus}
                onChange={(e) => setEmail(e.target.value)}
            />
        </Field>
    );

    /* ----- views ----- */

    let content;
    if (view === 'signin') {
        content = (
            <form className="acc-form" onSubmit={submitSignin} noValidate>
                <p className="acc-intro">Welcome back. Sign in to your Shuuchuu account.</p>
                {emailField(true)}
                <Field label="Password" id={id('pw')}>
                    <PasswordInput id={id('pw')} value={password} onChange={setPassword} autoComplete="current-password" disabled={busy} />
                </Field>
                {problem}
                <button type="submit" className="acc-btn acc-btn-primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
                <div className="acc-links">
                    <button type="button" className="acc-link" onClick={() => go('forgot')}>Forgot password?</button>
                    <button type="button" className="acc-link" onClick={() => go('signup')}>Create an account</button>
                </div>
            </form>
        );
    } else if (view === 'signup') {
        content = (
            <form className="acc-form" onSubmit={submitSignup} noValidate>
                <p className="acc-intro">An account is optional, and everything stays on this PC unless you sync. Create one to keep your devices in step. Your diary only syncs if you set a passphrase for it.</p>
                {emailField(true)}
                <Field label="Password" id={id('pw')}>
                    <PasswordInput id={id('pw')} value={password} onChange={setPassword} autoComplete="new-password" describedBy={id('strength')} disabled={busy} />
                    <Strength id={id('strength')} password={password} />
                </Field>
                {problem}
                <button type="submit" className="acc-btn acc-btn-primary" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
                <div className="acc-links">
                    <button type="button" className="acc-link" onClick={() => go('signin')}>I already have an account</button>
                </div>
            </form>
        );
    } else if (view === 'code') {
        content = (
            <form className="acc-form" onSubmit={submitCodeForm} noValidate>
                <p className="acc-intro" id={id('codeintro')}>
                    We sent a {CODE_LENGTH}-digit code to <strong className="acc-email">{email.trim()}</strong>. It works for one hour.
                    {purpose === 'recovery' && ' If there is no account for this address, no email arrives.'}
                </p>
                <CodeBoxes value={code} onChange={setCode} disabled={busy} invalid={Boolean(error)} />
                {problem}
                <button type="submit" className="acc-btn acc-btn-primary" disabled={busy || code.length !== CODE_LENGTH}>{busy ? 'Checking…' : 'Continue'}</button>
                <div className="acc-links">
                    <button type="button" className="acc-link" onClick={sendNewCode} disabled={busy || left > 0} aria-live="off">
                        {left > 0 ? `Resend code in ${clock(left)}` : 'Resend code'}
                    </button>
                    <button type="button" className="acc-link" onClick={() => go(purpose === 'recovery' ? 'forgot' : 'signup')}>Use a different email</button>
                </div>
            </form>
        );
    } else if (view === 'forgot') {
        content = (
            <form className="acc-form" onSubmit={submitForgot} noValidate>
                <p className="acc-intro">Enter your email and we will send you a {CODE_LENGTH}-digit code to choose a new password.</p>
                {emailField(true)}
                {problem}
                <button type="submit" className="acc-btn acc-btn-primary" disabled={busy}>{busy ? 'Sending…' : 'Send code'}</button>
                <div className="acc-links">
                    <button type="button" className="acc-link" onClick={() => go('signin')}>Back to sign in</button>
                </div>
            </form>
        );
    } else if (view === 'newpass') {
        content = (
            <form className="acc-form" onSubmit={submitNewPass} noValidate>
                <p className="acc-intro">Your code worked. Choose a new password for <strong className="acc-email">{email.trim()}</strong>.</p>
                <Field label="New password" id={id('pw')}>
                    <PasswordInput id={id('pw')} value={password} onChange={setPassword} autoComplete="new-password" describedBy={id('strength')} disabled={busy} />
                    <Strength id={id('strength')} password={password} />
                </Field>
                {problem}
                <button type="submit" className="acc-btn acc-btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
            </form>
        );
    } else {
        content = (
            <div className="acc-form">
                <div className="acc-who">
                    <span className="acc-tick" aria-hidden="true"><Check size={18} strokeWidth={2.5} /></span>
                    <div>
                        <span className="acc-who-label">Signed in as</span>
                        <strong className="acc-email" data-testid="acc-email">{status.email || email.trim()}</strong>
                    </div>
                </div>
                {problem}
                <div className="acc-row-actions">
                    <button type="button" className="acc-btn acc-btn-ghost" onClick={doSignOut} disabled={busy}>Sign out</button>
                    <button type="button" className="acc-btn acc-btn-primary" onClick={onClose}>Done</button>
                </div>
                <p className="acc-hint">When you sign out you choose whether this PC keeps its copy. Your cloud copy is never deleted.</p>
            </div>
        );
    }

    return (
        <Modal isOpen onClose={close} title={TITLES[view] || 'Account'} size="sm" className="acc-sheet">
            <div className="acc-body" ref={bodyRef}>{content}</div>
        </Modal>
    );
};

export default AccountSheet;
