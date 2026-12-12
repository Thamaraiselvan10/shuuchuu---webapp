import React, { useEffect, useMemo, useRef, useState } from 'react';
import { format, parseISO, isToday, isYesterday } from 'date-fns';
import { useTabVisible } from '../game/GameShell';
import {
    ArrowRight, BookOpen, CalendarPlus, Check, CheckCircle, ChevronDown, Coffee, Flag, Flame, Flower2, Gift, Hourglass, Leaf, ListChecks, ListTodo,
    Moon, Mountain, Repeat, RotateCcw, ShieldCheck, ShieldAlert, Snowflake, Sparkles, Sprout, Star, StickyNote, Sunrise, Target, Timer, Trophy, Undo2, X,
} from '../icons';
import { BADGES, BADGE_GROUPS, CATALOG, ECONOMY, RARITY, badgeProgress, dayKey, daysToAfford, nextUp } from '../../utils/rewardRules';
import { BadgeEmblem } from './BadgeEmblem';
import { Emoji } from '../icons/Emoji';

/* ==========================================================================
   Small pieces
   ========================================================================== */

export const Coin = ({ size = 18 }) => <span className="mo-coin" style={{ width: size, height: size }} aria-hidden="true" />;

/* ==========================================================================
   Hero: level, coins, streak
   ========================================================================== */

export const LevelCard = ({ level, xpToday = 0, nextBadge = null }) => {
    const R = 52;
    const C = 2 * Math.PI * R;
    return (
        <section className="mo-card mo-level" aria-label="Your level">
            <div className="mo-level-main">
                <svg className="mo-emblem" viewBox="0 0 128 128" role="img" aria-label={`Level ${level.level}`}>
                    <circle cx="64" cy="64" r={R} className="mo-emblem-track" />
                    <circle cx="64" cy="64" r={R} className="mo-emblem-fill" style={{ strokeDasharray: C, strokeDashoffset: C * (1 - level.progress) }} />
                    <polygon points="64,26 97,45 97,83 64,102 31,83 31,45" className="mo-emblem-hex" />
                    <text x="64" y="62" className="mo-emblem-lv">LEVEL</text>
                    <text x="64" y="86" className="mo-emblem-num">{level.level}</text>
                </svg>
                <div className="mo-level-text">
                    <span className="mo-kicker">You are a</span>
                    <h1>{level.title}</h1>
                    <div className="mo-xpbar" aria-hidden="true"><i style={{ width: `${Math.round(level.progress * 100)}%` }} /></div>
                    <p>{level.need - level.into} XP to <strong>{level.nextTitle}</strong>. You have {level.xp} XP in total.</p>
                </div>
            </div>
            <div className="mo-chips">
                <span className="mo-chip"><Sparkles size={13} aria-hidden="true" />Today +{xpToday} XP</span>
                {nextBadge && (
                    <span className="mo-chip" title={nextBadge.badge.name}>
                        <Trophy size={13} aria-hidden="true" />
                        <span className="mo-chip-text">Next badge: {nextBadge.badge.name}</span>
                        <b>{nextBadge.p.value}/{nextBadge.p.target}</b>
                    </span>
                )}
            </div>
        </section>
    );
};

export const CoinsCard = ({ balance, earnedToday, pace, goal = null }) => {
    const cap = ECONOMY.dailyCoinCap;
    const full = earnedToday >= cap;
    return (
        <section className="mo-card mo-coins" aria-label="Coins">
            <div className="mo-coins-top">
                <Coin size={34} />
                <div>
                    <strong className="mo-big">{balance}</strong>
                    <span className="mo-muted">coins to spend</span>
                </div>
            </div>
            <div className="mo-cap">
                <div className="mo-cap-row"><span>Today</span><span><strong>{Math.min(earnedToday, cap)}</strong> of {cap}</span></div>
                <div className="mo-capbar" aria-hidden="true"><i style={{ width: `${Math.min(100, (earnedToday / cap) * 100)}%` }} /></div>
                <p className="mo-muted" title={full ? `Daily limit reached. Work still earns XP and badges. Tomorrow brings ${cap} more.` : undefined}>
                    {full ? 'Daily limit reached · XP still counts' : `About ${pace || 0} a day lately.`}
                </p>
            </div>
            <div className="mo-chips">
                <span className="mo-chip" title={goal ? `${goal.item.name} costs ${goal.item.price} coins` : undefined}>
                    <Coin size={12} />
                    <span className="mo-chip-text">{goal
                        ? `Saving for: ${goal.item.name}${goal.days ? ` · ~${goal.days} ${goal.days === 1 ? 'day' : 'days'}` : ''}`
                        : 'Everything is within reach'}</span>
                </span>
            </div>
        </section>
    );
};

/**
 * Streak card (MOM-8). Calm motion only: a slow flame flicker and glow that grows with the streak,
 * a 7-day ember row (shown up = warm dot, frozen = ice, today ringed and breathing until you show up).
 * `ignite` (boolean): set it true once to play the one-time 600 ms ignite (the "since last time" reveal
 * uses this; it also plays by itself when today flips to shown up while the card is on screen).
 * `displayStreak` (optional number): show this number instead of `streak` (the reveal counts it up).
 */
export const StreakCard = ({ streak, best, freezes, pendingFreeze, onBuyFreeze, balance, busy, activeDays = [], frozenDays, ignite = false, displayStreak }) => {
    const held = freezes?.held || 0;
    const canBuy = held < ECONOMY.freeze.maxHeld && balance >= ECONOMY.freeze.price;
    const tabVisible = useTabVisible();
    const frozen = frozenDays || freezes?.frozenDays || [];
    const todayKey = dayKey();
    const showedToday = activeDays.includes(todayKey);
    const days = useMemo(() => {
        const act = new Set(activeDays);
        const ice = new Set(frozen);
        return Array.from({ length: 7 }, (_, i) => {
            const d = new Date();
            d.setDate(d.getDate() - (6 - i));
            const k = dayKey(d);
            return { k, label: format(d, 'EEE'), today: i === 6, up: act.has(k), ice: ice.has(k) && !act.has(k) };
        });
    }, [activeDays, frozen, todayKey]);

    const [popped, setPopped] = useState(false);
    const prevShowed = useRef(showedToday);
    useEffect(() => {
        const flipped = showedToday && !prevShowed.current;
        prevShowed.current = showedToday;
        if (!flipped) return undefined;
        setPopped(true);
        const t = setTimeout(() => setPopped(false), 700);
        return () => clearTimeout(t);
    }, [showedToday]);
    const [igniteOn, setIgniteOn] = useState(false);
    useEffect(() => {
        if (!ignite) return undefined;
        setIgniteOn(true);
        const t = setTimeout(() => setIgniteOn(false), 700);
        return () => clearTimeout(t);
    }, [ignite]);

    const heat = Math.min(1, Math.max(0, streak) / 30);
    const shown = displayStreak ?? streak;
    return (
        <section className={`mo-card mo-streak ${tabVisible ? '' : 'is-paused'} ${popped || igniteOn ? 'is-igniting' : ''}`}
            style={{ '--mo-heat': heat }} aria-label="Show-up streak">
            <div className="mo-coins-top">
                <span className={`mo-flame ${streak > 0 ? 'is-on' : ''}`}><Flame size={22} /></span>
                <div>
                    <strong className="mo-big">{shown}</strong>
                    <span className="mo-muted">{streak === 1 ? 'day' : 'days'} in a row · best {best}</span>
                </div>
            </div>
            <ol className="mo-ember-row" aria-label="Last 7 days">
                {days.map(d => (
                    <li key={d.k} className={`mo-ember ${d.up ? 'is-up' : ''} ${d.ice ? 'is-ice' : ''} ${d.today ? 'is-today' : ''}`}
                        title={`${d.label}: ${d.up ? 'showed up' : d.ice ? 'covered by a freeze' : d.today ? 'not yet today' : 'no activity'}`}>
                        <i aria-hidden="true">{d.ice && <Snowflake size={9} />}</i>
                        <span>{d.label.slice(0, 2)}</span>
                        <span className="mo-sr">{d.up ? 'showed up' : d.ice ? 'freeze' : d.today ? 'not yet' : 'missed'}</span>
                    </li>
                ))}
            </ol>
            <div className="mo-freezes">
                <span className="mo-freeze-label" title="Show up = finish a task, focus 5+ minutes, or check in a habit. A freeze covers a missed day; you earn one every 7 days in a row.">Streak freezes</span>
                <div className="mo-ice">
                    {Array.from({ length: ECONOMY.freeze.maxHeld }).map((_, i) => (
                        <span key={i} className={`mo-cube ${i < held ? 'is-held' : ''}`} title={i < held ? 'Ready to cover a missed day' : 'Empty slot'}><Snowflake size={14} /></span>
                    ))}
                </div>
                <button type="button" className="mo-link" onClick={onBuyFreeze} disabled={!canBuy || busy}
                    title={held >= ECONOMY.freeze.maxHeld ? 'You hold the most freezes you can' : `Costs ${ECONOMY.freeze.price} coins`}>
                    Buy one for {ECONOMY.freeze.price}
                </button>
            </div>
            {pendingFreeze && held > 0 && (
                <p className="mo-muted">You missed yesterday. Do one thing today and a freeze covers it.</p>
            )}
        </section>
    );
};

const GoalChip = ({ goal, balance }) => {
    if (!goal) return <div className="mo-place-goal"><span><b>Everything here is within reach</b></span></div>;
    const left = Math.max(0, goal.item.price - balance);
    const eta = goal.days ? ` · about ${goal.days} ${goal.days === 1 ? 'day' : 'days'}` : '';
    return (
        <div className="mo-place-goal">
            <span><b>Saving for {goal.item.name}</b><em>{left} {left === 1 ? 'coin' : 'coins'} to go{eta}</em></span>
            <div className="mo-place-bar" aria-hidden="true"><i style={{ width: `${Math.round(goal.ratio * 100)}%` }} /></div>
        </div>
    );
};

const PlaceCard = ({ kind, title, emoji, image, status, goal, balance, dot, button, onOpen }) => (
    <article className="mo-place" aria-label={title} onClick={(e) => { if (!e.target.closest('button')) onOpen(); }}>
        <div className={`mo-place-art is-${kind}`}>
            {image ? <img src={image} alt={`Your ${kind}, last time you visited`} /> : <span className="mo-place-emoji" aria-hidden="true"><Emoji e={emoji} /></span>}
            {dot && <span className="mo-place-dot" role="img" aria-label="Something is waiting here" />}
            <div className="mo-place-cap">
                <h3>{title}</h3>
                <p className="mo-place-status">{status}</p>
            </div>
        </div>
        <div className="mo-place-body">
            <GoalChip goal={goal} balance={balance} />
            <button type="button" className="mo-place-open" onClick={onOpen}>{button} <ArrowRight size={14} /></button>
        </div>
    </article>
);

/**
 * "Your places": the Room and the Garden, side by side, right under the hero.
 * room: { placed, goal, image }, garden: { status (gardenService.status), goal, image }.
 * The soft dot is quiet during focus and quiet hours.
 */
export const PlacesSection = ({ balance, room, garden, focusing, quiet, onOpenRoom, onOpenGarden }) => {
    const g = garden.status;
    const parts = [];
    if (!g?.started) parts.push('A starter pouch and a little plot are waiting.');
    else {
        if (g.thirsty) parts.push(`${g.thirsty} ${g.thirsty === 1 ? 'flower would' : 'flowers would'} love water`);
        else if (g.plants) parts.push(`${g.plants} ${g.plants === 1 ? 'plant' : 'plants'}, all happy`);
        if (g.next) parts.push(`${garden.nextName} ${g.next.text.toLowerCase()}`);
    }
    return (
        <section className="mo-card mo-places" aria-label="Your places">
            <header className="mo-head"><h2><Sparkles size={16} /> Your places</h2><span className="mo-muted">Spend your coins slowly, somewhere calm</span></header>
            <div className="mo-places-grid">
                <PlaceCard kind="room" title="Your cozy room" emoji="🛋️" image={room.image} balance={balance}
                    status={room.placed ? `${room.placed} ${room.placed === 1 ? 'thing' : 'things'} placed.` : 'A little cactus is already waiting.'}
                    goal={room.goal} button="Open your room" onOpen={onOpenRoom} />
                <PlaceCard kind="garden" title="Your cozy garden" emoji="🌻" image={garden.image} balance={balance}
                    status={parts.join(' · ')} goal={garden.goal} dot={Boolean(g?.waiting) && !focusing && !quiet}
                    button="Visit your garden" onOpen={onOpenGarden} />
            </div>
        </section>
    );
};

export const WelcomeBack = ({ entry, onClose }) => (
    <section className="mo-welcome" role="status">
        <span className="mo-welcome-art" aria-hidden="true"><Emoji e="🌅" /></span>
        <div>
            <strong>Welcome back.</strong>
            <p>Breaks happen to everyone. What matters is starting again, and you just did. Here are {entry.coins} coins to restart.</p>
        </div>
        <button type="button" className="mo-x" onClick={onClose} aria-label="Dismiss"><X size={15} /></button>
    </section>
);

/* ==========================================================================
   Quests
   ========================================================================== */

const QUEST_ICON = {
    CheckCircle, ListChecks, Flag, Target, Timer, Hourglass, Repeat, Sunrise, Sprout, Leaf, Flower2, Coffee, BookOpen, StickyNote, ListTodo, Moon,
    CalendarPlus, Mountain, Flame,
};

const QuestRow = ({ q, values, claimed, onClaim, busyKey }) => {
    const v = Math.min(values[q.key] || 0, q.target);
    const done = v >= q.target;
    const got = claimed.has(q.key);
    const Icon = QUEST_ICON[q.icon] || (q.kind === 'weekly' ? Star : Sparkles);
    const minutes = q.stat === 'focusMinutes' || q.stat === 'longestSession';
    return (
        <li className={`mo-quest ${got ? 'is-claimed' : done ? 'is-done' : ''}`}>
            <span className="mo-quest-icon">{got ? <Check size={15} /> : <Icon size={15} />}</span>
            <div className="mo-quest-main">
                <div className="mo-quest-top">
                    <span className="mo-quest-title">{q.title}</span>
                    <span className="mo-quest-count">{minutes ? `${v} / ${q.target} min` : `${v} / ${q.target}`}</span>
                </div>
                <div className="mo-qbar" role="progressbar" aria-label={q.title} aria-valuemin={0} aria-valuemax={q.target} aria-valuenow={v}><i style={{ width: `${(v / q.target) * 100}%` }} /></div>
            </div>
            <div className="mo-quest-reward">
                {got ? <span className="mo-claimed">Claimed</span> : done ? (
                    <button type="button" className="tk-btn tk-btn-primary" onClick={() => onClaim(q, v)} disabled={busyKey === q.key}><Gift size={14} /> Claim</button>
                ) : (
                    <span className="mo-prize"><Coin size={13} /> {q.coins} <em>+{q.xp} XP</em></span>
                )}
            </div>
        </li>
    );
};

export const Quests = ({ daily, weekly, values, claimed, onClaim, busyKey }) => {
    const row = (q) => <QuestRow key={q.key} q={q} values={values} claimed={claimed} onClaim={onClaim} busyKey={busyKey} />;
    const list = Array.isArray(weekly) ? weekly : [weekly];
    return (
        <section className="mo-card" aria-label="Quests">
            <header className="mo-head"><h2><Sparkles size={16} /> Today's quests</h2><span className="mo-muted">New ones every morning</span></header>
            <ul className="mo-quests">{daily.map(row)}</ul>
            <header className="mo-head mo-head-sub"><h2><Star size={16} /> {list.length > 1 ? 'Missions this week' : 'Mission this week'}</h2><span className="mo-muted">Resets on Monday</span></header>
            <ul className="mo-quests">{list.map(row)}</ul>
        </section>
    );
};

/* ==========================================================================
   Reward timeline (MOM-1)
   ========================================================================== */

export const RewardTimeline = ({ balance, pace, onBuy, busy }) => {
    const items = useMemo(() => [...CATALOG].sort((a, b) => a.price - b.price), []);
    // Fill: whole nodes you can afford, plus the fraction toward the next one.
    // Nodes sit at even spacing (node i at i / (n - 1)), so the fill runs node to node.
    const idx = items.findIndex(i => i.price > balance);
    let fill = 100;
    if (idx === 0) fill = 0;
    else if (idx > 0) {
        const a = items[idx - 1].price;
        const frac = (balance - a) / Math.max(1, items[idx].price - a);
        fill = ((idx - 1 + frac) / (items.length - 1)) * 100;
    }

    return (
        <section className="mo-card mo-timeline" aria-label="Reward timeline">
            <header className="mo-head">
                <h2><Gift size={16} /> Reward timeline</h2>
                <span className="mo-muted">Small things every day or two, big ones in a week or more</span>
            </header>
            <div className="mo-track-wrap">
                <div className="mo-track" style={{ '--n': items.length }}>
                    <div className="mo-line"><i style={{ width: `${Math.min(100, Math.max(0, fill))}%` }} /></div>
                    {items.map(it => {
                        const owned = balance >= it.price;
                        const days = daysToAfford(it.price, balance, pace);
                        return (
                            <div key={it.id} className={`mo-node ${owned ? 'is-reached' : ''} ${it.available ? 'is-live' : ''}`}>
                                <span className="mo-node-dot" aria-hidden="true"><Emoji e={it.emoji} /></span>
                                <span className="mo-node-name">{it.name}</span>
                                <span className="mo-node-price"><Coin size={12} /> {it.price}</span>
                                <span className="mo-node-where">{it.where}</span>
                                {it.available ? (
                                    <button type="button" className="tk-btn tk-btn-soft mo-node-buy" disabled={!owned || busy} onClick={() => onBuy(it)}>
                                        {owned ? 'Buy' : `${it.price - balance} to go`}
                                    </button>
                                ) : (
                                    <span className="mo-node-when">{owned ? 'Affordable now' : days ? `About ${days} ${days === 1 ? 'day' : 'days'}` : `${it.price - balance} to go`}<em className="gl-soon">Soon</em></span>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
            <p className="mo-muted mo-foot">Cozy room items are live: buying one puts it in your room's storage. Garden seed packs are live too and land in your garden's pouch. The rest of the garden and the Diary stickers open as they arrive.</p>
        </section>
    );
};

/* ==========================================================================
   Badge collection (MOM-2)
   ========================================================================== */

export const BadgeCard = ({ badge, stats, unlocked, isNew, onOpen }) => {
    const p = badgeProgress(badge, stats);
    return (
        <button type="button" className={`mo-badge is-${badge.rarity} ${unlocked ? 'is-unlocked' : 'is-locked'} ${isNew ? 'is-new' : ''}`} onClick={() => onOpen(badge)}
            aria-label={`${badge.name}, ${RARITY[badge.rarity].label}${unlocked ? ', collected' : `, ${p.value} of ${p.target}`}. ${badge.desc}`}>
            <span className="mo-badge-frame">
                <span className="mo-badge-rarity">{RARITY[badge.rarity].label}</span>
                {isNew && <span className="mo-badge-new">New</span>}
                <span className="mo-badge-art" aria-hidden="true"><BadgeEmblem id={badge.id} size={36} /></span>
                <span className="mo-badge-name">{badge.name}</span>
                <span className="mo-badge-how" title={badge.desc}>{badge.desc}</span>
                {unlocked
                    ? <span className="mo-badge-date">{format(parseISO(unlocked.unlocked_at), 'MMM d, yyyy')}</span>
                    : (
                        <span className="mo-badge-meter">
                            <span className="mo-badge-prog" role="progressbar" aria-label={`${badge.name} progress`} aria-valuemin={0} aria-valuemax={p.target} aria-valuenow={p.value}><i style={{ width: `${p.ratio * 100}%` }} /></span>
                            <span className="mo-badge-count">{p.value} of {p.target}</span>
                        </span>
                    )}
            </span>
        </button>
    );
};

const SORTS = [['near', 'Nearly done'], ['rarity', 'Rarity']];

export const BadgeShelf = ({ stats, badges, onOpen }) => {
    const [status, setStatus] = useState('all');
    const [group, setGroup] = useState('all');
    const [sort, setSort] = useState('near');
    // Two rows first; "Show all" opens the rest. The column count follows the width, so the cut is measured, not guessed.
    const [expanded, setExpanded] = useState(false);
    const [cols, setCols] = useState(4);
    const gridRef = useRef(null);
    useEffect(() => {
        const el = gridRef.current;
        if (!el || typeof ResizeObserver === 'undefined') return undefined;
        const measure = () => { const n = getComputedStyle(el).gridTemplateColumns.split(' ').filter(Boolean).length; if (n) setCols(n); };
        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
    });
    useEffect(() => { setExpanded(false); }, [status, group, sort]);
    const count = BADGES.filter(b => badges[b.id]).length;
    // One pass: progress for every badge, then filter and sort that list.
    const rows = useMemo(() => BADGES.map((b, i) => ({ b, i, p: badgeProgress(b, stats), got: Boolean(badges[b.id]) })), [stats, badges]);
    const next = useMemo(() => nextUp(badges, stats, 3), [badges, stats]);
    const groupCount = (g) => rows.filter(r => r.b.group === g && r.got).length + ' of ' + rows.filter(r => r.b.group === g).length;
    const list = rows
        .filter(r => (group === 'all' || r.b.group === group) && (status === 'all' || (status === 'got' ? r.got : !r.got)))
        .sort((x, y) => (sort === 'rarity'
            ? (RARITY[x.b.rarity].order - RARITY[y.b.rarity].order) || (x.i - y.i)
            : (Number(x.got) - Number(y.got)) || (y.p.ratio - x.p.ratio) || (x.i - y.i)));
    return (
        <section className="mo-card" aria-label="Badge collection">
            <header className="mo-head">
                <h2><Trophy size={16} /> Your collection <span className="mo-count">{count} of {BADGES.length}</span></h2>
                <div className="mo-seg" role="radiogroup" aria-label="Show badges">
                    {[['all', 'All'], ['got', 'Collected'], ['next', 'To unlock']].map(([id, label]) => (
                        <button key={id} type="button" role="radio" aria-checked={status === id} className={status === id ? 'is-on' : ''} onClick={() => setStatus(id)}>{label}</button>
                    ))}
                </div>
            </header>
            {next.length > 0 && (
                <div className="mo-next" aria-label="Next up">
                    <span className="mo-next-label">Next up</span>
                    <div className="mo-next-row">
                        {next.map(({ badge, p }) => (
                            <button key={badge.id} type="button" className={`mo-next-item is-${badge.rarity}`} onClick={() => onOpen(badge)}>
                                <span className="mo-next-art" aria-hidden="true"><BadgeEmblem id={badge.id} size={26} /></span>
                                <span className="mo-next-text">
                                    <strong>{badge.name}</strong>
                                    <span className="mo-badge-prog"><i style={{ width: `${p.ratio * 100}%` }} /></span>
                                    <em>{p.value} of {p.target}</em>
                                </span>
                            </button>
                        ))}
                    </div>
                </div>
            )}
            <div className="mo-filters">
                <div className="mo-chips" role="group" aria-label="Badge group">
                    {['all', ...BADGE_GROUPS].map(g => (
                        <button key={g} type="button" className={`mo-chip ${group === g ? 'is-on' : ''}`} aria-pressed={group === g} onClick={() => setGroup(g)}
                            title={g === 'all' ? 'Every group' : groupCount(g)}>{g === 'all' ? 'All groups' : g}</button>
                    ))}
                </div>
                <div className="mo-seg mo-sort" role="radiogroup" aria-label="Sort badges">
                    {SORTS.map(([id, label]) => (
                        <button key={id} type="button" role="radio" aria-checked={sort === id} className={sort === id ? 'is-on' : ''} onClick={() => setSort(id)}>{label}</button>
                    ))}
                </div>
            </div>
            {list.length === 0
                ? <p className="mo-muted mo-empty">Nothing here yet. Pick another group, or keep going: the next badge is closer than it looks.</p>
                : <div className="mo-badges" ref={gridRef}>{(expanded ? list : list.slice(0, cols * 2)).map(({ b }) => <BadgeCard key={b.id} badge={b} stats={stats} unlocked={badges[b.id]} isNew={badges[b.id] && !Number(badges[b.id].seen)} onOpen={onOpen} />)}</div>}
            {list.length > cols * 2 && (
                <button type="button" className="mo-more" onClick={() => setExpanded(v => !v)} aria-expanded={expanded}>
                    <ChevronDown size={15} className={expanded ? 'is-up' : ''} /> {expanded ? 'Show fewer' : `Show all ${list.length} badges`}
                </button>
            )}
        </section>
    );
};

export const BadgeDetail = ({ badge, stats, unlocked, onClose }) => {
    const p = badgeProgress(badge, stats);
    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [onClose]);
    return (
        <div className="mo-sheet-back" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="mo-sheet" role="dialog" aria-modal="true" aria-label={badge.name}>
                <button type="button" className="mo-x mo-sheet-x" onClick={onClose} aria-label="Close"><X size={16} /></button>
                <div className={`mo-badge is-${badge.rarity} ${unlocked ? 'is-unlocked' : 'is-locked'} is-large`}>
                    <span className="mo-badge-frame">
                        <span className="mo-badge-rarity">{RARITY[badge.rarity].label}</span>
                        <span className="mo-badge-art" aria-hidden="true"><BadgeEmblem id={badge.id} size={58} /></span>
                        <span className="mo-badge-name">{badge.name}</span>
                    </span>
                </div>
                <p className="mo-sheet-desc">{badge.desc}</p>
                <p className="mo-muted">
                    {unlocked
                        ? `Collected on ${format(parseISO(unlocked.unlocked_at), 'MMMM d, yyyy')}. Worth ${ECONOMY.badgeXp[badge.rarity]} XP.`
                        : `Progress: ${p.value} of ${p.target}. Worth ${ECONOMY.badgeXp[badge.rarity]} XP when you unlock it.`}
                </p>
            </div>
        </div>
    );
};

/* ==========================================================================
   Activity log
   ========================================================================== */

const SOURCE = {
    task: { icon: CheckCircle, text: (m) => `Finished "${m.title || 'a task'}"` },
    lucky: { icon: Sparkles, text: (m) => `Lucky find on "${m.title || 'a task'}"` },
    focus: { icon: Timer, text: (m) => `Focused for ${m.minutes} minutes` },
    habit: { icon: Repeat, text: (m) => (m.kind === 'more' ? 'Did more on a habit' : 'Checked in a habit') },
    quest: { icon: Star, text: (m, r) => `Quest: ${(r.note || '').split('. ')[0]}` },
    badge: { icon: Trophy, text: (m, r) => r.note },
    restart: { icon: RotateCcw, text: (m, r) => r.note },
    reverse: { icon: Undo2, text: (m) => `Undone: ${m.title ? `"${m.title}"` : 'a check-in'}` },
    restore: { icon: Check, text: (m) => `Done again: ${m.title ? `"${m.title}"` : 'a check-in'}` },
    spend: { icon: Gift, text: (m, r) => r.note },
};

const dayLabel = (k) => { const d = parseISO(k); return isToday(d) ? 'Today' : isYesterday(d) ? 'Yesterday' : format(d, 'EEEE, MMM d'); };

export const ActivityLog = ({ ledger, integrity }) => {
    // MOM-5: group by day with a map (ledger order can interleave days), newest day and newest row first.
    const [dayLimit, setDayLimit] = useState(2);
    const allGroups = useMemo(() => {
        const byDay = new Map();
        for (const r of ledger) {
            if (!byDay.has(r.day)) byDay.set(r.day, []);
            byDay.get(r.day).push(r);
        }
        const cmp = (a, b) => {
            const ta = String(a.created_at ?? ''), tb = String(b.created_at ?? '');
            if (ta !== tb) return ta < tb ? 1 : -1;
            return Number(b.id) - Number(a.id) || 0;
        };
        return [...byDay.entries()]
            .sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0))
            .map(([day, list]) => ({
                day,
                rows: [...list].sort(cmp),
                coins: list.reduce((s, r) => s + (Number(r.coins) || 0), 0),
                xp: list.reduce((s, r) => s + (Number(r.xp) || 0), 0),
            }));
    }, [ledger]);
    const groups = useMemo(() => allGroups.slice(0, dayLimit), [allGroups, dayLimit]);
    const signed = (n) => `${n > 0 ? '+' : ''}${n}`;

    return (
        <section className="mo-card mo-log-card" aria-label="Activity log">
            <header className="mo-head">
                <h2><CheckCircle size={16} /> Activity log</h2>
                {integrity && (
                    <span className={`mo-integrity ${integrity.ok ? 'is-ok' : 'is-bad'}`} title="Every entry is chained to the one before it, so edits made outside the app show up here.">
                        {integrity.ok ? <ShieldCheck size={14} /> : <ShieldAlert size={14} />}
                        {integrity.ok ? 'Intact' : 'Some entries were changed outside the app'}
                    </span>
                )}
            </header>
            {groups.length === 0 ? <p className="mo-muted">Finish a task, focus for 10 minutes or check in a habit, and it shows up here.</p> : <div className="mo-log-scroll">{groups.map(g => (
                <div key={g.day} className="mo-day">
                    <h3>
                        <span>{dayLabel(g.day)}</span>
                        <span className="mo-day-total">{signed(g.coins)} coins · {signed(g.xp)} XP</span>
                    </h3>
                    <ul>
                        {g.rows.map(r => {
                            const s = SOURCE[r.source] || { icon: Check, text: () => r.note };
                            const Icon = s.icon;
                            const meta = (() => { try { return JSON.parse(r.meta || '{}'); } catch { return {}; } })();
                            const extra = r.source === 'quest' || r.source === 'badge' || r.source === 'restart' || r.source === 'spend' ? '' : r.note;
                            return (
                                <li key={r.id} className={`mo-log is-${r.source}`} title={extra || undefined}>
                                    <span className="mo-log-icon"><Icon size={14} /></span>
                                    <span className="mo-log-text">
                                        <span>{s.text(meta, r)}</span>
                                    </span>
                                    <span className="mo-log-amt">
                                        {r.coins !== 0 && <span className={r.coins < 0 ? 'is-neg' : ''}><Coin size={12} /> {r.coins > 0 ? '+' : ''}{r.coins}</span>}
                                        {r.xp !== 0 && <em>{r.xp > 0 ? '+' : ''}{r.xp} XP</em>}
                                    </span>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            ))}</div>}
            {allGroups.length > dayLimit && <button type="button" className="mo-link" onClick={() => setDayLimit(l => l + 5)}><ChevronDown size={14} /> Show earlier days</button>}
        </section>
    );
};

/* ==========================================================================
   How it works (transparency builds trust)
   ========================================================================== */

export const HowItWorks = ({ startedAt }) => {
    const [open, setOpen] = useState(false);
    const E = ECONOMY;
    return (
        <section className="mo-card mo-how">
            <button type="button" className="mo-how-toggle" onClick={() => setOpen(o => !o)} aria-expanded={open}>
                <span>How rewards work</span><ChevronDown size={16} className={open ? 'is-open' : ''} />
            </button>
            {open && (
                <div className="mo-how-body">
                    <ul>
                        <li><strong>Tasks:</strong> {E.task.coins} coins, +{E.task.focusBonus} from Today's Focus, +{E.task.priorityBonus} for high priority. The first {E.taskFullUntil} a day pay in full, then half, and after {E.taskHalfUntil} XP only. A task added and finished within {E.taskMinAgeMinutes} minutes earns {E.quickTaskCoins} coin.</li>
                        <li><strong>Focus:</strong> 1 coin per 5 minutes (up to {E.focus.maxCoins}), +{E.focus.fullSessionBonus} for a full {E.focus.fullSessionMinutes}-minute session. Sessions under {E.focus.minMinutes} minutes don't earn.</li>
                        <li><strong>Habits:</strong> {E.habit.done} coins a check-in, {E.habit.more} when you did more. Once per habit per day.</li>
                        <li><strong>Quests:</strong> {E.quest.daily.coins} coins each for daily quests, {E.quest.weekly.coins} for the weekly one.</li>
                        <li><strong>Daily limit:</strong> {E.dailyCoinCap} coins a day, from everything together. Past it, your work still earns XP and badges.</li>
                        <li><strong>Badges and levels</strong> give XP, never coins.</li>
                        <li><strong>Undo is fair:</strong> marking something not done takes its coins back; doing it again gives them back once. Nothing can be farmed by toggling.</li>
                        <li><strong>Streak freezes:</strong> you start with one, earn one every {E.freeze.earnEveryStreakDays} days in a row, or buy one for {E.freeze.price} coins. You can hold {E.freeze.maxHeld}.</li>
                    </ul>
                    {startedAt && <p className="mo-muted">Coins count from {format(parseISO(startedAt), 'MMMM d, yyyy')}. Badges also count everything you did before that.</p>}
                </div>
            )}
        </section>
    );
};
