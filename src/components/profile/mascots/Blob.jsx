import React from 'react';

/* PROF-1: a bouncing blob. */
const Blob = () => (
    <svg className="pf-mc" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <ellipse className="mc-soft mc-shadow" cx="32" cy="57" rx="17" ry="3" />
        <g className="mc-bounce">
            <path className="mc-body" d="M32 10 C46 10 56 22 54 37 C52 50 43 55 32 55 C20 55 10 50 10 37 C10 22 19 10 32 10 Z" />
            <ellipse className="mc-hi" cx="22" cy="21" rx="6" ry="3.5" style={{ transform: 'rotate(-30deg)' }} />
            <g className="mc-blink">
                <circle className="mc-ink" cx="24" cy="36" r="3.2" />
                <circle className="mc-ink" cx="40" cy="36" r="3.2" />
                <circle className="mc-white" cx="25" cy="34.8" r="1" />
                <circle className="mc-white" cx="41" cy="34.8" r="1" />
            </g>
            <path className="mc-ink" d="M27 43 Q32 50 37 43 Z" />
        </g>
    </svg>
);
export default Blob;
