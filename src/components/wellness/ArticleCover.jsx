import React from 'react';
import './wellness.css';

/*
 * Offline illustrated covers for the wellness articles (one scene per article id).
 * Pure inline SVG: no network, no image files. Drawn in white shapes over the
 * article's own gradient, so it follows the colors in articleExtras.js.
 * The artwork sits right of centre so hero text on the left stays readable.
 */

const W = '#fff';

const SCENES = {
    // 1 Deep work: focus rings + laptop
    1: ({ c }) => (<>
        <circle cx="300" cy="92" r="62" fill="none" stroke={W} strokeOpacity=".25" strokeWidth="6" />
        <circle cx="300" cy="92" r="44" fill="none" stroke={W} strokeOpacity=".5" strokeWidth="6" />
        <circle cx="300" cy="92" r="26" fill={W} fillOpacity=".85" />
        <circle cx="300" cy="92" r="9" fill={c} />
        <path d="M300 92 L352 52" stroke={W} strokeWidth="5" strokeLinecap="round" />
        <path d="M352 52 l-4 14 m4 -14 l-14 4" stroke={W} strokeWidth="5" strokeLinecap="round" fill="none" />
    </>),
    // 2 Mindfulness: lotus over ripples
    2: ({ c }) => (<>
        <ellipse cx="300" cy="148" rx="80" ry="12" fill="none" stroke={W} strokeOpacity=".3" strokeWidth="3" />
        <ellipse cx="300" cy="148" rx="54" ry="8" fill="none" stroke={W} strokeOpacity=".5" strokeWidth="3" />
        {[-60, -30, 30, 60].map(r => <ellipse key={r} cx="300" cy="105" rx="13" ry="38" fill={W} fillOpacity=".55" transform={`rotate(${r} 300 142)`} />)}
        <ellipse cx="300" cy="102" rx="14" ry="42" fill={W} fillOpacity=".9" />
        <circle cx="300" cy="62" r="5" fill={c} fillOpacity=".5" />
    </>),
    // 3 Sleep: moon, stars
    3: ({ c }) => (<>
        <path d="M312 44 a54 54 0 1 0 44 84 a44 44 0 1 1 -44 -84z" fill={W} fillOpacity=".92" />
        {[[250, 52, 7], [372, 70, 5], [236, 112, 4], [352, 40, 4]].map(([x, y, r], i) => (
            <path key={i} d={`M${x} ${y - r} L${x + r * .3} ${y - r * .3} L${x + r} ${y} L${x + r * .3} ${y + r * .3} L${x} ${y + r} L${x - r * .3} ${y + r * .3} L${x - r} ${y} L${x - r * .3} ${y - r * .3}z`} fill={W} fillOpacity=".8" />
        ))}
        <text x="318" y="150" fill={W} fillOpacity=".7" fontSize="20" fontWeight="800" fontFamily="sans-serif">z z z</text>
    </>),
    // 4 Digital minimalism: phone with one calm app
    4: ({ c }) => (<>
        <rect x="262" y="34" width="76" height="132" rx="14" fill={W} fillOpacity=".92" />
        <rect x="270" y="48" width="60" height="104" rx="6" fill={c} fillOpacity=".25" />
        {[[276, 56], [304, 56], [276, 84], [304, 84]].map(([x, y], i) => <rect key={i} x={x} y={y} width="20" height="20" rx="6" fill={c} fillOpacity=".12" strokeDasharray="3 3" stroke={c} strokeOpacity=".4" />)}
        <rect x="290" y="116" width="20" height="20" rx="6" fill={c} />
        <path d="M356 54 l16 16 m0 -16 l-16 16" stroke={W} strokeWidth="5" strokeLinecap="round" />
    </>),
    // 5 Pomodoro: tomato timer
    5: ({ c }) => (<>
        <circle cx="300" cy="104" r="54" fill={W} fillOpacity=".92" />
        <path d="M300 54 q-4 -16 -22 -16 q4 14 22 16 q18 -2 22 -16 q-18 0 -22 16z" fill={W} />
        <circle cx="300" cy="104" r="40" fill="none" stroke={c} strokeOpacity=".3" strokeWidth="4" />
        {Array.from({ length: 12 }, (_, i) => <line key={i} x1="300" y1="70" x2="300" y2={i % 3 === 0 ? 78 : 74} stroke={c} strokeWidth="3" strokeLinecap="round" transform={`rotate(${i * 30} 300 104)`} />)}
        <path d="M300 104 V82 M300 104 L318 114" stroke={c} strokeWidth="5" strokeLinecap="round" />
    </>),
    // 6 Remote work: home with laptop
    6: ({ c }) => (<>
        <path d="M236 98 L300 42 L364 98 H350 V160 H250 V98z" fill={W} fillOpacity=".92" />
        <rect x="288" y="120" width="24" height="40" rx="4" fill={c} fillOpacity=".5" />
        <rect x="262" y="104" width="22" height="22" rx="3" fill={c} fillOpacity=".35" />
        <rect x="316" y="104" width="22" height="22" rx="3" fill={c} fillOpacity=".35" />
        <path d="M358 60 v-18 h14 v30" fill="none" stroke={W} strokeOpacity=".6" strokeWidth="4" />
        <path d="M232 160 H368" stroke={W} strokeOpacity=".6" strokeWidth="5" strokeLinecap="round" />
    </>),
    // 7 Nutrition: apple + leaf
    7: ({ c }) => (<>
        <path d="M300 62 c-18 -14 -52 -4 -52 34 c0 34 22 62 40 62 c6 0 8 -3 12 -3 s6 3 12 3 c18 0 40 -28 40 -62 c0 -38 -34 -48 -52 -34z" fill={W} fillOpacity=".92" />
        <path d="M300 62 q2 -18 14 -28" stroke={W} strokeWidth="6" strokeLinecap="round" fill="none" />
        <path d="M312 46 q22 -14 36 4 q-20 14 -36 -4z" fill={W} fillOpacity=".7" />
        <path d="M274 90 q-6 14 0 28" stroke={c} strokeOpacity=".35" strokeWidth="6" strokeLinecap="round" fill="none" />
    </>),
    // 8 Saying no: speech bubble
    8: ({ c }) => (<>
        <path d="M244 48 h112 a16 16 0 0 1 16 16 v52 a16 16 0 0 1 -16 16 h-60 l-26 24 v-24 h-26 a16 16 0 0 1 -16 -16 v-52 a16 16 0 0 1 16 -16z" fill={W} fillOpacity=".92" />
        <text x="300" y="108" textAnchor="middle" fill={c} fontSize="46" fontWeight="900" fontFamily="sans-serif">No.</text>
        <circle cx="378" cy="48" r="5" fill={W} fillOpacity=".6" />
        <circle cx="236" cy="150" r="4" fill={W} fillOpacity=".5" />
    </>),
    // 9 Morning: sunrise
    9: ({ c }) => (<>
        {Array.from({ length: 9 }, (_, i) => <line key={i} x1="300" y1="66" x2="300" y2="44" stroke={W} strokeOpacity=".7" strokeWidth="5" strokeLinecap="round" transform={`rotate(${-80 + i * 20} 300 128)`} />)}
        <path d="M244 128 a56 56 0 0 1 112 0z" fill={W} fillOpacity=".95" />
        <path d="M218 128 H382" stroke={W} strokeWidth="5" strokeLinecap="round" />
        <path d="M240 144 H360 M262 158 H338" stroke={W} strokeOpacity=".45" strokeWidth="5" strokeLinecap="round" />
    </>),
    // 10 Burnout: low battery
    10: ({ c }) => (<>
        <rect x="236" y="68" width="124" height="68" rx="14" fill="none" stroke={W} strokeWidth="7" />
        <rect x="364" y="88" width="12" height="28" rx="4" fill={W} />
        <rect x="248" y="80" width="26" height="44" rx="6" fill={W} fillOpacity=".95" />
        <rect x="282" y="80" width="26" height="44" rx="6" fill={W} fillOpacity=".25" />
        <rect x="316" y="80" width="30" height="44" rx="6" fill={W} fillOpacity=".25" />
        <path d="M296 40 l-14 22 h14 l-8 20" stroke={W} strokeOpacity=".7" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>),
    // 11 2-minute rule: stopwatch with a small slice
    11: ({ c }) => (<>
        <rect x="288" y="36" width="24" height="8" rx="3" fill={W} />
        <path d="M300 44 v10" stroke={W} strokeWidth="6" />
        <circle cx="300" cy="106" r="52" fill={W} fillOpacity=".92" />
        <path d="M300 106 L300 66 A40 40 0 0 1 334 86z" fill={c} />
        <circle cx="300" cy="106" r="5" fill={c} />
        <text x="356" y="68" fill={W} fontSize="30" fontWeight="900" fontFamily="sans-serif">2′</text>
    </>),
    // 12 Hydration: drop + glass
    12: ({ c }) => (<>
        <path d="M300 38 C300 38 252 94 252 120 a48 48 0 0 0 96 0 C348 94 300 38 300 38z" fill={W} fillOpacity=".92" />
        <path d="M274 118 a26 26 0 0 0 20 26" stroke={c} strokeOpacity=".4" strokeWidth="6" strokeLinecap="round" fill="none" />
        <ellipse cx="300" cy="170" rx="64" ry="8" fill="none" stroke={W} strokeOpacity=".4" strokeWidth="3" />
        <circle cx="366" cy="64" r="6" fill={W} fillOpacity=".6" />
        <circle cx="240" cy="70" r="4" fill={W} fillOpacity=".5" />
    </>),
    // 13 Journaling: open notebook + pen
    13: ({ c }) => (<>
        <path d="M232 56 h64 a4 4 0 0 1 4 4 v92 a4 4 0 0 0 -4 -4 h-64z" fill={W} fillOpacity=".92" />
        <path d="M368 56 h-64 a4 4 0 0 0 -4 4 v92 a4 4 0 0 1 4 -4 h64z" fill={W} fillOpacity=".78" />
        {[76, 92, 108, 124].map(y => <path key={y} d={`M244 ${y} h42 M314 ${y} h42`} stroke={c} strokeOpacity=".35" strokeWidth="4" strokeLinecap="round" />)}
        <g transform="rotate(35 350 60)"><rect x="344" y="20" width="12" height="62" rx="3" fill={W} /><path d="M344 82 h12 l-6 12z" fill={W} fillOpacity=".7" /></g>
    </>),
    // 14 Exercise: dumbbell + pulse
    14: ({ c }) => (<>
        <path d="M222 148 h34 l12 -28 l16 44 l16 -66 l14 50 h24 l12 -20 h18" fill="none" stroke={W} strokeOpacity=".5" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="258" y="76" width="84" height="10" rx="5" fill={W} />
        <rect x="246" y="58" width="16" height="46" rx="5" fill={W} fillOpacity=".95" />
        <rect x="338" y="58" width="16" height="46" rx="5" fill={W} fillOpacity=".95" />
        <rect x="232" y="68" width="12" height="26" rx="4" fill={W} fillOpacity=".7" />
        <rect x="356" y="68" width="12" height="26" rx="4" fill={W} fillOpacity=".7" />
    </>),
    // 15 Workspace: monitor, lamp, plant
    15: ({ c }) => (<>
        <rect x="262" y="48" width="100" height="66" rx="8" fill={W} fillOpacity=".92" />
        <rect x="270" y="56" width="84" height="50" rx="4" fill={c} fillOpacity=".3" />
        <path d="M312 114 v16 M296 130 h32" stroke={W} strokeWidth="6" strokeLinecap="round" />
        <path d="M222 150 H378" stroke={W} strokeWidth="6" strokeLinecap="round" />
        <path d="M244 150 v-26 l14 -22" stroke={W} strokeOpacity=".7" strokeWidth="5" strokeLinecap="round" fill="none" />
        <path d="M252 96 l14 -4 l-4 16z" fill={W} fillOpacity=".7" />
        <path d="M372 150 v-20 M372 130 q-14 -4 -12 -18 q12 2 12 18 q14 -4 12 -18 q-12 2 -12 18" stroke={W} strokeOpacity=".75" strokeWidth="5" strokeLinecap="round" fill="none" />
    </>),
    // 16 Breaks: coffee cup + steam
    16: ({ c }) => (<>
        <path d="M262 92 h84 v22 a34 34 0 0 1 -34 34 h-16 a34 34 0 0 1 -34 -34z" fill={W} fillOpacity=".92" />
        <path d="M346 100 h8 a14 14 0 0 1 0 28 h-12" fill="none" stroke={W} strokeWidth="7" />
        <path d="M232 160 H378" stroke={W} strokeOpacity=".6" strokeWidth="5" strokeLinecap="round" />
        {[282, 304, 326].map((x, i) => <path key={x} d={`M${x} 80 q-8 -10 0 -20 q8 -10 0 -20`} stroke={W} strokeOpacity={0.45 + i * .1} strokeWidth="5" strokeLinecap="round" fill="none" />)}
    </>),
    // 17 Reading: open book
    17: ({ c }) => (<>
        <path d="M300 66 C280 52 252 52 232 60 v84 c20 -8 48 -8 68 6z" fill={W} fillOpacity=".92" />
        <path d="M300 66 C320 52 348 52 368 60 v84 c-20 -8 -48 -8 -68 6z" fill={W} fillOpacity=".78" />
        {[80, 96, 112].map(y => <path key={y} d={`M246 ${y} h38 M316 ${y} h38`} stroke={c} strokeOpacity=".3" strokeWidth="4" strokeLinecap="round" />)}
        <path d="M340 52 v28 l8 -7 l8 7 v-28" fill={W} />
        <circle cx="380" cy="40" r="4" fill={W} fillOpacity=".6" />
    </>),
    // 18 Music: headphones + notes
    18: ({ c }) => (<>
        <path d="M250 112 v-14 a50 50 0 0 1 100 0 v14" fill="none" stroke={W} strokeWidth="9" strokeLinecap="round" />
        <rect x="238" y="104" width="26" height="46" rx="10" fill={W} fillOpacity=".95" />
        <rect x="336" y="104" width="26" height="46" rx="10" fill={W} fillOpacity=".95" />
        <path d="M290 96 v24 a7 7 0 1 1 -4 -6 v-18 l22 -5 v20 a7 7 0 1 1 -4 -6 v-14z" fill={W} fillOpacity=".8" />
    </>),
    // 19 Goals: mountain + flag
    19: ({ c }) => (<>
        <path d="M222 156 L282 78 L312 116 L334 88 L384 156z" fill={W} fillOpacity=".55" />
        <path d="M252 156 L300 96 L348 156z" fill={W} fillOpacity=".92" />
        <path d="M300 96 v-40" stroke={W} strokeWidth="5" strokeLinecap="round" />
        <path d="M300 56 h28 l-8 9 l8 9 h-28z" fill={W} />
        <path d="M232 158 q30 -14 50 -4 t50 -6" stroke={c} strokeOpacity=".5" strokeWidth="4" strokeDasharray="2 8" strokeLinecap="round" fill="none" />
    </>),
    // 20 Gratitude: heart + sparkles
    20: ({ c }) => (<>
        <path d="M300 152 C240 112 246 58 282 58 c12 0 18 6 18 12 c0 -6 6 -12 18 -12 c36 0 42 54 -18 94z" fill={W} fillOpacity=".92" />
        <path d="M268 78 q-8 8 -4 20" stroke={c} strokeOpacity=".35" strokeWidth="5" strokeLinecap="round" fill="none" />
        {[[364, 54, 11], [238, 52, 8], [372, 118, 7]].map(([x, y, r], i) => (
            <path key={i} d={`M${x} ${y - r} L${x + r * .3} ${y - r * .3} L${x + r} ${y} L${x + r * .3} ${y + r * .3} L${x} ${y + r} L${x - r * .3} ${y + r * .3} L${x - r} ${y} L${x - r * .3} ${y - r * .3}z`} fill={W} fillOpacity=".85" />
        ))}
    </>),
};

const ArticleCover = ({ id, color = '#2b5f8f', className = '' }) => {
    const Scene = SCENES[id];
    return (
        <svg className={`wl-art ${className}`} viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
            <circle cx="60" cy="40" r="90" fill="#fff" fillOpacity=".07" />
            <circle cx="370" cy="190" r="110" fill="#fff" fillOpacity=".08" />
            <circle cx="180" cy="170" r="40" fill="#fff" fillOpacity=".05" />
            {Scene ? <Scene c={color} /> : null}
        </svg>
    );
};

export default ArticleCover;
