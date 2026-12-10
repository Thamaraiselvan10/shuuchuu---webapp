import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { startOfDay } from 'date-fns';
import { Check, Coffee, Coins, Eye, Sun } from 'lucide-react';
import { useTimerContext } from '../../context/TimerContext';
import { useTasks } from '../../context/TasksContext';
import { useToast } from '../../context/ToastContext';
import { useSettings } from '../../context/SettingsContext';
import { pushLayer, popLayer } from '../Modal';
import { useRewards } from '../../context/RewardsContext';
import { sessionService } from '../../services/sessionService';
import { rewardService } from '../../services/rewardService';
import { gardenService } from '../../services/gardenService';
import {
    durationForTask, goalPercent, primaryAction, rewardLine, sessionSummary, todayLine,
} from '../../utils/focusMath';
import { truncate } from '../../utils/taskInsights';
import '../tasks/tasks.css';
import './focus.css';

/*
 * Session End (FOCUS-4): the calm moment after a focus session or a break.
 * Brief: docs/phase-one/briefs/session-end.md
 *
 *   variant="overlay"  centred card over a soft blur, anywhere except the Focus page (Layout renders it)
 *   variant="inline"   the same card in the Focus page side panel
 *   variant="mini"     compact, for the floating mini timer window (no providers there, so plain props)
 *
 * Facts, not hype. The reward line is read from the ledger for this session, never invented.
 * This component pays nothing and writes no coins (CLAUDE.md rule 5): rewardService does that on its own.
 */

const FOLD_AFTER_MS = 10 * 60 * 1000;
const RING_R = 34;
const RING_C = 2 * Math.PI * RING_R;

/* ---------- The ring that closes ---------- */

const EndRing = ({ fraction = 1, icon }) => {
    const f = Math.min(1, Math.max(0, fraction));
    const closed = f >= 1;
    return (
        <span className={`fx-end-ring${closed ? ' is-closed' : ''}`} aria-hidden="true">
            <svg viewBox="0 0 80 80">
                <circle className="fx-end-ring-track" cx="40" cy="40" r={RING_R} />
                <circle
                    className="fx-end-ring-bar"
                    cx="40" cy="40" r={RING_R}
                    strokeDasharray={RING_C}
                    transform="rotate(-90 40 40)"
                    style={{ '--c': RING_C, '--from': RING_C * 0.72, '--to': RING_C * (1 - f) }}
                />
            </svg>
            <span className="fx-end-ring-icon">{icon}</span>
        </span>
    );
};

/* ---------- Mini window variant ---------- */

const MiniEnd = ({ minutes, type = 'focus', interrupted = false, onBreak, onFocus, onOpen }) => {
    const isFocus = type === 'focus';
    return (
        <div className="fx-end-mini" role="status">
            <EndRing icon={isFocus ? <Check size={20} /> : <Coffee size={20} />} />
            <div className="fx-end-mini-title">
                {isFocus ? `${Math.max(0, Math.round(Number(minutes) || 0))} min ${interrupted ? 'of focus' : 'done'}` : "Break's over"}
            </div>
            <div className="fx-end-mini-actions">
                {isFocus && onBreak && <button type="button" className="fx-end-mini-btn is-primary" onClick={onBreak}>Take a break</button>}
                {!isFocus && onFocus && <button type="button" className="fx-end-mini-btn is-primary" onClick={onFocus}>Start focusing</button>}
                <button type="button" className={`fx-end-mini-btn${isFocus && onBreak ? '' : !isFocus && onFocus ? '' : ' is-primary'}`} onClick={onOpen}>Open app</button>
            </div>
        </div>
    );
};

/* ---------- The card (overlay and inline) ---------- */

const EndCard = ({ variant, primaryRef, headingId }) => {
    const navigate = useNavigate();
    const {
        duration, mode, sessionType, setSessionType, startTimer, setDuration, setMode,
        linkedTask, setLinkedTask, parked, lastSession, setLastSession, getTodayMinutes, dailyGoalHours,
    } = useTimerContext();
    const { tasks, updateTaskStatus } = useTasks();
    const { settings } = useSettings();
    const toastCtx = useToast();
    const rewards = useRewards();

    const type = lastSession?.type || sessionType;
    const isFocus = type === 'focus';
    const interrupted = Boolean(lastSession?.interrupted);
    const minutes = Number(lastSession?.minutes) || duration;
    const sessionId = lastSession?.sessionId || null;
    const breakMinutes = Number(settings.timer?.shortBreak) || 5;
    const focusMinutes = Number(settings.timer?.focus) || 25;

    const task = linkedTask ? (tasks.find((t) => t.id === linkedTask.id) || linkedTask) : null;
    const [checkin, setCheckin] = useState(null); // null | 'done' | 'later'
    const [doneTitle, setDoneTitle] = useState('');

    // Facts read after the session is saved: today's session count, and this session's ledger row.
    const [facts, setFacts] = useState({ n: 0, reward: null, sun: false });
    const key = `${lastSession?.endedAt || ''}:${sessionId || ''}`;
    useEffect(() => {
        setCheckin(null);
        if (!isFocus) return undefined;
        let alive = true;
        const rewardsOn = rewards.enabled;
        (async () => {
            let n = 0;
            let reward = null;
            let sun = false;
            try {
                // A quiet sync: the row exists before we look, and the usual toast stays out of the card's way.
                if (rewardsOn) await rewards.refresh({ quiet: true });
            } catch { /* the line is simply left out */ }
            try {
                const rows = await sessionService.since(startOfDay(new Date()).toISOString());
                n = rows.filter((r) => !Number(r.interrupted)).length;
            } catch { /* ordinal is left out */ }
            if (rewardsOn && sessionId) {
                for (let attempt = 0; attempt < 2 && !reward; attempt++) {
                    try {
                        reward = rewardLine(await rewardService.forFocusSession(sessionId));
                        if (!reward && attempt === 0 && minutes >= 10) {
                            await new Promise((r) => setTimeout(r, 1400));
                            if (!alive) return;
                            await rewards.refresh({ quiet: true });
                        } else break;
                    } catch { break; }
                }
                try { sun = await gardenService.sunshineForSession(sessionId); } catch { /* no sunshine line */ }
            }
            if (alive) setFacts({ n, reward, sun });
        })();
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, isFocus, rewards.enabled]);

    /* ---------- Actions (the same moves the Focus page always had) ---------- */

    const startBreak = (mins) => {
        setLastSession(null);
        setSessionType('shortBreak');
        startTimer(mins);
    };
    const startAnother = () => {
        setLastSession(null);
        setSessionType('focus');
        startTimer(minutes);
    };
    const startFocusing = () => {
        setLastSession(null);
        setSessionType('focus');
        startTimer(durationForTask(task, focusMinutes));
    };
    const fiveMore = () => {
        setLastSession(null);
        setSessionType(type === 'longBreak' ? 'longBreak' : 'shortBreak');
        startTimer(5);
    };
    const doneForNow = () => {
        setLastSession(null);
        setSessionType('focus');
        setDuration(durationForTask(task, focusMinutes));
        setMode('setup');
    };
    const finishTask = async () => {
        if (!task) return;
        try {
            await updateTaskStatus(task.id, 'completed');
            toastCtx?.showToast?.(`Done: ${truncate(task.title, 36)}`, 'success');
            setDoneTitle(task.title);
            setCheckin('done');
            setLinkedTask(null);
        } catch {
            toastCtx?.showToast?.('Could not update the task', 'error');
        }
    };
    const reviewParked = () => {
        if (variant === 'overlay') navigate('/focus');
        else document.querySelector('.fx-park')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };

    if (mode !== 'completed') return null;

    /* ---------- Break ended ---------- */

    if (!isFocus) {
        const next = durationForTask(task, focusMinutes);
        return (
            <div className="fx-end-body is-break">
                <EndRing icon={<Coffee size={24} />} />
                <h2 className="fx-end-title" id={headingId}>Break&apos;s over.</h2>
                <p className="fx-end-sub">Ready when you are.</p>
                <div className="fx-end-actions">
                    <button type="button" ref={primaryRef} className="fx-btn fx-btn-primary fx-btn-lg" onClick={startFocusing}>
                        Start focusing ({next} min)
                    </button>
                    <div className="fx-end-secondary">
                        <button type="button" className="fx-end-link" onClick={fiveMore}>Five more minutes</button>
                        <button type="button" className="fx-end-link" onClick={doneForNow}>Done for now</button>
                    </div>
                </div>
            </div>
        );
    }

    /* ---------- Focus ended ---------- */

    const action = primaryAction(minutes, breakMinutes);
    const pct = goalPercent(getTodayMinutes(), dailyGoalHours);
    const showToday = !interrupted;
    const showCheckin = (task && task.status !== 'completed' && checkin !== 'done') || checkin === 'done';
    const partial = interrupted && duration > 0 ? minutes / duration : 1;

    return (
        <div className="fx-end-body">
            <EndRing fraction={partial} icon={<Check size={26} strokeWidth={2.4} />} />
            <h2 className="fx-end-title" id={headingId}>{sessionSummary(minutes, { interrupted })}</h2>
            {showToday && <p className="fx-end-sub">{todayLine(facts.n, getTodayMinutes())}</p>}
            {!showToday && interrupted && <p className="fx-end-sub">Every minute counts. It&apos;s saved.</p>}
            {showToday && Number(dailyGoalHours) > 0 && (
                <div className="fx-end-goal" title={`Daily goal ${pct}%`}>
                    <div className="fx-end-goal-track"><span style={{ width: `${pct}%` }} /></div>
                    <span className="fx-end-goal-label">daily goal {pct}%</span>
                </div>
            )}

            {showCheckin && (
                <div className="fx-end-row fx-end-task">
                    {checkin === 'done' ? (
                        <p><Check size={14} aria-hidden="true" /> <strong>{truncate(doneTitle, 48)}</strong> is done.</p>
                    ) : checkin === 'later' ? (
                        <p>Okay, <strong>{truncate(task.title, 48)}</strong> stays on your list.</p>
                    ) : (
                        <>
                            <p>Did you finish <strong>{truncate(task.title, 48)}</strong>?</p>
                            <div className="fx-end-pair">
                                <button type="button" className="tk-btn tk-btn-primary" onClick={finishTask}><Check size={14} /> Yes, it&apos;s done</button>
                                <button type="button" className="tk-btn tk-btn-ghost" onClick={() => setCheckin('later')}>Not yet</button>
                            </div>
                        </>
                    )}
                </div>
            )}

            {parked.length > 0 && (
                <div className="fx-end-row fx-end-parked">
                    <p>You parked {parked.length} {parked.length === 1 ? 'thought' : 'thoughts'}.</p>
                    <button type="button" className="fx-end-link" onClick={reviewParked}>Review</button>
                </div>
            )}

            {(facts.reward || facts.sun) && (
                <div className="fx-end-rewards" aria-live="polite">
                    {facts.reward && <p><Coins size={14} aria-hidden="true" /> {facts.reward}</p>}
                    {facts.sun && <p><Sun size={14} aria-hidden="true" /> A drop of sunshine for your garden</p>}
                </div>
            )}

            <div className="fx-end-actions">
                <button type="button" ref={primaryRef} className="fx-btn fx-btn-primary fx-btn-lg"
                    onClick={() => startBreak(action.minutes)}>
                    {action.kind === 'eyeRest' ? <Eye size={17} /> : <Coffee size={17} />} {action.label}
                </button>
                <div className="fx-end-secondary">
                    <button type="button" className="fx-end-link" onClick={startAnother}>Another session</button>
                    <button type="button" className="fx-end-link" onClick={doneForNow}>Done for now</button>
                </div>
            </div>
        </div>
    );
};

/* ---------- Overlay shell: blur, focus trap, Enter, Esc, fold after 10 idle minutes ---------- */

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])';

const Overlay = ({ onFold }) => {
    const { lastSession, sessionType, setLastSession, setSessionType, setDuration, setMode, linkedTask } = useTimerContext();
    const { settings } = useSettings();
    const cardRef = useRef(null);
    const primaryRef = useRef(null);
    const idleRef = useRef(null);
    const headingId = 'fx-end-heading';
    const isFocus = (lastSession?.type || sessionType) === 'focus';

    // Fold into the header chip after 10 minutes without a touch, so a returning user isn't met by a stale modal.
    // FOCUS-8: the clock runs only while the window is visible and focused; time spent hidden or minimized doesn't count.
    const arm = useCallback(() => {
        clearTimeout(idleRef.current);
        idleRef.current = setTimeout(() => onFold?.(), FOLD_AFTER_MS);
    }, [onFold]);
    useEffect(() => {
        const attentive = () => document.visibilityState === 'visible' && document.hasFocus();
        const rearm = () => { if (attentive()) arm(); else clearTimeout(idleRef.current); };
        rearm();
        const events = ['pointerdown', 'keydown', 'mousemove'];
        events.forEach((e) => document.addEventListener(e, rearm, true));
        document.addEventListener('visibilitychange', rearm);
        window.addEventListener('focus', rearm);
        window.addEventListener('blur', rearm);
        return () => {
            clearTimeout(idleRef.current);
            events.forEach((e) => document.removeEventListener(e, rearm, true));
            document.removeEventListener('visibilitychange', rearm);
            window.removeEventListener('focus', rearm);
            window.removeEventListener('blur', rearm);
        };
    }, [arm]);

    // FOCUS-8: sit on top of the modal stack so Esc and Tab are the card's, not an underlying modal's.
    useEffect(() => {
        const token = pushLayer();
        return () => popLayer(token);
    }, []);

    // Focus goes into the card and returns to where it was.
    useEffect(() => {
        const before = document.activeElement;
        const t = setTimeout(() => (primaryRef.current || cardRef.current)?.focus?.({ preventScroll: true }), 30);
        return () => { clearTimeout(t); before?.focus?.({ preventScroll: true }); };
    }, []);

    const doneForNow = () => {
        const task = linkedTask;
        setLastSession(null);
        setSessionType('focus');
        setDuration(durationForTask(task, Number(settings.timer?.focus) || 25));
        setMode('setup');
    };

    const onKeyDown = (e) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            doneForNow();
            return;
        }
        if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.altKey) {
            const t = e.target;
            const onControl = t && (t.closest?.('button, a, input, textarea, select'));
            if (!onControl) {
                e.preventDefault();
                primaryRef.current?.click();
            }
            return;
        }
        if (e.key === 'Tab') {
            const nodes = [...(cardRef.current?.querySelectorAll(FOCUSABLE) || [])].filter((n) => n.offsetParent !== null);
            if (!nodes.length) { e.preventDefault(); return; }
            const first = nodes[0];
            const last = nodes[nodes.length - 1];
            const active = document.activeElement;
            if (e.shiftKey && (active === first || !cardRef.current.contains(active))) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && (active === last || !cardRef.current.contains(active))) { e.preventDefault(); first.focus(); }
        }
    };

    // If focus was lost (nothing is focused), Enter and Esc still work from anywhere on the page.
    const keyRef = useRef(onKeyDown);
    keyRef.current = onKeyDown;
    useEffect(() => {
        const fallback = (e) => {
            const a = document.activeElement;
            if (a && a !== document.body) return;
            if (e.key === 'Escape' || e.key === 'Enter') keyRef.current(e);
        };
        document.addEventListener('keydown', fallback);
        return () => document.removeEventListener('keydown', fallback);
    }, []);

    return createPortal(
        <div className="fx-end-back" onKeyDown={onKeyDown} onMouseDown={(e) => { if (e.target === e.currentTarget) onFold?.(); }}>
            <div
                className={`fx-end fx-end-card is-overlay${isFocus ? '' : ' is-break'}`}
                role="dialog"
                aria-modal="true"
                aria-labelledby={headingId}
                tabIndex={-1}
                ref={cardRef}
            >
                <EndCard variant="overlay" primaryRef={primaryRef} headingId={headingId} />
            </div>
        </div>,
        document.body
    );
};

/* ---------- Public component ---------- */

const SessionEnd = ({ variant = 'inline', onFold, ...mini }) => {
    if (variant === 'mini') return <MiniEnd {...mini} />;
    if (variant === 'overlay') return <Overlay onFold={onFold} />;
    return (
        <section className="fx-card fx-end fx-end-card is-inline" aria-label="Session complete">
            <EndCard variant="inline" headingId="fx-end-heading-inline" />
        </section>
    );
};

export default SessionEnd;
