import React, { useEffect, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { CheckSquare, Clock, Repeat, Target, CalendarDays, Plus, X, Heart, FileDown } from '../icons';
import Modal from '../Modal';
import { MOODS, moodOf } from '../../data/diaryData';
import { yearPixels, moodTrend, weekCompare, betterDays, daysWrittenThisMonth, onThisDay } from '../../utils/diaryInsights';
import { Emoji } from '../icons/Emoji';

const fmtMin = (m) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m}m`);

/* ---------- Insights ---------- */

const Trend = ({ points }) => {
    const W = 520;
    const H = 90;
    const step = W / Math.max(1, points.length - 1);
    const y = (m) => H - 8 - ((m - 1) / 4) * (H - 16);
    const segs = [];
    let cur = [];
    points.forEach((p, i) => {
        if (p.mood == null) { if (cur.length) segs.push(cur); cur = []; } else cur.push([i * step, y(p.mood)]);
    });
    if (cur.length) segs.push(cur);
    return (
        <svg className="dy-trend" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Mood over the last 30 days">
            {[1, 3, 5].map(m => <line key={m} x1="0" x2={W} y1={y(m)} y2={y(m)} className="dy-trend-grid" />)}
            {segs.map((s, i) => <polyline key={i} points={s.map(p => p.join(',')).join(' ')} className="dy-trend-line" />)}
            {points.map((p, i) => p.mood != null && <circle key={p.key} cx={i * step} cy={y(p.mood)} r="3.5" fill={moodOf(p.mood)?.color} />)}
        </svg>
    );
};

export const Insights = ({ entries, signals, onOpenDay }) => {
    const year = new Date().getFullYear();
    const pixels = yearPixels(entries, year);
    const trend = moodTrend(entries, 30);
    const wc = weekCompare(entries);
    const better = betterDays(entries, signals);
    const written = daysWrittenThisMonth(entries);
    const memories = onThisDay(entries);
    const hasMood = trend.some(p => p.mood != null);

    return (
        <div className="dy-insights">
            <section className="gl-panel">
                <div className="dy-ins-head">
                    <span className="tk-eyebrow">Year in pixels · {year}</span>
                    <span className="dy-legend">{MOODS.map(m => <span key={m.score}><i style={{ background: m.color }} />{m.label}</span>)}</span>
                </div>
                <div className="dy-pixels">
                    {pixels.map(row => (
                        <div key={row.month} className="dy-pixel-row">
                            <span className="dy-pixel-month">{row.month}</span>
                            {row.days.map((d, i) => (
                                <button
                                    key={i}
                                    type="button"
                                    className={`dy-pixel ${!d.key ? 'is-none' : ''} ${d.written && !d.mood ? 'is-written' : ''}`}
                                    style={d.mood ? { background: moodOf(d.mood)?.color } : undefined}
                                    disabled={!d.key || !d.written}
                                    onClick={() => onOpenDay(d.key)}
                                    title={d.key ? `${format(parseISO(d.key), 'EEE, MMM d')}${d.mood ? ` · ${moodOf(d.mood)?.label}` : d.written ? ' · written' : ''}` : ''}
                                />
                            ))}
                        </div>
                    ))}
                </div>
            </section>

            <div className="dy-ins-grid">
                <section className="gl-panel">
                    <span className="tk-eyebrow">Last 30 days</span>
                    {hasMood ? <Trend points={trend} /> : <p className="gl-hint">Pick a mood when you write, and your month takes shape here.</p>}
                    {wc.now != null && wc.before != null && (
                        <p className="dy-ins-line">
                            This week feels {wc.now - wc.before > 0.25 ? 'a bit lighter' : wc.now - wc.before < -0.25 ? 'a bit heavier' : 'about the same'} than last week.
                            {wc.now - wc.before < -0.25 ? ' Go easy on yourself.' : ''}
                        </p>
                    )}
                </section>
                <section className="gl-panel">
                    <span className="tk-eyebrow">This month</span>
                    <p className="dy-big"><strong>{written}</strong> day{written === 1 ? '' : 's'} written</p>
                    <p className="gl-hint">No streaks to break. Every day you write counts on its own.</p>
                </section>
            </div>

            <section className="gl-panel">
                <span className="tk-eyebrow">Your better days often include</span>
                {better.length ? (
                    <ul className="dy-better">
                        {better.map(b => (
                            <li key={b.label}><Heart size={13} /> <strong>{b.label}</strong> <em>(on {b.days} days, mood about {b.diff.toFixed(1)} points higher)</em></li>
                        ))}
                    </ul>
                ) : (
                    <p className="gl-hint">After a couple of weeks of entries with a mood and a few tags, patterns show up here. They're hints, not rules.</p>
                )}
            </section>

            {memories.length > 0 && (
                <section className="gl-panel">
                    <span className="tk-eyebrow">On this day</span>
                    <ul className="dy-memories">
                        {memories.map(m => (
                            <li key={m.id}>
                                <button type="button" onClick={() => onOpenDay(m.entry_date, m.id)}>
                                    <span>{m.when} · {format(parseISO(m.entry_date), 'MMM d, yyyy')} {moodOf(m.mood_score)?.emoji ? <Emoji e={moodOf(m.mood_score).emoji} /> : null}</span>
                                    <strong>{m.title || (m.content || '').replace(/<[^>]+>/g, ' ').slice(0, 90)}</strong>
                                </button>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </div>
    );
};

/* ---------- Today in Shuuchuu ---------- */

export const TodayCard = ({ day, load, onInsert }) => {
    const [ctx, setCtx] = useState(null);
    useEffect(() => { let alive = true; load(day).then(c => { if (alive) setCtx(c); }); return () => { alive = false; }; }, [day, load]);
    if (!ctx) return null;
    const empty = !ctx.tasks.length && !ctx.focusMinutes && !ctx.habits.length && !ctx.steps.length && !ctx.events.length;
    const summary = [
        ctx.tasks.length && `${ctx.tasks.length} task${ctx.tasks.length === 1 ? '' : 's'} done (${ctx.tasks.slice(0, 4).join(', ')})`,
        ctx.focusMinutes && `${fmtMin(ctx.focusMinutes)} focused`,
        ctx.habits.length && `habits: ${ctx.habits.join(', ')}`,
        ctx.steps.length && `goal steps: ${ctx.steps.join(', ')}`,
        ctx.events.length && `events: ${ctx.events.join(', ')}`,
    ].filter(Boolean).join(' · ');
    return (
        <aside className="dy-today">
            <span className="tk-eyebrow">That day in Shuuchuu</span>
            {empty ? <p className="gl-hint">Nothing tracked that day. That's fine too.</p> : (
                <ul>
                    {ctx.tasks.length > 0 && <li><CheckSquare size={13} /> {ctx.tasks.length} task{ctx.tasks.length === 1 ? '' : 's'} done<em>{ctx.tasks.slice(0, 3).join(' · ')}</em></li>}
                    {ctx.focusMinutes > 0 && <li><Clock size={13} /> {fmtMin(ctx.focusMinutes)} focused<em>{ctx.sessions} session{ctx.sessions === 1 ? '' : 's'}</em></li>}
                    {ctx.habits.length > 0 && <li><Repeat size={13} /> {ctx.habits.length} habit{ctx.habits.length === 1 ? '' : 's'}<em>{ctx.habits.join(' · ')}</em></li>}
                    {ctx.steps.length > 0 && <li><Target size={13} /> {ctx.steps.length} goal step{ctx.steps.length === 1 ? '' : 's'}<em>{ctx.steps.join(' · ')}</em></li>}
                    {ctx.events.length > 0 && <li><CalendarDays size={13} /> {ctx.events.join(' · ')}</li>}
                </ul>
            )}
            {!empty && <button type="button" className="tk-btn tk-btn-ghost" onClick={() => onInsert(summary)}><Plus size={13} /> Add to entry</button>}
            <p className="dy-today-note">Only on this computer. Helps you remember, nothing more.</p>
        </aside>
    );
};

/* ---------- Support ---------- */

export const SupportCard = ({ onDismiss }) => (
    <div className="dy-support" role="note">
        <div>
            <strong>It sounds like things are really heavy right now.</strong>
            <p>You don't have to carry this alone. Talking to someone can help, even a little.</p>
            <ul>
                <li><strong>India:</strong> Tele-MANAS, free and 24/7: call <strong>14416</strong> or <strong>1-800-891-4416</strong></li>
                <li><strong>Elsewhere:</strong> <a href="https://findahelpline.com" target="_blank" rel="noreferrer">findahelpline.com</a> lists free help lines by country.</li>
                <li>If you might act on these thoughts now, call your local emergency number.</li>
            </ul>
        </div>
        <button type="button" className="tk-icon-btn" onClick={onDismiss} aria-label="Hide this"><X size={15} /></button>
    </div>
);

/* ---------- Export ---------- */

export const ExportModal = ({ isOpen, onClose, onExport, counts, hasCurrent = false, today = '' }) => {
    const [scope, setScope] = useState('all');
    const [fmt, setFmt] = useState('pdf');
    const [plain, setPlain] = useState(false);
    const [from, setFrom] = useState('');
    const [to, setTo] = useState('');
    const [busy, setBusy] = useState(false);
    useEffect(() => { if (isOpen) { setBusy(false); setFrom(f => f || today.slice(0, 8) + '01'); setTo(t => t || today); } }, [isOpen, today]);
    const scopes = [
        ...(hasCurrent ? [['current', 'This entry']] : []),
        ['month', `This month (${counts.month})`], ['year', `This year (${counts.year})`], ['all', `Everything (${counts.all})`], ['range', 'Date range'],
    ];
    const seg = (items, value, set, label) => (
        <div className="gl-seg" role="radiogroup" aria-label={label}>
            {items.map(([id, text]) => (
                <button key={id} type="button" role="radio" aria-checked={value === id} className={`gl-seg-btn ${value === id ? 'is-on' : ''}`} onClick={() => set(id)}>{text}</button>
            ))}
        </div>
    );
    const hint = fmt === 'pdf'
        ? 'A printed-journal PDF: cover, one entry per page on ruled paper, with your mood and stickers.'
        : fmt === 'md' ? 'Plain text that any notes app can open.' : 'Opens in a browser and keeps formatting and sketches.';
    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Export your diary" maxWidth="500px">
            <div className="gl-form">
                <p className="gl-lead">It's your story. Save a copy you keep, outside the app.</p>
                <div className="gl-field">
                    <span className="gl-label">What</span>
                    {seg(scopes, scope, setScope, 'What to export')}
                    {scope === 'range' && (
                        <div className="dy-range">
                            <label>From <input type="date" className="gl-input" value={from} max={to || today} onChange={(e) => setFrom(e.target.value)} aria-label="From date" /></label>
                            <label>To <input type="date" className="gl-input" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} aria-label="To date" /></label>
                        </div>
                    )}
                </div>
                <div className="gl-field">
                    <span className="gl-label">Format</span>
                    {seg([['pdf', 'Journal (.pdf)'], ['md', 'Markdown (.md)'], ['html', 'Web page (.html)']], fmt, setFmt, 'Format')}
                    <p className="gl-hint">{hint} The file is not encrypted.</p>
                    {fmt === 'pdf' && (
                        <label className="dy-plain"><input type="checkbox" checked={plain} onChange={(e) => setPlain(e.target.checked)} /> Print-friendly (white paper, no texture)</label>
                    )}
                </div>
                <div className="gl-confirm-actions">
                    <button type="button" className="tk-btn tk-btn-ghost" onClick={onClose}>Cancel</button>
                    <button type="button" className="tk-btn tk-btn-primary" disabled={busy || (scope === 'range' && (!from || !to || from > to))}
                        onClick={async () => { setBusy(true); await onExport(scope, fmt, { plain, from, to }); setBusy(false); }}>
                        <FileDown size={14} /> {busy ? 'Saving…' : fmt === 'pdf' ? 'Save PDF' : 'Save file'}
                    </button>
                </div>
            </div>
        </Modal>
    );
};
