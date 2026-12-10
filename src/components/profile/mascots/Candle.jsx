import React from 'react';

/* PROF-1: a flickering candle. */
const Candle = () => (
    <svg className="pf-mc" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <circle className="mc-glow" cx="32" cy="19" r="15" style={{ fill: 'var(--mc-flame)' }} />
        <ellipse className="mc-soft" cx="32" cy="57" rx="17" ry="3" />
        <rect className="mc-body" x="21" y="28" width="22" height="28" rx="4" />
        <path className="mc-hi" d="M21 32 Q32 37 43 32 V36 Q39 40 36 36 Q32 41 28 36 Q24 40 21 36 Z" />
        <path className="mc-line" d="M32 28 V24" />
        <path className="mc-flame" style={{ fill: 'var(--mc-flame)' }} d="M32 9 C39 17 39 24 32 26 C25 24 25 17 32 9 Z" />
        <path className="mc-white mc-flame" style={{ opacity: 0.85 }} d="M32 17 C35 21 35 24 32 25 C29 24 29 21 32 17 Z" />
        <g className="mc-blink">
            <circle className="mc-ink" cx="27" cy="45" r="1.9" />
            <circle className="mc-ink" cx="37" cy="45" r="1.9" />
        </g>
        <path className="mc-line" d="M29.5 49 Q32 51.5 34.5 49" />
    </svg>
);
export default Candle;
