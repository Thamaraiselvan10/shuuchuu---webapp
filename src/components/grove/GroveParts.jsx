import React, { useEffect, useState } from 'react';
import { Copy, RefreshCw, Trees, WifiOff } from 'lucide-react';
import FaceAvatar from '../Avatar';
import ActionMenu from '../ActionMenu';
import { mascotFor } from '../profile/mascots';
import { useGrove } from '../../context/GroveContext';
import { BADGES } from '../../utils/rewardRules';
import { LeafButton } from './LeafButton';
import { ago, groveAvatarFor, initialsFromAvatar } from '../../utils/groveRules';
import './grove.css';

/*
 * Grove building blocks (SOC-3): a face, your card, your grove code, the "start my grove" form.
 * Plain words for anything about privacy. Brief: docs/phase-one/briefs/friends.md Sections 3 and 6.
 */

/** A person's face: a mascot, initials, or nothing yet. */
export const GroveFace = ({ value: raw, name, size = 52 }) => {
    // A mascot this version does not know (a friend on a newer one) shows as initials, never a broken image.
    const value = typeof raw === 'string' && raw.startsWith('mascot:') && !mascotFor(raw) ? null : raw;
    const letters = initialsFromAvatar(value) || (!value ? (name || '').trim().slice(0, 1).toUpperCase() : null);
    return (
        <span className="gv-face" style={{ width: size, height: size, fontSize: size * 0.36 }} aria-hidden="true">
            {letters ? <span>{letters}</span> : <FaceAvatar value={value}><Trees size={size * 0.45} /></FaceAvatar>}
        </span>
    );
};

/** Your Grove card, as accepted friends will see it. */
export const MyCard = ({ me }) => (
    <div className="gv-card gv-mycard" data-testid="grove-card">
        <GroveFace value={me.avatar} name={me.displayName} size={56} />
        <div className="gv-mycard-main">
            <strong>{me.displayName}</strong>
            <span>{me.about || 'Your Grove card: name and face. More only if you choose it in Settings.'}</span>
        </div>
    </div>
);

/** The grove code, large, with Copy and Rotate. */
export const CodeCard = ({ me, busy, onCopy, onRotate, copied }) => (
    <div className="gv-card gv-code">
        <div className="gv-code-text">
            <span className="gv-label">Your grove code</span>
            <code data-testid="grove-code" aria-label={`Your grove code ${me.codeText || ''}`}>{me.codeText || 'SHU-····-····'}</code>
            <p>Share it so a friend can ask to grow with you. Rotate it any time; the old one stops working.</p>
        </div>
        <div className="gv-code-actions">
            <button type="button" className="tk-btn tk-btn-soft" onClick={onCopy} disabled={!me.codeText}>
                <Copy size={14} /> {copied ? 'Copied' : 'Copy'}
            </button>
            <button type="button" className="tk-btn tk-btn-ghost" onClick={onRotate} disabled={busy || !me.codeText}>
                <RefreshCw size={14} /> Rotate
            </button>
        </div>
    </div>
);

/** "Choose how friends see you." Name and face come from Profile; the person can change the name here. */
export const StartForm = ({ profile, busy, error, onStart }) => {
    const [name, setName] = useState((profile?.name || '').trim());
    useEffect(() => { setName((n) => n || (profile?.name || '').trim()); }, [profile?.name]);
    const avatar = groveAvatarFor({ ...profile, name });
    const ok = name.trim().length > 0;
    return (
        <form className="gv-card gv-start" onSubmit={(e) => { e.preventDefault(); if (ok && !busy) onStart(name, avatar); }}>
            <div className="gv-start-head">
                <GroveFace value={avatar} name={name} size={52} />
                <div>
                    <strong>Choose how friends see you.</strong>
                    <span>Your name and picture come from your Profile. Your uploaded photo is never shared.</span>
                </div>
            </div>
            <label className="gv-field">
                <span>Name friends will see</span>
                <input className="tk-input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
            </label>
            {error && <p className="gv-error" role="alert">{error}</p>}
            <div className="gv-row">
                <button type="submit" className="tk-btn tk-btn-primary" disabled={!ok || busy}>Start my grove</button>
            </div>
        </form>
    );
};

/** One quiet line under the card: offline, error, last updated. Nothing when all is well and fresh. */
export const GroveNote = ({ status }) => {
    if (status.state === 'offline') {
        return (
            <p className="gv-note" role="status"><WifiOff size={13} /> You&apos;re offline. Your grove will refresh when you&apos;re back. Everything else works as usual.
                {status.lastRefreshedAt ? ` Last updated ${ago(status.lastRefreshedAt)}.` : ''}</p>
        );
    }
    if (status.state === 'error' && status.error) return <p className="gv-note" role="status">{status.error.message}</p>;
    return null;
};

/* ---------- People (SOC-4) ---------- */

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
/** This week's show-up dots, only when the person chose to share them. */
export const ShowUpDots = ({ week }) => (Array.isArray(week) && week.length === 7 ? (
    <span className="gv-week" role="img" aria-label={`Showed up on ${week.filter(Boolean).length} of 7 days this week`}>
        {week.map((on, i) => <i key={i} className={on ? 'is-on' : ''} title={DAYS[i]} />)}
    </span>
) : null);

/** One person in a list. kind: 'following' | 'followers' | 'requests'. Online-only buttons are disabled offline. */
export const PersonRow = ({ person, kind, offline, onOpen, onGrow, onRespond, onStop, onRemove, onBlock, onLeaf }) => {
    const pending = kind === 'following' && person.status === 'pending';
    const menu = [
        { label: 'View', onSelect: () => onOpen(person) },
        { label: 'Send a leaf', hidden: !onLeaf || kind === 'requests' || pending, onSelect: () => onLeaf(person) },
        'divider',
        { label: pending ? 'Cancel request' : 'Stop growing with', hidden: kind !== 'following', disabled: offline, onSelect: () => onStop(person) },
        { label: 'Remove from your grove', hidden: kind !== 'followers', disabled: offline, onSelect: () => onRemove(person) },
        { label: 'Block', danger: true, disabled: offline, onSelect: () => onBlock(person) },
    ];
    return (
        <li className="gv-person" data-testid="grove-person" data-name={person.name}>
            <button type="button" className="gv-person-open" onClick={() => onOpen(person)} aria-label={`Open ${person.name}`}>
                <GroveFace value={person.avatar} name={person.name} size={40} />
                <span className="gv-person-main">
                    <strong>{person.name}{pending && <em className="gv-chip">Requested</em>}</strong>
                    {person.about && <span>{person.about}</span>}
                </span>
                {kind === 'following' && !pending && <ShowUpDots week={person.snapshot?.showUpWeek} />}
            </button>
            {kind === 'requests' ? (
                <span className="gv-person-actions">
                    <button type="button" className="tk-btn tk-btn-primary" disabled={offline} title={offline ? 'Needs the internet' : undefined} onClick={() => onRespond(person, true)}>Let them</button>
                    <button type="button" className="tk-btn tk-btn-ghost" disabled={offline} title={offline ? 'Needs the internet' : undefined} onClick={() => onRespond(person, false)}>Not now</button>
                </span>
            ) : null}
            {kind === 'followers' && onGrow && (
                <button type="button" className="tk-btn tk-btn-soft gv-grow-back" disabled={offline} onClick={() => onGrow(person)}>Grow with</button>
            )}
            <ActionMenu items={menu} label={`More for ${person.name}`} />
        </li>
    );
};

const sinceText = (iso) => {
    const t = Date.parse(iso || '');
    return Number.isFinite(t) ? new Date(t).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : '';
};

/** Exactly the fields this person chose to share (SOC-6): a key that is not in the snapshot is not shown, not even as "0" or "hidden". */
export const SnapshotView = ({ snapshot }) => {
    const snap = snapshot || {};
    const has = (k) => snap[k] !== undefined && snap[k] !== null;
    const shelf = has('shelf') ? snap.shelf.map((id) => BADGES.find((b) => b.id === id)?.name || null).filter(Boolean) : [];
    const rows = [
        has('showUpWeek') && ['This week', <ShowUpDots key="w" week={snap.showUpWeek} />, 'showUpWeek'],
        has('focusWeekMinutes') && ['Focus this week', `${Math.round(snap.focusWeekMinutes / 60 * 10) / 10} h`, 'focusWeekMinutes'],
        has('level') && ['Level', snap.level, 'level'],
        has('habitsWeek') && ['Habit check-ins this week', snap.habitsWeek, 'habitsWeek'],
        has('identity') && snap.identity.length > 0 && ['Becoming', snap.identity.join(', '), 'identity'],
        has('shelf') && shelf.length > 0 && ['Badge shelf', <span key="s" className="gv-snap-shelf">{shelf.map((n) => <span key={n}>{n}</span>)}</span>, 'shelf'],
    ].filter(Boolean);
    if (!rows.length) return null;
    return (
        <dl className="gv-facts" data-testid="grove-snapshot">
            {rows.map(([label, value, key]) => <div key={key} data-snap={key}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
    );
};

/** The person page: only what they chose to share, and what you have in common. */
export const PersonCard = ({ person, since, offline, cachedAt, onGrow, onStop, onBlock }) => {
    const snap = person.snapshot || {};
    const has = (k) => snap[k] !== undefined && snap[k] !== null;
    const canLeaf = person.iFollow === 'accepted' || person.followsMe;
    const state = person.iFollow === 'accepted' ? 'Growing with' : person.iFollow === 'pending' ? 'Requested' : 'Grow with';
    return (
        <div className="gv-card gv-pcard" data-testid="grove-person-card">
            <div className="gv-pcard-head">
                <GroveFace value={person.avatar} name={person.name} size={72} />
                <div className="gv-pcard-id">
                    <h2>{person.name}</h2>
                    {person.about && <p>{person.about}</p>}
                    {(since || has('since')) && <span className="gv-label">Growing since {sinceText(since) || snap.since}</span>}
                </div>
                <div className="gv-person-actions">
                    {canLeaf && <LeafButton person={person} />}
                    {person.iFollow ? (
                        <button type="button" className="tk-btn tk-btn-ghost" disabled={offline} onClick={() => onStop(person)}>{state === 'Requested' ? 'Requested' : 'Growing with'}</button>
                    ) : (
                        <button type="button" className="tk-btn tk-btn-primary" disabled={offline} onClick={() => onGrow(person)}>Grow with</button>
                    )}
                    <ActionMenu items={[{ label: 'Block', danger: true, disabled: offline, onSelect: () => onBlock(person) }]} label={`More for ${person.name}`} />
                </div>
            </div>
            {offline && cachedAt && <p className="gv-note"><WifiOff size={13} /> You&apos;re offline. Showing what was saved {ago(cachedAt)}.</p>}
            {Object.keys(snap).length > 0 ? (
                <SnapshotView snapshot={snap} />
            ) : (
                <p className="gv-note">{person.iFollow === 'accepted' ? `${person.name} has not shared anything beyond their card yet.` : 'You see more once you grow with each other.'}</p>
            )}
            {Array.isArray(person.shared) && person.shared.length > 0 && (
                <div className="gv-shared"><span className="gv-label">Shared with you</span>
                    <ul>{person.shared.map((i) => <li key={i.id}>{i.title}</li>)}</ul>
                </div>
            )}
        </div>
    );
};

/** Settings > Grove > Blocked people. Unblocking is one tap (they can find you with your code again). */
export const BlockedList = () => {
    const grove = useGrove();
    const people = grove.lists.blocked;
    const offline = grove.status.state === 'offline';
    if (!grove.me) return <span className="gv-note">Nobody is blocked.</span>;
    if (!people.length) return <span className="gv-note" data-testid="blocked-empty">Nobody is blocked.</span>;
    return (
        <ul className="gv-blocked" data-testid="blocked-list">
            {people.map((p) => (
                <li key={p.userId}>
                    <GroveFace value={p.avatar} name={p.name} size={28} />
                    <span>{p.name}</span>
                    <button type="button" className="tk-btn tk-btn-ghost" disabled={offline || grove.busy} title={offline ? 'Needs the internet' : undefined} onClick={() => grove.unblockPerson(p)} aria-label={`Unblock ${p.name}`}>Unblock</button>
                </li>
            ))}
        </ul>
    );
};
