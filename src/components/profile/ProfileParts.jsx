import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { Pencil, SlidersHorizontal, Clock, Repeat, CalendarDays, Heart, Lock, Users, Trophy, User } from 'lucide-react';
import { level, monthMarks, fmtHours } from '../../utils/profileInsights';
import FaceAvatar from '../Avatar';
import { BadgeEmblem } from '../momentum/BadgeEmblem';
import { useGrove } from '../../context/GroveContext';
import { useAccount } from '../../context/AccountContext';
import { CodeCard, GroveNote, MyCard, StartForm } from '../grove/GroveParts';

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

/* ---------- With friends (Grove, SOC-3) ---------- */

const ShelfTile = ({ shelf, total, onOpenMomentum, friendsNote }) => (
    <div className="pf-soon-tile">
        <Trophy size={18} />
        <strong>Achievements {shelf.length ? <span className="pf-count">{shelf.length} of {total}</span> : null}</strong>
        <div className="pf-shelf" aria-hidden="true">
            {[0, 1, 2, 3, 4].map(i => <span key={i}>{shelf[i] ? <em><BadgeEmblem id={shelf[i].id} size={15} /></em> : <Lock size={13} />}</span>)}
        </div>
        <p>{friendsNote ? 'Your collectible cards from Momentum. Friends you let grow with you can see this shelf.' : 'Your collectible cards from Momentum.'}</p>
        {onOpenMomentum && <button type="button" className="tk-btn tk-btn-ghost" onClick={onOpenMomentum}>Open your collection</button>}
    </div>
);

/** The Grove part of the section: signed out, start-grove form, or your card and code. */
const GroveBlock = ({ profile }) => {
    const grove = useGrove();
    const { openAccount } = useAccount();
    const navigate = useNavigate();
    const [error, setError] = useState('');
    const [copied, setCopied] = useState(false);
    const { status, me } = grove;

    const start = async (name, avatar) => {
        setError('');
        const out = await grove.startGrove(name, avatar);
        if (!out?.ok) setError(out?.error?.message || 'Could not start your grove. Try again in a moment.');
    };
    const copy = async () => { if (await grove.copyCode()) { setCopied(true); setTimeout(() => setCopied(false), 1600); } };

    if (!grove.signedIn) {
        return (
            <div className="gv-card gv-signedout">
                <p>Grove is for growing alongside a few friends. It needs a free account so we can connect you. Everything else in Shuuchuu works without one.</p>
                <div className="gv-row">
                    <button type="button" className="tk-btn tk-btn-primary" onClick={() => openAccount('signup')}>Create account</button>
                    <button type="button" className="tk-btn tk-btn-ghost" onClick={() => openAccount('signin')}>Sign in</button>
                </div>
            </div>
        );
    }
    if (!grove.loaded) return null;
    if (me) {
        return (
            <>
                <MyCard me={me} />
                <CodeCard me={me} busy={grove.busy || status.state === 'offline'} copied={copied} onCopy={copy} onRotate={grove.rotateWithConfirm} />
                <GroveNote status={status} />
                <button type="button" className="tk-btn tk-btn-soft gv-open" onClick={() => navigate('/grove')}><Users size={14} /> Open Grove</button>
            </>
        );
    }
    if (status.state === 'needsProfile' || status.state === 'ready') return <StartForm profile={profile} busy={grove.busy} error={error} onStart={start} />;
    return <GroveNote status={status.state === 'off' ? { ...status, state: 'error', error: { message: 'Grove is not available right now. Your data is safe on this PC.' } } : status} />;
};

export const WithFriends = ({ shelf = [], total = 0, onOpenMomentum, profile }) => {
    const grove = useGrove();
    const on = grove.available && grove.enabled;
    if (!on) {
        // Use Grove is off (or this is not the desktop app): nothing about friends shows. The shelf is still yours.
        return (
            <section className="pf-section">
                <div className="pf-section-head"><h2>Achievements</h2></div>
                <div className="pf-soon"><ShelfTile shelf={shelf} total={total} onOpenMomentum={onOpenMomentum} /></div>
            </section>
        );
    }
    return (
        <section className="pf-section" data-testid="with-friends">
            <div className="pf-section-head">
                <h2>With friends</h2>
                <span>Optional. Needs a free account.</span>
            </div>
            <div className="gv-profile">
                <div className="gv-profile-main"><GroveBlock profile={profile} /></div>
                <ShelfTile shelf={shelf} total={total} onOpenMomentum={onOpenMomentum} friendsNote />
            </div>
            <p className="pf-privacy"><Lock size={13} /> Only people you let grow with you see your Grove card. Your diary, notes and tasks are never shared.</p>
        </section>
    );
};
