import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BadgeCard, StreakCard } from './MomentumParts';
import { arrivalStyle, countUp } from '../../utils/revealRules';

import { play } from '../../services/sound';

/*
 * "Since last time" reveal (MOM-8, Momentum page only). A calm, skippable queue: your streak lights,
 * your XP ring fills, each new badge comes out of a crate. Code-drawn (CSS/SVG), sounds through
 * services/sound.js. Presentational: coins are never touched here (rule 5). Reduced motion gets a
 * static summary instead. Brief: docs/phase-one/briefs/momentum.md
 */

const reducedMotion = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const noop = () => {};

/* ---------- Beat 1: streak ---------- */
const StreakBeat = ({ beat, state }) => {
    const [ignite, setIgnite] = useState(false);
    const [shown, setShown] = useState(0);
    useEffect(() => {
        const t1 = setTimeout(() => { setIgnite(true); play('streakIgnite'); }, 350);
        let raf; let t0 = 0;
        const t2 = setTimeout(() => {
            const tick = (now) => {
                t0 = t0 || now;
                const t = (now - t0) / 1100;
                setShown(countUp(0, beat.streak, t));
                if (t < 1) raf = requestAnimationFrame(tick);
            };
            raf = requestAnimationFrame(tick);
        }, 450);
        return () => { clearTimeout(t1); clearTimeout(t2); cancelAnimationFrame(raf); };
    }, [beat.streak]);
    return (
        <div className="mo-reveal-streak">
            <StreakCard streak={beat.streak} best={state.stats.bestShowUpStreak} freezes={state.freezes} pendingFreeze={false}
                onBuyFreeze={noop} balance={0} busy activeDays={state.stats.activeDays} ignite={ignite} displayStreak={shown} />
            <p className="mo-reveal-line">{beat.showedToday ? 'You showed up today. That is what keeps it going.' : 'Your streak is alive. Showing up today keeps it going.'}</p>
        </div>
    );
};

/* ---------- Beat 2: XP ---------- */
const R = 52;
const C = 2 * Math.PI * R;
const XpBeat = ({ beat }) => {
    const { before, after, levelUp } = beat;
    const [ring, setRing] = useState({ level: before.level, progress: before.progress, instant: true });
    const [chip, setChip] = useState(false);
    const [upLine, setUpLine] = useState(false);
    useEffect(() => {
        const timers = [];
        timers.push(setTimeout(() => { setChip(true); play('xpFill'); setRing({ level: before.level, progress: levelUp ? 1 : after.progress, instant: false }); }, 350));
        if (levelUp) {
            timers.push(setTimeout(() => setRing({ level: after.level, progress: 0, instant: true }), 1650));
            timers.push(setTimeout(() => { setUpLine(true); play('levelUp'); setRing({ level: after.level, progress: after.progress, instant: false }); }, 1750));
        }
        return () => timers.forEach(clearTimeout);
    }, [before, after, levelUp]);
    const into = levelUp && ring.level === after.level ? after : before;
    return (
        <div className="mo-reveal-xp">
            <svg className="mo-emblem mo-reveal-ring" viewBox="0 0 128 128" role="img" aria-label={`Level ${ring.level}`}>
                <circle cx="64" cy="64" r={R} className="mo-emblem-track" />
                <circle cx="64" cy="64" r={R} className="mo-emblem-fill"
                    style={{ strokeDasharray: C, strokeDashoffset: C * (1 - ring.progress), transition: ring.instant ? 'none' : 'stroke-dashoffset 1.2s cubic-bezier(.3,.7,.3,1)' }} />
                <polygon points="64,26 97,45 97,83 64,102 31,83 31,45" className="mo-emblem-hex" />
                <text x="64" y="62" className="mo-emblem-lv">LEVEL</text>
                <text x="64" y="86" className="mo-emblem-num">{ring.level}</text>
            </svg>
            <span className={`mo-reveal-chip ${chip ? 'is-on' : ''}`}>+{beat.gain} XP</span>
            <p className="mo-reveal-line">
                {upLine ? <>You reached <strong>{after.title}</strong>.</> : <>You are a <strong>{into.title}</strong>.</>}
            </p>
        </div>
    );
};

/* ---------- Beat 3: a crate ---------- */
const CrateBeat = ({ beat, opened }) => {
    const { badge } = beat;
    const st = arrivalStyle(badge.rarity);
    return (
        <div className={`mo-crate-stage is-${badge.rarity} ${opened ? 'is-open' : ''}`}>
            <div className={`mo-reveal-card ${st.flip ? 'is-flip' : ''} ${st.glow ? 'is-glow' : ''}`} aria-hidden={!opened}>
                <BadgeCard badge={badge} stats={{}} unlocked={{ unlocked_at: badge.unlocked_at }} isNew={false} onOpen={noop} />
            </div>
            <div className={`mo-crate is-back ${opened ? 'is-open' : ''}`} aria-hidden="true">
                <i className="mo-crate-glow" />
                <i className="mo-crate-inner" />
            </div>
            <div className={`mo-crate is-fore ${opened ? 'is-open' : ''}`} aria-hidden="true">
                <i className="mo-crate-front"><b /><b /><b className="mo-crate-latch" /></i>
                <i className="mo-crate-lid"><b /></i>
            </div>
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
