import React from 'react';

/* PROF-1: a coffee cup with steam. */
const Coffee = () => (
    <svg className="pf-mc" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <path className="mc-line mc-steam" style={{ stroke: 'currentColor' }} d="M23 22 C20 18 26 15 23 10" />
        <path className="mc-line mc-steam b" style={{ stroke: 'currentColor' }} d="M32 22 C29 18 35 15 32 10" />
        <path className="mc-line mc-steam c" style={{ stroke: 'currentColor' }} d="M41 22 C38 18 44 15 41 10" />
        <ellipse className="mc-soft" cx="32" cy="57" rx="22" ry="3.5" />
        <path className="mc-cline" style={{ strokeWidth: 4.5 }} d="M47 31 H50 A6.5 6.5 0 0 1 50 44 H45" />
        <path className="mc-body" d="M13 27 H51 V40 A14 14 0 0 1 37 54 H27 A14 14 0 0 1 13 40 Z" />
        <ellipse className="mc-soft" style={{ opacity: 0.4 }} cx="32" cy="27" rx="19" ry="3.4" />
        <path className="mc-hi" d="M17 33 Q17 45 24 50 Q19 44 19 33 Z" />
        <g className="mc-blink">
            <circle className="mc-ink" cx="25" cy="39" r="2" />
            <circle className="mc-ink" cx="39" cy="39" r="2" />
        </g>
        <path className="mc-line" d="M28.5 43.5 Q32 47 35.5 43.5" />
    </svg>
);
export default Coffee;
