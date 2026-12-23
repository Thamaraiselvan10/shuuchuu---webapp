import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { startOfDay } from 'date-fns';
import {
    Play, Pause, Square, Pin, Plus, X, Music, VolumeX, Volume2, Target, Hourglass, StickyNote,
    ArrowRight, Coffee, ListTodo, Timer as TimerIcon,
} from '../components/icons';
import { useSettings } from '../context/SettingsContext';
import { useTimerContext, SESSION_TYPES, POMODORO } from '../context/TimerContext';
import useMusicState from '../hooks/useMusicState';
import { DEFAULT_TRACK_ID, SHUFFLE_ID, trackGroups, allTracks, resolveTrack, trackRef } from '../utils/focusMusic';
import { useTasks } from '../context/TasksContext';
import { useToast } from '../context/ToastContext';
import Modal from '../components/Modal';
import FocusLine from '../components/focus/FocusLine';
import FocusMeteors from '../components/focus/FocusMeteors';
import FocusHydration from '../components/focus/FocusHydration';
import FocusDial from '../components/focus/FocusDial';
import FocusTaskPicker from '../components/focus/FocusTaskPicker';
import SessionEnd from '../components/focus/SessionEnd';
import { sessionService } from '../services/sessionService';
import { noteService, textToHtml } from '../services/noteService';
import { capabilities, setMiniTimer, notifyNotesChanged } from '../platform';
import {
    formatClock, remainingFraction, durationForTask, clamp, DIAL_MIN, DIAL_MAX,
} from '../utils/focusMath';
import { formatMinutes } from '../utils/taskInsights';
import { deleteWithUndo } from '../utils/undo';
import '../components/tasks/tasks.css';
import '../components/focus/focus.css';
import { Emoji } from '../components/icons/Emoji';


const PRESETS = [15, 25, 45, 60, 90];

// FOCUS-11: the three tabs. Focus is the free-length timer; Pomodoro is the 25/5 cycle; Breaks is a choice of break.
const TABS = [
    { id: 'focus', label: 'Focus', icon: Target },
    { id: 'pomodoro', label: 'Pomodoro', icon: TimerIcon },
    { id: 'breaks', label: 'Breaks', icon: Coffee },
];
const BREAKS = [
    { id: 'short', label: 'Short break', minutes: 5, hint: 'Stand up, breathe, look away' },
    { id: 'stretch', label: 'Stretch', minutes: 10, hint: 'Loosen your neck, back and wrists' },
    { id: 'long', label: 'Long break', minutes: 15, hint: 'Step away and recharge' },
    { id: 'walk', label: 'Walk', minutes: 20, hint: 'Fresh air if you can' },
    { id: 'meal', label: 'Meal', minutes: 30, hint: 'Eat something, no screen' },
];
const breakType = (minutes) => (minutes >= 15 ? 'longBreak' : 'shortBreak');

const RULES = {
    focus: {
        title: 'Before you start',
        intro: 'Set the stage for deep work:',
        items: [
            ['🔕', 'Silence your phone', 'or place it in another room.'],
            ['🌬️', 'Take a deep breath', 'if you feel stuck or distracted.'],
            ['📵', 'No social media', 'until the timer ends.'],
            ['💧', 'Keep water nearby', 'to stay hydrated.'],
        ],
        cta: "I'm ready to focus",
    },
    shortBreak: {
        title: 'Break time',
        intro: 'A quick recharge:',
        items: [
            ['🚶', 'Stand up and stretch', 'for a minute.'],
            ['👀', 'Look away from the screen', 'and rest your eyes.'],
            ['💧', 'Grab some water', 'and hydrate.'],
        ],
        cta: 'Start break',
    },
    longBreak: {
        title: 'Long break',
        intro: "You've earned it. Make the most of it:",
        items: [
            ['🚶‍♂️', 'Take a walk', 'outside if you can.'],
            ['🍎', 'Have a healthy snack', 'to refuel.'],
            ['💬', 'Talk to someone', 'or call a friend.'],
            ['📵', 'Avoid social media', 'and truly disconnect.'],
        ],
        cta: 'Start break',
    },
};

const FocusTime = () => {
    const location = useLocation();
    const {
        duration, timeLeft, mode, startTimer, pauseTimer, resumeTimer, stopTimer, setDuration, setMode,
        sessionType, setSessionType, linkedTask, setLinkedTask,
        parked, addParked, removeParked, clearParked, restoreParked, lastSession,
        getTodayMinutes, dailyGoalHours, getStreak, cycle, startPomodoro, endPomodoro,
    } = useTimerContext();
    const { tasks, addTask } = useTasks();
    const { settings, updateSettings } = useSettings();
    const { showToast } = useToast();
    const { isMusicEnabled, playlist, currentTrack } = settings;
    const music = useMusicState();
    const track = resolveTrack(currentTrack, playlist);
    const musicVolume = settings.musicVolume ?? 0.5;
    const musicNow = music.state === 'playing' ? 'Playing' : music.state === 'paused' ? 'Paused' : music.state === 'error' ? "Can't play this file" : 'Starts with your session';

    const [showRules, setShowRules] = useState(false);
    const [pickerOpen, setPickerOpen] = useState(false);
    const [pendingTab, setPendingTab] = useState(null);
    const [parkText, setParkText] = useState('');
    const [taskMinutes, setTaskMinutes] = useState(0);
    const [sessionsToday, setSessionsToday] = useState(0);
    const [flash, setFlash] = useState(false);
    const handledNav = useRef(null);
    const parkInput = useRef(null);

    const isFocus = sessionType === 'focus';
    const tab = cycle.on ? 'pomodoro' : isFocus ? 'focus' : 'breaks';
    const active = mode === 'running' || mode === 'paused';

    // The linked task, refreshed from the live task list (title edits, status changes).
    const task = useMemo(() => {
        if (!linkedTask) return null;
        return tasks.find((t) => t.id === linkedTask.id) || linkedTask;
    }, [tasks, linkedTask]);

    // Time already spent on this task, and today's session count.
    useEffect(() => {
        let alive = true;
        sessionService.minutesForTask(task?.id).then((m) => alive && setTaskMinutes(m)).catch(() => {});
        sessionService.since(startOfDay(new Date()).toISOString())
            .then((rows) => alive && setSessionsToday(rows.filter((r) => !Number(r.interrupted)).length))
            .catch(() => {});
        return () => { alive = false; };
    }, [task?.id, lastSession, mode]);

    // Arriving from Tasks (▶ Focus) or the Dashboard: link the task, size the session, show the rules.
    useEffect(() => {
        const st = location.state;
        if (!st?.autoStart) return;
        const key = st.timestamp || JSON.stringify(st);
        if (handledNav.current === key) return;
        handledNav.current = key;

        if (active) {
            showToast('A session is already running. Finish or stop it first.', 'info');
            return;
        }
        if (st.taskId) {
            const t = tasks.find((x) => x.id === st.taskId);
            if (t) linkTask(t);
            else if (st.taskTitle) setLinkedTask({ id: st.taskId, title: st.taskTitle });
        }
        endPomodoro();
        setSessionType('focus');
        if (mode === 'completed') setMode('setup');
        setShowRules(true);
    }, [location.state, tasks]); // eslint-disable-line react-hooks/exhaustive-deps

    const linkTask = (t) => {
        setLinkedTask({
            id: t.id, title: t.title, description: t.description || '', category: t.category || '',
            estimated_minutes: Number(t.estimated_minutes) || 0,
        });
        if (!active) setDuration(durationForTask(t, duration));
    };

    /* ---------- Session type ---------- */

    const applyTab = (next) => {
        if (next === 'pomodoro') { startPomodoro(); return; }
        endPomodoro();
        if (next === 'focus') {
            setSessionType('focus');
            setDuration(task ? durationForTask(task, 25) : SESSION_TYPES.focus.defaultMinutes);
        } else {
            setSessionType('shortBreak');
            setDuration(BREAKS[0].minutes);
        }
        if (mode !== 'setup') setMode('setup');
    };

    const chooseTab = (next) => {
        if (next === tab) return;
        if (active) { setPendingTab(next); return; }
        applyTab(next);
    };

    const confirmSwitch = () => {
        stopTimer();
        const next = pendingTab;
        setPendingTab(null);
        applyTab(next);
    };

    const chooseBreak = (b) => {
        setSessionType(breakType(b.minutes));
        setDuration(b.minutes);
    };

    /* ---------- Start / control ---------- */

    const confirmStart = () => {
        setShowRules(false);
        setFlash(true);
        setTimeout(() => setFlash(false), 700);
        startTimer();
    };

    const pinToTop = () => {
        // Minimizes the app and floats a small always-on-top timer window.
        if (capabilities.miniTimer) setMiniTimer(true);
    };

    /* ---------- Completion actions ---------- */

    const parkToTask = async (p) => {
        try {
            await addTask({ title: p.text, category: task?.category || 'Inbox', estimated_minutes: 0 });
            removeParked(p.id);
            showToast('Added as a task', 'success');
        } catch {
            showToast('Could not add the task', 'error');
        }
    };

    const parkAllToNotes = async () => {
        if (parked.length === 0) return;
        try {
            const when = new Date().toLocaleString();
            // Unsorted captures: they land in the Notes Inbox as a checklist.
            await noteService.create({
                title: `Parked thoughts · ${when}`,
                content: `<ul data-type="taskList">${parked.map((p) => `<li data-type="taskItem" data-checked="false"><p>${textToHtml(p.text).replace(/<\/?p>/g, '')}</p></li>`).join('')}</ul>`,
                inbox: 1,
            });
            notifyNotesChanged();
            clearParked();
            showToast('Saved to Notes', 'success');
        } catch {
            showToast('Could not save to Notes', 'error');
        }
    };

    const submitPark = (e) => {
        e.preventDefault();
        if (!parkText.trim()) return;
        addParked(parkText);
        setParkText('');
        parkInput.current?.focus();
    };

    /* ---------- Music ---------- */

    const toggleMusic = () => updateSettings({ isMusicEnabled: !isMusicEnabled });
    const changeTrack = (e) => {
        const t = e.target.value === SHUFFLE_ID ? { id: SHUFFLE_ID, name: 'Shuffle lo-fi beats' } : allTracks(playlist).find((x) => x.id === e.target.value);
        if (t) updateSettings({ currentTrack: trackRef(t) });
    };

    /* ---------- Derived ---------- */

    const remaining = remainingFraction(timeLeft, duration);
    const clock = mode === 'setup' ? formatClock(duration * 60) : formatClock(timeLeft);
    const todayMinutes = getTodayMinutes();
    const goalMinutes = Math.max(0, Number(dailyGoalHours) || 0) * 60;
    const goalPct = goalMinutes ? clamp(Math.round((todayMinutes / goalMinutes) * 100), 0, 100) : 0;
    const streak = getStreak();
    const est = Number(task?.estimated_minutes) || 0;
    const completedFocus = mode === 'completed' && (lastSession?.type || sessionType) === 'focus';
    const statusText = {
        setup: tab === 'pomodoro' ? `Round ${cycle.round} of ${POMODORO.rounds}` : isFocus ? 'Drag the ring to set your time' : 'Choose a break',
        running: tab === 'pomodoro' ? (isFocus ? `Focusing, round ${cycle.round} of ${POMODORO.rounds}` : 'On a break') : isFocus ? 'Focusing' : 'On a break',
        paused: 'Paused',
        completed: !completedFocus ? 'Break over' : lastSession?.interrupted ? 'Session ended' : 'Session complete',
    }[mode];
    const rules = RULES[sessionType] || RULES.focus;
    // FOCUS-5: the session's start time seeds the companion line, so it stays put between renders.
    const lineSeed = active ? (localStorage.getItem('focus_session_start') || 'session') : `${sessionType}-${new Date().toDateString()}`;
    const lastParkedAt = parked.length ? new Date(parked[parked.length - 1].at).getTime() : 0;

    // The parking lot card is only for sorting parked thoughts after a session; while you work, the one-line box under the timer is enough.
    const showPark = isFocus && !active && parked.length > 0;
    const goTasks = !active && mode !== 'completed';

    return (
        <div className={`fx-page type-${sessionType} mode-${mode} ${cycle.on ? 'is-pomodoro' : ''}`}>
            {settings.focusMeteors !== false && <FocusMeteors />}
            <header className="fx-header">
                <h1 className="fx-title is-sr">Focus Time</h1>
            </header>

            <div className={`fx-layout ${flash ? 'is-flash' : ''}`}>
                {/* ---------- Left: the timer ---------- */}
                <main className={`fx-center ${mode === 'completed' ? 'is-ended' : ''} ${showRules ? 'is-rules' : ''}`} aria-label="Timer">
                <div className="fx-types" role="tablist" aria-label="Timer type">
                    {TABS.map(({ id, label, icon: Icon }) => (
                        <button
                            key={id}
                            type="button"
                            role="tab"
                            aria-selected={tab === id}
                            className={`fx-type t-${id === 'breaks' ? 'shortBreak' : id === 'pomodoro' ? 'pomodoro' : 'focus'} ${tab === id ? 'is-active' : ''}`}
                            onClick={() => chooseTab(id)}
                        >
                            <Icon size={14} /> {label}
                        </button>
                    ))}
                </div>
                {showRules ? (
                    <section className="fx-rules-card" aria-label={rules.title}>
                        <h2 className="fx-rules-title">{rules.title}</h2>
                        <div className="fx-rules">
                            {task && isFocus && <p className="fx-rules-task"><Target size={14} /> {task.title}</p>}
                            <p className="fx-rules-intro">{rules.intro}</p>
                            <ul>
                                {rules.items.map(([icon, strong, rest]) => (
                                    <li key={strong}><span aria-hidden="true"><Emoji e={icon} /></span> <span><strong>{strong}</strong> {rest}</span></li>
                                ))}
                            </ul>
                            <div className="fx-rules-foot">
                                <span className="fx-rules-len">{formatMinutes(duration)}</span>
                                <button type="button" className="fx-btn fx-btn-ghost" onClick={() => setShowRules(false)}>Back</button>
                                <button type="button" className="fx-btn fx-btn-primary fx-btn-lg" onClick={confirmStart} autoFocus>
                                    <Play size={16} fill="currentColor" /> {rules.cta}
                                </button>
                            </div>
                        </div>
                    </section>
                ) : mode === 'completed' ? (
                    <div className="fx-end-wrap"><SessionEnd variant="inline" /></div>
                ) : (<>
                <div className="fx-dial-col">
                    <FocusDial
                        mode={mode}
                        durationMinutes={duration}
                        remaining={remaining}
                        onChangeMinutes={tab === 'pomodoro' ? undefined : (m) => setDuration(clamp(m, DIAL_MIN, DIAL_MAX))}
                    />
                </div>

                <div className="fx-readout" aria-live="polite">
                    <div className="fx-clock">{clock}</div>
                    <div className="fx-status">
                        {mode === 'running' && <span className="fx-live-dot" aria-hidden="true" />}
                        {statusText}
                    </div>
                </div>

                </>)}

                {mode === 'setup' && tab === 'focus' && (
                    <div className="fx-presets" role="group" aria-label="Quick durations">
                        {PRESETS.map((m) => (
                            <button key={m} type="button" className={`tk-chip ${duration === m ? 'is-selected' : ''}`} onClick={() => setDuration(m)}>
                                {m >= 60 ? formatMinutes(m) : `${m}m`}
                            </button>
                        ))}
                        {task && est > 0 && (
                            <button type="button" className="tk-chip is-quiet" onClick={() => setDuration(durationForTask(task, duration))} title="Use the task's estimate">
                                <Hourglass size={12} /> Estimate
                            </button>
                        )}
                    </div>
                )}

                {mode === 'setup' && tab === 'pomodoro' && (
                    <div className="fx-cycle">
                        <ol className="fx-cycle-dots" aria-label={`Round ${cycle.round} of ${POMODORO.rounds}`}>
                            {Array.from({ length: POMODORO.rounds }).map((_, i) => (
                                <li key={i} className={i + 1 < cycle.round ? 'is-done' : i + 1 === cycle.round ? 'is-now' : ''} />
                            ))}
                        </ol>
                        <p className="fx-cycle-text">{POMODORO.focus} min focus, {POMODORO.short} min break. A {POMODORO.long} min break after round {POMODORO.rounds}. Each phase starts by itself.</p>
                    </div>
                )}

                {mode === 'setup' && tab === 'breaks' && (
                    <div className="fx-breaks" role="radiogroup" aria-label="Choose a break">
                        {BREAKS.map((b) => (
                            <button
                                key={b.id} type="button" role="radio" aria-checked={duration === b.minutes}
                                className={`fx-break ${duration === b.minutes ? 'is-selected' : ''}`} onClick={() => chooseBreak(b)}
                                title={b.hint}
                            >
                                <span className="fx-break-name">{b.label}</span>
                                <span className="fx-break-min">{b.minutes} min</span>
                                <span className="fx-break-hint">{b.hint}</span>
                            </button>
                        ))}
                    </div>
                )}

                <div className="fx-controls">
                    {mode === 'setup' && (
                        <button type="button" className="fx-btn fx-btn-primary fx-btn-xl" onClick={() => setShowRules(true)}>
                            <Play size={18} fill="currentColor" /> {tab === 'pomodoro' ? (isFocus ? 'Start round' : 'Start break') : isFocus ? 'Start focus' : 'Start break'}
                        </button>
                    )}
                    {active && (
                        <>
                            {mode === 'running' ? (
                                <button type="button" className="fx-btn fx-btn-soft fx-btn-lg" onClick={pauseTimer}>
                                    <Pause size={17} fill="currentColor" /> Pause
                                </button>
                            ) : (
                                <button type="button" className="fx-btn fx-btn-primary fx-btn-lg" onClick={resumeTimer}>
                                    <Play size={17} fill="currentColor" /> Resume
                                </button>
                            )}
                            <button type="button" className="fx-btn fx-btn-ghost fx-btn-lg" onClick={() => stopTimer({ summary: true })} title="End the session now. Minutes so far are still saved.">
                                <Square size={15} fill="currentColor" /> End
                            </button>
                            {capabilities.miniTimer && (
                                <button type="button" className="fx-icon-btn" onClick={pinToTop} title="Pin a mini timer on top of other windows" aria-label="Pin mini timer">
                                    <Pin size={17} />
                                </button>
                            )}
                        </>
                    )}
                </div>

                {/* Stray thought: one quiet line while you work (FOCUS-1) */}
                {active && isFocus && (
                    <form className="fx-park-form fx-park-inline" onSubmit={submitPark}>
                        <input
                            ref={parkInput}
                            value={parkText}
                            onChange={(e) => setParkText(e.target.value)}
                            placeholder="Stray thought? Park it here and keep going"
                            aria-label="Park a thought"
                            maxLength={200}
                        />
                        <button type="submit" className="fx-icon-btn sm" aria-label="Park it" disabled={!parkText.trim()}><Plus size={16} /></button>
                    </form>
                )}

                {/* FOCUS-6: the companion line, one quiet sentence */}
                <FocusLine
                    card
                    enabled={settings.focusLines !== false}
                    mode={mode}
                    sessionType={sessionType}
                    duration={duration}
                    timeLeft={timeLeft}
                    taskTitle={task?.title || ''}
                    seed={lineSeed}
                    lastParkedAt={lastParkedAt}
                />

                </main>

                {/* ---------- Right: task, parked thoughts, minutes focused, music ---------- */}
                <aside className="fx-rail" aria-label="Task, today and music">
                    {isFocus && (
                        <section className="fx-panel fx-taskcard" aria-label="Task">
                            <div className="tk-eyebrow">{active ? 'Working on' : 'Task'}</div>
                            {task ? (
                                <>
                                    <div className="fx-task-row">
                                        <h2 className="fx-task-title" title={task.title}>{task.title}</h2>
                                        {goTasks && (
                                            <button type="button" className="fx-icon-btn sm" onClick={() => setLinkedTask(null)} aria-label="Unlink task" title="Focus without a task"><X size={14} /></button>
                                        )}
                                    </div>
                                    {task.description && <p className="fx-task-desc">{task.description}</p>}
                                    <div className="fx-task-meta">
                                        {task.category && <span className="tk-meta">{task.category}</span>}
                                        {est > 0 && <span className="tk-meta"><Hourglass size={12} /> Estimate {formatMinutes(est)}</span>}
                                        <span className="tk-meta"><Target size={12} /> Focused {formatMinutes(taskMinutes)}</span>
                                    </div>
                                    {est > 0 && (
                                        <div className="fx-task-bar" title={`${formatMinutes(taskMinutes)} of ${formatMinutes(est)}`}>
                                            <span style={{ width: `${clamp((taskMinutes / est) * 100, 0, 100)}%` }} className={taskMinutes > est ? 'is-over' : ''} />
                                        </div>
                                    )}
                                    {goTasks && <button type="button" className="fx-link" onClick={() => setPickerOpen(true)}>Change task</button>}
                                </>
                            ) : (
                                <>
                                    {active ? (
                                        <div className="fx-free">
                                            <span className="fx-free-icon" aria-hidden="true"><Target size={18} /></span>
                                            <span className="fx-free-text">
                                                <strong>Free focus</strong>
                                                <span>No task chosen</span>
                                            </span>
                                        </div>
                                    ) : (
                                        <p className="fx-task-empty-text">Pick a task and the timer starts from its estimate.</p>
                                    )}
                                    {goTasks && (
                                        <button type="button" className="tk-btn tk-btn-soft" onClick={() => setPickerOpen(true)}>
                                            <ListTodo size={15} /> Choose a task
                                        </button>
                                    )}
                                </>
                            )}
                        </section>
                    )}

                    {showPark && (
                        <section className="fx-panel fx-park" aria-label="Distraction parking lot">
                            <div className="fx-park-head">
                                <div className="tk-eyebrow">Parking lot</div>
                                {parked.length > 0 && <span className="tk-pill">{parked.length}</span>}
                            </div>
                            {parked.length > 0 ? (
                                <ul className="fx-park-list">
                                    {parked.map((p) => (
                                        <li key={p.id}>
                                            <span>{p.text}</span>
                                            {!active && (
                                                <button type="button" className="fx-icon-btn sm" onClick={() => parkToTask(p)} title="Turn into a task" aria-label="Turn into a task"><ArrowRight size={14} /></button>
                                            )}
                                            <button type="button" className="fx-icon-btn sm" onClick={() => { const i = parked.findIndex(x => x.id === p.id); deleteWithUndo({ message: 'Thought removed.', remove: () => removeParked(p.id), restore: () => restoreParked(p, i) }); }} title="Remove" aria-label="Remove"><X size={14} /></button>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <p className="fx-park-hint">You'll deal with these after the session.</p>
                            )}
                            {!active && parked.length > 0 && (
                                <button type="button" className="fx-link" onClick={parkAllToNotes}><StickyNote size={13} /> Save all to Notes</button>
                            )}
                        </section>
                    )}
                    <section className="fx-panel fx-today" aria-label="Today">
                        <div className="fx-today-row">
                            <span className="fx-today-num">{formatMinutes(todayMinutes)}</span>
                            <span className="fx-today-label">focused{goalMinutes ? ` of ${formatMinutes(goalMinutes)}` : ''}</span>
                        </div>
                        {goalMinutes > 0 && (
                            <div className="tk-track tk-track-thin"><span className="tk-track-fill" style={{ width: `${goalPct}%` }} /></div>
                        )}
                        <div className="fx-today-stats">
                            <span><strong>{sessionsToday}</strong> {sessionsToday === 1 ? 'session' : 'sessions'}</span>
                            <span title="Days in a row you reached your daily focus goal"><strong>{streak}</strong> day streak</span>
                        </div>
                    </section>
                    <FocusHydration active={active} />
                    <section className="fx-panel fx-music" aria-label="Focus music" data-music-state={music.state}>
                        <div className="fx-music-head">
                            <button type="button" className={`fx-music-toggle ${isMusicEnabled ? 'is-on' : ''}`} onClick={toggleMusic} aria-pressed={isMusicEnabled}>
                                {isMusicEnabled ? <Music size={16} /> : <VolumeX size={16} />}
                                <span>{isMusicEnabled ? 'Focus music on' : 'Focus music off'}</span>
                            </button>
                            {isMusicEnabled && (
                                <span className="fx-music-now" aria-live="polite"><i className="fx-music-dot" aria-hidden="true" />{musicNow}</span>
                            )}
                        </div>
                        {isMusicEnabled && (
                            <div className="fx-music-drop">
                                <select className="fx-select" value={currentTrack?.id === SHUFFLE_ID ? SHUFFLE_ID : track.id} onChange={changeTrack} aria-label="Track">
                                    {trackGroups(playlist).map((g) => (
                                        <optgroup key={g.key} label={g.label}>
                                            {g.tracks.map((t) => <option key={t.id} value={t.id}>{t.name}{t.id === DEFAULT_TRACK_ID ? ' (default)' : ''}</option>)}
                                        </optgroup>
                                    ))}
                                </select>
                                <p className="fx-music-blurb">
                                    {currentTrack?.id === SHUFFLE_ID ? `Now: ${track.name}. ${track.blurb}` : (track.blurb || 'Your own file, kept on this computer.')}
                                    {currentTrack?.id === DEFAULT_TRACK_ID && <span className="fx-music-default">Default</span>}
                                </p>
                                <label className="fx-music-volrow">
                                    <Volume2 size={15} aria-hidden="true" />
                                    <input type="range" className="fx-music-vol" min="0" max="1" step="0.05" value={musicVolume} aria-label="Music volume" style={{ '--pct': `${Math.round(musicVolume * 100)}%` }}
                                        onChange={(e) => updateSettings({ musicVolume: Number(e.target.value) })} />
                                    <span className="fx-music-pct">{Math.round(musicVolume * 100)}%</span>
                                </label>
                            </div>
                        )}
                    </section>
                </aside>
            </div>

            {/* Switch type while running */}
            <Modal isOpen={Boolean(pendingTab)} onClose={() => setPendingTab(null)} title="End this session?" maxWidth="440px">
                <div className="fx-rules">
                    <p className="fx-rules-intro">
                        Switching to {pendingTab ? TABS.find((t) => t.id === pendingTab).label : ''} ends the current session. Minutes so far are still saved.
                    </p>
                    <div className="fx-rules-foot">
                        <button type="button" className="fx-btn fx-btn-ghost" onClick={() => setPendingTab(null)}>Keep going</button>
                        <button type="button" className="fx-btn fx-btn-primary" onClick={confirmSwitch}>End and switch</button>
                    </div>
                </div>
            </Modal>

            <FocusTaskPicker
                isOpen={pickerOpen}
                onClose={() => setPickerOpen(false)}
                tasks={tasks}
                selectedId={task?.id}
                onPick={(t) => { linkTask(t); setPickerOpen(false); }}
            />
        </div>
    );
};

export default FocusTime;
