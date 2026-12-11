import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Check, Cloud, CloudOff, RefreshCw, Settings as SettingsIcon } from '../components/icons';
import { useAccount } from '../context/AccountContext';
import { describeSync, diaryLine, relativeTime } from '../utils/syncRules';
import './header.css';

/*
 * Header sync indicator (SYNC-1, step 4b). Only when signed in and the sync engine has reported a state.
 * A small cloud glyph next to the bell: tooltip on hover and focus, a popover on click (portal, edge-aware,
 * Esc closes and focus returns). The live region speaks only when the kind of state changes.
 * Brief: docs/phase-one/briefs/cloud-sync.md (Section 2, Section 12)
 */

const useMinute = () => {
    const [, setTick] = useState(0);
    useEffect(() => {
        const t = setInterval(() => setTick((n) => n + 1), 60000);
        return () => clearInterval(t);
    }, []);
};

const Glyph = ({ kind }) => {
    if (kind === 'offline') return <CloudOff size={18} strokeWidth={2} aria-hidden="true" />;
    return (
        <span className="hd-sync-glyph" aria-hidden="true">
            <Cloud size={18} strokeWidth={2} />
            {kind === 'synced' && <Check size={9} strokeWidth={3.4} className="hd-sync-badge" />}
            {kind === 'syncing' && <RefreshCw size={8} strokeWidth={3.2} className="hd-sync-badge" />}
            {kind === 'error' && <AlertCircle size={10} strokeWidth={2.6} className="hd-sync-badge is-warn" />}
            {kind === 'decision' && <span className="hd-sync-dot" />}
        </span>
    );
};

const Popover = ({ anchorRef, onClose, info, account }) => {
    const ref = useRef(null);
    const [pos, setPos] = useState({ top: -999, left: -999 });
    const { syncStatus: st, syncNow, syncBusy, goToSyncSettings, askDecision } = account;

    // Under the button, right edges aligned, kept inside the window.
    useLayoutEffect(() => {
        const a = anchorRef.current;
        const el = ref.current;
        if (!a || !el) return;
        const r = a.getBoundingClientRect();
        const w = el.offsetWidth;
        const h = el.offsetHeight;
        const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w));
        const below = r.bottom + 10;
        const top = below + h > window.innerHeight - 8 ? Math.max(8, r.top - h - 10) : below;
        setPos({ top, left });
    }, [anchorRef, st, info.kind]);

    useEffect(() => {
        const onDown = (e) => {
            if (ref.current && !ref.current.contains(e.target) && !anchorRef.current?.contains(e.target)) onClose(false);
        };
        const onKey = (e) => {
            if (e.key === 'Escape') { e.stopPropagation(); onClose(true); }
            if (e.key === 'Tab' && ref.current) {
                const items = [...ref.current.querySelectorAll('button:not([disabled])')];
                if (!items.length) return;
                const first = items[0];
                const last = items[items.length - 1];
                if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
                else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
            }
        };
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey, true);
        ref.current?.querySelector('button')?.focus();
        return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey, true); };
    }, [anchorRef, onClose]);

    const diary = diaryLine(st.diary);
    const last = st.lastSyncedAt ? relativeTime(st.lastSyncedAt) : 'Not yet';
    const pending = Number(st.pending) || 0;

    return createPortal(
        <div ref={ref} className="hd-panel hd-syncpop" role="dialog" aria-label="Cloud sync" style={{ top: pos.top, left: pos.left }} data-testid="sync-popover">
            <div className={`hd-syncpop-head is-${info.tone}`}>
                <Glyph kind={info.kind} />
                <p className="hd-syncpop-line" data-testid="sync-popover-line">{info.text}</p>
            </div>
            <dl className="hd-syncpop-facts">
                <div><dt>Last synced</dt><dd>{last}</dd></div>
                <div><dt>Waiting to sync</dt><dd>{pending === 0 ? 'Nothing' : `${pending} ${pending === 1 ? 'change' : 'changes'}`}</dd></div>
                {st.email && <div><dt>Account</dt><dd title={st.email}>{st.email}</dd></div>}
            </dl>
            {diary && <p className="hd-syncpop-diary">{diary}</p>}
            <div className="hd-syncpop-actions">
                {info.kind === 'decision' ? (
                    <button type="button" className="hd-syncbtn is-primary" onClick={() => { onClose(false); askDecision(st.email); }}>Choose how to sync</button>
                ) : (
                    <button type="button" className="hd-syncbtn is-primary" onClick={() => syncNow()} disabled={syncBusy || info.kind === 'syncing'}>
                        <RefreshCw size={13} aria-hidden="true" className={syncBusy ? 'is-spin' : ''} />
                        {info.retry ? 'Retry' : 'Sync now'}
                    </button>
                )}
                <button type="button" className="hd-syncbtn" onClick={() => { onClose(false); goToSyncSettings('account'); }}>
                    <SettingsIcon size={13} aria-hidden="true" /> Account &amp; sync settings
                </button>
            </div>
        </div>,
        document.body,
    );
};

const SyncIndicator = () => {
    const account = useAccount();
    const { status, available, syncStatus, askDecision } = account;
    const [open, setOpen] = useState(false);
    const btnRef = useRef(null);
    useMinute();

    const info = describeSync(syncStatus);
    const visible = available && status.signedIn && info.kind !== 'idle';

    const close = useCallback((refocus) => {
        setOpen(false);
        if (refocus) setTimeout(() => btnRef.current?.focus(), 0);
    }, []);

    // Announce only when the kind changes (not on every count or minute tick).
    const [announce, setAnnounce] = useState('');
    const lastKind = useRef('');
    useEffect(() => {
        if (!visible) { lastKind.current = ''; setAnnounce(''); return; }
        if (lastKind.current !== info.kind) {
            if (lastKind.current !== '' || info.kind !== 'synced') setAnnounce(info.kind === 'synced' ? 'Saved to cloud' : info.text);
            lastKind.current = info.kind;
        }
    }, [visible, info.kind, info.text]);

    if (!visible) return null;

    const onClick = () => {
        if (info.kind === 'decision') askDecision(syncStatus.email);
        else setOpen((o) => !o);
    };

    return (
        <div className="hd-wrap hd-sync">
            <button
                ref={btnRef}
                type="button"
                className={`hd-bell hd-syncbtn-trigger is-${info.kind} ${open ? 'is-open' : ''}`}
                onClick={onClick}
                aria-label={`Cloud sync: ${info.short}`}
                aria-haspopup="dialog"
                aria-expanded={open}
                data-testid="sync-indicator"
                data-sync-kind={info.kind}
            >
                <Glyph kind={info.kind} />
                <span className="hd-tip" role="tooltip">{info.short}</span>
            </button>
            <span className="hd-sr" role="status" aria-live="polite">{announce}</span>
            {open && <Popover anchorRef={btnRef} onClose={close} info={info} account={account} />}
        </div>
    );
};

export default SyncIndicator;
