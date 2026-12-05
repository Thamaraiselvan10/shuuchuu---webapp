import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bookmark, BookmarkCheck, Play, Pause, Square, Volume2, CheckSquare, Repeat, Check } from 'lucide-react';
import { extrasFor, readMinutes } from '../../data/articleExtras';
import ArticleCover from './ArticleCover';

/*
 * Article reader (WELL-1, WELL-2). Read-aloud uses the Windows built-in voice
 * (speechSynthesis, offline) as an interim; the AI assistant voice depends on Q-5.
 */
const pickVoice = () => {
    const voices = window.speechSynthesis?.getVoices?.() || [];
    return voices.find(v => /en[-_](IN|GB|US)/i.test(v.lang) && /natural|aria|jenny|neerja|zira/i.test(v.name))
        || voices.find(v => /^en/i.test(v.lang)) || voices[0] || null;
};

const ArticleReader = ({ article, state, onBack, onBookmark, onProgress, onTry, tried }) => {
    const x = extrasFor(article.id);
    const bodyRef = useRef(null);
    const scrollRef = useRef(null);
    const [speaking, setSpeaking] = useState(null); // index of block being read
    const [paused, setPaused] = useState(false);
    const [rate, setRate] = useState(1);
    const [hasVoice, setHasVoice] = useState(Boolean(window.speechSynthesis?.getVoices?.().length));
    const queue = useRef({ blocks: [], i: 0, stopped: true });

    useEffect(() => {
        const s = window.speechSynthesis;
        if (!s) return undefined;
        const update = () => setHasVoice(s.getVoices().length > 0);
        update();
        s.addEventListener?.('voiceschanged', update);
        return () => { s.removeEventListener?.('voiceschanged', update); s.cancel(); };
    }, []);

    // Restore reading position.
    useEffect(() => {
        const el = scrollRef.current;
        if (el && state?.progress > 0.05 && state.progress < 0.95) {
            setTimeout(() => { el.scrollTop = state.progress * (el.scrollHeight - el.clientHeight); }, 50);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [article.id]);

    const onScroll = () => {
        const el = scrollRef.current;
        if (!el) return;
        const p = el.scrollHeight <= el.clientHeight ? 1 : el.scrollTop / (el.scrollHeight - el.clientHeight);
        onProgress(Math.max(0, Math.min(1, p)));
    };

    const blocks = () => [...(bodyRef.current?.querySelectorAll('h3, p, li') || [])];
    const mark = (i) => {
        blocks().forEach((b, j) => b.classList.toggle('is-speaking', j === i));
        const b = blocks()[i];
        b?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    };

    const speakFrom = (i) => {
        const s = window.speechSynthesis;
        const list = blocks();
        if (!s || i >= list.length) { stop(); return; }
        queue.current = { blocks: list, i, stopped: false };
        const u = new SpeechSynthesisUtterance(list[i].innerText);
        const v = pickVoice();
        if (v) u.voice = v;
        u.rate = rate;
        u.onend = () => { if (!queue.current.stopped) speakFrom(i + 1); };
        setSpeaking(i);
        mark(i);
        s.speak(u);
    };
    const play = () => {
        const s = window.speechSynthesis;
        if (paused) { s.resume(); setPaused(false); return; }
        s.cancel();
        speakFrom(speaking ?? 0);
    };
    const pause = () => { window.speechSynthesis.pause(); setPaused(true); };
    const stop = () => {
        queue.current.stopped = true;
        window.speechSynthesis?.cancel();
        setSpeaking(null);
        setPaused(false);
        blocks().forEach(b => b.classList.remove('is-speaking'));
    };
    useEffect(() => () => { queue.current.stopped = true; window.speechSynthesis?.cancel(); }, []);

    return (
        <div className="wl-reader">
            <div className="wl-reader-bar">
                <button type="button" className="tk-btn tk-btn-ghost" onClick={() => { stop(); onBack(); }}><ArrowLeft size={14} /> Library</button>
                <div className="wl-reader-tools">
                    {hasVoice ? (
                        <span className="wl-voice">
                            <Volume2 size={14} />
                            {speaking !== null && !paused
                                ? <button type="button" className="tk-icon-btn" onClick={pause} aria-label="Pause reading"><Pause size={15} /></button>
                                : <button type="button" className="tk-btn tk-btn-soft" onClick={play}><Play size={13} /> {paused ? 'Resume' : 'Read aloud'}</button>}
                            {speaking !== null && <button type="button" className="tk-icon-btn" onClick={stop} aria-label="Stop reading"><Square size={13} /></button>}
                            <select value={rate} onChange={(e) => setRate(Number(e.target.value))} aria-label="Reading speed">
                                <option value={0.85}>Slow</option><option value={1}>Normal</option><option value={1.2}>Fast</option>
                            </select>
                        </span>
                    ) : <span className="wl-voice is-off" title="No Windows voice installed">Read aloud unavailable</span>}
                    <button type="button" className="tk-icon-btn" onClick={onBookmark} title={state?.bookmarked ? 'Remove bookmark' : 'Read later'}>
                        {state?.bookmarked ? <BookmarkCheck size={17} /> : <Bookmark size={17} />}
                    </button>
                </div>
            </div>
            <div className="wl-reader-scroll" ref={scrollRef} onScroll={onScroll}>
                <header className="wl-reader-hero" style={{ background: `linear-gradient(135deg, ${x.colors[0]}, ${x.colors[1]})` }}>
                    <ArticleCover id={article.id} color={x.colors[1]} />
                    <span className="wl-hero-cat">{article.category} · {readMinutes(article)} min read</span>
                    <h1>{article.title}</h1>
                    <p>{article.summary}</p>
                </header>
                <article className="wl-reader-body" ref={bodyRef} dangerouslySetInnerHTML={{ __html: article.content }} />
                {x.takeaway && (
                    <section className="wl-takeaway">
                        <span className="tk-eyebrow">Key takeaway</span>
                        <p>{x.takeaway}</p>
                        {x.action && (
                            <div className="wl-try">
                                <div>
                                    <span className="tk-eyebrow">Try this today</span>
                                    <strong>{x.action.title}</strong>
                                </div>
                                {tried ? (
                                    <span className="wl-tried"><Check size={14} /> Added to {x.action.kind === 'habit' ? 'Habits' : 'Tasks'}</span>
                                ) : (
                                    <button type="button" className="tk-btn tk-btn-primary" onClick={() => onTry(x.action)}>
                                        {x.action.kind === 'habit' ? <><Repeat size={14} /> Make it a habit</> : <><CheckSquare size={14} /> Add to today</>}
                                    </button>
                                )}
                            </div>
                        )}
                    </section>
                )}
            </div>
        </div>
    );
};

export default ArticleReader;
