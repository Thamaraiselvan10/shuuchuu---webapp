import React from 'react';
import FaceAvatar from '../Avatar';
import { useProfile } from '../../context/ProfileContext';

/*
 * People on a goal. Phase one: always just "you" (assignee_id / actor_id NULL).
 * Phase two swaps useGoalMembers for real members from the synced database;
 * every component below already takes a list, so nothing else changes.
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

// eslint-disable-next-line no-unused-vars
export const useGoalMembers = (goal) => [useMe()];

/** Find who a step is assigned to (NULL = me). */
export const memberById = (members, id) => members.find(m => (m.id ?? null) === (id ?? null)) || null;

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
