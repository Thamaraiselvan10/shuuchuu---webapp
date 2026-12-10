import React from 'react';

/* PROF-1: a cloud with rain. */
const Cloud = () => (
    <svg className="pf-mc" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <g className="mc-bob">
            <g className="mc-body">
                <circle cx="21" cy="29" r="10" />
                <circle cx="34" cy="23" r="13" />
                <circle cx="46" cy="30" r="9" />
                <rect x="14" y="30" width="39" height="12" rx="6" />
            </g>
            <ellipse className="mc-hi" cx="29" cy="17" rx="6" ry="3" style={{ transform: 'rotate(-25deg)' }} />
            <rect className="mc-soft" x="14" y="38" width="39" height="4" rx="2" style={{ opacity: 0.1 }} />
            <g className="mc-blink">
                <circle className="mc-ink" cx="27" cy="32" r="1.9" />
                <circle className="mc-ink" cx="40" cy="32" r="1.9" />
            </g>
            <path className="mc-line" d="M30 36 Q33.5 39 37 36" />
        </g>
        <path className="mc-cline mc-drop" style={{ strokeWidth: 2.4 }} d="M20 48 V52" />
        <path className="mc-cline mc-drop b" style={{ strokeWidth: 2.4 }} d="M29 49 V53" />
        <path className="mc-cline mc-drop c" style={{ strokeWidth: 2.4 }} d="M38 48 V52" />
        <path className="mc-cline mc-drop d" style={{ strokeWidth: 2.4 }} d="M47 49 V53" />
    </svg>
);
export default Cloud;
