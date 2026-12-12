import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { Bookmark, BookmarkCheck, Check, Search, X, Moon, Coffee, Play, Lightbulb, ArrowUp } from '../components/icons';
import { useSettings } from '../context/SettingsContext';
import { useTasks } from '../context/TasksContext';
import { useHabits } from '../context/HabitsContext';
import { useToast } from '../context/ToastContext';
import { articles } from '../data/articles';
import { extrasFor, readMinutes } from '../data/articleExtras';
import ArticleCover from '../components/wellness/ArticleCover';
import { PRACTICES, TOOLKIT, suggestWithContext } from '../data/practices';
import { moodOf } from '../data/diaryData';
import { wellnessService } from '../services/wellnessService';
import { diaryService } from '../services/diaryService';
import { isUnlocked } from '../services/diaryVault';
import { windDownState, windDownStart } from '../utils/wellnessRules';
import PracticePlayer from '../components/wellness/PracticePlayer';
import PracticeArt from '../components/wellness/PracticeArt';
import ArticleReader from '../components/wellness/ArticleReader';
import EveningRoutine from '../components/wellness/EveningRoutine';
import '../components/tasks/tasks.css';
import '../components/goals/goals.css';
import '../components/wellness/wellness.css';
import { readPref, writePref } from '../services/syncedStore';
import { Emoji } from '../components/icons/Emoji';

/*
 * Wellness (brief: docs/phase-one/briefs/wellness.md).
 * Notice how you feel, do one tiny thing about it, take breaks on time,
 * end the day calmly, and turn reading into one small action.
 */

const ENERGY = [{ id: 'low', label: 'Low', emoji: '🪫' }, { id: 'ok', label: 'Okay', emoji: '🔋' }, { id: 'high', label: 'High', emoji: '⚡' }];
const STRESS = [{ id: 'calm', label: 'Calm', emoji: '🌤️' }, { id: 'tense', label: 'Tense', emoji: '🌥️' }, { id: 'over', label: 'Overwhelmed', emoji: '⛈️' }];
// SYNC-2: wellness_checkin and wellness_tried follow the person (syncedStore). Writing the empty start value is not an edit.
const read = readPref;
const write = (k, v) => writePref(k, v, k === 'wellness_checkin' ? null : k === 'wellness_tried' ? [] : undefined);
const dayKey = (d = new Date()) => format(d, 'yyyy-MM-dd');

const greeting = () => {
    const h = new Date().getHours();
    return h < 5 ? 'Still up?' : h < 12 ? 'Good morning.' : h < 17 ? 'Good afternoon.' : 'Good evening.';
};

const Wellness = () => {
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const { settings, updateSettings } = useSettings();
    const { tasks, addTask, updateTask } = useTasks();
    const { createHabit } = useHabits();
    const { showToast } = useToast();
    const cfg = settings.wellness;

    const [checkin, setCheckin] = useState(() => {
        const saved = read('wellness_checkin', null);
        return saved?.day === dayKey() ? saved : { day: dayKey(), energy: null, stress: null };
    });
    const [today, setToday] = useState({ breaks: 0, practices: 0, focusMinutes: 0, by: {} });
    const [diaryMood, setDiaryMood] = useState(null);
    const [diaryLocked, setDiaryLocked] = useState(true);
    const [player, setPlayer] = useState(null);
    const [routineOpen, setRoutineOpen] = useState(false);
    const listRef = useRef(null);
    const [showTop, setShowTop] = useState(false);
    const onListScroll = (e) => { const far = e.currentTarget.scrollTop > 480; setShowTop((v) => (v === far ? v : far)); };
    const toTop = () => listRef.current?.scrollTo({ top: 0, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    const routineReturn = useRef(false); // WELL-5: breathing started from the routine returns to it
    const [states, setStates] = useState({});
    const [articleId, setArticleId] = useState(null);
    const [shelf, setShelf] = useState('all');
    const [cat, setCat] = useState('All');
    const [q, setQ] = useState('');
    const [tried, setTried] = useState(() => read('wellness_tried', []));
    const [, tick] = useState(0);

    const load = useCallback(async () => {
        setToday(await wellnessService.today());
        setStates(await wellnessService.articleStates());
        setDiaryLocked(Boolean(await diaryService.getVault()));
        const entries = await diaryService.getAll();
        const moods = entries.filter(e => e.entry_date === dayKey() && e.mood_score).map(e => e.mood_score);
        setDiaryMood(moods.length ? moodOf(moods.reduce((a, b) => a + b, 0) / moods.length) : null);
    }, []);
    useEffect(() => { load(); }, [load]);
    useEffect(() => write('wellness_checkin', checkin), [checkin]);
    useEffect(() => { const t = setInterval(() => tick(x => x + 1), 30000); return () => clearInterval(t); }, []);

    // Deep links: ?practice=eyes, ?winddown=1, ?articleId=3 (Dashboard)
    useEffect(() => {
        const p = params.get('practice');
        const a = params.get('articleId');
        if (p && PRACTICES[p]) setPlayer(PRACTICES[p]);
        if (params.get('winddown')) setRoutineOpen(true);
        if (a && articles.some(x => x.id === Number(a))) setArticleId(Number(a));
        if (p || a || params.get('winddown')) setParams({}, { replace: true });
    }, [params, setParams]);

    const wind = windDownState(cfg.windDown);
    const baseSuggestion = checkin.energy && checkin.stress
        ? suggestWithContext(checkin.energy, checkin.stress, { focusMinutes: today.focusMinutes, breaks: today.breaks, by: today.by, hour: new Date().getHours() })
        : null;
    // The person can swap to one of the other fitting ideas; a new check-in starts over.
    const [swap, setSwap] = useState(null);
    useEffect(() => { setSwap(null); }, [checkin.energy, checkin.stress]);
    const suggestion = baseSuggestion && swap && swap !== baseSuggestion.id
        ? { ...baseSuggestion, id: swap, why: PRACTICES[swap].why, alts: [baseSuggestion.id, ...baseSuggestion.alts.filter((x) => x !== swap)].slice(0, 2), swapped: true }
        : baseSuggestion;
    // Never write plain text into a protected diary: only when there's no lock, or it's unlocked right now.
    const canSaveGratitude = !diaryLocked || isUnlocked();

    const setBreaks = (patch) => updateSettings({ wellness: { ...cfg, breaks: { ...cfg.breaks, ...patch } } });
    const setWind = (patch) => updateSettings({ wellness: { ...cfg, windDown: { ...cfg.windDown, ...patch } } });

    /* ---------- Practices ---------- */

    const finishPractice = async (p, seconds, extra) => {
        await wellnessService.log(p.id, seconds);
        window.dispatchEvent(new Event('shuuchuu:break-taken'));
        if (p.type === 'gratitude' && extra?.line && extra.saveToDiary) {
            try {
                const vault = await diaryService.getVault();
                if (!vault || isUnlocked()) {
                    await diaryService.save({ entry_type: 'gratitude', entry_date: dayKey(), content: `<p>${extra.line.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>`, title: 'One good thing' }, { vault: Boolean(vault) });
                    showToast('Saved to your Diary', 'success');
                }
            } catch { /* diary locked meanwhile */ }
        }
        setPlayer(null);
        await load();
        if (routineReturn.current) { routineReturn.current = false; setRoutineOpen(true); }
    };

    /* ---------- Library ---------- */

    const categories = useMemo(() => ['All', ...new Set(articles.map(a => a.category))], []);
    const list = useMemo(() => {
        const ql = q.trim().toLowerCase();
        return articles.filter(a => {
            const st = states[a.id];
            if (shelf === 'continue' && !(st?.progress > 0.05 && !st?.read_at)) return false;
            if (shelf === 'saved' && !st?.bookmarked) return false;
            if (shelf === 'read' && !st?.read_at) return false;
            if (cat !== 'All' && a.category !== cat) return false;
            return !ql || a.title.toLowerCase().includes(ql) || a.summary.toLowerCase().includes(ql);
        });
    }, [states, shelf, cat, q]);
    const continueCount = articles.filter(a => states[a.id]?.progress > 0.05 && !states[a.id]?.read_at).length;
    const savedCount = articles.filter(a => states[a.id]?.bookmarked).length;

    const bookmark = async (a) => {
        const next = await wellnessService.setArticleState(a.id, { bookmarked: states[a.id]?.bookmarked ? 0 : 1 });
        setStates(s => ({ ...s, [a.id]: next }));
    };
    const saveProgress = useMemo(() => {
        let t = null;
        return (id, p) => {
            clearTimeout(t);
            t = setTimeout(async () => {
                const cur = states[id] || {};
                const patch = { progress: Math.max(p, cur.progress || 0) };
                if (p >= 0.9 && !cur.read_at) patch.read_at = new Date().toISOString();
                const next = await wellnessService.setArticleState(id, patch);
                setStates(s => ({ ...s, [id]: next }));
            }, 600);
        };
    }, [states]);

    const tryAction = async (a, action) => {
        const x = extrasFor(a.id);
        if (action.kind === 'habit') {
            await createHabit({ title: action.title, tiny_version: action.tiny || action.title, cue_type: 'after', cue: action.cue || null, schedule_type: 'daily', time_of_day: 'anytime', emoji: x.emoji, color: 'teal' });
            showToast(`New habit: ${action.title}`, 'success', { action: { label: 'Open', onClick: () => navigate('/habits') } });
        } else {
            await addTask({ title: action.title, category: 'Inbox', priority: 1, estimated_minutes: 15, focus_date: dayKey(), description: `From the article "${a.title}".` });
            showToast('Added to Today\'s Focus', 'success', { action: { label: 'Open', onClick: () => navigate('/tasks') } });
        }
        const next = [...new Set([...tried, a.id])];
        setTried(next);
        write('wellness_tried', next);
    };

    /* ---------- Render ---------- */

    const article = articleId ? articles.find(a => a.id === articleId) : null;

    return (
        <div className="gl-page wl-page">
            {article ? (
                <ArticleReader
                    key={article.id}
                    article={article}
                    state={states[article.id]}
                    tried={tried.includes(article.id)}
                    onBack={() => { setArticleId(null); load(); }}
                    onBookmark={() => bookmark(article)}
                    onProgress={(p) => saveProgress(article.id, p)}
                    onTry={(action) => tryAction(article, action)}
                />
            ) : (
                <div className="gl-scroll" ref={listRef} onScroll={onListScroll}>
                    <header className="tk-header">
                        <div>
                            <h1 className="tk-title">Wellness</h1>
                            <p className="tk-date">{greeting()} How are you right now?</p>
                        </div>
                        <div className="wl-hstats" aria-label="Today">
                            <span title="Breaks taken today"><strong>{today.breaks}</strong> break{today.breaks === 1 ? '' : 's'}</span>
                            <span title="Calm practices today"><strong>{today.practices}</strong> calm</span>
                            <span title="Focused time today"><strong>{today.focusMinutes >= 60 ? `${Math.floor(today.focusMinutes / 60)}h ${today.focusMinutes % 60}m` : `${today.focusMinutes}m`}</strong> focused</span>
                            {diaryMood && <span title={`Diary: ${diaryMood.label}`}><strong><Emoji e={diaryMood.emoji} /></strong> {diaryMood.label.toLowerCase()}</span>}
                        </div>
                    </header>

                    {wind !== 'off' && (
                        <div className="wl-wind-banner">
                            <Moon size={18} />
                            <span>{wind === 'bedtime' ? 'It\'s past your bedtime. The screen can wait until tomorrow.' : 'Wind-down time. The app is quiet now.'}</span>
                            {wind === 'winding' && <button type="button" className="tk-btn tk-btn-primary" onClick={() => setRoutineOpen(true)}>Evening routine</button>}
                        </div>
                    )}

                    <section className="wl-checkin">
                        <div className="wl-checkin-q">
                            <span className="tk-eyebrow">Energy</span>
                            <div className="wl-choice">
                                {ENERGY.map(o => (
                                    <button key={o.id} type="button" className={checkin.energy === o.id ? 'is-on' : ''} onClick={() => setCheckin(c => ({ ...c, energy: o.id }))}>
                                        <span><Emoji e={o.emoji} /></span>{o.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className="wl-checkin-q">
                            <span className="tk-eyebrow">Stress</span>
                            <div className="wl-choice">
                                {STRESS.map(o => (
                                    <button key={o.id} type="button" className={checkin.stress === o.id ? 'is-on' : ''} onClick={() => setCheckin(c => ({ ...c, stress: o.id }))}>
                                        <span><Emoji e={o.emoji} /></span>{o.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className={`wl-suggest ${suggestion ? `gl-c-${PRACTICES[suggestion.id].color}` : ''}`}>
                            {suggestion ? (
                                <>
                                    <span className="wl-suggest-emoji"><Emoji e={PRACTICES[suggestion.id].emoji} /></span>
                                    <div className="wl-suggest-main">
                                        <span className="tk-eyebrow">Try this · {PRACTICES[suggestion.id].minutes} min</span>
                                        <strong>{PRACTICES[suggestion.id].title}</strong>
                                        <p>{suggestion.why}</p>
                                        <p className="wl-because"><Lightbulb size={13} aria-hidden="true" /> {suggestion.swapped ? `You picked this instead. ${suggestion.because}` : `Why this? ${suggestion.because}`}</p>
                                        {suggestion.alts.length > 0 && (
                                            <span className="wl-alts">
                                                <span>Or try</span>
                                                {suggestion.alts.map(id => (
                                                    <button key={id} type="button" className="wl-alt" onClick={() => setSwap(id)}><Emoji e={PRACTICES[id].emoji} /> {PRACTICES[id].title}</button>
                                                ))}
                                            </span>
                                        )}
                                    </div>
                                    <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" onClick={() => setPlayer(PRACTICES[suggestion.id])}><Play size={15} /> Start</button>
                                </>
                            ) : (
                                <p className="wl-suggest-empty">Tap how you feel, and you'll get one small thing that helps.</p>
                            )}
                        </div>
                    </section>

                    <section>
                        <h2 className="wl-h2">Calm toolkit</h2>
                        <div className="wl-tools">
                            {TOOLKIT.map(id => {
                                const p = PRACTICES[id];
                                return (
                                    <button key={id} type="button" className={`wl-tool gl-c-${p.color}`} onClick={() => setPlayer(p)}>
                                        <span className="wl-tool-cover">
                                            <PracticeArt id={id} />
                                            <span className="wl-tool-time">{p.minutes} min</span>
                                            {today.by[id] > 0 && <span className="wl-tool-done"><Check size={11} strokeWidth={3} /> {today.by[id] > 1 ? `${today.by[id]}×` : 'Done'}</span>}
                                        </span>
                                        <span className="wl-tool-body">
                                            <strong>{p.title}</strong>
                                            <em>{p.group}</em>
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </section>

                    <div className="wl-settings">
                        <section className="gl-panel">
                            <div className="wl-set-head">
                                <span className="wl-set-icon"><Coffee size={16} /></span>
                                <div><strong>Break reminders</strong><span>Eyes, stretch, water or a short walk. Never during a focus session.</span></div>
                                <label className="wl-switch"><input type="checkbox" checked={cfg.breaks.enabled} onChange={(e) => setBreaks({ enabled: e.target.checked })} /><span /></label>
                            </div>
                            {cfg.breaks.enabled && (
                                <div className="gl-field">
                                    <span className="gl-label">Remind me after</span>
                                    <div className="gl-seg" role="radiogroup">
                                        {[20, 30, 50, 90].map(m => (
                                            <button key={m} type="button" role="radio" aria-checked={cfg.breaks.everyMin === m} className={`gl-seg-btn ${cfg.breaks.everyMin === m ? 'is-on' : ''}`} onClick={() => setBreaks({ everyMin: m })}>{m} min</button>
                                        ))}
                                    </div>
                                    <p className="gl-hint">Counts time you're active in Shuuchuu. Five minutes away counts as a break.</p>
                                </div>
                            )}
                        </section>
                        <section className="gl-panel">
                            <div className="wl-set-head">
                                <span className="wl-set-icon is-night"><Moon size={16} /></span>
                                <div><strong>Wind-down</strong><span>Before bed the app turns warm and quiet, and offers a short evening routine.</span></div>
                                <label className="wl-switch"><input type="checkbox" checked={cfg.windDown.enabled} onChange={(e) => setWind({ enabled: e.target.checked })} /><span /></label>
                            </div>
                            {cfg.windDown.enabled ? (
                                <div className="wl-wind-fields">
                                    <label className="gl-field"><span className="gl-label">Bedtime</span>
                                        <input type="time" className="gl-input" value={cfg.windDown.bedtime} onChange={(e) => setWind({ bedtime: e.target.value })} /></label>
                                    <label className="gl-field"><span className="gl-label">Start</span>
                                        <select className="gl-input" value={cfg.windDown.leadMin} onChange={(e) => setWind({ leadMin: Number(e.target.value) })}>
                                            {[30, 45, 60, 90].map(m => <option key={m} value={m}>{m} min before</option>)}
                                        </select></label>
                                    <p className="gl-hint">Starts at {windDownStart(cfg.windDown)}, ends at 06:00.</p>
                                </div>
                            ) : <p className="gl-hint">Off. Turn it on when you want help ending the day.</p>}
                            <button type="button" className="tk-btn tk-btn-ghost" onClick={() => setRoutineOpen(true)}><Moon size={14} /> Evening routine now</button>
                        </section>
                    </div>

                    <section>
                        <div className="wl-lib-head">
                            <h2 className="wl-h2">Library</h2>
                            <div className="gl-seg" role="radiogroup" aria-label="Shelf">
                                {[['all', 'All'], ['continue', `Continue${continueCount ? ` (${continueCount})` : ''}`], ['saved', `Read later${savedCount ? ` (${savedCount})` : ''}`], ['read', 'Read']].map(([id, label]) => (
                                    <button key={id} type="button" role="radio" aria-checked={shelf === id} className={`gl-seg-btn ${shelf === id ? 'is-on' : ''}`} onClick={() => setShelf(id)}>{label}</button>
                                ))}
                            </div>
                        </div>
                        <div className="wl-lib-tools">
                            <div className="gl-area">
                                {categories.map(c => <button key={c} type="button" className={`gl-chip ${cat === c ? 'is-on' : ''}`} onClick={() => setCat(c)}>{c}</button>)}
                            </div>
                            <span className="wl-search"><Search size={14} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search articles" aria-label="Search articles" />{q && <button type="button" onClick={() => setQ('')} aria-label="Clear"><X size={12} /></button>}</span>
                        </div>
                        {list.length === 0 ? (
                            <p className="gl-hint">{shelf === 'saved' ? 'Bookmark an article to read it later.' : shelf === 'continue' ? 'Articles you start appear here.' : 'Nothing matches.'}</p>
                        ) : (
                            <div className="wl-articles">
                                {list.map(a => {
                                    const x = extrasFor(a.id);
                                    const st = states[a.id];
                                    return (
                                        <article key={a.id} className="wl-card" onClick={() => setArticleId(a.id)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') setArticleId(a.id); }}>
                                            <div className="wl-cover" style={{ background: `linear-gradient(135deg, ${x.colors[0]}, ${x.colors[1]})` }}>
                                                <ArticleCover id={a.id} color={x.colors[1]} />
                                                {st?.read_at && <span className="wl-read-badge"><Check size={11} strokeWidth={3} /> Read</span>}
                                            </div>
                                            <div className="wl-card-body">
                                                <span className="wl-card-cat">{a.category} · {readMinutes(a)} min</span>
                                                <strong>{a.title}</strong>
                                                <p>{a.summary}</p>
                                            </div>
                                            <button type="button" className="wl-card-mark" onClick={(e) => { e.stopPropagation(); bookmark(a); }} title={st?.bookmarked ? 'Remove bookmark' : 'Read later'}>
                                                {st?.bookmarked ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
                                            </button>
                                            {st?.progress > 0.05 && !st?.read_at && <span className="wl-card-progress"><span style={{ width: `${st.progress * 100}%` }} /></span>}
                                        </article>
                                    );
                                })}
                            </div>
                        )}
                    </section>
                </div>
            )}
            {!article && showTop && (
                <button type="button" className="wl-top" onClick={toTop} aria-label="Back to top" title="Back to top"><ArrowUp size={18} /></button>
            )}

            {player && (
                <PracticePlayer
                    practice={player}
                    sound={settings.soundEnabled !== false}
                    canSaveGratitude={canSaveGratitude}
                    onClose={() => { setPlayer(null); if (routineReturn.current) { routineReturn.current = false; setRoutineOpen(true); } }}
                    onDone={(seconds, extra) => finishPractice(player, seconds, extra)}
                />
            )}
            <EveningRoutine
                isOpen={routineOpen}
                onClose={() => setRoutineOpen(false)}
                tasks={tasks}
                addTask={addTask}
                updateTask={updateTask}
                breathedToday={Boolean(today.by['478'])}
                onReview={() => { setRoutineOpen(false); navigate('/diary?new=evening&from=winddown'); }}
                onBreathe={() => { routineReturn.current = true; setRoutineOpen(false); setPlayer(PRACTICES['478']); }}
            />
        </div>
    );
};

export default Wellness;
