import React from 'react';

/* PROF-1: a bobbing whale with a little spout. */
const Whale = () => (
    <svg className="pf-mc" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <g className="mc-bob">
            <path className="mc-line mc-spout" style={{ stroke: 'currentColor', strokeWidth: 2.4 }} d="M40 18 V12 M40 12 Q36 9 34 12 M40 12 Q44 9 46 12" />
            <path className="mc-body" d="M7 38 C7 26 18 20 32 21 C46 22 57 30 57 40 C57 50 46 54 32 54 C18 54 7 50 7 38 Z" />
            <path className="mc-body" d="M12 36 C4 34 3 26 6 22 C9 27 13 29 17 30 Z" />
            <path className="mc-hi" d="M14 44 C24 50 44 50 54 43 C52 50 44 53 32 53 C22 53 15 50 14 44 Z" />
            <path className="mc-soft" d="M34 27 C42 26 50 30 53 36 C46 32 40 30 34 27 Z" />
            <g className="mc-blink">
                <circle className="mc-ink" cx="46" cy="36" r="2.2" />
            </g>
            <path className="mc-line" d="M48 42 Q52 43 54 41" />
            <circle className="mc-white" style={{ opacity: 0.3 }} cx="42" cy="41" r="2.6" />
        </g>
        <path className="mc-cline mc-wave" style={{ strokeWidth: 2.2, opacity: 0.55 }} d="M8 57 Q14 54 20 57 T32 57 T44 57 T56 57" />
    </svg>
);
export default Whale;
