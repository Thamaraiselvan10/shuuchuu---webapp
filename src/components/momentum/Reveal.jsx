import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { format } from 'date-fns';
import { BadgeCard } from './MomentumParts';
import { Check, Snowflake, Sparkles } from '../icons';
import { dayKey } from '../../utils/rewardRules';
import { arrivalStyle, countUp } from '../../utils/revealRules';

import { play } from '../../services/sound';

/*
 * "Since last time" reveal (MOM-8, Momentum page only). A calm, skippable queue: your streak lights,
 * your XP ring fills, each new badge arrives as a sealed card and flips over. Code-drawn (CSS/SVG), sounds through
 * services/sound.js. Presentational: coins are never touched here (rule 5). Reduced motion gets a
 * static summary instead. Brief: docs/phase-one/briefs/momentum.md
 */

const reducedMotion = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const noop = () => {};

/* ---------- Beat 1: streak ---------- */
/* A two-tone flame on a warm glow, the days in a row counting up, a "best" pill and the last seven days as embers that
   light one after another. Warm amber, never red (brief). Own look for the reveal; the Momentum page keeps its streak card. */
const Flame2 = ({ id }) => (
    <svg className="mo-sf-flame" viewBox="0 0 72 84" aria-hidden="true">
        <defs>
            <linearGradient id={`sf-o-${id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" style={{ stopColor: '#ffd27a' }} />
                <stop offset="0.55" style={{ stopColor: '#f59a4a' }} />
                <stop offset="1" style={{ stopColor: '#e0702a' }} />
            </linearGradient>
            <linearGradient id={`sf-i-${id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" style={{ stopColor: '#fff4cf' }} />
                <stop offset="1" style={{ stopColor: '#ffc15e' }} />
            </linearGradient>
        </defs>
        <path d="M36 3C38 17 61 27 63 52C64 68 53 81 36 81C19 81 8 68 9 52C9 42 14 35 20 28C21 35 25 40 30 41C26 27 28 13 36 3Z" fill={`url(#sf-o-${id})`} />
        <path d="M36 41C38 51 50 55 50 66C50 74 44 80 36 80C28 80 22 74 22 66C22 60 26 56 30 51C31 54 33 55 35 55C33 50 33 45 36 41Z" fill={`url(#sf-i-${id})`} />
    </svg>
);

const StreakBeat = ({ beat, state }) => {
    const gid = useId().replace(/:/g, '');
    const [ignite, setIgnite] = useState(false);
    const [shown, setShown] = useState(0);
    const [lit, setLit] = useState(-1); // embers light left to right
    const activeDays = state.stats.activeDays || [];
    const frozen = state.freezes?.frozenDays || [];
    const days = useMemo(() => {
        const act = new Set(activeDays);
        const ice = new Set(frozen);
        return Array.from({ length: 7 }, (_, i) => {
            const d = new Date();
            d.setDate(d.getDate() - (6 - i));
            const k = dayKey(d);
            return { k, label: format(d, 'EEE'), today: i === 6, up: act.has(k), ice: ice.has(k) && !act.has(k) };
        });
    }, [activeDays, frozen]);
    useEffect(() => {
        const timers = [setTimeout(() => { setIgnite(true); play('streakIgnite'); }, 300)];
        days.forEach((_, i) => timers.push(setTimeout(() => setLit(i), 700 + i * 110)));
        let raf; let t0 = 0;
        timers.push(setTimeout(() => {
            const tick = (now) => {
                t0 = t0 || now;
                const t = (now - t0) / 1000;
                setShown(countUp(0, beat.streak, t));
                if (t < 1) raf = requestAnimationFrame(tick);
            };
            raf = requestAnimationFrame(tick);
        }, 450));
        return () => { timers.forEach(clearTimeout); cancelAnimationFrame(raf); };
    }, [beat.streak, days]);
    const best = Math.max(state.stats.bestShowUpStreak || 0, beat.streak);
    return (
        <div className={`mo-reveal-streak ${ignite ? 'is-lit' : ''}`}>
            <div className="mo-sf-stage">
                <i className="mo-sf-glow" aria-hidden="true" />
                <Flame2 id={gid} />
            </div>
            <div className="mo-sf-count">
                <span className="mo-sr">{beat.streak} {beat.streak === 1 ? 'day' : 'days'} in a row</span>
                <b aria-hidden="true">{shown}</b>
                <span aria-hidden="true">{beat.streak === 1 ? 'day' : 'days'} in a row</span>
            </div>
            <span className="mo-sf-best">{best > beat.streak ? `Best ${best}` : beat.streak > 1 ? 'Your best so far' : 'A new start'}</span>
            <ol className="mo-sf-days" aria-label="Last 7 days">
                {days.map((d, i) => (
                    <li key={d.k} className={`${d.up && i <= lit ? 'is-up' : ''} ${d.ice ? 'is-ice' : ''} ${d.today ? 'is-today' : ''}`}>
                        <i aria-hidden="true">{d.up && i <= lit ? <Check size={11} strokeWidth={3} /> : d.ice ? <Snowflake size={10} /> : null}</i>
                        <span aria-hidden="true">{d.label.slice(0, 2)}</span>
                        <span className="mo-sr">{d.up ? 'showed up' : d.ice ? 'covered by a freeze' : d.today ? 'not yet today' : 'no activity'}</span>
                    </li>
                ))}
            </ol>
            <p className="mo-reveal-line">{beat.showedToday ? 'You showed up today. That is what keeps it going.' : 'Your streak is alive. Showing up today keeps it going.'}</p>
        </div>
    );
};

/* ---------- Beat 2: XP ---------- */
/* A glowing gradient ring with a bright end-cap (it travels with the fill), a faceted level badge, the gained XP counting up,
   a rank ribbon and how far the next rank is. A level-up adds one short ripple and a few sparkles; nothing loops. */
const R = 56;
const C = 2 * Math.PI * R;
const TICKS = Array.from({ length: 48 }, (_, k) => k);
const SPARKS = [0, 1, 2, 3, 4, 5, 6, 7];
const XpBeat = ({ beat }) => {
    const { before, after, levelUp } = beat;
    const gid = useId().replace(/:/g, '');
    const [ring, setRing] = useState({ level: before.level, progress: before.progress, instant: true });
    const [chip, setChip] = useState(false);
    const [upLine, setUpLine] = useState(false);
    const [gain, setGain] = useState(0);
    useEffect(() => {
        const timers = [];
        let raf;
        timers.push(setTimeout(() => { setChip(true); play('xpFill'); setRing({ level: before.level, progress: levelUp ? 1 : after.progress, instant: false }); }, 350));
        // The gained XP counts up while the ring fills.
        timers.push(setTimeout(() => {
            let t0 = 0;
            const tick = (now) => {
                t0 = t0 || now;
                const t = (now - t0) / 1100;
                setGain(countUp(0, beat.gain, t));
                if (t < 1) raf = requestAnimationFrame(tick);
            };
            raf = requestAnimationFrame(tick);
        }, 350));
        if (levelUp) {
            timers.push(setTimeout(() => setRing({ level: after.level, progress: 0, instant: true }), 1650));
            timers.push(setTimeout(() => { setUpLine(true); play('levelUp'); setRing({ level: after.level, progress: after.progress, instant: false }); }, 1750));
        }
        return () => { timers.forEach(clearTimeout); cancelAnimationFrame(raf); };
    }, [before, after, levelUp, beat.gain]);
    const into = levelUp && ring.level === after.level ? after : before;
    const left = Math.max(0, Math.round(after.need - after.into));
    const ease = ring.instant ? 'none' : 'stroke-dashoffset 1.2s cubic-bezier(.3,.7,.3,1)';
    return (
        <div className={`mo-reveal-xp ${upLine ? 'is-up' : ''}`}>
            <div className="mo-xp-stage">
                <i className="mo-xp-glow" aria-hidden="true" />
                {upLine && <i className="mo-xp-ripple" aria-hidden="true" />}
                {upLine && <i className="mo-xp-ripple is-late" aria-hidden="true" />}
                {upLine && SPARKS.map(k => <i key={k} className="mo-xp-spark" style={{ '--a': `${k * 45 + 12}deg`, '--d': `${k % 2 ? 96 : 112}px` }} aria-hidden="true" />)}
                <svg className="mo-reveal-ring" viewBox="0 0 136 136" role="img" aria-label={`Level ${ring.level}`}>
                    <defs>
                        <linearGradient id={`mo-g-${gid}`} x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0" style={{ stopColor: "var(--mo-ring-a)" }} />
                            <stop offset="1" style={{ stopColor: "var(--primary-color)" }} />
                        </linearGradient>
                        <linearGradient id={`mo-h-${gid}`} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0" style={{ stopColor: "var(--primary-color)", stopOpacity: 0.42 }} />
                            <stop offset="1" style={{ stopColor: "var(--primary-color)", stopOpacity: 0.12 }} />
                        </linearGradient>
                    </defs>
                    <g className="mo-xp-ticks" aria-hidden="true">
                        {TICKS.map(k => <line key={k} x1="68" y1="3" x2="68" y2={k % 4 === 0 ? 8 : 6} transform={`rotate(${k * 7.5} 68 68)`} />)}
                    </g>
                    <circle cx="68" cy="68" r={R} className="mo-xp-track" />
                    <circle cx="68" cy="68" r={R} className="mo-xp-fill" stroke={`url(#mo-g-${gid})`}
                        style={{ strokeDasharray: C, strokeDashoffset: C * (1 - ring.progress), transition: ease }} />
                    <g className="mo-xp-cap" style={{ transform: `rotate(${ring.progress * 360}deg)`, transition: ring.instant ? 'none' : 'transform 1.2s cubic-bezier(.3,.7,.3,1)' }}>
                        <circle cx="68" cy={68 - R} r="6.5" className="mo-xp-cap-halo" />
                        <circle cx="68" cy={68 - R} r="3.4" className="mo-xp-cap-dot" />
                    </g>
                    <polygon points="68,28 103,48 103,88 68,108 33,88 33,48" className="mo-xp-hex" fill={`url(#mo-h-${gid})`} />
                    <polygon points="68,36 96,52 96,84 68,100 40,84 40,52" className="mo-xp-hex-in" />
                    <text x="68" y="64" className="mo-xp-lv">LEVEL</text>
                    <text x="68" y="90" className="mo-xp-num">{ring.level}</text>
                </svg>
            </div>
            <div className={`mo-xp-gain ${chip ? 'is-on' : ''}`}>
                <span className="mo-sr">Plus {beat.gain} XP</span>
                <b aria-hidden="true">+{gain}</b><span aria-hidden="true">XP</span>
            </div>
            <div className="mo-xp-rank">
                <span className="mo-xp-rank-label">{upLine ? 'New rank' : 'Your rank'}</span>
                <strong className={`mo-xp-ribbon ${upLine ? 'is-new' : ''}`}>{upLine ? after.title : into.title}</strong>
            </div>
            <p className="mo-reveal-line mo-xp-next">
                {left > 0 ? <><strong>{left} XP</strong> to {after.nextTitle}</> : <>You are at the top rank.</>}
            </p>
        </div>
    );
};

/* ---------- Beat 3: a sealed card ----------
 * The badge arrives face down, in the same frame as every badge card (rarity border, dark glass,
 * soft rarity glow). It opens by flipping over, with a glow and a few sparks; rare and up get light rays.
 * No overlapping parts: one card, two faces. */
const CrateBeat = ({ beat, opened }) => {
    const { badge } = beat;
    const st = arrivalStyle(badge.rarity);
    const rarity = String(badge.rarity || 'common');
    return (
        <div className={`mo-crate-stage is-${rarity} ${opened ? 'is-open' : ''} ${st.glow ? 'is-glow' : ''} ${st.foil ? 'is-foil' : ''}`}>
            <i className="mo-seal-burst" aria-hidden="true" />
            {st.flip && <i className="mo-seal-rays" aria-hidden="true" />}
            <div className="mo-seal">
                <div className="mo-seal-face mo-seal-back" aria-hidden={opened}>
                    <div className="mo-seal-frame">
                        <span className="mo-seal-pill">{rarity.charAt(0).toUpperCase() + rarity.slice(1)}</span>
                        <span className="mo-seal-mark"><Sparkles size={30} strokeWidth={1.6} /></span>
                        <span className="mo-seal-hint">A new badge</span>
                    </div>
                </div>
                <div className="mo-seal-face mo-seal-front" aria-hidden={!opened}>
                    <BadgeCard badge={badge} stats={{}} unlocked={{ unlocked_at: badge.unlocked_at }} isNew={false} onOpen={noop} />
                </div>
            </div>
            <span className="mo-seal-sparks" aria-hidden="true">
                {SPARKS.map(k => <i key={k} style={{ '--a': `${k * 45 + 20}deg` }} />)}
            </span>
        </div>
    );
};

const MoreBeat = ({ beat }) => (
    <div className="mo-reveal-more">
        <p className="mo-reveal-line">and {beat.badges.length} more</p>
        <div className="mo-reveal-grid">
            {beat.badges.map(b => <BadgeCard key={b.id} badge={b} stats={{}} unlocked={{ unlocked_at: b.unlocked_at }} isNew={false} onOpen={noop} />)}
        </div>
    </div>
);

/* ---------- Static summary (reduced motion) ---------- */
const Summary = ({ beats }) => {
    const streak = beats.find(b => b.type === 'streak');
    const xp = beats.find(b => b.type === 'xp');
    const badges = beats.flatMap(b => (b.type === 'badge' ? [b.badge] : b.type === 'more' ? b.badges : []));
    return (
        <div className="mo-reveal-summary">
            {streak && <p className="mo-reveal-line"><strong>{streak.streak}</strong> {streak.streak === 1 ? 'day' : 'days'} in a row.</p>}
            {xp && <p className="mo-reveal-line"><strong>+{xp.gain} XP</strong>{xp.levelUp ? <>, you reached <strong>{xp.after.title}</strong> (level {xp.after.level})</> : null}.</p>}
            {badges.length > 0 && (
                <div className="mo-reveal-grid">
                    {badges.map(b => <BadgeCard key={b.id} badge={b} stats={{}} unlocked={{ unlocked_at: b.unlocked_at }} isNew={false} onOpen={noop} />)}
                </div>
            )}
        </div>
    );
};

/**
 * beats: from utils/revealRules.buildBeats. persist(beat): record the beat as seen (page-supplied).
 * onDone(): all finished or skipped.
 */
const Reveal = ({ beats, state, persist, onDone }) => {
    const reduced = useMemo(reducedMotion, []);
    const [i, setI] = useState(0);
    const [opened, setOpened] = useState(false);
    const committed = useRef(new Set());
    const primary = useRef(null);
    const beat = reduced ? { type: 'summary' } : beats[i];

    const commit = useCallback((idx) => {
        if (committed.current.has(idx)) return;
        committed.current.add(idx);
        persist(beats[idx]);
    }, [beats, persist]);

    const skipAll = useCallback(() => {
        beats.forEach((_, idx) => commit(idx));
        onDone();
    }, [beats, commit, onDone]);

    const next = useCallback(() => {
        if (reduced) { skipAll(); return; }
        commit(i);
        if (i + 1 >= beats.length) onDone(); else { setI(i + 1); setOpened(false); }
    }, [reduced, i, beats.length, commit, onDone, skipAll]);

    // Click on the stage: a closed crate opens first, otherwise move on.
    const advance = useCallback(() => {
        if (beat?.type === 'badge' && !opened) setOpened(true); else next();
    }, [beat, opened, next]);

    // A closed crate opens by itself after a breath; the person can open it sooner.
    useEffect(() => {
        if (beat?.type !== 'badge' || opened) return undefined;
        const t = setTimeout(() => setOpened(true), 1100);
        return () => clearTimeout(t);
    }, [beat, opened]);
    useEffect(() => {
        if (beat?.type !== 'badge' || !opened) return undefined;
        play('chestOpen');
        const t = setTimeout(() => play('cardReveal'), 520);
        return () => clearTimeout(t);
    }, [beat, opened]);

    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); next(); }
        };
        document.addEventListener('keydown', onKey, true);
        return () => document.removeEventListener('keydown', onKey, true);
    }, [next]);
    useEffect(() => { primary.current?.focus(); }, [i, opened]);

    if (!beat) return null;
    const last = reduced || i === beats.length - 1;
    const closedCrate = beat.type === 'badge' && !opened;
    const kicker = beat.type === 'streak' ? 'Your streak' : beat.type === 'xp' ? 'Your XP' : beat.type === 'summary' ? 'Since last time' : beat.type === 'more' ? 'More for your collection' : 'New for your collection';
    const say = beat.type === 'badge' && opened ? `Badge unlocked: ${beat.badge.name}. ${beat.badge.desc}` : '';

    return createPortal(
        <div className="mo-reveal-back" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) advance(); }}>
            <div className="mo-reveal" role="dialog" aria-modal="true" aria-label="Since last time">
                <div className="mo-reveal-head">
                    <span className="mo-kicker">{kicker}</span>
                    {!reduced && beats.length > 1 && (
                        <span className="mo-reveal-dots" aria-label={`Step ${i + 1} of ${beats.length}`}>
                            {beats.map((b, k) => <i key={k} className={k === i ? 'is-on' : k < i ? 'is-past' : ''} />)}
                        </span>
                    )}
                </div>
                <div className="mo-reveal-stage" onClick={(e) => { if (!e.target.closest('button')) advance(); }}>
                    {beat.type === 'streak' && <StreakBeat key={i} beat={beat} state={state} />}
                    {beat.type === 'xp' && <XpBeat key={i} beat={beat} />}
                    {beat.type === 'badge' && <CrateBeat key={i} beat={beat} opened={opened} />}
                    {beat.type === 'more' && <MoreBeat key={i} beat={beat} />}
                    {beat.type === 'summary' && <Summary beats={beats} />}
                </div>
                <p className="mo-sr" role="status" aria-live="polite">{say}</p>
                <div className="mo-reveal-foot">
                    {!reduced && beats.length > 1 && !last && <button type="button" className="mo-link" onClick={skipAll}>Skip all</button>}
                    <button ref={primary} type="button" className="tk-btn tk-btn-primary" onClick={advance}>
                        {closedCrate ? 'Open' : last ? 'Done' : 'Continue'}
                    </button>
                </div>
            </div>
        </div>,
        document.body,
    );
};


export default Reveal;
