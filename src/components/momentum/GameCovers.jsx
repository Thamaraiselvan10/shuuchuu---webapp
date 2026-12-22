import React from 'react';

/*
 * MOM-10: code-drawn covers for "Your places". Flat shapes, soft gradients, gentle shading, rounded forms.
 * Pure SVG, no files, no network. The art is the same in both themes; only the text scrim (momentum.css) changes.
 * Both covers share the 640 x 260 box; `slice` crops the sides first when the card is narrower.
 */

const W = 640;
const H = 260;

/* ---------- Shuuchuu Corners: a warm isometric cutaway ---------- */

const DX = 160, DY = 76, OX = 330, OY = 92, WALL = 80;
/** Floor coordinates (u along the right wall, v along the left wall, both 0..1) and a height h in pixels -> screen point. */
const P = (u, v, h = 0) => [OX + DX * (u - v), OY + DY * (u + v) - h];
const pts = (list) => list.map(p => p.map(n => Math.round(n * 10) / 10).join(',')).join(' ');
const quad = (a, b, c, d) => pts([a, b, c, d]);

/** An iso box: u0..u1, v0..v1 on the floor, h0..h1 tall. Draws the top, the face toward +u and the face toward +v. */
const Box = ({ u0, v0, u1, v1, h0 = 0, h1, top, left, right, r = 0 }) => (
    <g strokeLinejoin="round" strokeWidth={r} stroke={right}>
        <polygon points={quad(P(u1, v0, h0), P(u1, v1, h0), P(u1, v1, h1), P(u1, v0, h1))} fill={right} />
        <polygon points={quad(P(u0, v1, h0), P(u1, v1, h0), P(u1, v1, h1), P(u0, v1, h1))} fill={left} stroke={left} />
        <polygon points={quad(P(u0, v0, h1), P(u1, v0, h1), P(u1, v1, h1), P(u0, v1, h1))} fill={top} stroke={top} />
    </g>
);

const rightWall = (u, h) => P(u, 0, h);   // a point on the right wall
const leftWall = (v, h) => P(0, v, h);    // a point on the left wall

export const RoomCover = () => {
    const books = [
        [0.5, 18, '#d9826a'], [0.545, 14, '#6e9f8d'], [0.58, 20, '#e7b25c'], [0.625, 15, '#8d7bb8'], [0.66, 19, '#d9826a'], [0.7, 13, '#f3e3c7'],
    ];
    const planks = [0.12, 0.24, 0.36, 0.48, 0.6, 0.72, 0.84];
    return (
        <svg className="mo-cover-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
            <defs>
                <linearGradient id="rc-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fbe9d7" /><stop offset="1" stopColor="#f2c9a8" /></linearGradient>
                <radialGradient id="rc-halo" cx="0.5" cy="0.45" r="0.6"><stop offset="0" stopColor="#fff6e2" stopOpacity="0.95" /><stop offset="1" stopColor="#fff6e2" stopOpacity="0" /></radialGradient>
                <linearGradient id="rc-wl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f3dcc0" /><stop offset="1" stopColor="#ecd0b0" /></linearGradient>
                <linearGradient id="rc-wr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fbe3cf" /><stop offset="1" stopColor="#f6d3b8" /></linearGradient>
                <linearGradient id="rc-floor" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#d9a06a" /><stop offset="1" stopColor="#c58650" /></linearGradient>
                <linearGradient id="rc-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#bfe3f2" /><stop offset="1" stopColor="#fdf0d2" /></linearGradient>
                <radialGradient id="rc-lamp" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stopColor="#ffe9a8" stopOpacity="0.85" /><stop offset="0.5" stopColor="#ffd97a" stopOpacity="0.3" /><stop offset="1" stopColor="#ffd97a" stopOpacity="0" /></radialGradient>
                <linearGradient id="rc-beam" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fffbea" stopOpacity="0.55" /><stop offset="1" stopColor="#fffbea" stopOpacity="0.05" /></linearGradient>
            </defs>

            <rect width={W} height={H} fill="url(#rc-bg)" />
            <ellipse cx="330" cy="120" rx="300" ry="150" fill="url(#rc-halo)" />
            {[[70, 50, 3], [120, 150, 2], [560, 60, 2.5], [590, 140, 2], [510, 30, 2]].map(([x, y, r]) => <circle key={`${x}${y}`} cx={x} cy={y} r={r} fill="#fff6e2" opacity="0.7" />)}

            <g transform="translate(330 150) scale(1.05) translate(-330 -150)">
            {/* floor slab */}
            <polygon points={quad(P(0, 1, 0), P(1, 1, 0), P(1, 1, -12), P(0, 1, -12))} fill="#9a6238" />
            <polygon points={quad(P(1, 0, 0), P(1, 1, 0), P(1, 1, -12), P(1, 0, -12))} fill="#835030" />
            <polygon points={quad(P(0, 0), P(1, 0), P(1, 1), P(0, 1))} fill="url(#rc-floor)" />
            {planks.map(v => <line key={v} x1={P(0, v)[0]} y1={P(0, v)[1]} x2={P(1, v)[0]} y2={P(1, v)[1]} stroke="#8a5530" strokeOpacity="0.2" strokeWidth="1.2" />)}
            {[0.2, 0.45, 0.7, 0.9].map(u => <line key={u} x1={P(u, 0.05)[0]} y1={P(u, 0.05)[1]} x2={P(u, 0.12)[0]} y2={P(u, 0.12)[1]} stroke="#8a5530" strokeOpacity="0.16" strokeWidth="1.2" />)}

            {/* walls */}
            <polygon points={quad(P(0, 0, 0), P(0, 1, 0), P(0, 1, WALL), P(0, 0, WALL))} fill="url(#rc-wl)" />
            <polygon points={quad(P(0, 0, 0), P(1, 0, 0), P(1, 0, WALL), P(0, 0, WALL))} fill="url(#rc-wr)" />
            <polygon points={quad(P(0, 0, 0), P(0, 1, 0), P(0, 1, 7), P(0, 0, 7))} fill="#cf9d72" />
            <polygon points={quad(P(0, 0, 0), P(1, 0, 0), P(1, 0, 7), P(0, 0, 7))} fill="#d9a77c" />
            <polyline points={pts([P(0, 1, WALL), P(0, 0, WALL), P(1, 0, WALL)])} fill="none" stroke="#fff4e4" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
            <line x1={P(0, 0)[0]} y1={P(0, 0)[1]} x2={P(0, 0, WALL)[0]} y2={P(0, 0, WALL)[1]} stroke="#e6c7a2" strokeWidth="2" />

            {/* window on the left wall */}
            <polygon points={quad(leftWall(0.26, 30), leftWall(0.62, 30), leftWall(0.62, 70), leftWall(0.26, 70))} fill="#fff4e4" />
            <polygon points={quad(leftWall(0.285, 33), leftWall(0.595, 33), leftWall(0.595, 67), leftWall(0.285, 67))} fill="url(#rc-sky)" />
            <polygon points={quad(leftWall(0.285, 33), leftWall(0.595, 33), leftWall(0.595, 45), leftWall(0.285, 45))} fill="#a9d29a" opacity="0.55" />
            <line x1={leftWall(0.44, 33)[0]} y1={leftWall(0.44, 33)[1]} x2={leftWall(0.44, 67)[0]} y2={leftWall(0.44, 67)[1]} stroke="#fff4e4" strokeWidth="2.4" />
            <line x1={leftWall(0.285, 50)[0]} y1={leftWall(0.285, 50)[1]} x2={leftWall(0.595, 50)[0]} y2={leftWall(0.595, 50)[1]} stroke="#fff4e4" strokeWidth="2.4" />
            {/* curtain */}
            <path d={`M${leftWall(0.22, 76)[0]},${leftWall(0.22, 76)[1]} Q${leftWall(0.25, 40)[0]},${leftWall(0.25, 40)[1]} ${leftWall(0.23, 8)[0]},${leftWall(0.23, 8)[1]} L${leftWall(0.31, 10)[0]},${leftWall(0.31, 10)[1]} Q${leftWall(0.3, 45)[0]},${leftWall(0.3, 45)[1]} ${leftWall(0.33, 76)[0]},${leftWall(0.33, 76)[1]} Z`} fill="#e9a58a" opacity="0.9" />

            {/* picture frame on the left wall */}
            <polygon points={quad(leftWall(0.74, 40), leftWall(0.92, 40), leftWall(0.92, 64), leftWall(0.74, 64))} fill="#b97b4a" />
            <polygon points={quad(leftWall(0.76, 42), leftWall(0.9, 42), leftWall(0.9, 62), leftWall(0.76, 62))} fill="#f6e3c4" />
            <path d={`M${leftWall(0.76, 42)[0]},${leftWall(0.76, 42)[1]} L${leftWall(0.82, 55)[0]},${leftWall(0.82, 55)[1]} L${leftWall(0.86, 48)[0]},${leftWall(0.86, 48)[1]} L${leftWall(0.9, 54)[0]},${leftWall(0.9, 54)[1]} L${leftWall(0.9, 42)[0]},${leftWall(0.9, 42)[1]} Z`} fill="#9cbf9a" />

            {/* shelf with books on the right wall */}
            <g>
                {books.map(([u, h, c]) => (
                    <polygon key={u} points={quad(rightWall(u, 58), rightWall(u + 0.034, 58), rightWall(u + 0.034, 58 + h), rightWall(u, 58 + h))} fill={c} />
                ))}
                <polygon points={quad(rightWall(0.46, 54), rightWall(0.76, 54), rightWall(0.76, 58), rightWall(0.46, 58))} fill="#b97b4a" />
                <polygon points={quad(P(0.46, 0, 54), P(0.76, 0, 54), P(0.76, 0.07, 54), P(0.46, 0.07, 54))} fill="#cf9460" />
            </g>

            {/* light from the window, across the floor */}
            <polygon points={quad(P(0.02, 0.26), P(0.02, 0.62), P(0.5, 0.96), P(0.5, 0.52))} fill="url(#rc-beam)" />

            {/* rug */}
            <g strokeLinejoin="round">
                <polygon points={quad(P(0.2, 0.3), P(0.8, 0.3), P(0.8, 0.88), P(0.2, 0.88))} fill="#d9826a" stroke="#d9826a" strokeWidth="8" />
                <polygon points={quad(P(0.26, 0.37), P(0.74, 0.37), P(0.74, 0.81), P(0.26, 0.81))} fill="none" stroke="#f6dcc2" strokeWidth="2.4" strokeDasharray="1 7" strokeLinecap="round" />
                <polygon points={quad(P(0.31, 0.42), P(0.69, 0.42), P(0.69, 0.76), P(0.31, 0.76))} fill="#e69a82" />
            </g>

            {/* sofa against the right wall */}
            <g>
                <Box u0={0.2} v0={0.03} u1={0.66} v1={0.28} h0={0} h1={13} top="#9fb99a" left="#7f9c7b" right="#6f8d6c" />
                <Box u0={0.2} v0={0.03} u1={0.66} v1={0.1} h0={13} h1={42} top="#a9c3a4" left="#86a382" right="#6f8d6c" />
                <Box u0={0.2} v0={0.1} u1={0.27} v1={0.28} h0={13} h1={29} top="#a9c3a4" left="#86a382" right="#6f8d6c" />
                <Box u0={0.59} v0={0.1} u1={0.66} v1={0.28} h0={13} h1={29} top="#a9c3a4" left="#86a382" right="#6f8d6c" />
                <Box u0={0.28} v0={0.1} u1={0.58} v1={0.27} h0={13} h1={20} top="#c3d8bd" left="#9fbb9a" right="#9fbb9a" />
                {/* a cushion */}
                <Box u0={0.3} v0={0.1} u1={0.38} v1={0.15} h0={20} h1={33} top="#f1c98a" left="#e6b76f" right="#d9a55a" />
            </g>

            {/* a floor lamp, glowing */}
            <g>
                <ellipse cx={P(0.9, 0.12)[0]} cy={P(0.9, 0.12)[1] + 2} rx="62" ry="22" fill="#ffd97a" opacity="0.28" />
                <circle cx={P(0.9, 0.1, 80)[0]} cy={P(0.9, 0.1, 80)[1]} r="46" fill="url(#rc-lamp)" />
                <ellipse cx={P(0.9, 0.1)[0]} cy={P(0.9, 0.1)[1]} rx="12" ry="5" fill="#7a5233" />
                <line x1={P(0.9, 0.1)[0]} y1={P(0.9, 0.1)[1]} x2={P(0.9, 0.1, 74)[0]} y2={P(0.9, 0.1, 74)[1]} stroke="#7a5233" strokeWidth="3" strokeLinecap="round" />
                <path d={`M${P(0.9, 0.1, 74)[0] - 15},${P(0.9, 0.1, 74)[1] - 2} L${P(0.9, 0.1, 74)[0] - 9},${P(0.9, 0.1, 74)[1] - 22} L${P(0.9, 0.1, 74)[0] + 9},${P(0.9, 0.1, 74)[1] - 22} L${P(0.9, 0.1, 74)[0] + 15},${P(0.9, 0.1, 74)[1] - 2} Z`} fill="#fff1cc" stroke="#f3d691" strokeWidth="1.5" strokeLinejoin="round" />
            </g>

            {/* coffee table */}
            <g>
                <Box u0={0.52} v0={0.46} u1={0.7} v1={0.62} h0={9} h1={14} top="#d9a06a" left="#b97b4a" right="#a66d41" />
                {[[0.52, 0.46], [0.7, 0.46], [0.52, 0.62], [0.7, 0.62]].map(([u, v]) => (
                    <line key={`${u}${v}`} x1={P(u, v, 9)[0]} y1={P(u, v, 9)[1]} x2={P(u, v, 0)[0]} y2={P(u, v, 0)[1]} stroke="#8a5530" strokeWidth="3" strokeLinecap="round" />
                ))}
                <ellipse cx={P(0.6, 0.54, 14)[0]} cy={P(0.6, 0.54, 14)[1]} rx="6" ry="2.6" fill="#f6e3c4" />
                <rect x={P(0.6, 0.54, 14)[0] - 5} y={P(0.6, 0.54, 14)[1] - 8} width="10" height="8" rx="2" fill="#f6e3c4" />
                <path d={`M${P(0.6, 0.54, 14)[0] + 5},${P(0.6, 0.54, 14)[1] - 6} q5,0 0,5`} fill="none" stroke="#f6e3c4" strokeWidth="1.6" />
                <path d={`M${P(0.6, 0.54, 14)[0] - 1},${P(0.6, 0.54, 22)[1]} q-3,-4 0,-7 q3,-3 0,-6`} fill="none" stroke="#fff" strokeOpacity="0.7" strokeWidth="1.4" strokeLinecap="round" />
            </g>

            {/* the sleeping cat, curled on the rug */}
            <g transform={`translate(${P(0.36, 0.6)[0]} ${P(0.36, 0.6)[1] + 2})`}>
                <ellipse cx="0" cy="9" rx="22" ry="5" fill="#8a3a2a" opacity="0.2" />
                <ellipse cx="2" cy="1" rx="19" ry="10.5" fill="#f2b97f" />
                <path d="M-8,-5 q4,-3 7,0 M2,-6 q4,-3 7,0 M12,-4 q3,-2 5,1" fill="none" stroke="#dd9a5c" strokeWidth="2.2" strokeLinecap="round" />
                <path d="M18,3 q10,2 6,9 q-3,5 -15,4" fill="none" stroke="#f2b97f" strokeWidth="5" strokeLinecap="round" />
                <circle cx="-13" cy="1" r="8.5" fill="#f6c795" />
                <path d="M-19,-4 l-1,-8 l7,4 Z M-9,-6 l3,-7 l4,7 Z" fill="#f2b97f" strokeLinejoin="round" stroke="#f2b97f" strokeWidth="1.5" />
                <path d="M-17,0 q2,2 4,0 M-11,0 q2,2 4,0" fill="none" stroke="#7b4a2e" strokeWidth="1.3" strokeLinecap="round" />
                <circle cx="-12" cy="4" r="1.1" fill="#e58f8f" />
            </g>

            {/* plant in the front-left corner of the floor */}
            <g>
                <Box u0={0.04} v0={0.78} u1={0.14} v1={0.9} h0={0} h1={14} top="#d9826a" left="#c46f58" right="#b0614c" />
                {[[-16, -30, -28], [-6, -42, -10], [8, -44, 10], [18, -30, 26], [0, -26, 0]].map(([dx, dy, rot], i) => (
                    <ellipse key={i} cx={P(0.09, 0.84, 14)[0] + dx * 0.6} cy={P(0.09, 0.84, 14)[1] + dy * 0.7} rx="6" ry="15" fill={i % 2 ? '#7fae78' : '#93bf88'} transform={`rotate(${rot} ${P(0.09, 0.84, 14)[0] + dx * 0.6} ${P(0.09, 0.84, 14)[1] + dy * 0.7})`} />
                ))}
            </g>
            </g>
        </svg>
    );
};

/* ---------- Shuuchuu Garden: tilled fields at dawn ---------- */

/** Ground plane: X -1..1 across, Y 0 (far) .. 1 (near) -> screen point. Gentle 3/4 view. */
const GY0 = 92, GY1 = 262;
const G = (X, Y) => [330 + X * (230 + 240 * Y), GY0 + (GY1 - GY0) * Y];

/** A clipped hedge: a thick rounded strip with a lighter top edge. */
const HedgeRow = ({ from, to, w, fill, hi }) => (
    <g strokeLinecap="round" fill="none">
        <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} stroke={fill} strokeWidth={w} />
        <line x1={from[0]} y1={from[1] - w * 0.22} x2={to[0]} y2={to[1] - w * 0.22} stroke={hi} strokeWidth={w * 0.42} strokeOpacity="0.75" strokeDasharray={`${w * 0.9} ${w * 0.5}`} />
    </g>
);

const Sprout = ({ x, y, s = 1, ripe = false }) => (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
        <path d="M0,0 q-1,-5 0,-8" stroke="#4f8f4a" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <ellipse cx="-3" cy="-7" rx="3.2" ry="1.9" fill="#79bb68" transform="rotate(-30 -3 -7)" />
        <ellipse cx="3" cy="-8" rx="3.2" ry="1.9" fill="#8bcb77" transform="rotate(30 3 -8)" />
        {ripe && <circle cx="0" cy="-11" r="2.6" fill="#f4a3b8" />}
    </g>
);

export const GardenCover = () => {
    const cols = [[-0.8, -0.56], [-0.52, -0.28], [-0.24, 0], [0.04, 0.28]];
    const rows = [[0.08, 0.21], [0.25, 0.4]];
    const stages = [[2, 1, 0, 0], [1, 2, 1, 0]]; // 0 bare, 1 sprouts, 2 ripe
    return (
        <svg className="mo-cover-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
            <defs>
                <linearGradient id="gc-sky" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#b9b4e6" /><stop offset="0.5" stopColor="#f5c9d0" /><stop offset="1" stopColor="#fde7bf" />
                </linearGradient>
                <radialGradient id="gc-sun" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stopColor="#fff6d6" stopOpacity="1" /><stop offset="0.35" stopColor="#ffe6a8" stopOpacity="0.6" /><stop offset="1" stopColor="#ffe6a8" stopOpacity="0" /></radialGradient>
                <linearGradient id="gc-grass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#b8d98a" /><stop offset="1" stopColor="#8dbd6c" /></linearGradient>
                <linearGradient id="gc-soil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#a9714a" /><stop offset="1" stopColor="#8a5638" /></linearGradient>
                <linearGradient id="gc-water" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#8fd8dc" /><stop offset="1" stopColor="#62b9d0" /></linearGradient>
                <linearGradient id="gc-essence" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#b8fbff" /><stop offset="1" stopColor="#2bc4e0" /></linearGradient>
                <radialGradient id="gc-glow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stopColor="#7ff3ff" stopOpacity="0.75" /><stop offset="1" stopColor="#7ff3ff" stopOpacity="0" /></radialGradient>
            </defs>

            <rect width={W} height="130" fill="url(#gc-sky)" />
            <circle cx="448" cy="86" r="70" fill="url(#gc-sun)" />
            <circle cx="448" cy="88" r="17" fill="#fff3cf" />
            {[[90, 34, 1], [250, 22, 0.8], [560, 40, 0.9]].map(([x, y, s]) => (
                <g key={x} transform={`translate(${x} ${y}) scale(${s})`} fill="#fff" opacity="0.75">
                    <ellipse cx="0" cy="0" rx="34" ry="9" /><ellipse cx="-14" cy="-6" rx="16" ry="9" /><ellipse cx="12" cy="-8" rx="19" ry="11" />
                </g>
            ))}
            {/* hills */}
            <path d="M0,112 C60,76 130,70 200,96 C260,116 320,84 380,80 C450,76 520,102 640,86 L640,140 L0,140 Z" fill="#b6bfe0" />
            <path d="M0,120 C80,96 150,100 230,112 C310,124 380,98 460,100 C540,102 590,116 640,106 L640,150 L0,150 Z" fill="#a9c9a4" />
            <path d="M0,130 C70,114 160,116 250,124 C340,132 430,114 520,118 C570,120 610,126 640,122 L640,160 L0,160 Z" fill="#94bf86" />

            {/* meadow */}
            <rect x="0" y="118" width={W} height="150" fill="url(#gc-grass)" />

            {/* hedges, back row and sides */}
            <HedgeRow from={G(-0.88, 0.04)} to={G(0.36, 0.04)} w={15} fill="#5f9a56" hi="#9fd08a" />
            <HedgeRow from={G(-0.88, 0.06)} to={G(-0.88, 0.42)} w={15} fill="#5f9a56" hi="#9fd08a" />
            <HedgeRow from={G(0.36, 0.06)} to={G(0.36, 0.42)} w={15} fill="#5f9a56" hi="#9fd08a" />

            {/* fields */}
            {rows.map(([y0, y1], ri) => cols.map(([x0, x1], ci) => {
                const stage = stages[ri][ci];
                const a = G(x0, y0), b = G(x1, y0), c = G(x1, y1), d = G(x0, y1);
                const lines = [0.25, 0.5, 0.75];
                return (
                    <g key={`${ri}${ci}`}>
                        <polygon points={quad(a, b, c, d)} fill="url(#gc-soil)" stroke="#c99b6b" strokeWidth="1.4" strokeLinejoin="round" opacity={stage === 0 && ci === 3 ? 0.78 : 1} />
                        {lines.map(t => {
                            const p = G(x0 + 0.01, y0 + (y1 - y0) * t), q = G(x1 - 0.01, y0 + (y1 - y0) * t);
                            return <line key={t} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke="#6f4429" strokeOpacity="0.45" strokeWidth="1.6" strokeLinecap="round" />;
                        })}
                        {stage > 0 && [0.22, 0.5, 0.78].map(t => [0.25, 0.5, 0.75].map(tr => {
                            const p = G(x0 + (x1 - x0) * t, y0 + (y1 - y0) * tr);
                            return <Sprout key={`${t}${tr}`} x={p[0]} y={p[1] - 1} s={0.55 + (ri * 0.12) + (stage === 2 ? 0.2 : 0)} ripe={stage === 2 && tr === 0.5} />;
                        }))}
                    </g>
                );
            }))}

            {/* stream and bridge */}
            <path d="M-10,181 C90,170 170,196 270,186 C380,176 470,198 650,184 L650,214 C470,226 380,206 270,216 C170,224 90,200 -10,212 Z" fill="#cfe7a8" />
            <path d="M-10,185 C90,175 170,200 270,190 C380,180 470,202 650,188 L650,208 C470,220 380,200 270,210 C170,218 90,196 -10,206 Z" fill="url(#gc-water)" />
            <path d="M30,193 q22,-6 44,0 M300,196 q24,-6 48,0 M470,198 q22,-6 44,0 M160,200 q16,-5 32,0" fill="none" stroke="#fff" strokeOpacity="0.65" strokeWidth="2" strokeLinecap="round" />
            <g>
                <path d="M222,191 Q262,172 302,191 L302,204 Q262,186 222,204 Z" fill="#b9814f" />
                <path d="M222,191 Q262,172 302,191" fill="none" stroke="#d9a76f" strokeWidth="3" strokeLinecap="round" />
                {[236, 250, 264, 278, 291].map((x, i) => <line key={x} x1={x} y1={186 - [2, 5, 6, 5, 2][i] + 6} x2={x} y2={199 - [2, 5, 6, 5, 2][i] + 6} stroke="#8a5a30" strokeOpacity="0.5" strokeWidth="1.4" />)}
                <path d="M224,188 Q262,166 300,188" fill="none" stroke="#8a5a30" strokeWidth="2" strokeLinecap="round" />
                <line x1="226" y1="188" x2="226" y2="177" stroke="#8a5a30" strokeWidth="2.4" strokeLinecap="round" />
                <line x1="298" y1="188" x2="298" y2="177" stroke="#8a5a30" strokeWidth="2.4" strokeLinecap="round" />
            </g>

            {/* the blossom tree */}
            <g>
                <path d="M52,176 q2,-30 -2,-52 M52,150 q-12,-8 -18,-20 M52,146 q10,-10 20,-16" fill="none" stroke="#8a5a3a" strokeWidth="6" strokeLinecap="round" />
                <ellipse cx="52" cy="184" rx="26" ry="6" fill="#4f7d3f" opacity="0.28" />
                <circle cx="30" cy="110" r="24" fill="#f4b6c8" /><circle cx="62" cy="96" r="30" fill="#f8c7d5" /><circle cx="86" cy="116" r="22" fill="#f4b6c8" />
                <circle cx="52" cy="122" r="26" fill="#f9d2dd" />
                <circle cx="44" cy="86" r="14" fill="#fde4ea" opacity="0.9" /><circle cx="70" cy="104" r="9" fill="#fde4ea" opacity="0.8" />
                {[[100, 150], [112, 170], [20, 160], [92, 178]].map(([x, y]) => <ellipse key={x} cx={x} cy={y} rx="3" ry="1.8" fill="#f9c6d3" />)}
            </g>

            {/* the essence tank */}
            <g>
                <ellipse cx="548" cy="178" rx="34" ry="8" fill="#4f7d3f" opacity="0.3" />
                <circle cx="548" cy="136" r="62" fill="url(#gc-glow)" />
                <rect x="526" y="166" width="44" height="12" rx="5" fill="#9aa0a9" />
                <rect x="528" y="162" width="40" height="8" rx="3" fill="#c3c8cf" />
                <rect x="530" y="100" width="36" height="64" rx="12" fill="#e8fbff" fillOpacity="0.55" stroke="#cfeff6" strokeWidth="2.4" />
                <rect x="533" y="122" width="30" height="40" rx="9" fill="url(#gc-essence)" />
                <ellipse cx="548" cy="123" rx="15" ry="3.4" fill="#d9fdff" />
                <rect x="538" y="106" width="4" height="30" rx="2" fill="#fff" opacity="0.6" />
                <rect x="526" y="92" width="44" height="12" rx="6" fill="#c9854f" />
                <rect x="540" y="84" width="16" height="10" rx="4" fill="#b87340" />
                {[[543, 144, 2.2], [553, 134, 1.8], [549, 152, 1.6]].map(([x, y, r]) => <circle key={y} cx={x} cy={y} r={r} fill="#fff" opacity="0.85" />)}
                {[[582, 104], [514, 118], [575, 138]].map(([x, y]) => <path key={x} d={`M${x},${y - 4} v8 M${x - 4},${y} h8`} stroke="#c9fbff" strokeWidth="1.6" strokeLinecap="round" opacity="0.9" />)}
                <path d="M570,172 q18,2 22,10" fill="none" stroke="#c9854f" strokeWidth="4" strokeLinecap="round" />
            </g>

            {/* flowers in the foreground */}
            {[[120, 232, '#f4a3b8'], [140, 240, '#fff3cf'], [168, 236, '#f6d36b'], [360, 238, '#f4a3b8'], [388, 246, '#c9b3f0'], [420, 236, '#fff3cf'], [610, 226, '#f6d36b'], [30, 240, '#c9b3f0']].map(([x, y, c]) => (
                <g key={x}>
                    <path d={`M${x},${y} v10`} stroke="#5f9a56" strokeWidth="1.8" strokeLinecap="round" />
                    {[0, 72, 144, 216, 288].map(a => <circle key={a} cx={x + Math.cos(a * Math.PI / 180) * 3.6} cy={y + Math.sin(a * Math.PI / 180) * 3.6} r="2.6" fill={c} />)}
                    <circle cx={x} cy={y} r="1.8" fill="#f2a43a" />
                </g>
            ))}
        </svg>
    );
};
