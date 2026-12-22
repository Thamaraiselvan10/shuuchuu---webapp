import React, { useEffect, useMemo, useRef, useState } from 'react';
import { format, parseISO, isToday, isYesterday, startOfWeek, addDays } from 'date-fns';
import {
    ArrowRight, BookOpen, CalendarPlus, Check, CheckCircle, ChevronDown, Coffee, Coins, Flag, Flame, Flower2, Gift, Hourglass, Leaf, ListChecks, ListTodo,
    Moon, Mountain, Repeat, RotateCcw, ShieldCheck, ShieldAlert, Snowflake, Sparkles, Sprout, Star, StickyNote, Sunrise, Target, Timer, Trophy, Undo2, X,
} from '../icons';
import { BADGES, BADGE_GROUPS, ECONOMY, RARITY, badgeProgress, dayKey, nextUp } from '../../utils/rewardRules';
import { BadgeEmblem } from './BadgeEmblem';
import { Emoji } from '../icons/Emoji';
import { GardenCover, RoomCover } from './GameCovers';

/* ==========================================================================
   Small pieces
   ========================================================================== */

export const Coin = ({ size = 18 }) => <span className="mo-coin" style={{ width: size, height: size }} aria-hidden="true" />;

const reducedMotion = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A number that eases up to its value once (and again, from where it was, when the value changes). Reduced motion: no easing. */
const useCountUp = (target, ms = 700) => {
    const [shown, setShown] = useState(() => (reducedMotion() ? target : 0));
    const from = useRef(shown);
    useEffect(() => {
        if (reducedMotion() || from.current === target) { from.current = target; setShown(target); return undefined; }
        const start = from.current;
        const t0 = performance.now();
        let raf = 0;
        const tick = (now) => {
            const k = Math.min(1, (now - t0) / ms);
            const eased = 1 - (1 - k) * (1 - k) * (1 - k);
            const v = Math.round(start + (target - start) * eased);
            from.current = v;
            setShown(v);
            if (k < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [target, ms]);
    return shown;
};

/** 0 on the first paint, then the real value on the next frame, so a CSS transition fills the ring or bar once. */
const useFill = (value) => {
    const [v, setV] = useState(() => (reducedMotion() ? value : 0));
    useEffect(() => {
        if (reducedMotion()) { setV(value); return undefined; }
        const id = requestAnimationFrame(() => setV(value));
        return () => cancelAnimationFrame(id);
    }, [value]);
    return v;
};

/* ==========================================================================
   Stat row: level, coins, streak. One anatomy (MOM-10b): a wide card with a soft wash of its own colour and a large faint mark,
   a top row (icon chip, label, one context pill), the hero (big value + one visual), and a footer row for its one next step.
   ========================================================================== */

const StatCard = ({ cls, Icon, tone, label, pill, footer, children }) => (
    <section className={`mo-card mo-stat ${cls} is-${tone}`} aria-label={label}>
        <span className="mo-stat-mark" aria-hidden="true"><Icon size={150} strokeWidth={1.1} /></span>
        <header className="mo-stat-top">
            <span className={`mo-chipicon is-${tone}`}><Icon size={16} aria-hidden="true" /></span>
            <span className="mo-stat-label">{label}</span>
            {pill && <span className="mo-stat-pill">{pill}</span>}
        </header>
        <div className="mo-stat-body">{children}</div>
        <footer className="mo-stat-foot">{footer}</footer>
    </section>
);

const Value = ({ n, unit, glyph }) => (
    <div className="mo-stat-value">
        {glyph}
        <strong className="mo-num">{n}</strong>
        {unit && <span className="mo-unit">{unit}</span>}
    </div>
);

export const LevelCard = ({ level, xpToday = 0, nextBadge = null, onOpenBadge }) => {
    const R = 34;
    const C = 2 * Math.PI * R;
    const fill = useFill(level.progress);
    const left = level.need - level.into;
    const gid = `mo-ring-${React.useId().replace(/:/g, '')}`;
    const bp = nextBadge ? Math.min(1, nextBadge.p.value / Math.max(1, nextBadge.p.target)) : 0;
    return (
        <StatCard cls="mo-stat-level" Icon={Sparkles} tone="primary" label="Level"
            pill={xpToday > 0 ? <>+{xpToday} XP today</> : null}
            footer={nextBadge ? (
                <button type="button" className="mo-nextbadge" onClick={() => onOpenBadge?.(nextBadge.badge)} title={nextBadge.badge.desc}>
                    <span className="mo-nextbadge-ico"><Trophy size={14} aria-hidden="true" /></span>
                    <span className="mo-nextbadge-text">
                        <small>Next badge</small>
                        <span className="mo-nextbadge-name">{nextBadge.badge.name}</span>
                    </span>
                    <span className="mo-nextbadge-meter">
                        <b>{nextBadge.p.value}/{nextBadge.p.target}</b>
                        <i aria-hidden="true"><em style={{ width: `${bp * 100}%` }} /></i>
                    </span>
                    <ArrowRight size={14} aria-hidden="true" className="mo-nextbadge-go" />
                </button>
            ) : <span className="mo-stat-note">Finish a task or focus a while to earn XP today.</span>}>
            <div className="mo-level-hero">
                <div className="mo-ring" role="img" aria-label={`Level ${level.level}, ${Math.round(level.progress * 100)} percent to the next`}>
                    <svg viewBox="0 0 84 84" aria-hidden="true">
                        <defs>
                            <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
                                <stop offset="0%" stopColor="var(--mo-ring-from)" />
                                <stop offset="100%" stopColor="var(--primary-color)" />
                            </linearGradient>
                        </defs>
                        <circle cx="42" cy="42" r={R} className="mo-ring-track" />
                        <circle cx="42" cy="42" r={R} className="mo-ring-fill" stroke={`url(#${gid})`} style={{ strokeDasharray: C, strokeDashoffset: C * (1 - fill) }} />
                    </svg>
                    <span className="mo-ring-num"><small>LV</small><strong className="mo-num">{level.level}</strong></span>
                </div>
                <div className="mo-rank">
                    <span className="mo-rank-name">{level.title}</span>
                    <span className="mo-unit">{level.xp.toLocaleString()} XP in total</span>
                    <span className="mo-stat-note"><b>{left.toLocaleString()} XP</b> to {level.nextTitle}</span>
                </div>
            </div>
        </StatCard>
    );
};

export const CoinsCard = ({ balance, earnedToday, pace }) => {
    const cap = ECONOMY.dailyCoinCap;
    const full = earnedToday >= cap;
    const got = Math.min(earnedToday, cap);
    const n = useCountUp(balance);
    const fill = useFill(Math.min(1, earnedToday / cap));
    const note = full ? 'Daily limit reached. XP still counts, and tomorrow brings more.'
        : pace ? <>About <b>{pace}</b> a day lately</>
            : 'Finish a task or focus for a while to earn your first coins.';
    return (
        <StatCard cls="mo-stat-coins" Icon={Coins} tone="gold" label="Coins"
            pill={full ? 'Limit reached' : got > 0 ? <>+{got} today</> : null}
            footer={<span className="mo-stat-note">{note}</span>}>
            <Value n={n} unit={balance === 1 ? 'coin' : 'coins'} glyph={<Coin size={30} />} />
            <div className="mo-meter">
                <div className="mo-meter-row"><span>Earned today</span><span><b>{got}</b> of {cap}</span></div>
                <div className={`mo-capbar ${full ? 'is-full' : ''}`} role="progressbar" aria-label="Coins earned today" aria-valuemin={0} aria-valuemax={cap} aria-valuenow={got}><i style={{ width: `${fill * 100}%` }} /></div>
            </div>
        </StatCard>
    );
};

/**
 * Streak card: the number, this week as seven dots (M..S, today ringed, frozen days as a snowflake), and the freeze row:
 * the freezes you hold as slots and the one action, Buy (the existing purchase in rewardService, through onBuyFreeze).
 */
export const StreakCard = ({ streak, best, freezes, pendingFreeze, onBuyFreeze, balance, busy, activeDays = [], frozenDays }) => {
    const held = freezes?.held || 0;
    const price = ECONOMY.freeze.price;
    const max = ECONOMY.freeze.maxHeld;
    const frozen = frozenDays || freezes?.frozenDays || [];
    const todayKey = dayKey();
    const n = useCountUp(streak);
    const week = useMemo(() => {
        const act = new Set(activeDays);
        const ice = new Set(frozen);
        const start = startOfWeek(new Date(), { weekStartsOn: 1 });
        return Array.from({ length: 7 }, (_, i) => {
            const d = addDays(start, i);
            const k = dayKey(d);
            const today = k === todayKey;
            return { k, letter: format(d, 'EEEEE'), name: format(d, 'EEEE'), today, future: k > todayKey, up: act.has(k), ice: ice.has(k) && !act.has(k) };
        });
    }, [activeDays, frozen, todayKey]);

    const isFull = held >= max;
    const short = Math.max(0, price - balance);
    const hint = pendingFreeze && held > 0 ? 'You missed yesterday. Do one thing today and a freeze covers it.'
        : isFull ? `You hold the most you can (${max})`
            : short > 0 ? `${short} more ${short === 1 ? 'coin' : 'coins'} to buy one`
                : 'Covers one missed day';

    return (
        <StatCard cls="mo-stat-streak" Icon={Flame} tone="ember" label="Streak"
            pill={best > 0 ? <>Best {best}</> : streak === 0 ? 'Start today' : null}
            footer={(
                <div className="mo-freeze">
                    <span className="mo-freeze-slots" role="img" aria-label={`Streak freezes: ${held} of ${max}`}>
                        {Array.from({ length: max }, (_, i) => (
                            <span key={i} className={`mo-freeze-slot ${i < held ? 'is-on' : ''}`} aria-hidden="true"><Snowflake size={13} strokeWidth={2.4} /></span>
                        ))}
                    </span>
                    <span className="mo-freeze-text">
                        <span className="mo-freeze-title">Freezes <b>{held}/{max}</b></span>
                        <small className={pendingFreeze && held > 0 ? 'is-warn' : ''}>{hint}</small>
                    </span>
                    {!isFull && (
                        <button type="button" className="mo-freeze-buy" onClick={onBuyFreeze} disabled={busy || short > 0}
                            title={short > 0 ? `A freeze costs ${price} coins. You need ${short} more.` : `Buy a streak freeze for ${price} coins`}>
                            Buy <Coin size={14} /> {price}
                        </button>
                    )}
                </div>
            )}>
            <Value n={n} unit={streak === 1 ? 'day' : 'days'} glyph={<span className={`mo-flame ${streak > 0 ? 'is-lit' : ''}`} aria-hidden="true"><Flame size={26} strokeWidth={2.2} /></span>} />
            <ol className="mo-week" aria-label="This week">
                {week.map(d => (
                    <li key={d.k} className={`mo-day-dot ${d.up ? 'is-up' : ''} ${d.ice ? 'is-ice' : ''} ${d.today ? 'is-today' : ''} ${d.future ? 'is-future' : ''}`}
                        title={`${d.name}: ${d.up ? 'showed up' : d.ice ? 'covered by a freeze' : d.today ? 'not yet today' : d.future ? 'still to come' : 'no activity'}`}>
                        <i aria-hidden="true">{d.ice && <Snowflake size={11} />}{d.up && <Check size={11} strokeWidth={3.2} />}</i>
                        <span aria-hidden="true">{d.letter}</span>
                        <span className="mo-sr">{d.name}: {d.up ? 'showed up' : d.ice ? 'covered by a freeze' : d.today ? 'not yet' : d.future ? 'to come' : 'missed'}</span>
                    </li>
                ))}
            </ol>
        </StatCard>
    );
};

/* ==========================================================================
   Your places: the two games, each with a drawn cover (GameCovers), one real status line and one button
   ========================================================================== */

const PlaceCard = ({ kind, title, Cover, snapshot, snapshotLabel, status, dot, button, onOpen }) => (
    <article className={`mo-place is-${kind}`} aria-label={title} onClick={(e) => { if (!e.target.closest('button')) onOpen(); }}>
        <div className="mo-cover">
            <div className="mo-cover-art"><Cover /></div>
            {dot && <span className="mo-place-dot" role="img" aria-label="Something is waiting here" />}
            {snapshot && (
                <figure className="mo-snap">
                    <img src={snapshot} alt={`Your ${kind}, as you left it`} />
                    <figcaption>{snapshotLabel}</figcaption>
                </figure>
            )}
            <div className="mo-cover-text">
                <h3>{title}</h3>
                <p className="mo-place-status">{status}</p>
            </div>
        </div>
        <div className="mo-place-body">
            <button type="button" className="mo-place-open" onClick={onOpen}>{button} <ArrowRight size={14} /></button>
        </div>
    </article>
);

/**
 * "Your places": the Room and the Garden side by side.
 * room: { things, corners, image }, garden: { status (shuuchuuGardenService.status), image }.
 * The soft dot is quiet during focus and quiet hours.
 */
export const PlacesSection = ({ room, garden, focusing, quiet, onOpenRoom, onOpenGarden }) => {
    const g = garden.status;
    const parts = [];
    if (!g) parts.push('Your garden');
    else if (!g.started) parts.push('A starter pouch and a little garden are waiting');
    else {
        if (g.thirsty) parts.push(`${g.thirsty} ${g.thirsty === 1 ? 'plant would' : 'plants would'} love water`);
        else if (g.plants) parts.push(`${g.plants} ${g.plants === 1 ? 'plant' : 'plants'}, all happy`);
        else parts.push('Nothing planted yet');
        if (g.tank?.canPour) parts.push('essence ready to pour');
        else if (g.fieldReady) parts.push('a field is ready to open');
    }
    const things = room.things || 0;
    const corners = room.corners || 0;
    const roomStatus = things
        ? `${things} ${things === 1 ? 'thing' : 'things'} in ${corners || 1} ${(corners || 1) === 1 ? 'corner' : 'corners'}`
        : corners ? `${corners} ${corners === 1 ? 'empty corner' : 'empty corners'}, ready to decorate` : 'Pick a world and make your first corner';
    return (
        <section className="mo-places" aria-labelledby="mo-places-h">
            <h2 id="mo-places-h" className="mo-section-title">Your places</h2>
            <div className="mo-places-grid">
                <PlaceCard kind="room" title="Shuuchuu Corners" Cover={RoomCover} snapshot={room.image} snapshotLabel="Your room"
                    status={roomStatus} button="Open Shuuchuu Corners" onOpen={onOpenRoom} />
                <PlaceCard kind="garden" title="Shuuchuu Garden" Cover={GardenCover} snapshot={garden.image} snapshotLabel="Your garden"
                    status={parts.join(' · ')} dot={Boolean(g?.waiting) && !focusing && !quiet}
                    button="Visit the garden" onOpen={onOpenGarden} />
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

/* Quests */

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

/* ==========================================================================
   Quests: one list at a time (Today / This week)
   ========================================================================== */

export const Quests = ({ daily, weekly, values, claimed, onClaim, busyKey }) => {
    const [tab, setTab] = useState('today');
    const row = (q) => <QuestRow key={q.key} q={q} values={values} claimed={claimed} onClaim={onClaim} busyKey={busyKey} />;
    const week = Array.isArray(weekly) ? weekly : [weekly];
    const list = tab === 'today' ? daily : week;
    const waiting = (qs) => qs.filter(q => (values[q.key] || 0) >= q.target && !claimed.has(q.key)).length;
    return (
        <section className="mo-card mo-quests-card" aria-label="Quests">
            <header className="mo-head">
                <h2>Quests</h2>
                <div className="mo-seg" role="radiogroup" aria-label="Which quests">
                    {[['today', 'Today', daily], ['week', 'This week', week]].map(([id, label, qs]) => (
                        <button key={id} type="button" role="radio" aria-checked={tab === id} className={tab === id ? 'is-on' : ''} onClick={() => setTab(id)}>
                            {label}{waiting(qs) > 0 && <span className="mo-seg-dot" role="img" aria-label="a reward is ready" />}
                        </button>
                    ))}
                </div>
            </header>
            <ul className="mo-quests">{list.map(row)}</ul>
            <p className="mo-muted mo-quests-note">{tab === 'today' ? 'New quests every morning.' : 'Missions reset on Monday.'}</p>
        </section>
    );
};

/* Badge collection (MOM-2) */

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
                <h2>Your collection <span className="mo-count">{count} of {BADGES.length} earned</span></h2>
                <div className="mo-seg" role="radiogroup" aria-label="Show badges">
                    {[['all', 'All'], ['got', 'Earned'], ['next', 'Not yet']].map(([id, label]) => (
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

/* Activity log rows */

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

/* ==========================================================================
   Activity: the last five rows on the page, the full log in a sheet
   ========================================================================== */

const newestFirst = (a, b) => {
    const ta = String(a.created_at ?? ''), tb = String(b.created_at ?? '');
    if (ta !== tb) return ta < tb ? 1 : -1;
    return Number(b.id) - Number(a.id) || 0;
};

const Integrity = ({ integrity }) => integrity && (
    <span className={`mo-integrity ${integrity.ok ? 'is-ok' : 'is-bad'}`} title="Every entry is chained to the one before it, so edits made outside the app show up here.">
        {integrity.ok ? <ShieldCheck size={14} aria-hidden="true" /> : <ShieldAlert size={14} aria-hidden="true" />}
        {integrity.ok ? 'Intact' : 'Some entries were changed outside the app'}
    </span>
);

const LogRow = ({ r }) => {
    const s = SOURCE[r.source] || { icon: Check, text: () => r.note };
    const Icon = s.icon;
    const meta = (() => { try { return JSON.parse(r.meta || '{}'); } catch { return {}; } })();
    const extra = r.source === 'quest' || r.source === 'badge' || r.source === 'restart' || r.source === 'spend' ? '' : r.note;
    return (
        <li className={`mo-log is-${r.source}`} title={extra || undefined}>
            <span className="mo-log-icon"><Icon size={14} aria-hidden="true" /></span>
            <span className="mo-log-text"><span>{s.text(meta, r)}</span></span>
            <span className="mo-log-amt">
                {r.coins !== 0 && <span className={r.coins < 0 ? 'is-neg' : ''}><Coin size={12} /> {r.coins > 0 ? '+' : ''}{r.coins}</span>}
                {r.xp !== 0 && <em>{r.xp > 0 ? '+' : ''}{r.xp} XP</em>}
            </span>
        </li>
    );
};

export const RecentActivity = ({ ledger, integrity, onSeeAll }) => {
    const rows = useMemo(() => [...ledger].sort(newestFirst).slice(0, 5), [ledger]);
    return (
        <section className="mo-card mo-recent" aria-label="Recent activity">
            <header className="mo-head">
                <h2>Recent activity</h2>
                <Integrity integrity={integrity} />
            </header>
            {rows.length === 0
                ? <p className="mo-muted mo-recent-empty">Nothing yet. Finish a task, focus for 10 minutes or check in a habit, and it shows up here.</p>
                : <ul className="mo-log-list">{rows.map(r => <LogRow key={r.id} r={r} />)}</ul>}
            <div className="mo-recent-foot">
                {ledger.length > 0 && <button type="button" className="mo-link" onClick={onSeeAll}>See all <ArrowRight size={13} aria-hidden="true" /></button>}
            </div>
        </section>
    );
};

/** The full log, grouped by day (MOM-5). It lives inside a sheet, so it has no card of its own. */
export const ActivityLog = ({ ledger }) => {
    const [dayLimit, setDayLimit] = useState(5);
    const allGroups = useMemo(() => {
        const byDay = new Map();
        for (const r of ledger) {
            if (!byDay.has(r.day)) byDay.set(r.day, []);
            byDay.get(r.day).push(r);
        }
        return [...byDay.entries()]
            .sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0))
            .map(([day, list]) => ({
                day,
                rows: [...list].sort(newestFirst),
                coins: list.reduce((s, r) => s + (Number(r.coins) || 0), 0),
                xp: list.reduce((s, r) => s + (Number(r.xp) || 0), 0),
            }));
    }, [ledger]);
    const groups = allGroups.slice(0, dayLimit);
    const signed = (n) => `${n > 0 ? '+' : ''}${n}`;
    if (groups.length === 0) return <p className="mo-muted">Finish a task, focus for 10 minutes or check in a habit, and it shows up here.</p>;
    return (
        <div className="mo-log-full">
            {groups.map(g => (
                <div key={g.day} className="mo-day">
                    <h3>
                        <span>{dayLabel(g.day)}</span>
                        <span className="mo-day-total">{signed(g.coins)} coins · {signed(g.xp)} XP</span>
                    </h3>
                    <ul className="mo-log-list">{g.rows.map(r => <LogRow key={r.id} r={r} />)}</ul>
                </div>
            ))}
            {allGroups.length > dayLimit && <button type="button" className="mo-link" onClick={() => setDayLimit(l => l + 5)}><ChevronDown size={14} aria-hidden="true" /> Show earlier days</button>}
        </div>
    );
};

/* ==========================================================================
   How it works (transparency builds trust). Shown in a sheet.
   ========================================================================== */

export const HowItWorks = ({ startedAt }) => {
    const E = ECONOMY;
    return (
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
    );
};
