// WEB-ONLY. Wellness for phones: check-in, today, practices + reminders, library; the article reader is a pushed page.
// Logic lives in useWellnessData (mirrors pages/Wellness.jsx). Deep links: ?practice=, ?winddown=1, ?articleId=<n> (and ?article=<n>).
import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { Bookmark, BookmarkCheck, Check, ChevronRight, Coffee, Moon, Play, Search, X } from '../../../../components/icons';
import Screen from '../../components/Screen';
import Segmented from '../../components/Segmented';
import ChipRow, { Chip } from '../../components/ChipRow';
import EmptyHero from '../../components/EmptyHero';
import { ListRow, ListSection } from '../../components/ListRow';
import Field from '../../components/Field';
import { useMobileNav } from '../../hooks/useMobileNav';
import { useLayer } from '../../hooks/useBackStack';
import { useDraft } from '../../hooks/useDraft';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { articles } from '../../../../data/articles';
import { extrasFor, readMinutes } from '../../../../data/articleExtras';
import { PRACTICES, TOOLKIT, } from '../../../../data/practices';
import { windDownStart } from '../../../../utils/wellnessRules';
import ArticleCover from '../../../../components/wellness/ArticleCover';
import ArticleReader from '../../../../components/wellness/ArticleReader';
import PracticeArt from '../../../../components/wellness/PracticeArt';
import PracticePlayer from '../../../../components/wellness/PracticePlayer';
import EveningRoutine from '../../../../components/wellness/EveningRoutine';
import { ENERGY, STRESS, greeting, useWellnessData } from './useWellnessData';
import '../../../../components/tasks/tasks.css';
import '../../../../components/goals/goals.css';
import '../../../../components/wellness/wellness.css';
import './wellness.css';
import { Emoji } from '../../../../components/icons/Emoji';

let pendingLink = null;

const articleIdOf = (search) => {
    const p = new URLSearchParams(search);
    const v = p.get('article') ?? p.get('articleId');
    return v && articles.some((a) => a.id === Number(v)) ? Number(v) : null;
};

function Switch({ checked, onChange, label }) {
    return (
        <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`mx-wl-switch${checked ? ' is-on' : ''}`} onClick={() => onChange(!checked)}>
            <span />
        </button>
    );
}

/** The full-screen guided practice, as a history layer so Back closes it. Portalled above the tab bar. */
function PlayerHost({ data }) {
    // isOpen must report the live state: the layer manager re-pushes a layer that claims to still be open after Back.
    const playing = useRef(false);
    playing.current = Boolean(data.player);
    useLayer(Boolean(data.player), { kind: 'sheet', onClose: data.closePlayer, isOpen: () => playing.current });
    useKeyboardInset();
    if (!data.player) return null;
    return createPortal(
        <div className="mx-wl-player-host">
            <PracticePlayer
                practice={data.player}
                sound={data.settings.soundEnabled !== false}
                canSaveGratitude={data.canSaveGratitude}
                onClose={data.closePlayer}
                onDone={(seconds, extra) => data.finishPractice(data.player, seconds, extra)}
            />
        </div>,
        document.body,
    );
}

function Checkin({ data }) {
    const { checkin, setCheckin, suggestion } = data;
    const pick = (key, list) => (
        <div className="mx-wl-choice" role="radiogroup" aria-label={key === 'energy' ? 'Energy' : 'Stress'}>
            {list.map((o) => (
                <button key={o.id} type="button" role="radio" aria-checked={checked(key, o.id)} className={checked(key, o.id) ? 'is-on' : ''}
                    onClick={() => setCheckin((c) => ({ ...c, [key]: o.id }))}>
                    <span aria-hidden="true"><Emoji e={o.emoji} /></span>{o.label}
                </button>
            ))}
        </div>
    );
    function checked(key, id) { return checkin[key] === id; }
    const p = suggestion ? PRACTICES[suggestion.id] : null;
    return (
        <section className="mx-wl-checkin" aria-label="Check-in">
            <div><span className="mx-wl-eyebrow">Energy</span>{pick('energy', ENERGY)}</div>
            <div><span className="mx-wl-eyebrow">Stress</span>{pick('stress', STRESS)}</div>
            <div className={`mx-wl-suggest${p ? ` gl-c-${p.color}` : ''}`}>
                {p ? (
                    <>
                        <span className="mx-wl-suggest-emoji" aria-hidden="true"><Emoji e={p.emoji} /></span>
                        <div>
                            <span className="mx-wl-eyebrow">Try this · {p.minutes} min</span>
                            <strong>{p.title}</strong>
                            <p>{suggestion.why}</p>
                        </div>
                        <button type="button" className="mx-btn mx-btn-primary mx-wl-start" onClick={() => data.setPlayer(p)}><Play size={16} /> Start</button>
                    </>
                ) : <p className="mx-wl-suggest-empty">Tap how you feel, and you&apos;ll get one small thing that helps.</p>}
            </div>
        </section>
    );
}

function TodayStats({ data }) {
    const { today, diaryMood } = data;
    const focused = today.focusMinutes >= 60 ? `${Math.floor(today.focusMinutes / 60)}h ${today.focusMinutes % 60}m` : `${today.focusMinutes}m`;
    return (
        <section className="mx-wl-today" aria-label="Today">
            <div><strong>{today.breaks}</strong><span>break{today.breaks === 1 ? '' : 's'} today</span></div>
            <div><strong>{today.practices}</strong><span>calm practice{today.practices === 1 ? '' : 's'}</span></div>
            <div><strong>{focused}</strong><span>focused</span></div>
            <div><strong>{diaryMood ? diaryMood.emoji : '–'}</strong><span>{diaryMood ? `Diary: ${diaryMood.label.toLowerCase()}` : 'no Diary mood yet'}</span></div>
            <p className="mx-wl-today-note">
                {today.focusMinutes >= 120 && today.breaks === 0 ? 'Lots of focus and no breaks yet. Your eyes would like one.'
                    : today.breaks > 0 ? 'Rest is part of the work. Nicely done.' : 'Small breaks keep your attention fresh.'}
            </p>
        </section>
    );
}

function Practices({ data }) {
    const { cfg, today } = data;
    return (
        <>
            <h2 className="mx-wl-h2">Calm toolkit</h2>
            <div className="mx-wl-grid">
                {TOOLKIT.map((id) => {
                    const p = PRACTICES[id];
                    return (
                        <button key={id} type="button" className={`wl-tool gl-c-${p.color}`} onClick={() => data.setPlayer(p)} data-practice={id}>
                            <span className="wl-tool-cover">
                                <PracticeArt id={id} />
                                <span className="wl-tool-time">{p.minutes} min</span>
                                {today.by[id] > 0 && <span className="wl-tool-done"><Check size={11} strokeWidth={3} /> {today.by[id] > 1 ? `${today.by[id]}×` : 'Done'}</span>}
                            </span>
                            <span className="wl-tool-body"><strong>{p.title}</strong><em>{p.group}</em></span>
                        </button>
                    );
                })}
            </div>

            <ListSection title="Reminders and wind-down" className="mx-wl-settings">
                <ListRow icon={<Coffee size={18} />} iconTint="#2bb3a8" title="Break reminders" subtitle="Eyes, stretch, water or a short walk. Never during a focus session."
                    trailing={<Switch checked={cfg.breaks.enabled} onChange={(v) => data.setBreaks({ enabled: v })} label="Break reminders" />} />
                {cfg.breaks.enabled && (
                    <div className="mx-wl-subrow">
                        <span className="mx-wl-label">Remind me after</span>
                        <Segmented value={cfg.breaks.everyMin} aria-label="Remind me after" onChange={(m) => data.setBreaks({ everyMin: m })}
                            options={[20, 30, 50, 90].map((m) => ({ value: m, label: `${m} min` }))} />
                        <p className="mx-wl-hint">Counts time you&apos;re active in Shuuchuu. Five minutes away counts as a break.</p>
                    </div>
                )}
                <ListRow icon={<Moon size={18} />} iconTint="#8b72e8" title="Wind-down" subtitle="Before bed the app turns warm and quiet, and offers a short evening routine."
                    trailing={<Switch checked={cfg.windDown.enabled} onChange={(v) => data.setWind({ enabled: v })} label="Wind-down" />} />
                {cfg.windDown.enabled ? (
                    <div className="mx-wl-subrow">
                        <div className="mx-wl-two">
                            <Field label="Bedtime" type="time" value={cfg.windDown.bedtime} onChange={(e) => data.setWind({ bedtime: e.target.value })} />
                            <Field label="Start" as="select" value={cfg.windDown.leadMin} onChange={(e) => data.setWind({ leadMin: Number(e.target.value) })}>
                                {[30, 45, 60, 90].map((m) => <option key={m} value={m}>{m} min before</option>)}
                            </Field>
                        </div>
                        <p className="mx-wl-hint">Starts at {windDownStart(cfg.windDown)}, ends at 06:00.</p>
                    </div>
                ) : <p className="mx-wl-subrow mx-wl-hint">Off. Turn it on when you want help ending the day.</p>}
                <ListRow icon={<Moon size={18} />} iconTint="#8b72e8" title="Evening routine now" subtitle="Plan tomorrow, review the day, breathe" chevron onClick={() => data.setRoutineOpen(true)} />
            </ListSection>
        </>
    );
}

function ArticleCard({ a, st, onOpen, onMark }) {
    const x = extrasFor(a.id);
    return (
        <article className="mx-wl-article" data-article={a.id}>
            <button type="button" className="mx-wl-article-main" onClick={onOpen}>
                <span className="mx-wl-cover" style={{ background: `linear-gradient(135deg, ${x.colors[0]}, ${x.colors[1]})` }}>
                    <ArticleCover id={a.id} color={x.colors[1]} />
                    {st?.read_at && <span className="wl-read-badge"><Check size={11} strokeWidth={3} /> Read</span>}
                </span>
                <span className="mx-wl-article-body">
                    <span className="mx-wl-cat">{a.category} · {readMinutes(a)} min</span>
                    <strong>{a.title}</strong>
                    <span className="mx-wl-sum">{a.summary}</span>
                </span>
                {st?.progress > 0.05 && !st?.read_at && <span className="wl-card-progress"><span style={{ width: `${st.progress * 100}%` }} /></span>}
            </button>
            <button type="button" className="mx-wl-mark" onClick={onMark} aria-label={st?.bookmarked ? 'Remove bookmark' : 'Read later'} aria-pressed={Boolean(st?.bookmarked)}>
                {st?.bookmarked ? <BookmarkCheck size={20} /> : <Bookmark size={20} />}
            </button>
        </article>
    );
}

function Library({ data, onOpen }) {
    const { list, states, shelf, cat, q } = data;
    return (
        <>
            <div className="mx-wl-search">
                <Search size={18} aria-hidden="true" />
                <input type="search" value={q} onChange={(e) => data.setQ(e.target.value)} placeholder="Search articles" aria-label="Search articles" enterKeyHint="search" />
                {q && <button type="button" onClick={() => data.setQ('')} aria-label="Clear search"><X size={16} /></button>}
            </div>
            <Segmented value={shelf} onChange={data.setShelf} aria-label="Shelf" options={[
                { value: 'all', label: 'All' },
                { value: 'continue', label: 'Continue', count: data.continueCount || undefined },
                { value: 'saved', label: 'Later', count: data.savedCount || undefined },
                { value: 'read', label: 'Read' },
            ]} />
            <ChipRow aria-label="Categories" className="mx-wl-cats">
                {data.categories.map((c) => <Chip key={c} active={cat === c} onClick={() => data.setCat(c)}>{c}</Chip>)}
            </ChipRow>
            {list.length === 0 ? (
                <EmptyHero icon={<Bookmark size={28} />} title={shelf === 'saved' ? 'Nothing saved yet' : shelf === 'continue' ? 'Nothing in progress' : 'Nothing matches'}
                    body={shelf === 'saved' ? 'Bookmark an article to read it later.' : shelf === 'continue' ? 'Articles you start appear here.' : 'Try another word or category.'} />
            ) : (
                <div className="mx-wl-articles">{list.map((a) => <ArticleCard key={a.id} a={a} st={states[a.id]} onOpen={() => onOpen(a.id)} onMark={() => data.bookmark(a)} />)}</div>
            )}
        </>
    );
}

function WellnessList() {
    const data = useWellnessData();
    const nav = useMobileNav();
    const { search } = useLocation();
    const [tab, setTab] = useDraft('wellness-tab', 'practices');

    // Deep links: ?practice=eyes, ?winddown=1 (consumed, like the desktop page). The request is parked in a module
    // variable and applied once the URL has settled, so a remount between the replace and the open cannot lose it.
    useEffect(() => {
        const p = new URLSearchParams(search);
        if (!(p.get('practice') || p.get('winddown'))) return;
        pendingLink = { practice: p.get('practice'), winddown: p.get('winddown') };
        nav.replace('/wellness');
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);
    useEffect(() => {
        if (!pendingLink) return undefined;
        const t = setTimeout(() => {
            const l = pendingLink; 
            if (!l) return;
            pendingLink = null;
            if (l.practice && PRACTICES[l.practice]) { data.setPlayer(PRACTICES[l.practice]); setTab('practices'); }
            if (l.winddown) data.setRoutineOpen(true);
        }, 200);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    const { wind } = data;
    return (
        <Screen title="Wellness" subtitle={`${greeting()} How are you right now?`} className="mx-wl-screen">
            {wind !== 'off' && (
                <div className="mx-wl-wind">
                    <Moon size={20} />
                    <span>{wind === 'bedtime' ? 'It\'s past your bedtime. The screen can wait until tomorrow.' : 'Wind-down time. The app is quiet now.'}</span>
                    {wind === 'winding' && <button type="button" className="mx-btn mx-btn-primary" onClick={() => data.setRoutineOpen(true)}>Evening routine</button>}
                </div>
            )}
            <Checkin data={data} />
            <TodayStats data={data} />
            <Segmented sticky value={tab} onChange={setTab} aria-label="Wellness sections" className="mx-wl-tabs"
                options={[{ value: 'practices', label: 'Practices' }, { value: 'read', label: 'Read' }]} />
            <div className="mx-wl-pane">
                {tab === 'practices' ? <Practices data={data} /> : <Library data={data} onOpen={(id) => nav.push(`/wellness?article=${id}`)} />}
            </div>
            <PlayerHost data={data} />
            <EveningRoutine
                isOpen={data.routineOpen}
                onClose={() => data.setRoutineOpen(false)}
                tasks={data.tasks}
                addTask={data.addTask}
                updateTask={data.updateTask}
                breathedToday={Boolean(data.today.by['478'])}
                onReview={() => { data.setRoutineOpen(false); setTimeout(() => nav.push('/diary?new=evening&from=winddown'), 80); }}
                onBreathe={data.breatheFromRoutine}
            />
        </Screen>
    );
}

function ReaderScreen({ id }) {
    const data = useWellnessData();
    const nav = useMobileNav();
    const article = articles.find((a) => a.id === id);
    return (
        <Screen appBar={false} tabBar={false} padded={false} className="mx-wl-screen mx-wl-readerscreen">
            {data.ready ? (
                <ArticleReader
                    key={article.id}
                    article={article}
                    state={data.states[article.id]}
                    tried={data.tried.includes(article.id)}
                    onBack={() => nav.pop('/wellness')}
                    onBookmark={() => data.bookmark(article)}
                    onProgress={(p) => data.saveProgress(article.id, p)}
                    onTry={(action) => data.tryAction(article, action)}
                />
            ) : <div className="mx-wl-loading" aria-busy="true" />}
        </Screen>
    );
}

export default function WellnessScreen() {
    const { search } = useLocation();
    const id = articleIdOf(search);
    return id ? <ReaderScreen key={id} id={id} /> : <WellnessList />;
}
