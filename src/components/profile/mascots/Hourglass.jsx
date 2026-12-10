import React from 'react';

/* PROF-1: a ticking hourglass. */
const Hourglass = () => (
    <svg className="pf-mc" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <g className="mc-tick">
            <path className="mc-white" style={{ opacity: 0.22 }} d="M18 13 H46 C46 26 37 30 33 32 C37 34 46 38 46 51 H18 C18 38 27 34 31 32 C27 30 18 26 18 13 Z" />
            <path className="mc-body mc-top-sand" d="M21 15 H43 C42 23 37 26 32 29 C27 26 22 23 21 15 Z" />
            <path className="mc-body mc-bot-sand" d="M32 36 C38 40 42 44 43 49 H21 C22 44 26 40 32 36 Z" />
            <rect className="mc-body mc-grain" x="31" y="31" width="2" height="3" rx="1" />
            <path className="mc-line" d="M18 13 H46 C46 26 37 30 33 32 C37 34 46 38 46 51 H18 C18 38 27 34 31 32 C27 30 18 26 18 13 Z" />
            <rect className="mc-body" x="13" y="8" width="38" height="6" rx="3" />
            <rect className="mc-body" x="13" y="50" width="38" height="6" rx="3" />
            <rect className="mc-hi" x="16" y="9.5" width="14" height="1.8" rx="0.9" />
        </g>
    </svg>
);
export default Hourglass;
