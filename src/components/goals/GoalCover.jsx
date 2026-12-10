import React, { useId, useMemo } from 'react';
import { resolveCover } from '../../data/goalCovers';

/*
 * GOAL-5: the cover of a goal. Either one of the built-in scenes (layered SVG landscapes drawn in code, colours
 * from CSS variables in goals.css so they follow light/dark and the accent theme) or an uploaded picture.
 * Decorative only (aria-hidden): the goal title is always outside the picture, so no text sits on it.
 */

const W = 1200;
const H = 240;
const r1 = (n) => Math.round(n * 10) / 10;

// A small deterministic random generator, so a scene looks the same every time.
const rng = (seed) => {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
};

/** Soft rolling land: gaussian bumps [centre, height, width] plus gentle waves [amp, wavelength, phase]. */
const land = (base, bumps = [], waves = [], { floor = H + 4 } = {}) => {
    const pts = [];
    for (let x = 0; x <= W; x += 10) {
        let y = base;
        for (const [c, h, w] of bumps) y -= h * Math.exp(-(((x - c) / w) ** 2));
        for (const [a, l, p] of waves) y -= a * Math.sin((x / l) * Math.PI * 2 + p);
        pts.push(`${x} ${r1(y)}`);
    }
    const edge = `M${pts.join(' L')}`;
    return { area: `${edge} L${W} ${floor} L0 ${floor} Z`, edge };
};

const leafPath = 'M0 0 C18 -34 66 -38 100 0 C66 38 18 34 0 0 Z';

const Stop = ({ at, v, o = 1 }) => <stop offset={at} style={{ stopColor: `var(${v})`, stopOpacity: o }} />;

const Sky = ({ u, stops = ['--cv-sky1', '--cv-sky2', '--cv-glow'] }) => (
    <>
        <defs>
            <linearGradient id={`${u}sky`} x1="0" y1="0" x2="0" y2="1">
                <Stop at="0" v={stops[0]} />
                <Stop at="0.62" v={stops[1]} />
                <Stop at="1" v={stops[2]} />
            </linearGradient>
        </defs>
        <rect width={W} height={H} fill={`url(#${u}sky)`} />
    </>
);

const Glow = ({ u, id, cx, cy, r, v = '--cv-sun', o = 0.45 }) => (
    <>
        <defs>
            <radialGradient id={`${u}${id}`}>
                <Stop at="0" v={v} o={o} />
                <Stop at="1" v={v} o={0} />
            </radialGradient>
        </defs>
        <circle cx={cx} cy={cy} r={r} fill={`url(#${u}${id})`} />
    </>
);

const Mist = ({ u, id, y, h, o = 0.35, v = '--cv-glow' }) => (
    <>
        <defs>
            <linearGradient id={`${u}${id}`} x1="0" y1="0" x2="0" y2="1">
                <Stop at="0" v={v} o={0} />
                <Stop at="0.5" v={v} o={o} />
                <Stop at="1" v={v} o={0} />
            </linearGradient>
        </defs>
        <rect y={y} width={W} height={h} fill={`url(#${u}${id})`} />
    </>
);

/* ---------------------------------- scenes ---------------------------------- */

const Mountain = ({ u }) => (
    <>
        <Sky u={u} />
        <Glow u={u} id="g" cx={850} cy={92} r={150} />
        <circle cx={850} cy={92} r={30} style={{ fill: 'var(--cv-sun)' }} opacity="0.9" />
        <path d={land(150, [[300, 92, 170], [620, 72, 210], [930, 104, 170], [1110, 62, 130]]).area} style={{ fill: 'var(--cv-l1)' }} />
        <Mist u={u} id="m1" y={128} h={60} o={0.3} />
        <path d={land(180, [[170, 72, 160], [520, 96, 190], [820, 64, 180], [1090, 82, 160]], [[5, 260, 1]]).area} style={{ fill: 'var(--cv-l2)' }} />
        <path d={land(207, [[420, 40, 230], [980, 52, 210]], [[4, 300, 2]]).area} style={{ fill: 'var(--cv-l3)' }} />
        <path d="M150 244 C320 226 250 208 440 202 S650 190 716 170 S760 160 790 156" fill="none" strokeWidth="5" strokeLinecap="round" opacity="0.55" style={{ stroke: 'var(--cv-path)' }} />
        <path d={land(238, [[80, 26, 210], [1010, 34, 230]]).area} style={{ fill: 'var(--cv-l4)' }} />
    </>
);

const Sunrise = ({ u }) => (
    <>
        <Sky u={u} stops={['--cv-sky1', '--cv-sky2', '--cv-glow']} />
        <Glow u={u} id="g" cx={600} cy={152} r={230} o={0.6} />
        <path d={land(152, [[120, 34, 170], [330, 18, 120]], [], { floor: 152 }).area} style={{ fill: 'var(--cv-l1)' }} />
        <path d={land(152, [[1060, 44, 190], [880, 20, 120]], [], { floor: 152 }).area} style={{ fill: 'var(--cv-l1)' }} />
        <circle cx={600} cy={152} r={46} style={{ fill: 'var(--cv-sun)' }} />
        <defs>
            <linearGradient id={`${u}sea`} x1="0" y1="0" x2="0" y2="1">
                <Stop at="0" v="--cv-glow" />
                <Stop at="1" v="--cv-water" />
            </linearGradient>
            <clipPath id={`${u}above`}><rect width={W} height={152} /></clipPath>
        </defs>
        <rect y={152} width={W} height={H - 152} fill={`url(#${u}sea)`} />
        <g clipPath={`url(#${u}above)`}><circle cx={600} cy={152} r={46} style={{ fill: 'var(--cv-sun)' }} /></g>
        {Array.from({ length: 9 }, (_, i) => (
            <rect key={i} x={600 - (90 - i * 6) / 2 + (i % 2 ? 14 : -14)} y={158 + i * 9} width={90 - i * 6} height={2.4} rx={1.2} style={{ fill: 'var(--cv-sun)' }} opacity={0.5 - i * 0.04} />
        ))}
        <path d={land(244, [[1110, 34, 190]]).area} style={{ fill: 'var(--cv-l4)' }} />
    </>
);

const Sprout = ({ u }) => {
    const motes = useMemo(() => { const r = rng(7); return Array.from({ length: 16 }, () => [r() * W, 30 + r() * 150, 1.2 + r() * 2.2, 0.2 + r() * 0.35]); }, []);
    return (
        <>
            <Sky u={u} />
            <Glow u={u} id="g" cx={1000} cy={66} r={180} />
            <circle cx={1000} cy={66} r={26} style={{ fill: 'var(--cv-sun)' }} opacity="0.85" />
            {motes.map(([x, y, s, o], i) => <circle key={i} cx={r1(x)} cy={r1(y)} r={r1(s)} style={{ fill: 'var(--cv-sun)' }} opacity={r1(o)} />)}
            <path d={land(168, [[260, 54, 230], [900, 40, 260]]).area} style={{ fill: 'var(--cv-l1)' }} />
            <path d={land(198, [[640, 36, 280], [60, 40, 200]], [[4, 240, 1]]).area} style={{ fill: 'var(--cv-l2)' }} />
            <path d={land(226, [[720, 8, 300]], [[3, 200, 0]]).area} style={{ fill: 'var(--cv-l3)' }} />
            <g transform="translate(0 4)">
                <path d="M720 226 C722 196 714 172 726 148" fill="none" strokeWidth="4.5" strokeLinecap="round" style={{ stroke: 'var(--cv-leaf)' }} />
                <path d="M723 166 C690 144 664 156 654 178 C686 186 710 182 723 166 Z" style={{ fill: 'var(--cv-leaf)' }} />
                <path d="M726 152 C756 122 792 126 808 144 C782 162 752 164 726 152 Z" style={{ fill: 'var(--cv-leaf2)' }} />
                <path d="M726 152 C752 144 780 140 800 143" fill="none" strokeWidth="1.2" opacity="0.5" style={{ stroke: 'var(--cv-leaf)' }} />
            </g>
            <path d={land(246, [[130, 18, 200], [1060, 22, 220]]).area} style={{ fill: 'var(--cv-l4)' }} />
        </>
    );
};

const River = ({ u }) => (
    <>
        <Sky u={u} />
        <Glow u={u} id="g" cx={600} cy={110} r={190} o={0.4} />
        <path d={land(122, [[170, 70, 190], [1030, 80, 200], [600, 14, 100]], [], { floor: 200 }).area} style={{ fill: 'var(--cv-l1)' }} />
        <path d={land(178, [[60, 84, 220], [1140, 92, 230]], [[4, 300, 0]]).area} style={{ fill: 'var(--cv-l2)' }} />
        <defs>
            <linearGradient id={`${u}w`} x1="0" y1="0" x2="0" y2="1">
                <Stop at="0" v="--cv-glow" />
                <Stop at="1" v="--cv-water" />
            </linearGradient>
        </defs>
        <path d="M556 134 C590 128 640 128 680 136 C664 158 704 174 692 196 C686 214 724 230 780 246 L420 246 C490 230 536 216 530 196 C526 176 536 154 556 134 Z" fill={`url(#${u}w)`} />
        <path d="M600 142 C618 150 600 166 620 180 C634 192 622 210 640 228" fill="none" strokeWidth="1.6" opacity="0.4" strokeLinecap="round" style={{ stroke: 'var(--cv-sun)' }} />
        <path d={land(262, [[70, 70, 230], [1130, 78, 250]]).area} style={{ fill: 'var(--cv-l3)' }} />
        <path d={land(268, [[0, 44, 170], [1200, 50, 190]]).area} style={{ fill: 'var(--cv-l4)' }} />
    </>
);

const Night = ({ u }) => {
    const stars = useMemo(() => { const r = rng(21); return Array.from({ length: 90 }, () => [r() * W, r() * 150, 0.5 + r() * 1.5, 0.25 + r() * 0.7]); }, []);
    return (
        <>
            <Sky u={u} stops={['--cv-n1', '--cv-n2', '--cv-n3']} />
            <Glow u={u} id="neb" cx={260} cy={90} r={240} v="--cv-n3" o={0.35} />
            {stars.map(([x, y, s, o], i) => <circle key={i} cx={r1(x)} cy={r1(y)} r={r1(s)} fill="#fff" opacity={r1(o)} />)}
            <defs>
                <mask id={`${u}moon`}>
                    <rect width={W} height={H} fill="#000" />
                    <circle cx={950} cy={66} r={26} fill="#fff" />
                    <circle cx={962} cy={58} r={24} fill="#000" />
                </mask>
            </defs>
            <Glow u={u} id="mg" cx={950} cy={66} r={110} v="--cv-sun" o={0.3} />
            <rect width={W} height={H} mask={`url(#${u}moon)`} style={{ fill: 'var(--cv-sun)' }} />
            <path d="M420 40 L520 70" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" opacity="0.4" />
            <path d={land(176, [[200, 70, 200], [700, 90, 230], [1100, 60, 160]]).area} style={{ fill: 'var(--cv-nl1)' }} />
            <path d={land(206, [[460, 40, 240], [980, 56, 220]], [[4, 260, 1]]).area} style={{ fill: 'var(--cv-nl2)' }} />
            <path d={land(238, [[120, 24, 220], [880, 22, 240]]).area} style={{ fill: 'var(--cv-nl3)' }} />
        </>
    );
};

const LEAVES = [
    [90, 70, -28, 1.1, 'var(--cv-leaf)', 0.9], [210, 168, 16, 0.8, 'var(--cv-leaf2)', 0.8], [330, 60, 34, 0.7, 'var(--cv-leaf2)', 0.6],
    [470, 150, -14, 1.2, 'var(--cv-leaf)', 0.85], [610, 70, 22, 0.9, 'var(--cv-leaf2)', 0.75], [740, 178, -34, 0.8, 'var(--cv-leaf)', 0.7],
    [860, 80, 10, 1.15, 'var(--cv-leaf)', 0.9], [990, 170, 28, 0.85, 'var(--cv-leaf2)', 0.8], [1110, 64, -22, 1, 'var(--cv-leaf)', 0.85],
    [1040, 214, -8, 0.6, 'var(--cv-leaf2)', 0.55], [150, 218, 30, 0.6, 'var(--cv-leaf2)', 0.55],
];
const Leaves = ({ u }) => (
    <>
        <defs>
            <pattern id={`${u}grain`} width="7" height="7" patternUnits="userSpaceOnUse">
                <circle cx="1.5" cy="2" r="0.6" style={{ fill: 'var(--cv-ink)' }} opacity="0.10" />
                <circle cx="5.2" cy="5.4" r="0.5" style={{ fill: 'var(--cv-ink)' }} opacity="0.07" />
            </pattern>
            <linearGradient id={`${u}paper`} x1="0" y1="0" x2="1" y2="1">
                <Stop at="0" v="--cv-paper" />
                <Stop at="1" v="--cv-paper2" />
            </linearGradient>
        </defs>
        <rect width={W} height={H} fill={`url(#${u}paper)`} />
        <rect width={W} height={H} fill={`url(#${u}grain)`} />
        <circle cx={800} cy={120} r={104} style={{ fill: 'var(--cv-glow)' }} opacity="0.25" />
        <path d="M-10 150 C220 90 420 190 640 128 S1000 70 1210 130" fill="none" strokeWidth="2" opacity="0.35" strokeLinecap="round" style={{ stroke: 'var(--cv-leaf)' }} />
        {LEAVES.map(([x, y, rot, s, fill, o], i) => (
            <g key={i} transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`} opacity={o}>
                <path d={leafPath} style={{ fill }} />
                <path d="M0 0 L88 0" strokeWidth="1.6" opacity="0.35" strokeLinecap="round" style={{ stroke: 'var(--cv-ink)' }} />
            </g>
        ))}
    </>
);

const Dunes = ({ u }) => (
    <>
        <Sky u={u} stops={['--cv-sky1', '--cv-glow', '--cv-d0']} />
        <Glow u={u} id="g" cx={300} cy={110} r={200} o={0.5} />
        <circle cx={300} cy={110} r={38} style={{ fill: 'var(--cv-sun)' }} opacity="0.9" />
        {[
            [150, [[260, 36, 320], [900, 28, 280]], [[6, 420, 0.4]], '--cv-d1'],
            [182, [[620, 44, 300], [60, 30, 200]], [[7, 360, 2]], '--cv-d2'],
            [212, [[980, 36, 260], [300, 26, 220]], [[6, 300, 1]], '--cv-d3'],
            [240, [[560, 18, 320]], [[5, 260, 3]], '--cv-d4'],
        ].map(([base, bumps, waves, v], i) => {
            const l = land(base, bumps, waves);
            return (
                <g key={i}>
                    <path d={l.area} style={{ fill: `var(${v})` }} />
                    <path d={l.edge} fill="none" strokeWidth="1.4" opacity="0.4" style={{ stroke: 'var(--cv-sun)' }} />
                </g>
            );
        })}
    </>
);

const pine = (x, base, h, w) => {
    const tiers = [[0.0, 0.46], [0.24, 0.72], [0.48, 1]];
    return tiers.map(([t, k]) => {
        const top = base - h + h * t;
        const bot = base - h * (1 - Math.min(1, t + 0.44)) ;
        return `M${r1(x)} ${r1(top)} L${r1(x + (w * k) / 2)} ${r1(bot)} L${r1(x - (w * k) / 2)} ${r1(bot)} Z`;
    }).join(' ') + ` M${r1(x - 1.6)} ${r1(base - h * 0.12)} h3.2 v${r1(h * 0.14)} h-3.2 Z`;
};
const Pines = ({ u }) => {
    const rows = useMemo(() => {
        const r = rng(5);
        const row = (n, base, hMin, hMax, wk) => Array.from({ length: n }, (_, i) => {
            const h = hMin + r() * (hMax - hMin);
            return pine(((i + 0.2 + r() * 0.6) * W) / n, base + r() * 6, h, h * wk);
        }).join(' ');
        return [row(34, 166, 34, 56, 0.5), row(22, 196, 56, 88, 0.52), row(11, 240, 96, 146, 0.5)];
    }, []);
    return (
        <>
            <Sky u={u} stops={['--cv-sky1', '--cv-sky2', '--cv-glow']} />
            <Glow u={u} id="g" cx={760} cy={80} r={170} o={0.4} />
            <path d={land(150, [[200, 50, 230], [700, 36, 260]], [], { floor: 170 }).area} style={{ fill: 'var(--cv-l1)' }} />
            <path d={rows[0]} style={{ fill: 'var(--cv-l1)' }} />
            <Mist u={u} id="m1" y={120} h={80} o={0.5} />
            <path d={rows[1]} style={{ fill: 'var(--cv-l2)' }} />
            <Mist u={u} id="m2" y={150} h={80} o={0.4} />
            <path d={rows[2]} style={{ fill: 'var(--cv-l4)' }} />
        </>
    );
};

const Lake = ({ u }) => {
    const mtn = (
        <>
            <path d={land(140, [[240, 84, 170], [700, 62, 210], [1020, 90, 160]], [], { floor: 140 }).area} style={{ fill: 'var(--cv-l1)' }} />
            <path d={land(140, [[100, 48, 150], [520, 56, 170], [880, 40, 150]], [[3, 240, 1]], { floor: 140 }).area} style={{ fill: 'var(--cv-l2)' }} />
        </>
    );
    return (
        <>
            <Sky u={u} />
            <Glow u={u} id="g" cx={700} cy={76} r={150} o={0.4} />
            <circle cx={700} cy={76} r={22} style={{ fill: 'var(--cv-sun)' }} opacity="0.9" />
            {mtn}
            <defs>
                <linearGradient id={`${u}lk`} x1="0" y1="0" x2="0" y2="1">
                    <Stop at="0" v="--cv-glow" o={0.9} />
                    <Stop at="1" v="--cv-water" />
                </linearGradient>
                <clipPath id={`${u}low`}><rect y={140} width={W} height={H - 140} /></clipPath>
            </defs>
            <rect y={140} width={W} height={H - 140} fill={`url(#${u}lk)`} />
            <g clipPath={`url(#${u}low)`}>
                <g transform="translate(0 280) scale(1 -1)" opacity="0.4">{mtn}</g>
                <g transform="translate(0 280) scale(1 -1)" opacity="0.5"><circle cx={700} cy={76} r={22} style={{ fill: 'var(--cv-sun)' }} /></g>
            </g>
            {[[300, 156, 160], [760, 168, 220], [460, 184, 120], [980, 200, 180], [200, 214, 140]].map(([x, y, w], i) => (
                <rect key={i} x={x} y={y} width={w} height={2} rx={1} style={{ fill: 'var(--cv-sun)' }} opacity="0.22" />
            ))}
            <path d={land(246, [[60, 20, 200], [1130, 26, 220]]).area} style={{ fill: 'var(--cv-l4)' }} />
        </>
    );
};

const Terraces = ({ u }) => {
    const bands = [
        [128, [[300, 26, 220], [900, 34, 240]], '--cv-l1'],
        [146, [[600, 20, 300]], '--cv-leaf2'],
        [164, [[200, 16, 260], [1000, 20, 240]], '--cv-water'],
        [184, [[640, 18, 320]], '--cv-leaf'],
        [206, [[160, 14, 280], [980, 16, 260]], '--cv-water'],
        [230, [[560, 12, 320]], '--cv-l3'],
    ];
    return (
        <>
            <Sky u={u} />
            <Glow u={u} id="g" cx={880} cy={70} r={170} o={0.45} />
            <circle cx={880} cy={70} r={24} style={{ fill: 'var(--cv-sun)' }} opacity="0.85" />
            {bands.map(([base, bumps, v], i) => {
                const l = land(base, bumps, [[5 + i, 260 + i * 30, i * 1.3]]);
                return (
                    <g key={i}>
                        <path d={l.area} style={{ fill: `var(${v})` }} />
                        <path d={l.edge} fill="none" strokeWidth="1.5" opacity="0.45" style={{ stroke: 'var(--cv-sun)' }} />
                    </g>
                );
            })}
        </>
    );
};

const Cloud = ({ x, y, s = 1, o = 1 }) => (
    <g transform={`translate(${x} ${y}) scale(${s})`} opacity={o} style={{ fill: 'var(--cv-cloud)' }}>
        <ellipse cx="0" cy="8" rx="64" ry="14" />
        <circle cx="-26" cy="0" r="17" />
        <circle cx="4" cy="-8" r="24" />
        <circle cx="34" cy="0" r="18" />
    </g>
);
const Clouds = ({ u }) => (
    <>
        <Sky u={u} stops={['--cv-sky1', '--cv-sky2', '--cv-glow']} />
        <Glow u={u} id="g" cx={930} cy={60} r={190} o={0.55} />
        <circle cx={930} cy={60} r={28} style={{ fill: 'var(--cv-sun)' }} />
        <Cloud x={180} y={70} s={1.1} o={0.5} />
        <Cloud x={520} y={46} s={0.8} o={0.45} />
        <path d={land(180, [[300, 62, 80], [860, 92, 100]], [], { floor: 200 }).area} style={{ fill: 'var(--cv-l1)' }} />
        <Cloud x={120} y={168} s={2} o={0.55} />
        <Cloud x={560} y={176} s={2.4} o={0.6} />
        <Cloud x={1040} y={170} s={2} o={0.55} />
        <path d={land(216, [], [[8, 220, 0], [5, 110, 1]]).area} style={{ fill: 'var(--cv-cloud)' }} opacity="0.88" />
        <path d={land(236, [], [[6, 180, 2], [4, 90, 0]]).area} style={{ fill: 'var(--cv-cloud)' }} />
    </>
);

const Sea = ({ u }) => (
    <>
        <Sky u={u} />
        <Glow u={u} id="g" cx={440} cy={134} r={210} o={0.5} />
        <circle cx={440} cy={134} r={34} style={{ fill: 'var(--cv-sun)' }} />
        <defs>
            <clipPath id={`${u}above`}><rect width={W} height={140} /></clipPath>
            <linearGradient id={`${u}sea`} x1="0" y1="0" x2="0" y2="1">
                <Stop at="0" v="--cv-glow" />
                <Stop at="1" v="--cv-water" />
            </linearGradient>
        </defs>
        <rect y={140} width={W} height={H - 140} fill={`url(#${u}sea)`} />
        <g clipPath={`url(#${u}above)`}><circle cx={440} cy={134} r={34} style={{ fill: 'var(--cv-sun)' }} /></g>
        <g transform="translate(820 126)">
            <path d="M0 14 C-2 -6 2 -22 4 -30 C20 -14 26 2 28 14 Z" style={{ fill: 'var(--cv-sun)' }} opacity="0.92" />
            <path d="M-4 14 C-6 -2 -10 -12 -18 -18 C-14 -4 -14 6 -14 14 Z" style={{ fill: 'var(--cv-sun)' }} opacity="0.7" />
            <path d="M-22 16 L34 16 C30 24 8 26 -14 24 Z" style={{ fill: 'var(--cv-l3)' }} />
        </g>
        {[[2, 70, '--cv-water'], [3.5, 96, '--cv-l1'], [5, 128, '--cv-l2'], [6.5, 170, '--cv-l3'], [8, 220, '--cv-l4']].map(([a, l, v], i) => (
            <path key={i} d={land(158 + i * 18, [], [[a, l, i * 1.7], [a / 2, l / 2.3, i]]).area} style={{ fill: `var(${v})` }} opacity={i === 0 ? 0.5 : 0.92} />
        ))}
        {[[360, 160, 120], [500, 168, 90], [420, 178, 150], [470, 190, 70]].map(([x, y, w], i) => (
            <rect key={i} x={x} y={y} width={w} height={2.4} rx={1.2} style={{ fill: 'var(--cv-sun)' }} opacity="0.35" />
        ))}
    </>
);

const SCENES = {
    mountain: Mountain, sunrise: Sunrise, sprout: Sprout, river: River, night: Night, leaves: Leaves,
    dunes: Dunes, pines: Pines, lake: Lake, terraces: Terraces, clouds: Clouds, sea: Sea,
};

/** The scene for one preset id. Exported for the picker thumbnails. */
export const CoverScene = ({ id, className = '' }) => {
    const u = `cv${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
    const Scene = SCENES[id] || Mountain;
    return (
        <svg className={`gl-cv gl-cv-${id} ${className}`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
            <Scene u={u} />
        </svg>
    );
};

/** A goal's cover, filling its parent (the parent is position: relative with a height). */
const GoalCover = ({ goal, value, className = '' }) => {
    const cover = resolveCover(value || goal);
    return (
        <div className={`gl-cover-art ${className}`} aria-hidden="true">
            {cover.kind === 'image'
                ? <img src={cover.src} alt="" draggable={false} style={{ objectPosition: `50% ${cover.pos}%` }} />
                : <CoverScene id={cover.id} />}
        </div>
    );
};

export default GoalCover;
