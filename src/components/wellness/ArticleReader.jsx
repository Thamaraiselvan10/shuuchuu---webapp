import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bookmark, BookmarkCheck, Play, Pause, Square, Volume2, CheckSquare, Repeat, Check } from 'lucide-react';
import { extrasFor, readMinutes } from '../../data/articleExtras';
import ArticleCover from './ArticleCover';
import { useSettings } from '../../context/SettingsContext';
import { clipFor, hasNarration, playClip, pause as pauseClip, resume as resumeClip, stop as stopClip, setRate as setClipRate } from '../../services/narration';

/*
 * Article reader (WELL-1, WELL-2, WELL-6). Read-aloud has two voices:
 *  - "natural": pre-rendered narration clips (services/narration.js, manifest in data/narration.js), played block by block;
 *  - "system": the Windows voice (speechSynthesis, offline), tuned: best voice ranked, read sentence by sentence with
 *    short pauses, slightly slower than the default. Also the fallback for any block without a clip.
 */
const PARAGRAPH_PAUSE = 250; // ms between blocks (a heading gets a little more)
const SENTENCE_PAUSE = 90;
const SYSTEM_RATE = 0.95;

/** Higher is better. Prefers natural/neural, local (offline) English voices and the pleasant Windows ones. */
const scoreVoice = (v) => {
    let n = 0;
    if (/^en/i.test(v.lang)) n += 20;
    if (/en[-_]IN/i.test(v.lang)) n += 6; else if (/en[-_]US/i.test(v.lang)) n += 5; else if (/en[-_]GB/i.test(v.lang)) n += 4;
    if (/natural/i.test(v.name)) n += 100;
    if (/neural|online/i.test(v.name)) n += 40;
    if (v.localService === false) n -= 30; // needs the network
    if (/aria|jenny|neerja|libby|sonia|ryan|guy/i.test(v.name)) n += 30;
    else if (/zira|hazel|susan/i.test(v.name)) n += 15;
    else if (/david|mark|george/i.test(v.name)) n += 8;
    if (/espeak|compact|anna/i.test(v.name)) n -= 20;
    return n;
};
const pickVoice = () => {
    const voices = window.speechSynthesis?.getVoices?.() || [];
    return [...voices].sort((a, b) => scoreVoice(b) - scoreVoice(a))[0] || null;
};

/** Sentences of a block; very short ones are joined to the next so the voice does not stutter. */
const toSentences = (text) => {
    const parts = String(text || '').replace(/\s+/g, ' ').trim().split(/(?<=[.!?\u2026])\s+(?=["'(\u2018\u201c]?[A-Z0-9])/);
    const out = [];
    let carry = '';
    parts.forEach((p) => {
        const t = carry ? `${carry} ${p}` : p;
        if (t.length < 25) carry = t; else { out.push(t); carry = ''; }
    });
    if (carry) { if (out.length) out[out.length - 1] += ` ${carry}`; else out.push(carry); }
    return out;
};

const ArticleReader = ({ article, state, onBack, onBookmark, onProgress, onTry, tried }) => {
    const x = extrasFor(article.id);
    const { settings } = useSettings();
    const natural = settings.wellness?.voice !== 'system' && hasNarration(article.id);
    const bodyRef = useRef(null);
    const scrollRef = useRef(null);
    const [speaking, setSpeaking] = useState(null); // index of block being read
    const [paused, setPaused] = useState(false);
    const [rate, setRate] = useState(1);
    const [hasVoice, setHasVoice] = useState(Boolean(window.speechSynthesis?.getVoices?.().length));
    const queue = useRef({ token: 0, engine: null, timer: null });
    const rateRef = useRef(rate);
    rateRef.current = rate;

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

    // Reads one block with the system voice, sentence by sentence, then calls done().
    const speakSystem = (text, my, done) => {
        const s = window.speechSynthesis;
        if (!s) { done(); return; }
        const parts = toSentences(text);
        const voice = pickVoice();
        const next = (k) => {
            if (queue.current.token !== my) return;
            if (k >= parts.length) { done(); return; }
            const u = new SpeechSynthesisUtterance(parts[k]);
            if (voice) { u.voice = voice; u.lang = voice.lang; }
            u.rate = rateRef.current * SYSTEM_RATE;
            const advance = () => { queue.current.timer = setTimeout(() => next(k + 1), SENTENCE_PAUSE); };
            u.onend = advance;
            u.onerror = advance;
            s.speak(u);
        };
        next(0);
    };

    const speakFrom = (i) => {
        const list = blocks();
        if (i >= list.length) { stop(); return; }
        const my = ++queue.current.token;
        clearTimeout(queue.current.timer);
        const text = list[i].innerText;
        const gap = list[i].tagName === 'H3' ? PARAGRAPH_PAUSE + 100 : PARAGRAPH_PAUSE;
        const done = () => {
            if (queue.current.token !== my) return;
            queue.current.timer = setTimeout(() => { if (queue.current.token === my) speakFrom(i + 1); }, gap);
        };
        setSpeaking(i);
        mark(i);
        const url = natural ? clipFor(article.id, i, text) : null;
        if (url) {
            queue.current.engine = 'audio';
            playClip(url, {
                rate: rateRef.current,
                onEnd: done,
                // A clip that will not play falls back to the system voice for this block.
                onError: () => { queue.current.engine = 'system'; speakSystem(text, my, done); },
            });
        } else {
            queue.current.engine = 'system';
            window.speechSynthesis?.cancel();
            speakSystem(text, my, done);
        }
    };
    const play = () => {
        if (paused) {
            if (queue.current.engine === 'audio') resumeClip(); else window.speechSynthesis?.resume();
            setPaused(false);
            return;
        }
        window.speechSynthesis?.cancel();
        speakFrom(speaking ?? 0);
    };
    const pause = () => {
        if (queue.current.engine === 'audio') pauseClip(); else window.speechSynthesis?.pause();
        setPaused(true);
    };
    const stop = () => {
        queue.current.token += 1;
        clearTimeout(queue.current.timer);
        stopClip();
        window.speechSynthesis?.cancel();
        setSpeaking(null);
        setPaused(false);
        blocks().forEach(b => b.classList.remove('is-speaking'));
    };
    // Closing the reader always stops the voice.
    useEffect(() => () => { queue.current.token += 1; clearTimeout(queue.current.timer); stopClip(); window.speechSynthesis?.cancel(); }, []);
    useEffect(() => { setClipRate(rate); }, [rate]);

    return (
        <div className="wl-reader">
            <div className="wl-reader-bar">
                <button type="button" className="tk-btn tk-btn-ghost" onClick={() => { stop(); onBack(); }}><ArrowLeft size={14} /> Library</button>
                <div className="wl-reader-tools">
                    {(hasVoice || natural) ? (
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
                    ) : <span className="wl-voice is-off" title="No voice available">Read aloud unavailable</span>}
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
