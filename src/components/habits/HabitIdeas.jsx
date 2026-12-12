import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, RotateCcw } from '../icons';
import Modal from '../Modal';
import HabitScene from './HabitScenes';
import { HABIT_IDEAS } from '../../data/habitIdeas';
import { HABIT_IDEAS_TA } from '../../data/habitIdeasTa';
import { habitNarrationTa } from '../../data/habitNarrationTa';
import { play } from '../../services/sound';
import { playClip, clipUrl, stop as stopClip } from '../../services/narration';
import { habitNarration } from '../../data/habitNarration';

/** The pre-rendered human voice clip (same Kokoro voice as the Wellness articles) for a beat, or null. */
const clipFor = (lang, ideaId, beat, text) => {
    const c = (lang === 'ta' ? habitNarrationTa : habitNarration).clips?.[ideaId]?.[beat];
    return c && c[1] === text.length ? clipUrl(c[0]) : null;
};

/*
 * HABIT-7: "How habits work" as five short animated stories (after Atomic Habits) in a reader (Modal v2).
 * The story advances beat by beat. With sound on, a soft chime marks each beat and the Windows voice
 * (speechSynthesis, offline) reads it; the story then waits for the voice. Sound is off by default and remembered.
 */

const SOUND_KEY = 'habits_intro_sound';
const LANG_KEY = 'habits_intro_lang';
const readLang = () => { try { return localStorage.getItem(LANG_KEY) === 'ta' ? 'ta' : 'en'; } catch { return 'en'; } };
const UI = {
    en: { idea: (i, n) => `Idea ${i} of ${n}`, close: 'Close', back: 'Back', next: 'Next', build: 'Build a habit', listen: 'Listen', on: 'Sound on', replay: 'Replay' },
    ta: { idea: (i, n) => `யோசனை ${i} / ${n}`, close: 'மூடு', back: 'பின்', next: 'அடுத்து', build: 'பழக்கத்தை உருவாக்கு', listen: 'கேளுங்கள்', on: 'ஒலி இயக்கத்தில்', replay: 'மீண்டும்' },
};
const LANGS = [['en', 'English'], ['ta', 'தமிழ்']];
const readSound = () => { try { return localStorage.getItem(SOUND_KEY) === '1'; } catch { return false; } };
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const pickVoice = (lang = 'en') => {
    const all = window.speechSynthesis?.getVoices?.() || [];
    const voices = lang === 'ta' ? all.filter((v) => /^ta/i.test(v.lang)) : all;
    const score = (v) => {
        let n = 0;
        if (/^en/i.test(v.lang)) n += 20;
        if (/en[-_]IN/i.test(v.lang)) n += 6; else if (/en[-_]US/i.test(v.lang)) n += 5; else if (/en[-_]GB/i.test(v.lang)) n += 4;
        if (/natural/i.test(v.name)) n += 100;
        if (/neural|online/i.test(v.name)) n += 40;
        if (v.localService === false) n -= 30;
        if (/aria|jenny|neerja|libby|sonia/i.test(v.name)) n += 30;
        else if (/zira|hazel|susan/i.test(v.name)) n += 15;
        return n;
    };
    return [...voices].sort((a, b) => score(b) - score(a))[0] || null;
};
const canSpeak = () => Boolean(window.speechSynthesis && window.speechSynthesis.getVoices?.().length);

export const HabitIdeaReader = ({ isOpen, start = 0, onClose, onBuild }) => {
    const [i, setI] = useState(0);
    const [beat, setBeat] = useState(0);
    const [sound, setSound] = useState(readSound);
    const [finished, setFinished] = useState(false);
    const [lang, setLang] = useState(readLang);
    const reduced = useRef(reducedMotion());
    const base0 = HABIT_IDEAS[i];
    const idea = lang === 'ta' ? { ...base0, ...HABIT_IDEAS_TA[base0.id] } : base0;
    const ui = UI[lang];
    const last = i === HABIT_IDEAS.length - 1;
    const n = idea.beats.length;

    const go = useCallback((j) => { setI(j); setBeat(0); setFinished(false); }, []);
    useEffect(() => { if (isOpen) go(start); }, [isOpen, start, go]);

    // The story clock: one beat at a time. Silent = loops; with sound = plays through once, waiting for the voice.
    useEffect(() => {
        if (!isOpen || reduced.current) return undefined;
        let dead = false;
        let timer;
        const advance = () => {
            if (dead) return;
            if (beat + 1 < n) setBeat(beat + 1);
            else if (!sound) setBeat(0);
            else setFinished(true);
        };
        if (sound) {
            play(beat === n - 1 ? 'habitCheck' : 'goalStep', { sample: true });
            const after = (ms) => { clearTimeout(timer); timer = setTimeout(advance, ms); };
            const systemVoice = () => {
                const ss = window.speechSynthesis;
                if (!canSpeak() || (lang === 'ta' && !pickVoice('ta'))) { after(4200); return; }
                try {
                    ss.cancel();
                    const u = new SpeechSynthesisUtterance(idea.beats[beat]);
                    const v = pickVoice(lang);
                    u.lang = lang === 'ta' ? 'ta-IN' : 'en-US';
                    if (v) u.voice = v;
                    u.rate = 0.95;
                    u.onend = () => after(700);
                    u.onerror = () => after(1500);
                    ss.speak(u);
                    timer = setTimeout(advance, 15000); // safety if the voice never ends
                } catch { after(3600); }
            };
            const url = clipFor(lang, idea.id, beat, idea.beats[beat]);
            if (url) {
                playClip(url, { onEnd: () => after(700), onError: systemVoice });
                timer = setTimeout(advance, 20000);
            } else systemVoice();
        } else {
            timer = setTimeout(advance, 3400);
        }
        return () => { dead = true; clearTimeout(timer); try { window.speechSynthesis?.cancel(); } catch { /* ignore */ } stopClip(); };
    }, [isOpen, i, beat, sound, n, idea, lang]);

    const toggleSound = () => {
        const next = !sound;
        setSound(next);
        try { localStorage.setItem(SOUND_KEY, next ? '1' : '0'); } catch { /* ignore */ }
        setBeat(0); setFinished(false);
    };
    const chooseLang = (l) => {
        if (l === lang) return;
        setLang(l);
        try { localStorage.setItem(LANG_KEY, l); } catch { /* ignore */ }
        setBeat(0); setFinished(false);
    };
    const replay = () => { setBeat(0); setFinished(false); };
    const shown = reduced.current ? n - 1 : beat;

    return (
        <Modal isOpen={isOpen} onClose={onClose} size="md" hideHeader ariaLabel="How habits work">
            <div
                className={`hb-idea-reader gl-c-${idea.color}`}
                tabIndex={-1}
                onKeyDown={(e) => {
                    if (e.key === 'ArrowRight' && !last) go(i + 1);
                    if (e.key === 'ArrowLeft' && i > 0) go(i - 1);
                }}
            >
                <div className="wl-tool-cover hb-idea-bigcover">
                    <HabitScene id={idea.id} beat={shown} lang={lang} />
                    <p className="hs-cap" key={`${idea.id}-${shown}`} aria-live="polite">{idea.beats[shown]}</p>
                    <div className="hs-pips" aria-hidden="true">
                        {idea.beats.map((_, k) => <span key={k} className={k <= shown ? 'is-on' : ''} />)}
                    </div>
                    <div className="hs-tools">
                        <div className="hs-lang" role="group" aria-label="Language">
                            {LANGS.map(([code, label]) => (
                                <button key={code} type="button" className={lang === code ? 'is-on' : ''} aria-pressed={lang === code} onClick={() => chooseLang(code)}>{label}</button>
                            ))}
                        </div>
                        {finished && (
                            <button type="button" className="hs-btn" onClick={replay} title={ui.replay} aria-label={ui.replay}><RotateCcw size={15} /></button>
                        )}
                        <button type="button" className="hs-btn" onClick={toggleSound} aria-pressed={sound} title={sound ? 'Turn sound off' : 'Listen: soft sounds and a voice'} aria-label={sound ? 'Turn sound off' : 'Listen with sound'}>
                            {sound ? <Volume2 size={15} /> : <VolumeX size={15} />}
                            <span>{sound ? ui.on : ui.listen}</span>
                        </button>
                    </div>
                </div>
                <div className="hb-idea-text" key={idea.id}>
                    <span className="tk-eyebrow">{ui.idea(i + 1, HABIT_IDEAS.length)}</span>
                    <h2>{idea.title}</h2>
                    <p>{idea.body}</p>
                    <p className="hb-idea-note">{idea.tip}</p>
                </div>
                <div className="hb-idea-dots" role="tablist" aria-label="Ideas">
                    {HABIT_IDEAS.map((d, j) => (
                        <button key={d.id} type="button" role="tab" aria-selected={i === j} aria-label={`Idea ${j + 1}`} className={i === j ? 'is-on' : ''} onClick={() => go(j)} />
                    ))}
                </div>
                <div className="gl-wiz-foot">
                    <button type="button" className="tk-btn tk-btn-quiet" onClick={onClose}>{ui.close}</button>
                    <div className="gl-wiz-foot-right">
                        {i > 0 && <button type="button" className="tk-btn tk-btn-ghost" onClick={() => go(i - 1)}>{ui.back}</button>}
                        <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" onClick={() => (last ? (onBuild || onClose)() : go(i + 1))} autoFocus>
                            {last ? ui.build : ui.next}
                        </button>
                    </div>
                </div>
            </div>
        </Modal>
    );
};
