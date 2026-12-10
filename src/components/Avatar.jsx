import React from 'react';
import { mascotFor } from './profile/mascots';

/*
 * PROF-1: the one place that turns a stored avatar value into a face. Understands "mascot:<id>"
 * (code-drawn, animated), the old GIF mascots and any image URL or data URL. Callers keep their own
 * round frame and pass what to show when nothing is set (initials, an icon) as children.
 */
const Avatar = ({ value, children = null }) => {
    const m = mascotFor(value);
    if (m) return <span className="pf-mc-wrap" role="img" aria-label={m.name}><m.Art /></span>;
    if (value) return <img src={value} alt="" />;
    return children;
};

export default Avatar;
