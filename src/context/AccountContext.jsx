import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { auth, authAvailable, onAuthChanged, sync, onSyncStatus, social } from '../platform';
import { useToast } from './ToastContext';
import { useConfirm } from './ConfirmContext';
import AccountSheet from '../components/account/AccountSheet';

/*
 * Account (AUTH-1). Who is signed in, and the one Account sheet every entry point opens
 * (Settings, avatar menu, command palette, Welcome). The account is optional (D-2): signed out, the whole app works.
 * Tokens never get here; the main process only reports { signedIn, email, userId }.
 * Brief: docs/phase-one/briefs/cloud-sync.md (Step 3)
 */

const SIGNED_OUT = { signedIn: false, email: null, userId: null, resendSeconds: 60 };

const SYNC_OFF = { state: 'off', pending: 0, lastSyncedAt: null, error: null, diary: 'off', email: null, needsDecision: false };

const noop = () => {};
const Ctx = createContext({
    status: SIGNED_OUT, available: false, openAccount: noop, closeAccount: noop, signOut: async () => ({ ok: false }),
    syncStatus: SYNC_OFF, syncNow: async () => SYNC_OFF, syncBusy: false, decide: noop, askDecision: noop, goToSyncSettings: noop,
});

export const useAccount = () => useContext(Ctx);

export const AccountProvider = ({ children }) => {
    const [status, setStatus] = useState(SIGNED_OUT);
    const [sheet, setSheet] = useState(null); // null, or { view: 'signin' | 'signup' | 'forgot' | 'account' }
    const [syncStatus, setSyncStatus] = useState(SYNC_OFF);
    const [syncBusy, setSyncBusy] = useState(false);
    const toast = useToast();
    const confirm = useConfirm();
    const available = authAvailable();
    const syncOn = useRef(false);

    useEffect(() => {
        let alive = true;
        auth.status().then((s) => { if (alive && s) setStatus(s); });
        const off = onAuthChanged((s) => { if (s) setStatus(s); });
        return () => { alive = false; off(); };
    }, []);

    const openAccount = useCallback((view) => setSheet({ view: view || 'auto', key: Date.now() }), []);
    const closeAccount = useCallback(() => setSheet(null), []);

    // Sync status from the main process (state 'off' while signed out or before the first cycle).
    useEffect(() => {
        let alive = true;
        sync.status().then((s) => { if (alive && s) setSyncStatus(s); });
        const off = onSyncStatus((s) => { if (s) setSyncStatus(s); });
        return () => { alive = false; off(); };
    }, []);
    syncOn.current = syncStatus.state !== 'off' && status.signedIn;

    const syncNow = useCallback(async () => {
        setSyncBusy(true);
        try {
            const s = await sync.now();
            if (s) setSyncStatus(s);
            return s;
        } finally { setSyncBusy(false); }
    }, []);

    const decide = useCallback(async (choice) => {
        const s = await sync.decide(choice);
        if (s) setSyncStatus(s);
    }, []);

    // The first-sync question: this PC holds another account's data. Used by the bridge (on the event) and the header.
    const asking = useRef(false);
    const askDecision = useCallback(async (email) => {
        if (asking.current) return;
        asking.current = true;
        try {
            let wipe = false;
            const keep = await confirm({
                title: 'This PC already has other data',
                body: `This PC holds data from a different account. Keep it and add it to ${email || 'this account'}, or remove it first and start from what is in the cloud?`,
                confirmLabel: 'Keep both and sync',
                cancelLabel: 'Decide later',
                alternative: { label: "Remove this PC's data first", onSelect: () => { wipe = true; } },
            });
            if (keep) await decide('merge');
            else if (wipe) await decide('wipeLocal');
        } finally { asking.current = false; }
    }, [confirm, decide]);

    // The provider sits outside the router, so go through the hash (HashRouter listens to it).
    const goToSyncSettings = useCallback((row) => { window.location.hash = `/settings?row=${row || 'account'}`; }, []);

    // Sign out. With sync running, ask what happens to this PC's copy (default: keep it).
    const signOut = useCallback(async () => {
        // SOC-10: shared goals leave this PC on sign-out, so changes that have not reached the partners yet would be lost.
        let unsent = 0;
        try { const st = await social.status(); unsent = Number(st?.pendingShared) || 0; } catch { /* Grove is not available here */ }
        if (unsent > 0) {
            const go = await confirm({
                title: 'Some shared changes are not sent yet',
                body: `${unsent} shared ${unsent === 1 ? 'change is' : 'changes are'} not sent yet. Shared goals are removed from this PC when you sign out, so they would be lost. Stay signed in and they go up when you are online.`,
                tone: 'danger', confirmLabel: 'Sign out anyway', cancelLabel: 'Stay signed in',
            });
            if (!go) return { ok: false, cancelled: true };
        }
        if (!syncOn.current) {
            const res = await auth.signOut(true);
            if (res.ok) {
                if (res.status) setStatus(res.status);
                toast?.showToast?.('Signed out. Your data is still on this PC.', 'info');
            }
            return res;
        }
        let remove = false;
        const keep = await confirm({
            title: 'Sign out of Shuuchuu?',
            body: 'Your data in the cloud stays safe either way. Choose what happens to the copy on this PC.',
            confirmLabel: 'Keep data on this PC',
            cancelLabel: 'Cancel',
            alternative: { label: 'Remove from this PC', onSelect: () => { remove = true; } },
        });
        if (!keep && !remove) return { ok: false, cancelled: true };
        if (remove) {
            const sure = await confirm({
                title: 'Remove your data from this PC?',
                body: 'Your tasks, goals, habits, notes and diary are removed from this PC. They stay in your cloud account and come back when you sign in again.',
                tone: 'danger',
                confirmLabel: 'Remove and sign out',
                cancelLabel: 'Cancel',
            });
            if (!sure) return { ok: false, cancelled: true };
        }
        let res = await sync.signOut({ wipe: remove });
        if (!res.ok && res.error && res.error.code === 'unsynced') {
            const go = await confirm({
                title: "Some changes haven't reached the cloud",
                body: "Some changes haven't reached the cloud yet. Sign out anyway and lose them on this PC?",
                tone: 'danger', confirmLabel: 'Sign out anyway', cancelLabel: 'Stay signed in',
            });
            if (!go) return { ok: false, cancelled: true };
            res = await sync.signOut({ wipe: remove, force: true });
        } else if (!res.ok && res.error && res.error.code === 'diaryNotSynced') {
            let force = false;
            const setFirst = await confirm({
                title: "Your diary isn't in the cloud yet",
                body: "Your diary isn't in the cloud yet (no diary passphrase). Removing it from this PC would lose it.",
                tone: 'danger', confirmLabel: 'Set a passphrase first', cancelLabel: 'Cancel',
                alternative: { label: 'Remove anyway', onSelect: () => { force = true; } },
            });
            if (setFirst) { goToSyncSettings('diary-sync'); return { ok: false, cancelled: true }; }
            if (!force) return { ok: false, cancelled: true };
            res = await sync.signOut({ wipe: true, force: true });
        }
        if (res.ok) {
            if (res.status) setSyncStatus(res.status);
            if (res.auth) setStatus(res.auth);
            toast?.showToast?.(remove ? "Signed out. This PC's copy was removed; your cloud copy is safe." : 'Signed out. Your data is still on this PC.', 'info');
        } else {
            toast?.showToast?.((res.error && res.error.message) || 'Could not sign out. Try again.', 'error');
        }
        return res;
    }, [toast, confirm, goToSyncSettings]);

    const value = useMemo(() => ({
        status, available, openAccount, closeAccount, signOut, syncStatus, syncNow, syncBusy, decide, askDecision, goToSyncSettings,
    }), [status, available, openAccount, closeAccount, signOut, syncStatus, syncNow, syncBusy, decide, askDecision, goToSyncSettings]);

    return (
        <Ctx.Provider value={value}>
            {children}
            {sheet && <AccountSheet key={sheet.key} initialView={sheet.view} status={status} onClose={closeAccount} onSignOut={signOut} />}
        </Ctx.Provider>
    );
};
