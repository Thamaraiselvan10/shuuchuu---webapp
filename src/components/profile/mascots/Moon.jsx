import React from 'react';

/* PROF-1: a sleepy moon that rocks gently while little z's drift up. */
const Moon = () => (
    <svg className="pf-mc" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <g className="mc-rock">
            <path className="mc-body" d="M38 8 A25 25 0 1 0 56 44 A20 20 0 0 1 38 8 Z" />
            <path className="mc-hi" d="M30 12 A21 21 0 0 0 14 30 A18 18 0 0 1 30 12 Z" />
            <path className="mc-line" d="M20 33 Q23 36 26 33 M31 38 Q34 41 37 38" />
            <path className="mc-line" d="M24 42 Q27.5 45.5 31 42" />
            <circle className="mc-white" style={{ opacity: 0.3 }} cx="19" cy="40" r="2.6" />
        </g>
        <path className="mc-line mc-zzz" d="M44 24 H50 L44 31 H50" />
        <path className="mc-line mc-zzz b" d="M51 14 H55 L51 19 H55" />
        <circle className="mc-white" style={{ opacity: 0.7 }} cx="52" cy="40" r="1.3" />
    </svg>
);
export default Moon;
