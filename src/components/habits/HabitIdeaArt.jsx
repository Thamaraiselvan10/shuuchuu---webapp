import React from 'react';

/*
 * HABIT-6: cover illustrations for the four habit ideas. Same language as wellness PracticeArt:
 * white line art on the card's own colour (.pa classes live in wellness.css, hb-idea ones in habits.css).
 */
const ART = {
    // A strength arc filling toward "Automatic", with a worn path beneath
    shortcut: (
        <>
            <path className="pa-line pa-faint" d="M44 92 A56 56 0 0 1 156 92" />
            <path className="pa-line hb-idea-art-arc" pathLength="100" d="M44 92 A56 56 0 0 1 156 92" />
            <circle className="pa-dot" cx="156" cy="92" r="5" />
            <path className="pa-line pa-faint" d="M18 106 C 56 98 70 108 100 100 S 160 104 182 98" />
        </>
    ),
    // Four dots on a loop: cue, craving, action, reward
    loop: (
        <>
            <circle className="pa-line pa-faint" cx="100" cy="60" r="38" />
            <path className="pa-line hb-idea-art-loop" pathLength="100" d="M100 22 A38 38 0 0 1 138 60" />
            <circle className="pa-solid" cx="100" cy="22" r="8" />
            <circle className="pa-solid" cx="138" cy="60" r="8" />
            <circle className="pa-solid" cx="100" cy="98" r="8" />
            <circle className="pa-solid" cx="62" cy="60" r="8" />
            <path className="pa-star" d="M100 52 l2.6 5.4 5.4 2.6 -5.4 2.6 -2.6 5.4 -2.6 -5.4 -5.4 -2.6 5.4 -2.6z" />
        </>
    ),
    // A tiny seed inside a two-minute ring
    small: (
        <>
            <circle className="pa-line pa-faint" cx="100" cy="60" r="44" />
            <circle className="pa-line hb-idea-art-ring" pathLength="100" cx="100" cy="60" r="44" transform="rotate(-90 100 60)" />
            <path className="pa-line" d="M100 86 V64" />
            <path className="pa-solid" d="M100 66 C 84 66 80 52 84 44 C 96 46 102 54 100 66 Z" />
            <path className="pa-solid" d="M100 62 C 112 60 118 50 116 42 C 106 44 100 52 100 62 Z" />
            <path className="pa-line pa-faint" d="M82 90 H118" />
        </>
    ),
    // Two paths at a fork, one fading and one carrying on
    replace: (
        <>
            <path className="pa-line" d="M100 108 V80" />
            <path className="pa-line pa-dashed" d="M100 80 C 100 64 72 62 54 44" />
            <path className="pa-line hb-idea-art-go" d="M100 80 C 100 64 128 62 146 44" />
            <circle className="pa-dot" cx="146" cy="44" r="6" />
            <circle className="pa-line pa-faint" cx="54" cy="44" r="5" />
        </>
    ),
};

const HabitIdeaArt = ({ id, fit = 'slice' }) => (
    <svg className={`pa hb-idea-art hb-idea-art-${id}`} viewBox="0 0 200 120" preserveAspectRatio={`xMidYMid ${fit}`} aria-hidden="true">
        {ART[id]}
    </svg>
);

export default HabitIdeaArt;
