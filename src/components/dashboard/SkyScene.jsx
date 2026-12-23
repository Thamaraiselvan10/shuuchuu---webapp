import React from 'react';

/*
 * DASH-4: Living sky. The code-drawn landscape behind the Today hero.
 * Brief: docs/phase-one/briefs/dashboard-living-sky.md (4.4). Colours: the palette blocks in dashboard.css.
 * Props: sky ('dawn'|'day'|'dusk'|'night', utils/daySky skyPhase), arc (utils/daySky dayArc),
 * still (hooks/useAmbientMotion), closed (the day is closed: an extra star set at night).
 * Memoised: the hero re-renders every second while a timer runs, the scene must not.
 * Only HTML elements animate (composited); SVG children never do. No rAF, no intervals:
 * the only clock is the Dashboard's 60 s `now` tick.
 */

const STARS = {
    a: [[6, 18, 1.4], [22, 52, 1], [41, 12, 1.2], [63, 40, 1], [84, 22, 1.5]],
    b: [[12, 70, 1], [33, 30, 1.3], [55, 64, 1], [72, 10, 1.2], [93, 48, 1]],
    c: [[17, 40, 1.1], [47, 80, 1], [68, 58, 1.3], [88, 74, 1]],
};

// HTML dots (not a stretched SVG), so stars stay round at any hero width. Positions are % of the star field.
const StarSet = ({ id }) => (
    <span className={`db-stars-${id}`}>
        {STARS[id].map(([x, y, r], i) => <i key={i} style={{ left: `${x}%`, top: `${y}%`, width: `${r * 2}px`, height: `${r * 2}px` }} />)}
    </span>
);

const Cloud = ({ n }) => (
    <span className={`db-cloud is-${n}`}>
        <svg viewBox="0 0 120 48" focusable="false">
            <ellipse cx="38" cy="30" rx="26" ry="13" />
            <ellipse cx="62" cy="22" rx="24" ry="17" />
            <ellipse cx="86" cy="31" rx="22" ry="12" />
            <ellipse cx="60" cy="36" rx="44" ry="10" />
        </svg>
    </span>
);

// Stem, left leaf, right leaf (drawn twice: halo, then accent).
const SPROUT = [
    'M9 17 V8',
    'M9 10 C 9 6, 6 4, 2.5 4.5 C 3 8, 6 10, 9 10 Z',
    'M9 8 C 9 4.5, 11.5 2, 15.5 2.5 C 15 6, 12 8, 9 8 Z',
];

const bodyPos = (p) => ({
    left: `${50 - 46 * Math.cos(Math.PI * p)}%`,
    top: `${89 - 79 * Math.sin(Math.PI * p)}%`,
});

const SkySceneImpl = ({ sky = 'day', arc, still = false, closed = false }) => {
    const night = sky === 'night';
    const p = arc && Number.isFinite(arc.p) ? arc.p : 0;
    const inWork = !!arc?.inWork;
    const body = arc?.body || (night ? 'moon' : 'sun');
    const cls = ['db-sky', `is-sky-${sky}`, still ? 'is-still' : '', closed ? 'is-closed' : ''].filter(Boolean).join(' ');

    return (
        <div className={cls} aria-hidden="true">
            <div className="db-sky-grad" />

            {night && (
                <div className="db-stars">
                    <StarSet id="a" />
                    <StarSet id="b" />
                    {closed && <StarSet id="c" />}
                </div>
            )}

            <div className="db-clouds">
                <Cloud n={1} />
                {!night && <Cloud n={2} />}
                {!night && <Cloud n={3} />}
            </div>

            <div className={`db-arc${inWork ? ' is-work' : ''}`}>
                {inWork && (
                    <svg viewBox="0 0 520 190" focusable="false">
                        <path className="db-arc-track" d="M20 170 A240 150 0 0 1 500 170" />
                        <path className="db-arc-done" d="M20 170 A240 150 0 0 1 500 170" pathLength="1" strokeDasharray={`${p} 1`} />
                    </svg>
                )}
                {/* Work start / end as HTML, so they keep a readable size however small the arc is drawn. */}
                {inWork && <span className="db-arc-label is-start">{arc.startLabel}</span>}
                {inWork && <span className="db-arc-label is-end">{arc.endLabel}</span>}
                <span className={`db-body is-${body}`} style={bodyPos(p)} />
            </div>

            {/* Low under the copy (left), rising on the right under the arc: the copy never sits over a hill. */}
            <svg className="db-land" viewBox="0 0 1200 200" preserveAspectRatio="none" focusable="false">
                <path className="db-hill is-far" d="M0 134 C 160 124, 330 122, 520 132 S 780 120, 900 86 S 1090 48, 1200 62 L 1200 200 L 0 200 Z" />
                <path className="db-hill is-mid" d="M0 156 C 200 144, 420 148, 640 154 S 920 128, 1040 112 S 1160 104, 1200 108 L 1200 200 L 0 200 Z" />
                <path className="db-hill is-near" d="M0 174 C 240 160, 460 168, 700 172 S 1000 156, 1200 148 L 1200 200 L 0 200 Z" />
            </svg>

            <div className="db-ground-edge">
                <svg className="db-ground-lip" viewBox="0 0 1200 40" preserveAspectRatio="none" focusable="false">
                    <path d="M0 22 C 240 8, 460 30, 700 18 S 1040 10, 1200 20 L 1200 40 L 0 40 Z" />
                </svg>
                {/* DASH-4 P4: a ground-coloured halo under the accent strokes, so the sprout reads on every hill and accent. */}
                <svg className="db-sprout-mark" viewBox="0 0 18 18" focusable="false">
                    <g className="db-sprout-halo">
                        <path d={SPROUT[0]} /><path d={SPROUT[1]} /><path d={SPROUT[2]} />
                    </g>
                    <g className="db-sprout">
                        <path d={SPROUT[0]} /><path d={SPROUT[1]} /><path d={SPROUT[2]} />
                    </g>
                </svg>
            </div>
        </div>
    );
};

export const SkyScene = React.memo(SkySceneImpl);
SkyScene.displayName = 'SkyScene';

export default SkyScene;
