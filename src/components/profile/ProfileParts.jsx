import React, { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Pencil, SlidersHorizontal, Clock, Repeat, CalendarDays, Heart, Lock, Users, Target, Trophy, User } from 'lucide-react';
import { level, monthMarks, fmtHours } from '../../utils/profileInsights';
import FaceAvatar from '../Avatar';
import { BadgeEmblem } from '../momentum/BadgeEmblem';

/* ---------- Avatar ---------- */

export const Avatar = ({ profile, size = 120, ring = true }) => {
    const initial = profile.name ? profile.name.trim()[0].toUpperCase() : null;
    return (
        <span className={`pf-avatar ${ring ? 'has-ring' : ''}`} style={{ width: size, height: size }}>
            <span className={`pf-avatar-inner gl-c-${profile.color || 'blue'}`}>
                <FaceAvatar value={profile.photo}>
                    {initial ? <span style={{ fontSize: size * 0.42 }}>{initial}</span> : <User size={size * 0.4} />}
                </FaceAvatar>
            </span>
        </span>
    );
};

/* ---------- Identity card ---------- */

export const IdentityCard = ({ profile, chips, since, daysActive, onEdit, onSettings }) => {
    const empty = !profile.name && !profile.bio;
    return (
        <header className="pf-hero">
            <Avatar profile={profile} size={128} />
            <div className="pf-hero-main">
                <h1 className="pf-name">{profile.name || 'Tell Shuuchuu who you are'}</h1>
                {profile.bio ? (
                    <p className="pf-about">{profile.bio}</p>
                ) : (
                    <p className="pf-about is-empty">{empty ? 'A name and one line about you make this page yours.' : 'Add a line about you.'}</p>
                )}
                {chips.length > 0 && (
                    <div className="pf-identity">
                        <span>I'm becoming someone who</span>
                        <ul>{chips.map(c => <li key={c}>{c}</li>)}</ul>
                    </div>
                )}
                {since && (
                    <p className="pf-since">
                        With you since {format(new Date(`${since}T12:00:00`), 'd MMMM yyyy')}
                        {daysActive > 0 ? `, active on ${daysActive} day${daysActive === 1 ? '' : 's'}` : ''}.
                    </p>
                )}
            </div>
            <div className="pf-hero-actions">
                <button type="button" className="tk-btn tk-btn-primary" onClick={onEdit}><Pencil size={14} /> Edit profile</button>
                <button type="button" className="tk-btn tk-btn-ghost" onClick={onSettings}><SlidersHorizontal size={14} /> Settings</button>
            </div>
        </header>
    );
};

/* ---------- Your year ---------- */

const ROWS = [['focus', 'Focus'], ['tasks', 'Tasks'], ['habits', 'Habits'], ['diary', 'Diary']];
const CELL = 3.6;
const ROW_H = 10;
const ROW_GAP = 3;
const OPACITY = [0, 0.32, 0.55, 0.8, 1];
const RIBBON_H = ROWS.length * ROW_H + (ROWS.length - 1) * ROW_GAP;

const dayText = (d) => {
    const parts = [];
    if (d.focus) parts.push(`${fmtHours(d.focus)} focused`);
    if (d.tasks) parts.push(`${d.tasks} task${d.tasks === 1 ? '' : 's'}`);
    if (d.habits) parts.push(`${d.habits} habit check-in${d.habits === 1 ? '' : 's'}`);
    if (d.diary) parts.push('wrote in the Diary');
    return parts.length ? parts.join(', ') : 'Nothing tracked';
};

/** One ribbon: 365 days across, one thin row per source. Hover a day; click to open it in Calendar. */
export const YearRibbon = ({ days, onOpenDay }) => {
    const [hover, setHover] = useState(null); // { i, pct }
    const marks = useMemo(() => monthMarks(days), [days]);
    const activeCount = days.filter(d => d.active).length;

    const onMove = (e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const pct = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
        setHover({ i: Math.min(days.length - 1, Math.floor(pct * days.length)), pct });
    };
    const d = hover ? days[hover.i] : null;

    return (
        <section className="pf-section" aria-label="Your year">
            <div className="pf-section-head">
                <h2>Your year</h2>
                <span>{activeCount === 0 ? 'It fills in as you use Shuuchuu.' : `${activeCount} active day${activeCount === 1 ? '' : 's'} in the last 12 months`}</span>
            </div>
            <div className="pf-ribbon">
                <div className="pf-ribbon-labels" style={{ height: RIBBON_H }} aria-hidden="true">
                    {ROWS.map(([k, label], r) => <span key={k} style={{ top: r * (ROW_H + ROW_GAP), height: ROW_H }}>{label}</span>)}
                </div>
                <div className="pf-ribbon-plot">
                    <div className="pf-months" aria-hidden="true">
                        {marks.map(m => <span key={`${m.label}-${m.index}`} style={{ left: `${(m.index / days.length) * 100}%` }}>{m.label}</span>)}
                    </div>
                    <div
                        className="pf-ribbon-hit"
                        onMouseMove={onMove}
                        onMouseLeave={() => setHover(null)}
                        onClick={() => d && onOpenDay(d.key)}
                        role="img"
                        aria-label={`${activeCount} active days in the last year. Focus, tasks, habits and diary shown as four rows.`}
                    >
                        <svg viewBox={`0 0 ${days.length * CELL} ${RIBBON_H}`} preserveAspectRatio="none" style={{ height: RIBBON_H }}>
                            {ROWS.map(([src], r) => days.map((day, i) => {
                                const lv = level(src, day[src]);
                                return (
                                    <rect key={`${src}-${i}`} className={`pf-cell pf-s-${src} ${lv ? '' : 'is-off'}`} x={i * CELL} y={r * (ROW_H + ROW_GAP)} width={CELL - 0.9} height={ROW_H} rx="1" fillOpacity={lv ? OPACITY[lv] : undefined} />
                                );
                            }))}
                        </svg>
                        {hover && <span className="pf-ribbon-line" style={{ left: `${(hover.i / days.length) * 100}%`, width: `${100 / days.length}%` }} />}
                        {d && (
                            <span className="pf-ribbon-tip" style={{ left: `${Math.min(86, Math.max(14, hover.pct * 100))}%` }}>
                                <strong>{format(d.date, 'EEE, d MMM yyyy')}</strong>
                                <span>{dayText(d)}</span>
                                <em>Click to open this day</em>
                            </span>
                        )}
                    </div>
                </div>
            </div>
            <ul className="pf-legend" aria-hidden="true">
                {ROWS.map(([k, label]) => <li key={k}><i className={`pf-key pf-s-${k}`} />{label}</li>)}
                <li className="pf-legend-note">Darker means more that day.</li>
            </ul>
        </section>
    );
};

/* ---------- Your story so far ---------- */

export const StoryStats = ({ totals }) => {
    const items = [
        [totals.daysActive, 'days active'],
        [fmtHours(totals.focusMinutes), 'focused'],
        [totals.tasksDone, 'tasks finished'],
        [totals.habitCheckins, 'habit check-ins'],
        [totals.stepsDone, 'goal steps done'],
        [totals.goalsAchieved, 'goals achieved'],
        [totals.diaryDays, 'days in the Diary'],
    ];
    return (
        <section className="pf-section">
            <div className="pf-section-head">
                <h2>Your story so far</h2>
                <span>These totals only ever go up.</span>
            </div>
            <dl className="pf-story">
                {items.map(([v, label]) => (
                    <div key={label}><dt>{label}</dt><dd>{v}</dd></div>
                ))}
            </dl>
        </section>
    );
};

/* ---------- What works for you ---------- */

const ICONS = { focus: Clock, habit: Repeat, weekday: CalendarDays, mood: Heart };

export const WorksForYou = ({ insights }) => (
    <section className="pf-section pf-works">
        <div className="pf-section-head"><h2>What works for you</h2></div>
        {insights.length === 0 ? (
            <p className="pf-muted">Use Shuuchuu for a couple of weeks and patterns show up here: when you focus best, which habit is steadiest, and what your better days have in common.</p>
        ) : (
            <ul className="pf-insights">
                {insights.map(i => {
                    const Icon = ICONS[i.kind] || Heart;
                    return <li key={i.kind}><span className="pf-ins-icon"><Icon size={16} /></span><p>{i.text}</p></li>;
                })}
            </ul>
        )}
    </section>
);

/* ---------- Your why ---------- */

export const WhyCard = ({ profile, onEdit }) => (
    <section className="pf-section pf-why">
        <div className="pf-section-head"><h2>Your why</h2></div>
        {profile.mission || profile.values.length ? (
            <>
                {profile.mission && <blockquote>{profile.mission}</blockquote>}
                {profile.values.length > 0 && <ul className="pf-values">{profile.values.map(v => <li key={v}>{v}</li>)}</ul>}
            </>
        ) : (
            <>
                <p className="pf-muted">One sentence on why you do all this, and up to three values. On hard days, this is what you come back to.</p>
                <button type="button" className="tk-btn tk-btn-soft" onClick={onEdit}>Write your why</button>
            </>
        )}
    </section>
);

/* ---------- Phase two: friends (shown, not active) ---------- */

export const SoonSlots = ({ shelf = [], total = 0, onOpenMomentum }) => (
    <section className="pf-section">
        <div className="pf-section-head">
            <h2>With friends</h2>
            <span>Arrives with sync in phase two. Nothing here is shared today.</span>
        </div>
        <div className="pf-soon">
            <div className="pf-soon-tile">
                <Users size={18} />
                <strong>Friend code <span className="gl-soon">Soon</span></strong>
                <code aria-hidden="true">SHU-····-····</code>
                <p>Share it so friends can find you, and invite them to goals.</p>
            </div>
            <div className="pf-soon-tile">
                <Target size={18} />
                <strong>Shared goals <span className="gl-soon">Soon</span></strong>
                <p>Goals you work on together, with who owns which step.</p>
            </div>
            <div className="pf-soon-tile">
                <Trophy size={18} />
                <strong>Achievements {shelf.length ? <span className="pf-count">{shelf.length} of {total}</span> : null}</strong>
                <div className="pf-shelf" aria-hidden="true">
                    {[0, 1, 2, 3, 4].map(i => <span key={i}>{shelf[i] ? <em><BadgeEmblem id={shelf[i].id} size={15} /></em> : <Lock size={13} />}</span>)}
                </div>
                <p>Your collectible cards from Momentum. Friends will see this shelf in phase two.</p>
                {onOpenMomentum && <button type="button" className="tk-btn tk-btn-ghost" onClick={onOpenMomentum}>Open your collection</button>}
            </div>
        </div>
        <p className="pf-privacy"><Lock size={13} /> Your profile stays on this computer. When team goals arrive, only your name and picture are shared, and only with people you invite.</p>
    </section>
);
