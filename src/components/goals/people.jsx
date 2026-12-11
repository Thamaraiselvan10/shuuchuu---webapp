import React, { useCallback, useEffect, useMemo, useState } from 'react';
import FaceAvatar from '../Avatar';
import { useProfile } from '../../context/ProfileContext';
import { useGrove } from '../../context/GroveContext';
import { social, onSocialChanged } from '../../platform';

/*
 * People on a goal. A personal goal is always just "you" (assignee_id / actor_id / done_by NULL).
 * A shared goal (SOC-10) adds the partners from the Grove cache (social.members, works offline): their id is their Grove user id.
 * Every component takes a plain list of people, so nothing else cares where they came from.
 *   person = { id (null = me), name, photo, isMe, role?, status? }
 */

export const useMe = () => {
    const { profile } = useProfile() || {};
    return {
        id: null,
        name: profile?.name?.trim() || 'You',
        photo: profile?.photo || null,
        isMe: true,
    };
};

/** Grove is on, signed in and has a card: the only time any sharing control shows. */
export const useSharingReady = () => {
    const grove = useGrove();
    return grove.available && grove.enabled && Boolean(grove.me);
};

// A Grove avatar value becomes a face only when it is a picture or a mascot; initials are drawn from the name.
export const faceOf = (avatar) => (typeof avatar === 'string' && (avatar.startsWith('mascot:') || avatar.startsWith('data:image')) ? avatar : null);

/**
 * The shared side of one goal, from the main-process cache: { itemId, shared, ready, item, members, room, cap, amOwner, ended, stale, reload }.
 * members are Grove rows ({ userId, role, status, name, avatar, isMe }); `ended` = { at, by, byName } when the owner stopped sharing.
 * Pass null to skip loading (a caller that already has it).
 */
export const useSharedGoal = (goal) => {
    const grove = useGrove();
    const ready = grove.available && grove.enabled && Boolean(grove.me);
    const itemId = goal?.shared_id || null;
    const [info, setInfo] = useState(null);
    const canRead = Boolean(itemId) && grove.available && grove.signedIn;

    const load = useCallback(async () => {
        if (!itemId) return null;
        const out = await social.members(itemId);
        return out?.ok ? out : null;
    }, [itemId]);

    useEffect(() => {
        if (!canRead) { setInfo(null); return undefined; }
        let live = true;
        const run = () => load().then((o) => { if (live) setInfo(o); });
        run();
        const off = onSocialChanged((p) => { if ((p?.parts || []).some((x) => x === 'members' || x === 'goals')) run(); });
        return () => { live = false; off(); };
    }, [canRead, load, grove.status.lastRefreshedAt]);

    const ended = info?.item?.ended || null;
    const byName = ended ? (info.members.find((m) => m.userId === ended.by)?.name || ended.byName || 'Someone') : null;
    return {
        itemId, shared: Boolean(itemId), ready, info,
        item: info?.item || null,
        members: info?.members || [],
        room: info?.room ?? 0, cap: info?.cap ?? 8,
        amOwner: Boolean(info?.item?.amOwner),
        ended: ended ? { ...ended, byName } : null,
        stale: Boolean(info?.stale),
        reload: () => load().then(setInfo),
    };
};

/** The active people on a goal, me first. `me` carries my role on a shared goal. */
export const peopleOf = (sg, me) => {
    if (!sg || !sg.shared || !sg.members.length) return [me];
    const mine = sg.members.find((m) => m.isMe);
    const others = sg.members.filter((m) => !m.isMe && m.status === 'active')
        .map((m) => ({ id: m.userId, name: m.name || 'Someone', photo: faceOf(m.avatar), isMe: false, role: m.role, status: m.status }));
    return [{ ...me, role: mine?.role || 'member', status: 'active' }, ...others];
};

/** `sg` = the result of useSharedGoal when the page already has it (avoids a second read). */
export const useGoalMembers = (goal, sg = null) => {
    const own = useSharedGoal(sg ? null : goal);
    const shared = sg || own;
    const me = useMe();
    return useMemo(() => peopleOf(shared, me), [shared.members, shared.shared, me.name, me.photo]); // eslint-disable-line react-hooks/exhaustive-deps
};

/** Find who a step is assigned to or who did something (NULL = me, '' = nobody). An id nobody knows is someone who left. */
export const memberById = (members, id) => {
    if (id === '') return null;
    const found = members.find((m) => (m.id ?? null) === (id ?? null));
    if (found || id == null) return found || null;
    return { id, name: 'Someone who left', photo: null, isMe: false, left: true };
};

const initials = (name) => (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');

export const Avatar = ({ person, size = 26, title }) => (
    <span
        className="gl-avatar"
        style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }}
        title={title ?? (person ? (person.isMe ? `${person.name} (you)` : person.name) : 'Unassigned')}
    >
        <FaceAvatar value={person?.photo}>{person ? initials(person.name) : '–'}</FaceAvatar>
    </span>
);

/** Overlapping avatars, "+N" after max. */
export const AvatarStack = ({ people, max = 4, size = 26 }) => {
    const shown = people.slice(0, max);
    const extra = people.length - shown.length;
    return (
        <span className="gl-avatars" aria-label={`${people.length} ${people.length === 1 ? 'person' : 'people'}`}>
            {shown.map((p, i) => <Avatar key={p.id ?? `me-${i}`} person={p} size={size} />)}
            {extra > 0 && <span className="gl-avatar gl-avatar-more" style={{ width: size, height: size }}>+{extra}</span>}
        </span>
    );
};
