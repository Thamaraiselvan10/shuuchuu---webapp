import React, { useEffect, useState } from 'react';
import FocusDial from '../components/focus/FocusDial';
import SessionEnd from '../components/focus/SessionEnd';
import FocusLine from '../components/focus/FocusLine';
import { formatClock, remainingFraction } from '../utils/focusMath';
import { getTimerState, onTimerState, sendMiniCommand, setMiniTimer } from '../platform';
import '../components/tasks/tasks.css';
import '../components/focus/focus.css';

/*
 * Floating mini timer window (pinned from the Focus page).
 *
 * Runs in its own small always-on-top window while the main app is minimized,
 * like the compact view of a Windows Clock focus session. It holds no timer of
 * its own: it shows the snapshot the main window publishes and sends
 * start/pause/resume back to it. "Expand" closes it and restores the full app.
 */

const SESSION_LABEL = { focus: 'Focus', shortBreak: 'Short break', longBreak: 'Long break' };

const drag = { WebkitAppRegion: 'drag' };
const noDrag = { WebkitAppRegion: 'no-drag' };

const iconBtn = {
    ...noDrag,
    width: 28,
    height: 28,
    borderRadius: 8,
    background: 'rgba(255, 255, 255, 0.08)',
    border: '1px solid rgba(255, 255, 255, 0.12)',
    color: 'rgba(255, 255, 255, 0.75)',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 0,
};

const MiniTimer = () => {
    const [state, setState] = useState(null);

    useEffect(() => {
        let alive = true;
        getTimerState().then((s) => { if (alive && s) setState((prev) => prev || s); });
        const off = onTimerState(setState);
        return () => { alive = false; off(); };
    }, []);

    const mode = state?.mode || 'setup';
    const sessionType = state?.sessionType || 'focus';
    const duration = state?.duration || 25;
    const timeLeft = state?.timeLeft ?? duration * 60;

    // No chime here: the main window plays the one session-end chime (FOCUS-4), so it never sounds twice.

    const expand = () => setMiniTimer(false);
    const toggleRun = () => sendMiniCommand(mode === 'running' ? 'pause' : mode === 'paused' ? 'resume' : 'start');

    return (
        <div style={{
            ...drag,
            width: '100vw',
            height: '100vh',
            background: 'linear-gradient(145deg, #2a2a2a 0%, #1a1a1a 100%)',
            color: '#fff',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            fontFamily: '"Segoe UI", sans-serif',
            userSelect: 'none',
            overflow: 'hidden',
            boxSizing: 'border-box',
            padding: '10px 12px 14px',
            gap: 8,
        }}>
            {/* Title bar: drag anywhere, expand back to the full app */}
            <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)' }}>
                    {SESSION_LABEL[sessionType] || 'Focus'}
                </span>
                <button type="button" onClick={expand} style={iconBtn} title="Open Shuuchuu" aria-label="Open the full app">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="15 3 21 3 21 9" />
                        <polyline points="9 21 3 21 3 15" />
                        <line x1="21" y1="3" x2="14" y2="10" />
                        <line x1="3" y1="21" x2="10" y2="14" />
                    </svg>
                </button>
            </div>

            {/* The task being worked on, and one quiet companion line (FOCUS-5) */}
            {state?.linkedTaskTitle && sessionType === 'focus' && (
                <div className="fx-mini-task" title={state.linkedTaskTitle}>
                    <span className="fx-mini-title" style={{ fontSize: 13 }}>{state.linkedTaskTitle}</span>
                </div>
            )}
            <div style={{ textAlign: 'center', minHeight: 16, marginTop: -2 }}>
                <FocusLine
                    short
                    enabled={state?.focusLines !== false}
                    mode={mode}
                    sessionType={sessionType}
                    duration={duration}
                    timeLeft={timeLeft}
                    seed={state?.sessionStart || `${sessionType}-mini`}
                    lastParkedAt={state?.lastParkedAt || 0}
                    style={{ color: 'rgba(255,255,255,0.7)', textAlign: 'center', fontSize: 11.5, fontWeight: 500 }}
                />
            </div>

            {mode === 'completed' ? (
                <SessionEnd
                    variant="mini"
                    type={state?.lastType || sessionType}
                    minutes={state?.lastMinutes ?? duration}
                    interrupted={Boolean(state?.lastInterrupted)}
                    onBreak={() => sendMiniCommand('break')}
                    onFocus={() => sendMiniCommand('focus')}
                    onOpen={expand}
                />
            ) : (
                <>
                    <div className={`fx-mini type-${sessionType}`} style={{ flex: 1, justifyContent: 'center', gap: 4 }}>
                        <div className="fx-mini-dial" style={{ width: 130 }}>
                            <FocusDial
                                mode={mode === 'paused' ? 'paused' : mode === 'setup' ? 'setup' : 'running'}
                                durationMinutes={duration}
                                remaining={remainingFraction(timeLeft, duration)}
                            />
                        </div>
                        <div className="fx-mini-clock" style={{ fontSize: 34 }}>{formatClock(timeLeft)}</div>
                    </div>

                    <button
                        type="button"
                        onClick={toggleRun}
                        style={{ ...iconBtn, width: 40, height: 40, borderRadius: '50%' }}
                        title={mode === 'running' ? 'Pause' : mode === 'paused' ? 'Resume' : 'Start'}
                        aria-label={mode === 'running' ? 'Pause' : mode === 'paused' ? 'Resume' : 'Start'}
                    >
                        {mode === 'running' ? (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                                <rect x="6" y="4" width="4" height="16" rx="1" />
                                <rect x="14" y="4" width="4" height="16" rx="1" />
                            </svg>
                        ) : (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                                <polygon points="5 3 19 12 5 21 5 3" />
                            </svg>
                        )}
                    </button>
                </>
            )}
        </div>
    );
};

export default MiniTimer;
