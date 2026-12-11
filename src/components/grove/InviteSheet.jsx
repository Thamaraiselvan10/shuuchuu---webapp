import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Modal from '../Modal';
import { GroveFace } from './GroveParts';
import { useGrove } from '../../context/GroveContext';
import { useToast } from '../../context/ToastContext';
import { social } from '../../platform';
import { BUDDY_CAP, GOAL_CAP, buddyRoom, goalRoom, mutualFriends } from '../../utils/groveRules';

/*
 * Invite a friend to a habit buddy group (SOC-8) or, with the `goal` prop, to a shared goal (SOC-10, cap 8). Lists only people you grow with both ways (mutual) who are not in it yet,
 * and the cap (4 people, you included). Sharing the habit happens on the first invite. Needs the network; offline it says so.
 * Brief: docs/phase-one/briefs/friends.md
 */

const WHY = {
    limit: 'A habit buddy group holds 4 people.',
    limitGoal: 'A shared goal holds 8 people.',
    not_allowed: 'They need to grow with you, and you with them, first.',
    offline: "You're offline.",
};

const InviteSheet = ({ isOpen, onClose, habit, goal = null, members = [] }) => {
    const grove = useGrove();
    const toast = useToast();
    const offline = grove.status.state === 'offline';
    const [picked, setPicked] = useState(() => new Set());
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const room = (goal ? goalRoom : buddyRoom)(members.length ? members : [{ status: 'active' }]);
    const cap = goal ? GOAL_CAP : BUDDY_CAP;
    const people = useMemo(() => mutualFriends(grove.lists, members), [grove.lists, members]);

    useEffect(() => {
        if (!isOpen) return;
        setPicked(new Set()); setError(''); setBusy(false);
        grove.reloadLists();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const toggle = (id) => setPicked((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id); else if (next.size < room) next.add(id);
        return next;
    });

    const send = async () => {
        if (!picked.size || busy || offline) return;
        setBusy(true); setError('');
        try {
            let itemId = goal ? goal.shared_id : habit.shared_habit_id;
            if (!itemId && !goal) {
                const shared = await social.shareHabit(habit.id);
                if (!shared?.ok) { setError(shared?.error?.message || 'Could not start sharing. Try again in a moment.'); return; }
                itemId = shared.itemId;
            }
            const out = await social.invite(itemId, [...picked]);
            if (!out?.ok) { setError(out?.error?.message || 'The invite did not go out. Try again in a moment.'); return; }
            const name = (id) => people.find((p) => p.userId === id)?.name || 'them';
            const sent = out.results.filter((r) => r.status);
            const failed = out.results.filter((r) => r.error);
            if (sent.length) toast.showToast(`Invited ${sent.map((r) => name(r.userId)).join(', ')}. They choose whether to join.`, 'success');
            if (failed.length) {
                setError(failed.map((r) => `${name(r.userId)}: ${(r.error === 'limit' && goal ? WHY.limitGoal : WHY[r.error]) || 'Could not invite.'}`).join(' '));
                if (!sent.length) return;
            }
            onClose();
        } finally { setBusy(false); }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={goal ? 'Invite friends' : 'Invite a friend'} size="sm">
            <div className="gv-invite" data-testid="invite-sheet">
                {goal ? (
                    <p className="gv-note">Work on “{goal.title}” together. Invited friends see its milestones, steps, why and logbook, and can tick steps off. Up to {cap} people, you included.</p>
                ) : (
                    <p className="gv-note">{habit ? `Grow “${habit.title}” together.` : ''} Friends see only your check-ins on this habit: done, did more, or rest day. Up to {cap} people, you included.</p>
                )}
                {offline && <p className="gv-error" role="status">You&apos;re offline. Inviting needs the network; everything else works as usual.</p>}
                {people.length === 0 ? (
                    <p className="gv-quiet" data-testid="invite-empty">
                        No one to invite yet. People show up here when you grow with each other. <Link to="/grove" onClick={onClose}>Open Grove</Link>
                    </p>
                ) : (
                    <ul className="gv-invite-list">
                        {people.map((p) => {
                            const on = picked.has(p.userId);
                            return (
                                <li key={p.userId}>
                                    <label className="gv-invite-row">
                                        <input type="checkbox" checked={on} disabled={!on && picked.size >= room} onChange={() => toggle(p.userId)} aria-label={`Invite ${p.name}`} />
                                        <GroveFace value={p.avatar} name={p.name} size={30} />
                                        <span>{p.name}</span>
                                    </label>
                                </li>
                            );
                        })}
                    </ul>
                )}
                <p className="gv-quiet">{room} {room === 1 ? 'place' : 'places'} left.</p>
                {error && <p className="gv-error" role="alert" data-testid="invite-error">{error}</p>}
                <div className="gv-row">
                    <button type="button" className="tk-btn tk-btn-ghost" onClick={onClose}>Cancel</button>
                    <button type="button" className="tk-btn tk-btn-primary" disabled={!picked.size || busy || offline} onClick={send} title={offline ? "You're offline" : undefined}>
                        {busy ? 'Sending…' : picked.size > 1 ? `Invite ${picked.size} friends` : 'Send invite'}
                    </button>
                </div>
            </div>
        </Modal>
    );
};

export default InviteSheet;
