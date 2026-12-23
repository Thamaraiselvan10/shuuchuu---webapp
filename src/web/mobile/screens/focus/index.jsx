// WEB-ONLY. Phone Focus (WP-2): setup (type, dial, presets, task, today, music, parked thoughts), running (full screen, tab bar hidden,
// wake lock, park-a-thought) and the session-end card inline. All state lives in TimerContext; this file only renders it.
import React, { useState } from 'react';
import { Check, ChevronRight, Coffee, Timer as TimerIcon, Hourglass, ListTodo, Music, Pause, Play, Plus, Repeat, Square, StickyNote, Target, Volume2, VolumeX, X, ArrowRight } from '../../../../components/icons';
import Screen from '../../components/Screen';
import Segmented from '../../components/Segmented';
import { IconButton } from '../../components/AppBar';
import { Chip } from '../../components/ChipRow';
import { Sheet } from '../../components/Sheet';
import { useActionSheet } from '../../components/ActionSheet';
import { useMobileNav } from '../../hooks/useMobileNav';
import { haptic } from '../../lib/haptics';
import { SESSION_TYPES } from '../../../../context/TimerContext';
import FocusLine from '../../../../components/focus/FocusLine';
import FocusDial from '../../../../components/focus/FocusDial';
import FocusTaskPicker from '../../../../components/focus/FocusTaskPicker';
import SessionEnd from '../../../../components/focus/SessionEnd';
import { deleteWithUndo } from '../../../../utils/undo';
import { durationForTask, clamp } from '../../../../utils/focusMath';
import { formatMinutes } from '../../../../utils/taskInsights';
import { PRESETS, BREAK_PRESETS, useFocusSession, useWakeLock } from './useFocusSession';
import '../../../../components/tasks/tasks.css';
import '../../../../components/focus/focus.css';
import './focus.css';
import { Emoji } from '../../../../components/icons/Emoji';

// FOCUS-11: Focus / Pomodoro / Breaks, like the desktop page.
const TAB_OPTIONS = [
    { value: 'focus', label: 'Focus' },
    { value: 'pomodoro', label: 'Pomodoro' },
    { value: 'breaks', label: 'Breaks' },
];
const TAB_ICON = { focus: Target, pomodoro: TimerIcon, breaks: Coffee };
const BREAK_OPTIONS = [
    { value: 'shortBreak', label: SESSION_TYPES.shortBreak.label },
    { value: 'longBreak', label: SESSION_TYPES.longBreak.label },
];

function ParkingLot({ f, parkText, setParkText }) {
    const { parked, active, removeParked, restoreParked } = f;
    const submit = (e) => {
        e.preventDefault();
        if (!parkText.trim()) return;
        f.addParked(parkText);
        setParkText('');
        haptic('tick');
    };
    return (
        <section className="mx-fx-card mx-fx-park" aria-label="Distraction parking lot">
            <div className="mx-fx-card-head">
                <h2>Parking lot</h2>
                {parked.length > 0 && <span className="mx-fx-count">{parked.length}</span>}
            </div>
            {active && (
                <form className="mx-fx-parkform" onSubmit={submit}>
                    <input
                        value={parkText} onChange={(e) => setParkText(e.target.value)} maxLength={200} enterKeyHint="done"
                        placeholder="Stray thought? Park it and keep going" aria-label="Park a thought"
                    />
                    <button type="submit" className="mx-fx-add" aria-label="Park it" disabled={!parkText.trim()}><Plus size={20} /></button>
                </form>
            )}
            {parked.length > 0 && (
                <ul className="mx-fx-parklist">
                    {parked.map((p) => (
                        <li key={p.id}>
                            <span>{p.text}</span>
                            {!active && (
                                <button type="button" className="mx-fx-iconbtn" onClick={() => f.parkToTask(p)} aria-label="Turn into a task"><ArrowRight size={18} /></button>
                            )}
                            <button
                                type="button" className="mx-fx-iconbtn" aria-label="Remove"
                                onClick={() => { const i = parked.findIndex((x) => x.id === p.id); deleteWithUndo({ message: 'Thought removed.', remove: () => removeParked(p.id), restore: () => restoreParked(p, i) }); }}
                            ><X size={18} /></button>
                        </li>
                    ))}
                </ul>
            )}
            {!active && parked.length > 0 && (
                <button type="button" className="mx-fx-link" onClick={f.parkAllToNotes}><StickyNote size={16} /> Save all to Notes</button>
            )}
            {active && parked.length === 0 && <p className="mx-fx-hint">You'll deal with these after the session.</p>}
        </section>
    );
}

export default function FocusScreen() {
    const f = useFocusSession();
    const { choose } = useActionSheet();
    const nav = useMobileNav();
    const [pickerOpen, setPickerOpen] = useState(false);
    const [parkText, setParkText] = useState('');
    const { mode, active, isFocus, task, est, duration, sessionType, parked, tab, cycle, POMODORO } = f;

    useWakeLock(mode === 'running');

    const requestTab = async (next) => {
        if (next === tab) return;
        if (!active) { f.chooseTab(next); return; }
        await choose({
            title: 'End this session?',
            message: `Switching to ${next} ends the current session. Minutes so far are still saved.`,
            cancelLabel: 'Keep going',
            actions: [{ label: 'End and switch', danger: true, onSelect: () => f.confirmSwitch(next) }],
        });
    };
    const switchType = () => choose({
        title: 'Session type',
        actions: TAB_OPTIONS.map((o) => { const I = TAB_ICON[o.value]; return { label: o.label, icon: o.value === tab ? <Check size={20} /> : <I size={20} />, onSelect: () => setTimeout(() => requestTab(o.value), 360) }; }), // chained sheet: let the first one's history pop settle
    });
    const endSession = () => choose({
        title: 'End this session now?',
        message: 'Minutes so far are still saved.',
        cancelLabel: 'Keep going',
        actions: [{ label: 'End session', danger: true, onSelect: () => f.stopTimer({ summary: true }) }],
    });
    const pickTrack = () => choose({
        title: 'Focus music',
        actions: f.groups.flatMap((g) => g.tracks.map((t) => ({ label: f.groups.length > 1 ? `${g.label}: ${t.name}` : t.name, icon: f.track.id === t.id ? <Check size={20} /> : <Music size={20} />, onSelect: () => f.changeTrack(t.id) }))),
    });
    const startFocus = () => { haptic('start'); f.confirmStart(); };

    const actions = [];
    if (active) actions.push({ id: 'type', icon: <Repeat size={22} />, label: 'Switch session type', onClick: switchType });
    actions.push({
        id: 'music', icon: f.isMusicEnabled ? <Music size={22} /> : <VolumeX size={22} />,
        label: f.isMusicEnabled ? 'Turn focus music off' : 'Turn focus music on', onClick: f.toggleMusic,
    });

    const bottomBar = mode === 'setup' ? (
        <button type="button" className="mx-btn mx-btn-primary mx-fx-go" onClick={() => f.setShowRules(true)}>
            <Play size={20} fill="currentColor" /> {isFocus ? 'Start focus' : 'Start break'}
        </button>
    ) : active ? (
        <>
            {mode === 'running' ? (
                <button type="button" className="mx-btn mx-btn-primary mx-fx-go is-soft" onClick={f.pauseTimer}><Pause size={20} fill="currentColor" /> Pause</button>
            ) : (
                <button type="button" className="mx-btn mx-btn-primary mx-fx-go" onClick={f.resumeTimer}><Play size={20} fill="currentColor" /> Resume</button>
            )}
            <button type="button" className="mx-btn mx-btn-ghost mx-fx-end" onClick={endSession}><Square size={16} fill="currentColor" /> End</button>
        </>
    ) : null;

    const taskProgress = est > 0 ? clamp((f.taskMinutes / est) * 100, 0, 100) : 0;

    return (
        <Screen
            className="mx-fx-screen"
            title={active ? (isFocus ? 'Focusing' : 'Break') : 'Focus'}
            large={false} back={false} search={!active} tabBar={!active}
            leading={active ? <IconButton icon={<X size={24} />} label="Leave this screen (the timer keeps running)" onClick={() => nav.toTab('today')} /> : undefined}
            actions={actions}
            bottomBar={bottomBar}
        >
            <div className={`fx-page mx-fx type-${sessionType} mode-${mode}${cycle.on ? ' is-pomodoro' : ''}`}>
                {!active && (
                    <div className="mx-fx-top">
                        <Segmented value={tab} options={TAB_OPTIONS} onChange={requestTab} className={`mx-fx-tabs is-${tab}`} aria-label="Session type" />
                        {tab === 'breaks' && mode === 'setup' && (
                            <Segmented value={sessionType} options={BREAK_OPTIONS} onChange={f.chooseBreak} className="mx-seg-inline mx-fx-breaks" aria-label="Choose a break" />
                        )}
                    </div>
                )}

                {mode !== 'completed' && (
                    <section className={`mx-fx-stage${f.flash ? ' is-flash' : ''}`} aria-label="Timer">
                        <div className="mx-fx-dialwrap">
                            <FocusDial mode={mode} durationMinutes={duration} remaining={f.remaining} onChangeMinutes={tab === 'pomodoro' ? undefined : f.setDuration} />
                        </div>
                        <div className="mx-fx-info">
                            <div className="mx-fx-readout" aria-live="polite">
                                <div className="mx-fx-clock">{f.clock}</div>
                                <div className="mx-fx-status">
                                    {mode === 'running' && <span className="fx-live-dot" aria-hidden="true" />}
                                    {f.statusText}
                                </div>
                            </div>
                            <div className="mx-fx-line">
                                <FocusLine
                                    enabled={f.settings.focusLines !== false} mode={mode} sessionType={sessionType} duration={duration} timeLeft={f.timeLeft}
                                    taskTitle={task?.title || ''} seed={f.lineSeed} lastParkedAt={f.lastParkedAt}
                                />
                            </div>
                            {tab === 'pomodoro' && mode !== 'completed' && (
                                <div className="fx-cycle mx-fx-cycle">
                                    <ol className="fx-cycle-dots" aria-label={`Round ${cycle.round} of ${POMODORO.rounds}`}>
                                        {Array.from({ length: POMODORO.rounds }).map((_, i) => (
                                            <li key={i} className={i + 1 < cycle.round ? 'is-done' : i + 1 === cycle.round ? 'is-now' : ''} />
                                        ))}
                                    </ol>
                                    {mode === 'setup' && <p className="fx-cycle-text">{POMODORO.focus} min focus, {POMODORO.short} min break. A {POMODORO.long} min break after round {POMODORO.rounds}. Each phase starts by itself.</p>}
                                </div>
                            )}
                            {mode === 'setup' && tab !== 'pomodoro' && (
                                <div className="mx-fx-presets" role="group" aria-label="Quick durations">
                                    {(isFocus ? PRESETS : BREAK_PRESETS).map((m) => (
                                        <Chip key={m} active={duration === m} onClick={() => f.setDuration(m)}>{m >= 60 ? formatMinutes(m) : `${m}m`}</Chip>
                                    ))}
                                    {isFocus && task && est > 0 && (
                                        <Chip icon={<Hourglass size={14} />} onClick={() => f.setDuration(durationForTask(task, duration))}>Estimate</Chip>
                                    )}
                                </div>
                            )}
                            {active && task && (
                                <div className="mx-fx-working">
                                    <span className="mx-fx-eyebrow">Working on</span>
                                    <strong>{task.title}</strong>
                                    {est > 0 && <span className="mx-fx-bar"><span style={{ width: `${taskProgress}%` }} className={f.taskMinutes > est ? 'is-over' : ''} /></span>}
                                </div>
                            )}
                            {active && !task && <p className="mx-fx-hint">{isFocus ? 'Focusing without a task.' : 'Take it easy.'}</p>}
                        </div>
                    </section>
                )}

                {mode === 'completed' && (
                    <div className="mx-fx-done">
                        <div className="mx-fx-status is-big">{f.statusText}</div>
                        <SessionEnd variant="inline" />
                    </div>
                )}

                {!active && mode !== 'completed' && (
                    <section className="mx-fx-card" aria-label="Task">
                        <div className="mx-fx-card-head"><h2>Task</h2></div>
                        {task ? (
                            <>
                                <div className="mx-fx-taskrow">
                                    <button type="button" className="mx-fx-taskmain" onClick={() => setPickerOpen(true)} aria-label={`Change task. Current: ${task.title}`}>
                                        <span className="mx-fx-tasktitle">{task.title}</span>
                                        <span className="mx-fx-taskmeta">
                                            {task.category && <span>{task.category}</span>}
                                            {est > 0 && <span><Hourglass size={13} /> {formatMinutes(est)}</span>}
                                            <span><Target size={13} /> Focused {formatMinutes(f.taskMinutes)}</span>
                                        </span>
                                    </button>
                                    <button type="button" className="mx-fx-iconbtn" onClick={() => f.setLinkedTask(null)} aria-label="Unlink task"><X size={20} /></button>
                                </div>
                                {est > 0 && <span className="mx-fx-bar"><span style={{ width: `${taskProgress}%` }} className={f.taskMinutes > est ? 'is-over' : ''} /></span>}
                            </>
                        ) : (
                            <button type="button" className="mx-fx-choose" onClick={() => setPickerOpen(true)}>
                                <ListTodo size={20} aria-hidden="true" />
                                <span><strong>Choose a task</strong><em>The timer starts from its estimate.</em></span>
                                <ChevronRight size={18} aria-hidden="true" />
                            </button>
                        )}
                    </section>
                )}

                {((active || parked.length > 0) && isFocus) && <ParkingLot f={f} parkText={parkText} setParkText={setParkText} />}

                {!active && (
                    <section className="mx-fx-card" aria-label="Today">
                        <div className="mx-fx-card-head"><h2>Today</h2></div>
                        <div className="mx-fx-today">
                            <span className="mx-fx-today-num">{formatMinutes(f.todayMinutes)}</span>
                            <span className="mx-fx-today-label">focused{f.goalMinutes ? ` of ${formatMinutes(f.goalMinutes)}` : ''}</span>
                        </div>
                        {f.goalMinutes > 0 && <div className="tk-track tk-track-thin"><span className="tk-track-fill" style={{ width: `${f.goalPct}%` }} /></div>}
                        <div className="mx-fx-stats">
                            <span><strong>{f.sessionsToday}</strong> {f.sessionsToday === 1 ? 'session' : 'sessions'}</span>
                            <span><strong>{f.streak}</strong> day streak</span>
                        </div>
                    </section>
                )}

                {!active && mode !== 'completed' && (
                    <section className="mx-fx-card mx-fx-music" aria-label="Focus music">
                        <button type="button" role="switch" aria-checked={Boolean(f.isMusicEnabled)} className={`mx-fx-switch${f.isMusicEnabled ? ' is-on' : ''}`} onClick={f.toggleMusic}>
                            <span className="mx-fx-switch-label">{f.isMusicEnabled ? <Music size={20} /> : <VolumeX size={20} />} {f.isMusicEnabled ? 'Focus music on' : 'Focus music off'}</span>
                            <i aria-hidden="true" />
                        </button>
                        {f.isMusicEnabled && (
                            <>
                                <p className="mx-fx-now" aria-live="polite" data-music-state={f.music.state}><i className="mx-fx-dot" aria-hidden="true" />{f.musicNow}</p>
                                <button type="button" className="mx-fx-track" onClick={pickTrack}>
                                    <span>Track</span><strong>{f.track.name}</strong><ChevronRight size={18} aria-hidden="true" />
                                </button>
                                <p className="mx-fx-hint mx-fx-blurb">
                                    {f.track.blurb || 'Your own file, kept on this computer.'}
                                    {f.track.id === f.DEFAULT_TRACK_ID && <span className="mx-fx-default">Default</span>}
                                </p>
                                <label className="mx-fx-vol">
                                    <Volume2 size={18} aria-hidden="true" />
                                    <input type="range" min="0" max="1" step="0.05" value={f.musicVolume} aria-label="Music volume"
                                        onChange={(e) => f.setMusicVolume(e.target.value)} />
                                    <span>{Math.round(f.musicVolume * 100)}%</span>
                                </label>
                            </>
                        )}
                    </section>
                )}
            </div>

            <Sheet
                open={f.showRules} onClose={() => f.setShowRules(false)} title={f.rules.title} detents={['auto']}
                footer={(
                    <>
                        <span className="mx-fx-rules-len">{formatMinutes(duration)}</span>
                        <button type="button" className="mx-btn mx-btn-primary" onClick={startFocus}><Play size={18} fill="currentColor" /> {f.rules.cta}</button>
                    </>
                )}
            >
                <div className="fx-rules mx-fx-rules">
                    {task && isFocus && <p className="fx-rules-task"><Target size={14} /> {task.title}</p>}
                    <p className="fx-rules-intro">{f.rules.intro}</p>
                    <ul>
                        {f.rules.items.map(([icon, strong, rest]) => (
                            <li key={strong}><span aria-hidden="true"><Emoji e={icon} /></span> <span><strong>{strong}</strong> {rest}</span></li>
                        ))}
                    </ul>
                </div>
            </Sheet>

            <FocusTaskPicker
                isOpen={pickerOpen}
                onClose={() => setPickerOpen(false)}
                tasks={f.tasks}
                selectedId={task?.id}
                onPick={(t) => { f.linkTask(t); setPickerOpen(false); }}
            />
        </Screen>
    );
}
