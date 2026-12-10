import React from 'react';

/* PROF-1: an owl that blinks. */
const Owl = () => (
    <svg className="pf-mc" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <path className="mc-body" d="M14 18 L20 8 L27 15 Z M50 18 L44 8 L37 15 Z" />
        <ellipse className="mc-body" cx="32" cy="36" rx="20" ry="22" />
        <ellipse className="mc-hi" cx="32" cy="46" rx="12" ry="10" />
        <path className="mc-line" style={{ opacity: 0.35 }} d="M27 44 Q32 47 37 44 M27 50 Q32 53 37 50" />
        <path className="mc-soft" d="M12 36 Q8 48 18 54 Q14 46 15 36 Z M52 36 Q56 48 46 54 Q50 46 49 36 Z" />
        <g className="mc-blink">
            <circle className="mc-white" cx="23" cy="31" r="8" />
            <circle className="mc-white" cx="41" cy="31" r="8" />
            <circle className="mc-ink" cx="24" cy="32" r="3.6" />
            <circle className="mc-ink" cx="40" cy="32" r="3.6" />
            <circle className="mc-white" cx="25.2" cy="30.6" r="1.1" />
            <circle className="mc-white" cx="41.2" cy="30.6" r="1.1" />
        </g>
        <path className="mc-ink" d="M29.5 38 H34.5 L32 43 Z" />
    </svg>
);
export default Owl;
