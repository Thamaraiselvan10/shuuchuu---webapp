// WEB-ONLY. 48px bar above the tab bar: running/paused timer (ring, mm:ss, linked task, pause/resume; tap opens /focus)
// or the "Session done" banner (sessionChip from Layout; tap reopens the session summary).
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Pause, Play } from '../../../components/icons';
import { useTimerContext } from '../../../context/TimerContext';
import { ringState } from '../../../utils/navSignals';

const R = 13;
const C = 2 * Math.PI * R;

export default function MiniFocusBar({ visible = true, sessionChip }) {
    const navigate = useNavigate();
    const { mode, timeLeft, duration, formatTime, linkedTask, sessionType, pauseTimer, resumeTimer } = useTimerContext();
    const live = mode === 'running' || mode === 'paused';
    if (!visible || (!live && !sessionChip)) return null;
    if (!live) {
        return (
            <div className="mx-mini is-chip">
                <button type="button" className="mx-mini-main" onClick={sessionChip.onOpen}>
                    <span className="mx-mini-chipicon"><Check size={16} /></span>
                    <span className="mx-mini-text"><strong>{sessionChip.label}</strong><span>Tap to see your summary</span></span>
                </button>
            </div>
        );
    }
    const ring = ringState({ timeLeft, duration });
    const isBreak = sessionType !== 'focus';
    return (
        <div className={`mx-mini${mode === 'paused' ? ' is-paused' : ''}${isBreak ? ' is-break' : ''}`} role="status">
            <button type="button" className="mx-mini-main" onClick={() => navigate('/focus')} aria-label={`${isBreak ? 'Break' : 'Focus'} ${formatTime(timeLeft)}. Open Focus`}>
                <svg className="mx-mini-ring" viewBox="0 0 32 32" aria-hidden="true">
                    <circle className="trk" cx="16" cy="16" r={R} />
                    <circle className="bar" cx="16" cy="16" r={R} strokeDasharray={C} strokeDashoffset={C * (1 - ring.fraction)} transform="rotate(-90 16 16)" />
                </svg>
                <span className="mx-mini-time">{formatTime(timeLeft)}</span>
                <span className="mx-mini-task">{linkedTask?.title || (isBreak ? 'Break' : 'Focus')}</span>
            </button>
            <button type="button" className="mx-mini-btn" aria-label={mode === 'running' ? 'Pause' : 'Resume'} onClick={mode === 'running' ? pauseTimer : resumeTimer}>
                {mode === 'running' ? <Pause size={20} /> : <Play size={20} />}
            </button>
        </div>
    );
}
