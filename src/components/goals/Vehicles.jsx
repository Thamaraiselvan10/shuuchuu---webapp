import React from 'react';

/*
 * GOAL-6: the little vehicles that ride a goal's milestone road. Code-drawn side views facing right, animated with CSS only
 * (wheels turn, the body bobs, the propeller spins, the flame flickers, the walker swings). Body colour follows the goal (--gl-c).
 * Animation is off for reduced motion (see goals.css, .gl-vehicle).
 */
const DARK = '#2b2f3a';
const GLASS = '#dff1ff';

const Wheel = ({ cx, cy, r }) => (
    <g>
        <circle cx={cx} cy={cy} r={r} fill={DARK} />
        <g className="gl-veh-spin" style={{ transformOrigin: `${cx}px ${cy}px` }}>
            <circle cx={cx} cy={cy} r={r * 0.55} fill="#cfd4de" />
            <path d={`M${cx - r * 0.5} ${cy} H${cx + r * 0.5} M${cx} ${cy - r * 0.5} V${cy + r * 0.5}`} stroke={DARK} strokeWidth="1.3" strokeLinecap="round" />
        </g>
    </g>
);

const Car = () => (
    <svg viewBox="0 0 64 38" aria-hidden="true">
        <ellipse cx="33" cy="34" rx="26" ry="2.2" fill="rgba(0,0,0,0.18)" />
        <g className="gl-veh-bob">
            <path d="M4 26 V20 Q4 16.5 8.5 16 L18 14.5 L24.5 7 Q25.5 6 27.5 6 H42 Q44 6 45.5 7.5 L51.5 14.5 L58 16.5 Q61.5 17.5 61.5 21 V26 Z" fill="var(--gl-c)" />
            <path d="M22 14.5 L27.5 8.5 H35 V14.5 Z M37.5 8.5 H43 L48.5 14.5 H37.5 Z" fill={GLASS} />
            <rect x="4" y="22.5" width="57.5" height="1.6" fill="rgba(0,0,0,0.14)" />
            <circle cx="59" cy="20" r="2" fill="#ffd95a" />
            <rect x="3.5" y="19" width="3" height="3" rx="1" fill="#ff6b5e" />
        </g>
        <Wheel cx={17} cy={28} r={6.6} />
        <Wheel cx={48} cy={28} r={6.6} />
    </svg>
);

const Bike = () => (
    <svg viewBox="0 0 64 40" aria-hidden="true">
        <ellipse cx="33" cy="36.5" rx="24" ry="2" fill="rgba(0,0,0,0.18)" />
        <g className="gl-veh-spin" style={{ transformOrigin: '14px 28px' }}>
            <circle cx="14" cy="28" r="9" fill="none" stroke={DARK} strokeWidth="2.2" />
            <path d="M5 28 H23 M14 19 V37 M7.6 21.6 L20.4 34.4 M20.4 21.6 L7.6 34.4" stroke={DARK} strokeWidth="0.8" />
        </g>
        <g className="gl-veh-spin" style={{ transformOrigin: '50px 28px' }}>
            <circle cx="50" cy="28" r="9" fill="none" stroke={DARK} strokeWidth="2.2" />
            <path d="M41 28 H59 M50 19 V37 M43.6 21.6 L56.4 34.4 M56.4 21.6 L43.6 34.4" stroke={DARK} strokeWidth="0.8" />
        </g>
        <g className="gl-veh-bob">
            <path d="M14 28 L26 14 H42 L50 28 M26 14 L31 28 H14 M31 28 L42 14" fill="none" stroke="var(--gl-c)" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
            <path d="M22.5 12.5 H29 M41 11.5 H46 L43 14" stroke={DARK} strokeWidth="2.2" strokeLinecap="round" fill="none" />
            <path d="M28 12 L33 3.5 M33 3.5 L41 9 L45 11" stroke="var(--gl-c)" strokeWidth="3.6" strokeLinecap="round" fill="none" />
            <circle cx="35.5" cy="-0.5" r="3.6" fill="#f2c9a5" />
            <path d="M32 -2.4 Q35.5 -6.5 39.5 -2.6 Z" fill={DARK} />
            <g className="gl-veh-pedal" style={{ transformOrigin: '31px 28px' }}>
                <path d="M31 28 L26.5 33 M31 28 L35.5 23" stroke={DARK} strokeWidth="2" strokeLinecap="round" />
            </g>
        </g>
    </svg>
);

const Walk = () => (
    <svg viewBox="0 0 40 46" aria-hidden="true">
        <ellipse cx="20" cy="43" rx="10" ry="1.8" fill="rgba(0,0,0,0.18)" />
        <g className="gl-veh-bob">
            <circle cx="21" cy="7" r="4.4" fill="#f2c9a5" />
            <path d="M16.6 5.6 Q21 0.6 25.6 5.2 Q21 3.8 16.6 5.6 Z" fill={DARK} />
            <path d="M20 12 L19 27" stroke="var(--gl-c)" strokeWidth="6" strokeLinecap="round" />
            <g className="gl-veh-arm-a" style={{ transformOrigin: '20px 14px' }}><path d="M20 14 L20 25" stroke="#f2c9a5" strokeWidth="3" strokeLinecap="round" /></g>
            <g className="gl-veh-arm-b" style={{ transformOrigin: '20px 14px' }}><path d="M20 14 L20 25" stroke="var(--gl-c)" strokeWidth="3" strokeLinecap="round" opacity="0.75" /></g>
            <g className="gl-veh-leg-a" style={{ transformOrigin: '19px 27px' }}><path d="M19 27 L19 40" stroke={DARK} strokeWidth="3.6" strokeLinecap="round" /><path d="M19 40 H23" stroke={DARK} strokeWidth="3" strokeLinecap="round" /></g>
            <g className="gl-veh-leg-b" style={{ transformOrigin: '19px 27px' }}><path d="M19 27 L19 40" stroke="#444b5c" strokeWidth="3.6" strokeLinecap="round" /><path d="M19 40 H23" stroke="#444b5c" strokeWidth="3" strokeLinecap="round" /></g>
        </g>
    </svg>
);

const Plane = () => (
    <svg viewBox="0 0 68 34" aria-hidden="true">
        <g className="gl-veh-pitch" style={{ transformOrigin: '34px 17px' }}>
            <path d="M6 14 L2 5 H9 L16 13 Z" fill="var(--gl-c)" />
            <path d="M6 18 Q6 12 18 11.5 H50 Q62 12 64 17 Q62 22.5 50 23 H18 Q6 23 6 18 Z" fill="#f4f6fa" stroke="rgba(0,0,0,0.16)" strokeWidth="0.8" />
            <path d="M8 19.5 Q30 21 63 18.5" stroke="var(--gl-c)" strokeWidth="2.2" fill="none" />
            <path d="M44 12.5 Q47 9 52 12.5 Z" fill={GLASS} />
            <path d="M26 20 L16 30 H24 L38 21 Z" fill="var(--gl-c)" />
            <path d="M28 12 L20 4 H28 L38 11.5 Z" fill="#dfe4ee" />
            <g className="gl-veh-prop" style={{ transformOrigin: '64.5px 17px' }}>
                <ellipse cx="64.5" cy="17" rx="1.8" ry="9" fill={DARK} opacity="0.55" />
            </g>
        </g>
    </svg>
);

const Rocket = () => (
    <svg viewBox="0 0 68 34" aria-hidden="true">
        <g className="gl-veh-bob">
            <g className="gl-veh-flame" style={{ transformOrigin: '14px 17px' }}>
                <path d="M16 17 Q4 12 0 17 Q4 22 16 17 Z" fill="#ff9a3c" />
                <path d="M16 17 Q9 14.5 5.5 17 Q9 19.5 16 17 Z" fill="#ffe27a" />
            </g>
            <path d="M16 10 L8 3 H20 L26 10 Z M16 24 L8 31 H20 L26 24 Z" fill="var(--gl-c)" />
            <path d="M14 17 Q14 9 26 8.5 H46 Q60 9.5 66 17 Q60 24.5 46 25.5 H26 Q14 25 14 17 Z" fill="#f4f6fa" stroke="rgba(0,0,0,0.16)" strokeWidth="0.8" />
            <path d="M48 8.8 Q60 10 66 17 Q60 24 48 25.2 Q54 17 48 8.8 Z" fill="var(--gl-c)" />
            <circle cx="36" cy="17" r="4.2" fill={GLASS} stroke={DARK} strokeWidth="1.4" />
            <rect x="22" y="15.5" width="8" height="3" rx="1.5" fill="rgba(0,0,0,0.12)" />
        </g>
    </svg>
);

export const VEHICLES = [
    { id: 'car', label: 'Car', Art: Car },
    { id: 'bike', label: 'Bike', Art: Bike },
    { id: 'walk', label: 'On foot', Art: Walk },
    { id: 'plane', label: 'Plane', Art: Plane },
    { id: 'rocket', label: 'Rocket', Art: Rocket },
];

/** One vehicle drawing. `size` is its width in px. */
export const VehicleArt = ({ id, size = 56 }) => {
    const v = VEHICLES.find((x) => x.id === id) || VEHICLES[0];
    return <span className={`gl-vehicle is-${v.id}`} style={{ width: size }} aria-hidden="true"><v.Art /></span>;
};
