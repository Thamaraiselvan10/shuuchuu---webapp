// MIRRORS src/pages/Timer.jsx @ f6e1ebf
// WEB-ONLY. The Focus page's state and handlers without its markup: link a task, session type, rules before start, deep-link autoStart
// (location.state { autoStart, taskId, taskTitle, timestamp }), parking lot, music, today stats. The timer itself stays in TimerContext
// (so it survives navigation). Same services, no new storage keys.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { startOfDay } from 'date-fns';
import { useSettings } from '../../../../context/SettingsContext';
import { useTimerContext, SESSION_TYPES, POMODORO } from '../../../../context/TimerContext';
import { useTasks } from '../../../../context/TasksContext';
import { useToast } from '../../../../context/ToastContext';
import { sessionService } from '../../../../services/sessionService';
import { noteService, textToHtml } from '../../../../services/noteService';
import { notifyNotesChanged } from '../../../../platform';
import useMusicState from '../../../../hooks/useMusicState';
import { DEFAULT_TRACK_ID, trackGroups, allTracks, resolveTrack, trackRef } from '../../../../utils/focusMusic';
import { remainingFraction, durationForTask, clamp, formatClock, DIAL_MIN, DIAL_MAX } from '../../../../utils/focusMath';

export const PRESETS = [15, 25, 45, 60, 90];
export const BREAK_PRESETS = [5, 10, 15, 20, 30];

export const RULES = {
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

export function useFocusSession() {
    const location = useLocation();
    const timer = useTimerContext();
    const {
        duration, timeLeft, mode, startTimer, stopTimer, setDuration, setMode,
        sessionType, setSessionType, linkedTask, setLinkedTask,
        parked, addParked, removeParked, clearParked, lastSession,
        getTodayMinutes, dailyGoalHours, getStreak, cycle, startPomodoro, endPomodoro,
    } = timer;
    const { tasks, addTask } = useTasks();
    const { settings, updateSettings } = useSettings();
    const { showToast } = useToast();
    const { isMusicEnabled, playlist, currentTrack } = settings;
    const music = useMusicState();
    const track = resolveTrack(currentTrack, playlist);
    const groups = trackGroups(playlist);
    const tracks = allTracks(playlist);
    const musicVolume = settings.musicVolume ?? 0.5;
    const musicNow = music.state === 'playing' ? 'Playing' : music.state === 'paused' ? 'Paused' : music.state === 'error' ? "Can't play this file" : 'Starts with your session';

    const [showRules, setShowRules] = useState(false);
    const [taskMinutes, setTaskMinutes] = useState(0);
    const [sessionsToday, setSessionsToday] = useState(0);
    const [flash, setFlash] = useState(false);
    const handledNav = useRef(null);

    const isFocus = sessionType === 'focus';
    // FOCUS-11: the three tabs, same rule as the desktop page.
    const tab = cycle.on ? 'pomodoro' : isFocus ? 'focus' : 'breaks';
    const active = mode === 'running' || mode === 'paused';

    const task = useMemo(() => {
        if (!linkedTask) return null;
        return tasks.find((t) => t.id === linkedTask.id) || linkedTask;
    }, [tasks, linkedTask]);

    useEffect(() => {
        let alive = true;
        sessionService.minutesForTask(task?.id).then((m) => alive && setTaskMinutes(m)).catch(() => {});
        sessionService.since(startOfDay(new Date()).toISOString())
            .then((rows) => alive && setSessionsToday(rows.filter((r) => !Number(r.interrupted)).length))
            .catch(() => {});
        return () => { alive = false; };
    }, [task?.id, timer.lastSession, mode]);

    const linkTask = (t) => {
        setLinkedTask({
            id: t.id, title: t.title, description: t.description || '', category: t.category || '',
            estimated_minutes: Number(t.estimated_minutes) || 0,
        });
        if (!active) setDuration(durationForTask(t, duration));
    };

    // Arriving from Tasks / Calendar / Today (Focus button): link the task, size the session, show the rules.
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

    /* ---------- Session type ---------- */

    /** Idle: switch at once. Running: the screen asks first, then calls confirmSwitch(tab). Same steps as Timer.jsx applyTab. */
    const applyTab = (next) => {
        if (next === 'pomodoro') { startPomodoro(); return; }
        endPomodoro();
        if (next === 'focus') {
            setSessionType('focus');
            setDuration(task ? durationForTask(task, 25) : SESSION_TYPES.focus.defaultMinutes);
        } else {
            setSessionType('shortBreak');
            setDuration(SESSION_TYPES.shortBreak.defaultMinutes);
        }
        if (mode !== 'setup') setMode('setup');
    };
    const chooseTab = (next) => { if (next !== tab) applyTab(next); };
    const confirmSwitch = (next) => {
        stopTimer();
        applyTab(next);
    };
    /** Breaks tab: short or long (idle only). */
    const chooseBreak = (type) => {
        if (type === sessionType || active) return;
        setSessionType(type);
        setDuration(SESSION_TYPES[type].defaultMinutes);
    };

    /* ---------- Start ---------- */

    const confirmStart = () => {
        setShowRules(false);
        setFlash(true);
        setTimeout(() => setFlash(false), 700);
        startTimer();
    };

    /* ---------- Parking lot ---------- */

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

    /* ---------- Music ---------- */

    const toggleMusic = () => updateSettings({ isMusicEnabled: !isMusicEnabled });
    const changeTrack = (id) => {
        const t = tracks.find((x) => x.id === id);
        if (t) updateSettings({ currentTrack: trackRef(t) });
    };
    const setMusicVolume = (v) => updateSettings({ musicVolume: Number(v) });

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
        setup: tab === 'pomodoro' ? `Round ${cycle.round} of ${POMODORO.rounds}` : isFocus ? 'Drag the ring to set your time' : 'Set your break',
        running: tab === 'pomodoro' ? (isFocus ? `Focusing, round ${cycle.round} of ${POMODORO.rounds}` : 'On a break') : isFocus ? 'Focusing' : 'On a break',
        paused: 'Paused',
        completed: !completedFocus ? 'Break over' : lastSession?.interrupted ? 'Session ended' : 'Session complete',
    }[mode];
    const rules = RULES[sessionType] || RULES.focus;
    const lineSeed = active ? (localStorage.getItem('focus_session_start') || 'session') : `${sessionType}-${new Date().toDateString()}`;
    const lastParkedAt = parked.length ? new Date(parked[parked.length - 1].at).getTime() : 0;

    return {
        ...timer, tasks, settings, isMusicEnabled, playlist, currentTrack,
        music, track, groups, tracks, musicVolume, musicNow, setMusicVolume, DEFAULT_TRACK_ID,
        showRules, setShowRules, taskMinutes, sessionsToday, flash,
        isFocus, active, task, linkTask, tab, chooseTab, chooseBreak, confirmSwitch, POMODORO, confirmStart,
        parkToTask, parkAllToNotes, addParked, toggleMusic, changeTrack,
        remaining, clock, todayMinutes, goalMinutes, goalPct, streak, est, completedFocus, statusText, rules, lineSeed, lastParkedAt,
        setDuration: (m) => setDuration(clamp(m, DIAL_MIN, DIAL_MAX)),
    };
}

/** Keep the screen on while a session runs (best effort; no setting). Re-acquires after the tab comes back to the front. */
export function useWakeLock(on) {
    useEffect(() => {
        if (!on || typeof navigator === 'undefined' || !navigator.wakeLock?.request) return undefined;
        let lock = null;
        let cancelled = false;
        const acquire = async () => {
            try {
                const l = await navigator.wakeLock.request('screen');
                if (cancelled) { Promise.resolve(l.release?.()).catch(() => {}); return; }
                lock = l;
            } catch { /* not allowed (battery saver, hidden tab): fine */ }
        };
        const onVisible = () => { if (document.visibilityState === 'visible' && (!lock || lock.released)) acquire(); };
        acquire();
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            cancelled = true;
            document.removeEventListener('visibilitychange', onVisible);
            try { Promise.resolve(lock?.release?.()).catch(() => {}); } catch { /* already released */ }
            lock = null;
        };
    }, [on]);
}
