import React from 'react';

/* PROF-1: a hopping bunny. */
const Bunny = () => (
    <svg className="pf-mc" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <ellipse className="mc-soft mc-shadow" cx="32" cy="58" rx="15" ry="2.8" />
        <g className="mc-hop">
            <g className="mc-hopear">
                <ellipse className="mc-body" cx="23" cy="17" rx="5.5" ry="14" />
                <ellipse className="mc-body" cx="41" cy="17" rx="5.5" ry="14" />
                <ellipse className="mc-white" style={{ opacity: 0.45 }} cx="23" cy="18" rx="2.4" ry="9" />
                <ellipse className="mc-white" style={{ opacity: 0.45 }} cx="41" cy="18" rx="2.4" ry="9" />
            </g>
            <ellipse className="mc-body" cx="32" cy="42" rx="18" ry="15" />
            <ellipse className="mc-hi" cx="32" cy="49" rx="10" ry="6" />
            <g className="mc-blink">
                <circle className="mc-ink" cx="25" cy="40" r="2.2" />
                <circle className="mc-ink" cx="39" cy="40" r="2.2" />
            </g>
            <circle className="mc-white" style={{ opacity: 0.4 }} cx="21" cy="46" r="3" />
            <circle className="mc-white" style={{ opacity: 0.4 }} cx="43" cy="46" r="3" />
            <path className="mc-ink" d="M30 44 H34 L32 46 Z" />
            <path className="mc-line" d="M32 46 V47.5 M32 47.5 Q29.5 50 27.5 48 M32 47.5 Q34.5 50 36.5 48" />
        </g>
    </svg>
);
export default Bunny;
