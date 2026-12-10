import React from 'react';

/* PROF-1: a swaying sprout in a little pot. */
const Sprout = () => (
    <svg className="pf-mc" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <g className="mc-sway">
            <path className="mc-cline" d="M32 40 V24" />
            <path className="mc-body" d="M32 28 C20 28 15 20 15 12 C25 12 32 17 32 28 Z" />
            <path className="mc-body" d="M32 24 C42 24 49 18 49 9 C39 9 32 14 32 24 Z" />
            <path className="mc-hi" d="M32 24 C28 21 23 17 18 14 C24 16 29 19 32 24 Z" />
        </g>
        <path className="mc-white" style={{ opacity: 0.92 }} d="M16 40 H48 L44 58 H20 Z" />
        <path className="mc-soft" d="M16 40 H48 L47.4 43 H16.6 Z" />
        <g className="mc-blink-b">
            <circle className="mc-ink" cx="27" cy="48" r="1.8" />
            <circle className="mc-ink" cx="37" cy="48" r="1.8" />
        </g>
        <path className="mc-line" d="M29.5 51.5 Q32 53.5 34.5 51.5" />
    </svg>
);
export default Sprout;
