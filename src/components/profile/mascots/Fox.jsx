import React from 'react';

/* PROF-1: a fox with one twitching ear. */
const Fox = () => (
    <svg className="pf-mc" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <path className="mc-body" d="M13 32 L11 9 L28 22 Z" />
        <path className="mc-soft" style={{ opacity: 0.3 }} d="M15 27 L14 15 L23 22 Z" />
        <g className="mc-ear">
            <path className="mc-body" d="M51 32 L53 9 L36 22 Z" />
            <path className="mc-soft" style={{ opacity: 0.3 }} d="M49 27 L50 15 L41 22 Z" />
        </g>
        <path className="mc-body" d="M32 56 C17 56 9 46 9 35 C9 26 18 20 32 20 C46 20 55 26 55 35 C55 46 47 56 32 56 Z" />
        <path className="mc-white" style={{ opacity: 0.92 }} d="M32 56 C22 56 14 50 12 41 Q22 44 32 40 Q42 44 52 41 C50 50 42 56 32 56 Z" />
        <g className="mc-blink">
            <circle className="mc-ink" cx="23" cy="36" r="2.3" />
            <circle className="mc-ink" cx="41" cy="36" r="2.3" />
        </g>
        <ellipse className="mc-ink" cx="32" cy="46" rx="3" ry="2.2" />
        <path className="mc-line" d="M32 48 Q30 50.5 28 49.5 M32 48 Q34 50.5 36 49.5" />
    </svg>
);
export default Fox;
