import React from 'react';

/*
 * HABIT-7: the animated scenes for "How habits work". Each scene is a function of `b`, the story beat
 * (0..n-1). Things appear and move when b reaches them; the CSS (habits.css, hs- prefix) does the motion.
 * White line art on the card's own colour, like the Wellness covers.
 */
const on = (b, n) => (b >= n ? 'is-on' : '');

const TXT = {
    en: {
        today: 'Today', year: '1 year', daily: '1% a day', becoming: 'I am becoming…', reader: 'a reader',
        votes: (n) => `${n} votes`, noVotes: 'no votes yet', nodes: ['Cue', 'Craving', 'Response', 'Reward'], again: 'again',
        law: (n) => `Law ${n}`, notLaw: (n) => `Not law ${n}`, laws: ['Obvious', 'Attractive', 'Easy', 'Satisfying'], flips: ['Hide it', 'Make it dull', 'Add friction', 'Add a cost'],
        thirty: 'Read 30 pages', one: '1 page', two: '2 min', missed: 'missed once', back: 'back the next day',
    },
    ta: {
        today: 'இன்று', year: '1 ஆண்டு', daily: 'தினம் 1%', becoming: 'நான் ஆகிறேன்…', reader: 'படிப்பவர்',
        votes: (n) => `${n} வாக்குகள்`, noVotes: 'இன்னும் வாக்கு இல்லை', nodes: ['குறிப்பு', 'ஆசை', 'செயல்', 'வெகுமதி'], again: 'மீண்டும்',
        law: (n) => `விதி ${n}`, notLaw: (n) => `விதி ${n} அல்ல`, laws: ['தெளிவு', 'கவர்ச்சி', 'எளிமை', 'திருப்தி'], flips: ['மறை', 'சலிப்பாக்கு', 'தடை சேர்', 'விலை வை'],
        thirty: '30 பக்கம் படி', one: '1 பக்கம்', two: '2 நிமிடம்', missed: 'ஒருமுறை தவறியது', back: 'மறுநாள் திரும்பியது',
    },
};

const Compound = ({ b, t }) => (
    <>
        <line className="hs-axis" x1="24" y1="140" x2="296" y2="140" />
        <circle className="hs-dot" cx="24" cy="140" r="5" />
        <text className="hs-small" x="24" y="158">{t.today}</text>
        <text className="hs-small" x="296" y="158" textAnchor="end">{t.year}</text>
        <path className={`hs-draw ${on(b, 1)}`} pathLength="100" d="M24 140 C 150 138 230 110 296 22" />
        <g className={`hs-pop ${on(b, 1)}`}><text className="hs-big" x="262" y="30" textAnchor="end">37×</text></g>
        <path className={`hs-draw hs-faint ${on(b, 2)}`} pathLength="100" d="M24 140 C 150 142 230 146 296 150" />
        <g className={`hs-pop ${on(b, 2)}`}><text className="hs-mid" x="262" y="136" textAnchor="end">0.03×</text></g>
        <g className={`hs-pop ${on(b, 3)}`}>
            <text className="hs-mid" x="150" y="72" textAnchor="middle">{t.daily}</text>
        </g>
    </>
);

const VOTES = [[130, 0], [150, 1], [172, 2], [140, 3], [160, 4], [182, 5], [146, 6], [168, 7], [124, 8], [190, 9]];
const Identity = ({ b, t }) => {
    const count = [0, 3, 7, 10][b] ?? 10;
    return (
        <>
            <g className="hs-pop is-on"><text className="hs-small" x="160" y="22" textAnchor="middle">{t.becoming}</text></g>
            <rect className="hs-jar" x="108" y="62" width="104" height="82" rx="14" />
            {VOTES.slice(0, count).map(([x, i]) => (
                <circle key={i} className="hs-vote" cx={x} cy={130 - (i % 5) * 11 - Math.floor(i / 5) * 6} r="6" style={{ animationDelay: `${(i % 4) * 0.12}s` }} />
            ))}
            <g className={`hs-pop hs-badge ${on(b, 3)}`}>
                <rect x="104" y="30" width="112" height="24" rx="12" />
                <text className="hs-mid" x="160" y="47" textAnchor="middle">{t.reader}</text>
            </g>
            <text className="hs-small" x="160" y="160" textAnchor="middle">{b >= 1 ? t.votes(count) : t.noVotes}</text>
        </>
    );
};

const NODES = [[160, 26], [246, 84], [160, 142], [74, 84]];
const Loop = ({ b, t }) => (
    <>
        <ellipse className="hs-axis" cx="160" cy="84" rx="86" ry="58" />
        <ellipse className={`hs-draw hs-ring ${b >= 3 ? 'is-on' : ''}`} pathLength="100" cx="160" cy="84" rx="86" ry="58" />
        {NODES.map(([x, y], i) => (
            <g key={i} className={`hs-node ${on(b, i)} ${b === i ? 'is-now' : ''}`}>
                <circle cx={x} cy={y} r="13" />
                <text className="hs-small" x={x} y={y + (i === 2 ? 30 : i === 0 ? -20 : 4)} textAnchor={i === 1 ? 'start' : i === 3 ? 'end' : 'middle'} dx={i === 1 ? 20 : i === 3 ? -20 : 0}>{t.nodes[i]}</text>
            </g>
        ))}
        <g className={`hs-pop ${on(b, 3)}`}><text className="hs-mid" x="160" y="90" textAnchor="middle">{t.again}</text></g>
    </>
);

const Laws = ({ b, t }) => (
    <>
        {t.laws.map((good, i) => {
            const flip = t.flips[i];
            const x = 22 + (i % 2) * 140, y = 20 + Math.floor(i / 2) * 64;
            return (
                <g key={good} className={`hs-card ${on(b, i)} ${b === 4 ? 'is-flip' : ''}`} style={{ transitionDelay: b === 4 ? `${i * 0.12}s` : '0s' }}>
                    <rect x={x} y={y} width="132" height="54" rx="12" />
                    <text className="hs-small" x={x + 14} y={y + 21}>{b === 4 ? t.notLaw(i + 1) : t.law(i + 1)}</text>
                    <text className="hs-mid" x={x + 14} y={y + 42}>{b === 4 ? flip : good}</text>
                </g>
            );
        })}
    </>
);

const Tiny = ({ b, t }) => {
    const days = [0, 1, 2, 3, 4, 5, 6];
    return (
        <>
            <g className={`hs-swap ${b <= 0 ? 'is-on' : ''}`}>
                <circle className="hs-bigcircle" cx="160" cy="84" r="52" />
                <text className="hs-mid" x="160" y="90" textAnchor="middle">{t.thirty}</text>
            </g>
            <g className={`hs-swap ${b === 1 ? 'is-on' : ''}`}>
                <circle className="hs-bigcircle" cx="160" cy="84" r="26" />
                <text className="hs-small" x="160" y="88" textAnchor="middle">{t.one}</text>
            </g>
            <g className={`hs-swap ${b === 2 ? 'is-on' : ''}`}>
                <circle className="hs-axis" cx="160" cy="84" r="40" />
                <circle className="hs-draw hs-timer" cx="160" cy="84" r="40" pathLength="100" />
                <text className="hs-mid" x="160" y="90" textAnchor="middle">{t.two}</text>
            </g>
            <g className={`hs-swap ${b >= 3 ? 'is-on' : ''}`}>
                {days.map((d) => {
                    const miss = d === 3;
                    return (
                        <g key={d} className="hs-day" style={{ animationDelay: `${d * 0.12}s` }}>
                            <circle className={miss ? 'hs-miss' : 'hs-hit'} cx={44 + d * 38.7} cy="80" r="13" />
                            {!miss && <path className="hs-tick" d={`M${38 + d * 38.7} 80 l4 4 8 -9`} />}
                        </g>
                    );
                })}
                <text className="hs-small" x={44 + 3 * 38.7} y="112" textAnchor="middle">{t.missed}</text>
                <text className="hs-small" x={44 + 4 * 38.7} y="132" textAnchor="middle">{t.back}</text>
            </g>
        </>
    );
};

const SCENES = { compound: Compound, identity: Identity, loop: Loop, laws: Laws, tiny: Tiny };

const HabitScene = ({ id, beat, lang = 'en' }) => {
    const Scene = SCENES[id];
    return (
        <svg className={`hs hs-${id}`} viewBox="-12 -12 344 196" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
            {Scene && <Scene b={beat} t={TXT[lang] || TXT.en} />}
        </svg>
    );
};

export default HabitScene;
