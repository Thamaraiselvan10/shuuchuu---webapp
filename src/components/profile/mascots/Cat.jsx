import React from 'react';

/* PROF-1: a blinking cat. */
const Cat = () => (
    <svg className="pf-mc" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <path className="mc-body" d="M14 30 L15 10 L29 21 Z M50 30 L49 10 L35 21 Z" />
        <path className="mc-soft" d="M18 24 L19 15 L25 20 Z M46 24 L45 15 L39 20 Z" />
        <ellipse className="mc-body" cx="32" cy="38" rx="19" ry="16" />
        <ellipse className="mc-hi" cx="32" cy="46" rx="11" ry="6" />
        <g className="mc-blink">
            <ellipse className="mc-ink" cx="24.5" cy="36" rx="2.4" ry="3.2" />
            <ellipse className="mc-ink" cx="39.5" cy="36" rx="2.4" ry="3.2" />
        </g>
        <path className="mc-ink" d="M30 41 H34 L32 43.5 Z" />
        <path className="mc-line" d="M32 43.5 V45 M32 45 Q29.5 47.5 27.5 45.5 M32 45 Q34.5 47.5 36.5 45.5" />
        <path className="mc-line" style={{ opacity: 0.5 }} d="M12 41 L20 42 M12 46 L20 44.5 M52 41 L44 42 M52 46 L44 44.5" />
    </svg>
);
export default Cat;
