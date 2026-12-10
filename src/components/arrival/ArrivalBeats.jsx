import React, { useEffect } from 'react';
import { Check, Moon, Play, Sparkles, Sun, Sunrise } from 'lucide-react';
import { formatMinutes } from '../../utils/taskInsights';

/*
 * Arrival beats (presentational). State and keyboard live in Arrival.jsx.
 * Brief: docs/phase-one/briefs/arrival.md
 */

const PHASE_ICON = { morning: Sunrise, day: Sun, evening: Moon };
const PHASE_WORD = { morning: 'Good morning', day: 'Hello again', evening: 'Good evening' };

/* ---------- Beat 1: breath ---------- */

/** One slow breath. Ends by itself (or sooner with any key, handled by the parent). */
export const BreathBeat = ({ reduced, onDone }) => {
    useEffect(() => {
        const t = setTimeout(onDone, reduced ? 1600 : 3800);
        return () => clearTimeout(t);
    }, [onDone, reduced]);
    return (
        <div className="ar-breath" role="status" aria-live="polite">
            <div className="ar-orb" aria-hidden="true" />
            <p className="ar-breath-text">Take one slow breath.</p>
            <p className="ar-breath-hint">Press any key to continue</p>
        </div>
    );
};

/* ---------- Beat 2: identity ---------- */

export const IdentityBeat = ({ phase, bio, onWrite }) => {
    const Icon = PHASE_ICON[phase] || Sun;
    return (
        <>
            <span className="ar-eyebrow"><Icon size={15} /> {PHASE_WORD[phase] || 'Hello'}</span>
            {bio === null ? null : bio
                ? <p className="ar-identity">“{bio}”</p>
                : <button type="button" className="ar-identity-link" onClick={onWrite}>Write a line about who you're becoming</button>}
        </>
    );
};

/* ---------- Beat 3: tip ---------- */

export const TipBeat = ({ tip }) => (
    <p className="ar-tip"><strong><Sparkles size={13} style={{ verticalAlign: '-2px' }} /> Today's one rule</strong><span>{tip}</span></p>
);

/* ---------- Action cards ---------- */

const TaskPick = ({ index, task, on, onToggle }) => {
    const est = Number(task.estimated_minutes) || 0;
    return (
        <li>
            <button type="button" className={`ar-pick ${on ? 'is-on' : ''}`} onClick={onToggle} aria-pressed={on}>
                <span className="ar-key" aria-hidden="true">{on ? <Check size={13} strokeWidth={3} /> : index + 1}</span>
                <span className="ar-pick-title">{task.title}</span>
                {est > 0 && <span className="ar-pick-meta">{formatMinutes(est)}</span>}
            </button>
        </li>
    );
};

/** Fresh start: no numbers about the gap, just a clean page. */
export const FreshCard = ({ onPick }) => (
    <>
        <h2 className="ar-title">Welcome back.</h2>
        <p className="ar-lede">Today is a clean page. Nothing to catch up on, only one thing to begin with.</p>
        <div className="ar-actions">
            <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" onClick={onPick} data-primary>Pick one thing for today <kbd>Enter</kbd></button>
        </div>
    </>
);

/** Plan (RIT-1): pick up to `max` tasks from today's suggestions. */
export const PlanCard = ({ suggestions, picked, max, onToggle, onConfirm, onAdd, busy }) => {
    const title = max === 1 ? 'What is the one thing?' : 'What matters today?';
    if (suggestions.length === 0) {
        return (
            <>
                <h2 className="ar-title">{title}</h2>
                <p className="ar-lede">Your list is empty, which is a fine place to start. Write down what is on your mind.</p>
                <div className="ar-actions">
                    <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" onClick={onAdd} data-primary>Add a task <kbd>Enter</kbd></button>
                </div>
            </>
        );
    }
    return (
        <>
            <h2 className="ar-title">{title}</h2>
            <p className="ar-lede">{max === 1 ? 'Choose one. A small, clear start is enough.' : `Choose up to ${max}. A short list gets done.`}</p>
            <ul className="ar-list">
                {suggestions.map((t, i) => <TaskPick key={t.id} index={i} task={t} on={picked.includes(t.id)} onToggle={() => onToggle(t.id)} />)}
            </ul>
            <div className="ar-actions">
                <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" disabled={picked.length === 0 || busy} onClick={onConfirm} data-primary>
                    {max === 1 ? 'This is my one thing' : 'This is my day'} <kbd>Enter</kbd>
                </button>
            </div>
        </>
    );
};

/** Begin: today's list is made. One tap to the first task. */
export const BeginCard = ({ open, startId, onSelect, onStart, onToday, lastNight = [] }) => {
    if (open.length === 0) {
        return (
            <>
                <h2 className="ar-title">Today's list is done.</h2>
                <p className="ar-lede">That is a good day's work. What is left can be a gift to yourself.</p>
                <div className="ar-actions">
                    <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" onClick={onToday} data-primary>Open Today <kbd>Enter</kbd></button>
                </div>
            </>
        );
    }
    const first = open.find(t => t.id === startId) || open[0];
    const mine = open.filter(t => lastNight.includes(t.id));
    return (
        <>
            <h2 className="ar-title">Your day is set.</h2>
            <p className="ar-lede">{open.length === 1 ? 'One thing is waiting for you.' : 'Begin with one. The others will wait.'}</p>
            {mine.length > 0 && <p className="ar-note ar-lastnight" data-testid="arrival-lastnight"><Moon size={13} style={{ verticalAlign: '-2px' }} /> You picked {mine.length === 1 ? 'this' : 'these'} last night: {mine.map(t => t.title).join(' · ')}</p>}
            <ul className="ar-list">
                {open.slice(0, 3).map((t, i) => <TaskPick key={t.id} index={i} task={t} on={t.id === first.id} onToggle={() => onSelect(t.id)} />)}
            </ul>
            <div className="ar-actions">
                <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" onClick={onStart} data-primary>
                    <Play size={15} /> Start with "{first.title.length > 28 ? `${first.title.slice(0, 27).trimEnd()}…` : first.title}" <kbd>Enter</kbd>
                </button>
            </div>
        </>
    );
};

/**
 * Close (RIT-2): what got done, move the rest to tomorrow, one line of savoring.
 * `diary`: 'open' (type here) | 'locked' (link to the Diary) | 'unknown' (still checking).
 */
export const CloseCard = ({ done, open, keep, onKeep, wentWell, onWentWell, diary, onClose, onDiary, busy }) => (
    <>
        <h2 className="ar-title">{done.length > 0 ? 'How did today go?' : 'Some days are for resting.'}</h2>
        {done.length > 0
            ? (
                <ul className="ar-wins">
                    {done.slice(0, 4).map(c => <li key={c.id || c.task_id || c.title}><Check size={14} /> {c.title}</li>)}
                    {done.length > 4 && <li style={{ color: 'var(--text-muted)' }}>and more</li>}
                </ul>
            )
            : <p className="ar-lede">Nothing logged today, and that is allowed. Tomorrow is a fresh start.</p>}

        {open.length > 0 && (
            <>
                <p className="ar-sub">Move these to tomorrow?</p>
                <div style={{ marginBottom: 14 }}>
                    {open.map(t => (
                        <label key={t.id} className="ar-carry">
                            <input type="checkbox" checked={keep.has(t.id)} onChange={() => onKeep(t.id)} />
                            <span>{t.title}</span>
                            <em>{keep.has(t.id) ? 'Tomorrow' : 'Back to the list'}</em>
                        </label>
                    ))}
                </div>
            </>
        )}

        {diary === 'open' && (
            <>
                <p className="ar-sub">What went well today?</p>
                <input className="ar-input" value={wentWell} maxLength={240} placeholder="One line is plenty" aria-label="What went well today?" onChange={(e) => onWentWell(e.target.value)} />
            </>
        )}
        {diary === 'locked' && <p className="ar-note">Your diary is locked. You can write your evening review there after the day is closed.</p>}

        <div className="ar-actions">
            <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" onClick={onClose} disabled={busy} data-primary><Moon size={15} /> Close the day <kbd>Enter</kbd></button>
            {diary === 'locked' && <button type="button" className="tk-btn tk-btn-ghost tk-btn-lg" onClick={onDiary} disabled={busy}>Close and open the Diary</button>}
        </div>
    </>
);
