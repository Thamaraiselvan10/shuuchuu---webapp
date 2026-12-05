import React from 'react';

/*
 * Cover illustrations for the Calm toolkit. One drawing per practice, built from
 * what the practice does (a long exhale, a square to trace, a closing moon, ...).
 * White line art on the card's own color; motion only answers a hover.
 */
const ART = {
    sigh: (
        <>
            <circle className="pa-rip pa-r3" cx="100" cy="74" r="62" />
            <circle className="pa-rip pa-r2" cx="100" cy="74" r="42" />
            <circle className="pa-rip pa-r1" cx="100" cy="74" r="22" />
            <path className="pa-line" d="M10 80 C 38 46 62 46 84 72 S 128 106 158 66 S 188 44 194 50" />
            <circle className="pa-dot" cx="194" cy="50" r="4" />
        </>
    ),
    box: (
        <>
            <rect className="pa-fill" x="64" y="24" width="72" height="72" rx="12" />
            <rect className="pa-line" x="64" y="24" width="72" height="72" rx="12" />
            <rect className="pa-line pa-faint" x="80" y="40" width="40" height="40" rx="7" />
            <circle className="pa-orbit" cx="0" cy="0" r="6.5" />
        </>
    ),
    '478': (
        <>
            <circle className="pa-line pa-faint" cx="100" cy="60" r="50" />
            <circle className="pa-line pa-faint" cx="100" cy="60" r="36" />
            <mask id="pa-moon-mask">
                <rect width="200" height="120" fill="#fff" />
                <circle cx="116" cy="50" r="25" fill="#000" />
            </mask>
            <circle className="pa-solid" cx="98" cy="60" r="28" mask="url(#pa-moon-mask)" />
            <path className="pa-star" d="M150 28 l2.4 6 6 2.4 -6 2.4 -2.4 6 -2.4 -6 -6 -2.4 6 -2.4z" />
            <path className="pa-star pa-s2" d="M44 38 l1.7 4 4 1.7 -4 1.7 -1.7 4 -1.7 -4 -4 -1.7 4 -1.7z" />
            <circle className="pa-dot" cx="160" cy="84" r="2.5" />
            <circle className="pa-dot" cx="54" cy="86" r="2" />
        </>
    ),
    eyes: (
        <>
            <path className="pa-sclera" d="M22 60 Q100 2 178 60 Q100 118 22 60 Z" />
            <g className="pa-iris-g">
                <circle className="pa-iris" cx="100" cy="60" r="27" />
                <circle className="pa-iris-ring" cx="100" cy="60" r="19" />
                <circle className="pa-pupil" cx="100" cy="60" r="11" />
                <circle className="pa-glint" cx="109" cy="51" r="4.5" />
            </g>
            <path className="pa-line" d="M22 60 Q100 2 178 60 Q100 118 22 60 Z" />
        </>
    ),
    stretch: (
        <>
            <circle className="pa-line pa-faint" cx="100" cy="62" r="54" />
            <g className="pa-figure">
                <circle className="pa-solid" cx="100" cy="30" r="9" />
                <path className="pa-limb" d="M100 44 L100 78" />
                <path className="pa-limb" d="M100 54 Q76 48 68 18" />
                <path className="pa-limb" d="M100 54 Q124 48 132 18" />
                <path className="pa-limb" d="M100 78 L86 108" />
                <path className="pa-limb" d="M100 78 L114 108" />
            </g>
        </>
    ),
    ground: (
        <>
            {[5, 4, 3, 2, 1].map((n, row) => (
                <g key={n} className="pa-row" style={{ '--i': row }}>
                    {Array.from({ length: n }).map((_, k) => (
                        <circle key={k} className="pa-dotrow" cx={100 + (k - (n - 1) / 2) * 22} cy={38 + row * 18} r="6" style={{ opacity: 0.3 + row * 0.175 }} />
                    ))}
                </g>
            ))}
        </>
    ),
    gratitude: (
        <>
            <g className="pa-bloom">
                {Array.from({ length: 8 }).map((_, i) => (
                    <ellipse key={i} className="pa-petal" cx="100" cy="30" rx="9.5" ry="19" transform={`rotate(${i * 45} 100 60)`} />
                ))}
                <circle className="pa-core" cx="100" cy="60" r="12" />
            </g>
        </>
    ),
    water: (
        <>
            <path className="pa-solid" d="M100 18 C 100 18 66 56 66 76 a34 34 0 0 0 68 0 C 134 56 100 18 100 18 Z" />
            <path className="pa-line pa-faint" d="M82 82 a18 18 0 0 0 14 17" />
        </>
    ),
    walk: (
        <>
            <path className="pa-line pa-faint" d="M10 100 H190" />
            <circle className="pa-solid" cx="104" cy="28" r="9" />
            <path className="pa-limb" d="M102 42 L98 72 M98 72 L82 100 M98 72 L114 98 M102 50 L84 62 M102 50 L120 64" />
        </>
    ),
};

const PracticeArt = ({ id }) => (
    <svg className={`pa pa-${id}`} viewBox="0 0 200 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
        {ART[id] || ART.sigh}
    </svg>
);

export default PracticeArt;
