import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { social, socialAvailable, onSocialStatus, onSocialChanged } from '../platform';
import { deleteWithUndo } from '../utils/undo';
import { useSettings } from './SettingsContext';
import { useAccount } from './AccountContext';
import { useProfile } from './ProfileContext';
import { useToast } from './ToastContext';
import { useConfirm } from './ConfirmContext';
import { groveAvatarFor } from '../utils/groveRules';
import { groveService, profileLeafTarget } from '../services/groveService';

/*
 * Grove (SOC-3). Your Grove card and grove code, and whether Grove is on at all. The engine runs in the main process
 * (social/); this only asks it (platform.social) and listens. "Use Grove" off: nothing Grove-related shows and the
 * engine stops polling. Grove needs an account; nothing else does (D-2). Brief: docs/phase-one/briefs/friends.md
 */

const OFF = { state: 'off', me: null, counts: { requests: 0, invites: 0, leaves: 0 }, pendingShared: 0, queued: 0, lastRefreshedAt: null, error: null };
const noop = async () => ({ ok: false });
const NO_LISTS = { following: [], followers: [], requests: [], blocked: [], cachedAt: null, loaded: false };
const Ctx = createContext({
    available: false, enabled: false, signedIn: false, status: OFF, me: null, busy: false,
    startGrove: noop, saveMe: noop, rotateCode: noop, refresh: noop, copyCode: noop, rotateWithConfirm: noop, loaded: false,
    lists: NO_LISTS, inbox: [], inboxLoaded: false, dismissInbox: noop, reloadLists: noop, growWith: noop, respondTo: noop, stopGrowingWith: noop, removeFollower: noop, blockPerson: noop, unblockPerson: noop, sendLeaf: noop, declineInvite: noop, acceptGoalInvite: noop,
});

export const useGrove = () => useContext(Ctx);

export const GroveProvider = ({ children }) => {
    const { settings, updateSettings } = useSettings();
    const { status: account } = useAccount();
    const { profile } = useProfile();
    const toast = useToast();
    const confirm = useConfirm();
    const available = socialAvailable();
    const enabled = available && settings.grove?.enabled !== false;
    const [status, setStatus] = useState(OFF);
    const [busy, setBusy] = useState(false);
    const [loaded, setLoaded] = useState(false);
    const alive = useRef(true);
    useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

    // Tell the main process whether Grove is on (it stops polling when it is not). Runs on start and on every change.
    useEffect(() => {
        if (!available) return undefined;
        let live = true;
        social.setEnabled(enabled).then((s) => { if (live && s) setStatus(s); });
        return () => { live = false; };
    }, [available, enabled]);

    useEffect(() => {
        if (!available) return undefined;
        let live = true;
        social.status().then((s) => { if (live && s) { setStatus(s); setLoaded(true); } });
        const off = onSocialStatus((s) => { if (s) setStatus(s); });
        return () => { live = false; off(); };
    }, [available]);

    const ready = enabled && Boolean(status.me);

    /* ---- Lists and the bell's inbox (SOC-4, SOC-5): read from the main process cache, refreshed when it says something changed ---- */
    const [lists, setLists] = useState(NO_LISTS);
    const [inbox, setInbox] = useState([]);
    const [inboxLoaded, setInboxLoaded] = useState(false);
    const reloadLists = useCallback(async ({ fresh = false } = {}) => {
        const out = await social.grove(fresh ? undefined : { cached: true });
        if (alive.current && out?.ok) setLists({ following: out.following, followers: out.followers, requests: out.requests, blocked: out.blocked, cachedAt: out.cachedAt, loaded: true });
        return out;
    }, []);
    const reloadInbox = useCallback(async () => {
        const out = await social.inbox();
        if (alive.current && out?.ok) { setInbox(out.items || []); setInboxLoaded(true); }
    }, []);
    useEffect(() => {
        if (!ready) { setLists(NO_LISTS); setInbox([]); setInboxLoaded(false); return undefined; }
        reloadLists(); reloadInbox();
        return onSocialChanged((p) => {
            const parts = p?.parts || [];
            if (parts.includes('grove')) reloadLists();
            if (parts.includes('inbox')) reloadInbox();
        });
    }, [ready, status.lastRefreshedAt, reloadLists, reloadInbox]);

    const act = useCallback(async (fn) => {
        setBusy(true);
        try {
            const out = await fn();
            if (out?.ok) { const s = await social.status(); if (alive.current && s) setStatus(s); }
            return out;
        } finally { if (alive.current) setBusy(false); }
    }, []);

    const startGrove = useCallback((displayName, avatar) => act(() => social.startGrove({
        displayName: (displayName || '').trim(),
        avatar: avatar === undefined ? groveAvatarFor(profile) : avatar,
    })), [act, profile]);
    const saveMe = useCallback((patch) => act(() => social.saveMe(patch)), [act]);
    const rotateCode = useCallback(() => act(() => social.rotateCode()), [act]);
    const refresh = useCallback(async () => { const s = await social.refresh(); if (s) setStatus(s); return s; }, []);

    /** Copy the grove code (one toast). Resolves true when it was copied. */
    const copyCode = useCallback(async () => {
        const text = status.me?.codeText;
        if (!text) return false;
        try {
            await navigator.clipboard.writeText(text);
            toast.showToast('Grove code copied', 'success');
            return true;
        } catch {
            toast.showToast('Could not copy. Select the code and press Ctrl+C.', 'info');
            return false;
        }
    }, [status.me, toast]);

    /** Rotating is costly (friends who typed the old code can no longer find you), so it asks first (rule 8). */
    const rotateWithConfirm = useCallback(async () => {
        const ok = await confirm({
            title: 'Rotate your grove code?',
            body: 'Your current code stops working right away. People who already grow with you stay. You can rotate up to 5 times a day.',
            confirmLabel: 'Rotate code',
            cancelLabel: 'Keep this code',
        });
        if (!ok) return false;
        const out = await rotateCode();
        toast.showToast(out?.ok ? 'You have a new grove code' : (out?.error?.message || 'Could not rotate the code.'), out?.ok ? 'success' : 'error');
        return Boolean(out?.ok);
    }, [confirm, rotateCode, toast]);

    /** SOC-11: step away without deleting: findable off, snapshot emptied (when online), then Use Grove off (polling stops). */
    const pauseGrove = useCallback(async () => {
        await act(() => social.pause());
        updateSettings({ grove: { ...(settings.grove || {}), enabled: false } });
        toast.showToast('Grove is paused. Nobody can find you. Turn on Use Grove to come back.', 'info');
    }, [act, settings.grove, updateSettings, toast]);

    /** SOC-11: delete my Grove data. Costly: typed confirm, with the gentler "Pause Grove instead". Needs the network. */
    const deleteWithConfirm = useCallback(async () => {
        let paused = false;
        const ok = await confirm({
            title: 'Delete your Grove data?',
            body: 'This removes your card, grove code and the people you grow with from the cloud, and the goals you share leave this PC. Friends can no longer find you. Goals you own pass to a partner or end. Your own tasks, goals and habits stay.',
            tone: 'danger', confirmLabel: 'Delete my Grove data', cancelLabel: 'Keep my Grove', typeToConfirm: 'delete',
            alternative: { label: 'Pause Grove instead', onSelect: () => { paused = true; } },
        });
        if (paused) { await pauseGrove(); return { ok: true, paused: true }; }
        if (!ok) return { ok: false, cancelled: true };
        const out = await act(() => social.forgetMe());
        toast.showToast(out?.ok ? 'Your Grove data is deleted.' : (out?.error?.message || 'Could not delete your Grove data. Try again in a moment.'), out?.ok ? 'success' : 'error');
        return out;
    }, [confirm, act, pauseGrove, toast]);

    /** Dismiss a bell row: a leaf is marked seen (in the cloud, or queued offline); news just goes away. */
    const dismissInbox = useCallback(async (item) => {
        const out = await social.markSeen(item.kind === 'leaf' ? { leafIds: [item.leafId] } : { eventIds: [item.id] });
        if (out?.ok) await reloadInbox();
        return out;
    }, [reloadInbox]);

    /* ---- People actions. All need the network; each answers { ok, ... } and says what happened in one toast. ---- */
    const say = useCallback((out, okText) => {
        toast.showToast(out?.ok ? okText : (out?.error?.message || 'That did not work. Try again in a moment.'), out?.ok ? 'success' : 'error');
        return out;
    }, [toast]);
    const growWith = useCallback(async (person) => {
        const out = await act(() => social.growWith(person.userId));
        if (out?.ok) say(out, out.status === 'accepted' ? `You're growing with ${person.name} now.` : `Requested. ${person.name} will see it the next time they open Shuuchuu.`);
        else say(out);
        return out;
    }, [act, say]);
    const respondTo = useCallback(async (person, accept) => {
        const out = await act(() => social.respond(person.userId, accept));
        return say(out, accept ? `${person.name} can see your card now.` : 'Okay. They will not be told.');
    }, [act, say]);
    /** Small and reversible: Undo asks again (a person who approves first will see a new request). */
    const stopGrowingWith = useCallback(async (person) => {
        let failed = null;
        try {
            await deleteWithUndo({
                message: `You stopped growing with ${person.name}.`,
                remove: async () => { const out = await act(() => social.stopGrowingWith(person.userId)); if (!out?.ok) { failed = out; throw new Error('stop failed'); } },
                restore: async () => { const out = await act(() => social.growWith(person.userId)); if (!out?.ok) throw new Error('restore failed'); },
                restoredMessage: `You're growing with ${person.name} again, or they have been asked.`,
            });
            return { ok: true };
        } catch { return say(failed || { ok: false }); }
    }, [act, say]);
    const removeFollower = useCallback(async (person) => {
        const ok = await confirm({
            title: `Remove ${person.name} from your grove?`,
            body: `${person.name} stops seeing your card. They can ask again, and you can say no.`,
            confirmLabel: 'Remove from your grove', cancelLabel: 'Keep them',
        });
        if (!ok) return { ok: false, cancelled: true };
        const out = await act(() => social.removeFollower(person.userId));
        return say(out, `${person.name} is no longer growing with you.`);
    }, [act, confirm, say]);
    const blockPerson = useCallback(async (person) => {
        const ok = await confirm({
            title: `Block ${person.name}?`,
            body: `${person.name} disappears from your grove and can no longer find you or see your card. They are not told. You can unblock them in Settings.`,
            tone: 'danger', confirmLabel: 'Block', cancelLabel: 'Not now',
        });
        if (!ok) return { ok: false, cancelled: true };
        const out = await act(() => social.block(person.userId));
        return say(out, `${person.name} is blocked.`);
    }, [act, confirm, say]);
    const unblockPerson = useCallback(async (person) => {
        const out = await act(() => social.unblock(person.userId));
        return say(out, `${person.name} is unblocked. They can find you with your code again.`);
    }, [act, say]);

    /** "Not now" on an invite (SOC-8). Needs the network; the invite just goes away. */
    const declineInvite = useCallback(async (item) => {
        const out = await act(() => social.respondInvite(item.itemId, false));
        return say(out, 'Okay. They will not be told.');
    }, [act, say]);

    /** Join a shared goal from the bell (SOC-10). Needs the network; the goal arrives in the same call. */
    const acceptGoalInvite = useCallback(async (item) => {
        const out = await act(() => social.respondInvite(item.itemId, true));
        return say(out, `You joined “${item.title}”.`);
    }, [act, say]);

    /** A leaf (SOC-7): one per thing. Sent now, or queued offline and sent on reconnect. -> { ok, state: 'sent'|'queued'|'already' }.
     *  When the person turned leaves off, the cloud drops it quietly and this still says sent (they are never told). */
    const sendLeaf = useCallback(async (person, word, { kind = 'profile', targetId = profileLeafTarget() } = {}) => {
        if (groveService.leafSent(person.userId, kind, targetId)) return { ok: true, state: 'already' };
        const out = await social.sendLeaf({ to: person.userId, kind, targetId, word });
        if (!out?.ok) { toast.showToast(out?.error?.message || 'The leaf could not be sent. Try again in a moment.', 'error'); return out; }
        groveService.rememberLeaf(person.userId, kind, targetId);
        return { ok: true, state: out.queued ? 'queued' : 'sent' };
    }, [toast]);

    const value = useMemo(() => ({
        available, enabled, signedIn: Boolean(account.signedIn), status: enabled ? status : OFF, me: enabled ? status.me : null, busy,
        startGrove, saveMe, rotateCode, refresh, copyCode, rotateWithConfirm, pauseGrove, deleteWithConfirm, loaded,
        lists: ready ? lists : NO_LISTS, inbox: ready ? inbox : [], inboxLoaded, dismissInbox, reloadLists, growWith, respondTo, stopGrowingWith, removeFollower, blockPerson, unblockPerson, sendLeaf, declineInvite, acceptGoalInvite,
    }), [available, enabled, account.signedIn, status, busy, startGrove, saveMe, rotateCode, refresh, copyCode, rotateWithConfirm, pauseGrove, deleteWithConfirm, loaded,
        ready, lists, inbox, inboxLoaded, dismissInbox, reloadLists, growWith, respondTo, stopGrowingWith, removeFollower, blockPerson, unblockPerson, sendLeaf, declineInvite, acceptGoalInvite]);

    return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
};
