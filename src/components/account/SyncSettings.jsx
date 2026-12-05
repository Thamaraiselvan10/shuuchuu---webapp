import React, { useState } from 'react';
import { Check, Eye, EyeOff, RefreshCw } from 'lucide-react';
import { useAccount } from '../../context/AccountContext';
import { useConfirm } from '../../context/ConfirmContext';
import { useToast } from '../../context/ToastContext';
import { sync } from '../../platform';
import {
    FORGET_WARNING, PASSPHRASE_HINT, describeSync, passphraseStrength, relativeTime,
} from '../../utils/syncRules';
import './account.css';

/* Settings > Account & sync, signed-in rows (SYNC-1, step 4b): the sync status and the diary passphrase. */

/** Sync status with a Sync now (or Retry) button. */
export const SyncStatusRow = () => {
    const { syncStatus: st, syncNow, syncBusy } = useAccount();
    const info = describeSync(st);
    const pending = Number(st.pending) || 0;
    const shown = info.kind === 'idle' ? 'Waiting for the first sync' : info.text;
    return (
        <div className="acc-sync" data-testid="sync-status-row" data-sync-kind={info.kind}>
            <p className="acc-sync-line" role="status">{shown}</p>
            <p className="acc-hint">
                Last synced: {st.lastSyncedAt ? relativeTime(st.lastSyncedAt) : 'not yet'}
                {' · '}Waiting: {pending === 0 ? 'nothing' : `${pending} ${pending === 1 ? 'change' : 'changes'}`}
            </p>
            <div className="acc-row-actions">
                <button type="button" className="acc-btn acc-btn-ghost acc-btn-sm" onClick={() => syncNow()} disabled={syncBusy || info.kind === 'syncing'}>
                    <RefreshCw size={13} aria-hidden="true" className={syncBusy ? 'acc-spin' : ''} />
                    <span>{info.retry ? 'Retry' : 'Sync now'}</span>
                </button>
            </div>
        </div>
    );
};

const PassField = ({ id, label, value, onChange, disabled, describedBy, autoFocus }) => {
    const [shown, setShown] = useState(false);
    return (
        <label className="acc-field" htmlFor={id}>
            <span className="acc-label">{label}</span>
            <span className="acc-pw">
                <input
                    id={id} className="acc-input" type={shown ? 'text' : 'password'} value={value} autoComplete="off" spellCheck={false}
                    disabled={disabled} aria-describedby={describedBy} autoFocus={autoFocus} onChange={(e) => onChange(e.target.value)}
                />
                <button type="button" className="acc-eye" onClick={() => setShown((v) => !v)} aria-label={shown ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}>
                    {shown ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                </button>
            </span>
        </label>
    );
};

const ERRORS = {
    wrong_passphrase: "That passphrase doesn't match the one you set on another device.",
    weak_passphrase: 'Use at least 8 characters for your diary passphrase.',
    offline: "You're offline. Connect and try again; your diary is safe on this PC.",
};

/** Set, forget or reset the diary passphrase. */
export const DiaryPassphraseRow = () => {
    const { syncStatus: st } = useAccount();
    const confirm = useConfirm();
    const toast = useToast();
    const [pass, setPass] = useState('');
    const [again, setAgain] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const on = st.diary === 'on';

    const submit = async (e) => {
        e.preventDefault();
        if (busy) return;
        if (pass.length < 8) { setError({ code: 'weak_passphrase', message: ERRORS.weak_passphrase }); return; }
        if (pass !== again) { setError({ code: 'mismatch', message: 'The two passphrases are not the same.' }); return; }
        setBusy(true); setError(null);
        const res = await sync.setDiaryPassphrase(pass);
        setBusy(false);
        if (res.ok) {
            setPass(''); setAgain('');
            toast?.showToast?.('Diary sync is on. Your entries are encrypted before they leave this PC.', 'success');
        } else {
            const code = res.error && res.error.code;
            setError({ code, message: ERRORS[code] || (res.error && res.error.message) || 'Something went wrong. Try again in a moment.' });
        }
    };

    const forget = async () => {
        await sync.clearDiaryPassphrase();
        toast?.showToast?.('Diary sync is off on this PC. Nothing was deleted.', 'info');
    };

    const reset = async () => {
        const ok = await confirm({
            title: 'Reset the cloud diary?',
            body: 'This deletes the diary copy in the cloud for all your devices. The diary on this PC stays.',
            tone: 'danger', confirmLabel: 'Delete cloud diary', cancelLabel: 'Cancel', typeToConfirm: 'delete',
        });
        if (!ok) return;
        setBusy(true);
        const res = await sync.resetDiaryCloud();
        setBusy(false);
        if (res.ok) toast?.showToast?.('The cloud copy of your diary was deleted. The diary on this PC is unchanged.', 'info');
        else toast?.showToast?.((res.error && res.error.message) || 'Could not reach the cloud. Try again later.', 'error');
    };

    if (on) {
        return (
            <div className="acc-diary" data-testid="diary-sync-on">
                <p className="acc-sync-line"><Check size={14} aria-hidden="true" /> Diary syncs encrypted</p>
                <p className="acc-hint">Entries are locked with your passphrase before they leave this PC. We cannot read them. A PIN-locked diary opens on your other devices with the same PIN.</p>
                {st.vaultConflict && <p className="acc-hint" data-testid="diary-vault-conflict">This PC has its own diary PIN. Open the Diary, unlock it and choose Diary privacy to switch to the PIN from your other devices.</p>}
                <div className="acc-row-actions is-start">
                    <button type="button" className="acc-btn acc-btn-ghost acc-btn-sm" onClick={forget} disabled={busy}>Forget passphrase on this PC</button>
                    <button type="button" className="acc-btn acc-btn-ghost acc-btn-sm is-danger" onClick={reset} disabled={busy}>Reset cloud diary</button>
                </div>
            </div>
        );
    }

    const strength = passphraseStrength(pass);
    return (
        <form className="acc-diary acc-form" onSubmit={submit} noValidate data-testid="diary-sync-form">
            <PassField id="acc-dp1" label="Diary passphrase" value={pass} onChange={setPass} disabled={busy} describedBy="acc-dp-hint" />
            <div className="acc-strength" id="acc-dp-hint">
                <span className="acc-bars" aria-hidden="true">
                    {[1, 2, 3].map((n) => <i key={n} className={strength >= n ? `is-on lv-${strength}` : ''} />)}
                </span>
                <span className="acc-hint">{PASSPHRASE_HINT[strength]}</span>
            </div>
            <PassField id="acc-dp2" label="Confirm passphrase" value={again} onChange={setAgain} disabled={busy} />
            <p className="acc-hint acc-warn">{FORGET_WARNING}</p>
            <div className="acc-live" aria-live="polite">
                {error && <div className="acc-error" role="alert" data-code={error.code}><p>{error.message}</p></div>}
            </div>
            <div className="acc-row-actions is-start">
                <button type="submit" className="acc-btn acc-btn-primary acc-btn-sm" disabled={busy}>{busy ? 'Turning on…' : 'Turn on diary sync'}</button>
            </div>
        </form>
    );
};
