import React, { useEffect, useRef, useState } from 'react';
import { X, Play, Pause, Check, ChevronRight } from 'lucide-react';
import { practiceSeconds } from '../../data/practices';

/*
 * Full-screen guided practice. Breath: animated circle through timed phases.
 * Steps: timed steps. Paced: Next button. Gratitude: one line.
 * onDone(seconds, extra) when finished; onClose to leave early.
 */
const softTone = (enabled) => {
    if (!enabled) return;
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = 528;
        o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(0, ctx.currentTime);
        g.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 0.05);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
        o.start(); o.stop(ctx.currentTime + 0.65);
        setTimeout(() => ctx.close(), 900);
    } catch { /* no audio */ }
};

const PracticePlayer = ({ practice: p, onClose, onDone, sound = true, canSaveGratitude }) => {
    const [running, setRunning] = useState(true);
    const [idx, setIdx] = useState(0);         // step or phase index (flattened for breath)
    const [left, setLeft] = useState(0);       // seconds left in this step
    const [done, setDone] = useState(false);
    const [line, setLine] = useState('');
    const [saveToDiary, setSaveToDiary] = useState(true);
    const startedAt = useRef(Date.now());

    // Timeline of timed segments.
    const segments = p.type === 'breath'
        ? Array.from({ length: p.cycles }).flatMap((_, c) => p.phases.map(ph => ({ ...ph, cycle: c + 1 })))
        : p.type === 'steps' ? p.steps : [];

    useEffect(() => { if (segments.length) setLeft(segments[0].s); }, []); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (!running || done || !segments.length) return undefined;
        const t = setInterval(() => {
            setLeft(l => {
                if (l > 1) return l - 1;
                const next = idx + 1;
                if (next >= segments.length) { setDone(true); softTone(sound); return 0; }
                if (p.type === 'steps') softTone(sound);
                setIdx(next);
                return segments[next].s;
            });
        }, 1000);
        return () => clearInterval(t);
    }, [running, done, idx]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose(); if (e.key === ' ' && segments.length && !done) { e.preventDefault(); setRunning(r => !r); } };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });

    const finish = (extra) => onDone(Math.round((Date.now() - startedAt.current) / 1000) || practiceSeconds(p), extra);
    const seg = segments[idx];
    const total = practiceSeconds(p);
    const elapsed = segments.slice(0, idx).reduce((s, x) => s + x.s, 0) + (seg ? seg.s - left : 0);

    return (
        <div className={`wl-player gl-c-${p.color}`} role="dialog" aria-label={p.title}>
            <button type="button" className="wl-player-close tk-icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
            <div className="wl-player-body">
                <span className="wl-player-kicker">{p.emoji} {p.title}</span>

                {done ? (
                    <div className="wl-done">
                        <span className="wl-done-icon"><Check size={30} strokeWidth={3} /></span>
                        <h2>Nicely done.</h2>
                        <p>Notice how you feel now, even if it's only a little different.</p>
                        <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" onClick={() => finish()}>Back to my day</button>
                    </div>
                ) : p.type === 'breath' ? (
                    <>
                        <div className="wl-breath">
                            <span className="wl-breath-ring" />
                            <span className="wl-breath-circle" style={{ transform: `scale(${seg?.scale ?? 0.5})`, transitionDuration: `${seg?.s ?? 1}s` }} />
                            <span className="wl-breath-count">{left}</span>
                        </div>
                        <p className="wl-phase">{seg?.label}</p>
                        <p className="wl-sub">Round {seg?.cycle} of {p.cycles}</p>
                    </>
                ) : p.type === 'steps' ? (
                    <>
                        <div className="wl-step-emoji">{seg?.emoji}</div>
                        <p className="wl-phase">{seg?.text}</p>
                        <p className="wl-sub">{left}s · step {idx + 1} of {segments.length}</p>
                    </>
                ) : p.type === 'paced' ? (
                    <>
                        <div className="wl-step-emoji">{p.steps[idx].emoji}</div>
                        <p className="wl-phase">{p.steps[idx].text}</p>
                        <p className="wl-sub">Take your time. Say them out loud or in your head.</p>
                        <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" onClick={() => (idx + 1 >= p.steps.length ? (setDone(true), softTone(sound)) : setIdx(idx + 1))}>
                            {idx + 1 >= p.steps.length ? 'Done' : 'Next'} <ChevronRight size={16} />
                        </button>
                    </>
                ) : (
                    <>
                        <p className="wl-phase">What's one good thing from today?</p>
                        <input className="wl-gratitude" value={line} onChange={(e) => setLine(e.target.value)} placeholder="Small things count…" autoFocus maxLength={200}
                            onKeyDown={(e) => { if (e.key === 'Enter' && line.trim()) finish({ line: line.trim(), saveToDiary: canSaveGratitude && saveToDiary }); }} />
                        {canSaveGratitude ? (
                            <label className="cl-check wl-save"><input type="checkbox" checked={saveToDiary} onChange={(e) => setSaveToDiary(e.target.checked)} /> Also save it in today's Diary</label>
                        ) : (
                            <p className="wl-sub">Your diary is locked, so this stays a quiet moment just for you.</p>
                        )}
                        <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" disabled={!line.trim()} onClick={() => finish({ line: line.trim(), saveToDiary: canSaveGratitude && saveToDiary })}>Keep it</button>
                    </>
                )}

                {!done && segments.length > 0 && (
                    <div className="wl-player-foot">
                        <span className="wl-progress"><span style={{ width: `${Math.min(100, (elapsed / total) * 100)}%` }} /></span>
                        <button type="button" className="tk-btn tk-btn-ghost" onClick={() => setRunning(r => !r)}>{running ? <><Pause size={14} /> Pause</> : <><Play size={14} /> Resume</>}</button>
                    </div>
                )}
                {!done && <p className="wl-why">{p.why}</p>}
            </div>
        </div>
    );
};

export default PracticePlayer;
