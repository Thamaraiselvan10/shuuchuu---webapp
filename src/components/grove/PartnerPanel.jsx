import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { Leaf, LogOut, UserPlus } from 'lucide-react';
import { GroveFace } from './GroveParts';
import InviteSheet from './InviteSheet';
import { LeafPicker } from './LeafButton';
import { useBuddies } from './useBuddies';
import { useGrove } from '../../context/GroveContext';
import { useAccount } from '../../context/AccountContext';
import { useConfirm } from '../../context/ConfirmContext';
import { useToast } from '../../context/ToastContext';
import { useHabits } from '../../context/HabitsContext';
import { social } from '../../platform';
import { ago, checkinKind, checkedInToday, dayOf, partnerDots, togetherDays, togetherLine } from '../../utils/groveRules';

/*
 * The partner panel on a habit (SOC-8, replaces "Accountability partner: Soon"). Shows who grows this habit with you, their last 14
 * days as quiet dots (done, did more, rest day; a missed day is just an empty dot and is never announced), and "days together".
 * Partners' check-ins are display only: they never create habit_logs rows or coins (rule 5). Offline, the last cached view shows and
 * the actions that need the network are disabled with a calm note. Brief: docs/phase-one/briefs/friends.md
 */

const KIND_LABEL = { done: 'Checked in', more: 'Did more', rest: 'Rest day' };

export const Dots = ({ days, label }) => (
    <span className="gv-dots" role="img" aria-label={label}>
        {partnerDots(days).map((d) => (
            <i key={d.day} className={`gv-dot ${d.kind ? `is-${d.kind}` : ''}`} title={`${format(parseISO(d.day), 'EEE, MMM d')}: ${d.kind ? KIND_LABEL[d.kind] : 'no check-in'}`} />
        ))}
    </span>
);

const PartnerPanel = ({ habit }) => {
    const grove = useGrove();
    const { openAccount } = useAccount();
    const { refreshHabits } = useHabits();
    const navigate = useNavigate();
    const confirm = useConfirm();
    const toast = useToast();
    const itemId = habit.shared_habit_id || null;
    const buddies = useBuddies(itemId ? [itemId] : []);
    const info = itemId ? buddies[itemId] : null;
    const [inviteOpen, setInviteOpen] = useState(false);
    const [leafFor, setLeafFor] = useState(null);
    const [busy, setBusy] = useState(false);
    const offline = grove.status.state === 'offline';
    const today = dayOf();

    const mineDays = useMemo(() => Object.fromEntries((habit.logs || []).filter((l) => l.day).map((l) => [l.day, checkinKind(l.kind)])), [habit.logs]);
    const partners = (info?.members || []).filter((m) => !m.isMe);
    const together = info ? togetherDays(mineDays, partners.map((m) => info.days?.[m.userId] || {}), info.together) : 0;

    const leave = async () => {
        const ok = await confirm({
            title: 'Leave this buddy habit?',
            body: 'Your habit stays as your own, with every check-in. Your partners will see that you left.',
            confirmLabel: 'Leave', cancelLabel: 'Stay',
        });
        if (!ok) return;
        setBusy(true);
        const out = await social.leave(itemId);
        setBusy(false);
        toast.showToast(out?.ok ? 'You left. This habit is yours again.' : (out?.error?.message || 'Could not leave. Try again in a moment.'), out?.ok ? 'success' : 'error');
        if (out?.ok) refreshHabits();
    };

    const shell = (body) => (
        <section className="gl-panel hb-partner" data-testid="partner-panel">
            <span className="tk-eyebrow">Habit buddies</span>
            {body}
        </section>
    );

    if (!grove.available) return shell(<p className="gl-hint">Habit buddies work in the desktop app.</p>);
    if (!grove.signedIn) {
        return shell(
            <>
                <p className="gl-hint">Habits shared with a friend last longer: you see each other&apos;s check-ins and cheer each other on. Grove needs a free account; everything else in Shuuchuu works without one.</p>
                <div className="gv-row">
                    <button type="button" className="tk-btn tk-btn-soft" onClick={() => openAccount('signup')}>Create account</button>
                    <button type="button" className="tk-btn tk-btn-ghost" onClick={() => openAccount('signin')}>Sign in</button>
                </div>
            </>,
        );
    }
    if (!grove.enabled) return shell(<p className="gl-hint">Grove is paused. Turn it on in Settings to grow habits with friends.</p>);
    if (!grove.me) {
        return shell(
            <>
                <p className="gl-hint">Choose how friends see you first, then you can invite someone.</p>
                <button type="button" className="tk-btn tk-btn-soft" onClick={() => navigate('/grove')}>Open Grove</button>
            </>,
        );
    }

    if (!itemId) {
        return shell(
            <>
                <p className="gl-hint">Habits shared with a friend last longer: you see each other&apos;s check-ins and cheer each other on. Friends see only done, did more or rest day.</p>
                <button type="button" className="tk-btn tk-btn-ghost gl-invite" onClick={() => setInviteOpen(true)} disabled={offline} title={offline ? "You're offline" : undefined}>
                    <UserPlus size={14} /> Invite a friend
                </button>
                {offline && <p className="gv-quiet">You&apos;re offline. Inviting waits until you&apos;re back.</p>}
                <InviteSheet isOpen={inviteOpen} onClose={() => setInviteOpen(false)} habit={habit} />
            </>,
        );
    }

    if (!info) return shell(<p className="gl-hint">Loading your buddies…</p>);

    return shell(
        <>
            <ul className="gv-buddies" data-testid="partner-list">
                <li className="gv-buddy is-me">
                    <GroveFace value={grove.me?.avatar} name={grove.me?.displayName} size={28} />
                    <span className="gv-buddy-name">You</span>
                    <Dots days={mineDays} label="Your last 14 days" />
                </li>
                {partners.filter((m) => m.status !== 'removed' && m.status !== 'declined').map((m) => {
                    const days = info.days?.[m.userId] || {};
                    const away = m.status === 'left';
                    const waiting = m.status === 'invited';
                    return (
                        <li key={m.userId} className={`gv-buddy ${away ? 'is-away' : ''}`} data-testid="partner-row">
                            <GroveFace value={m.avatar} name={m.name} size={28} />
                            <span className="gv-buddy-name">{m.name}</span>
                            {away ? <span className="gv-quiet" data-testid="partner-left">{m.name} left this habit.</span>
                                : waiting ? <span className="gv-quiet">Invited</span>
                                    : (
                                        <>
                                            <Dots days={days} label={`${m.name}'s last 14 days`} />
                                            <span className="gv-today" data-testid="partner-today">{checkedInToday(days, today) ? 'Checked in today' : ''}</span>
                                            <button type="button" className="tk-icon-btn" aria-label={`Send ${m.name} a leaf`} title="Send a leaf" onClick={() => setLeafFor(m)}><Leaf size={14} /></button>
                                        </>
                                    )}
                        </li>
                    );
                })}
            </ul>
            <p className="gv-together" data-testid="together-days">{togetherLine(together)}</p>
            {(info.stale || offline) && <p className="gv-quiet" data-testid="partner-stale">{offline ? "You're offline. " : ''}{info.cachedAt ? `Last updated ${ago(info.cachedAt)}.` : ''}</p>}
            <div className="gv-row">
                {info.item?.amOwner && info.room > 0 && (
                    <button type="button" className="tk-btn tk-btn-ghost" onClick={() => setInviteOpen(true)} disabled={offline} title={offline ? "You're offline" : undefined}>
                        <UserPlus size={14} /> Invite another friend
                    </button>
                )}
                <button type="button" className="tk-btn tk-btn-quiet" onClick={leave} disabled={offline || busy} title={offline ? "You're offline" : undefined}>
                    <LogOut size={14} /> Leave
                </button>
            </div>
            <InviteSheet isOpen={inviteOpen} onClose={() => setInviteOpen(false)} habit={habit} members={info.members} />
            <LeafPicker person={leafFor ? { userId: leafFor.userId, name: leafFor.name } : null} isOpen={Boolean(leafFor)} onClose={() => setLeafFor(null)} kind="checkin" targetId={`habit-${itemId}-${today}`} />
        </>,
    );
};

export default PartnerPanel;
