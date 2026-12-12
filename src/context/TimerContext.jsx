import React, { createContext, useState, useEffect, useRef, useContext } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { format, subDays, isSameDay, parseISO } from 'date-fns';
import { sessionService } from '../services/sessionService';
import { elapsedMinutes } from '../utils/focusMath';
import { syncedStore } from '../services/syncedStore';
import { play as playSound } from '../services/sound';

const TimerContext = createContext();

export const useTimerContext = () => useContext(TimerContext);

// Session types. Only 'focus' counts toward focus time and is recorded.
export const SESSION_TYPES = {
    focus: { label: 'Focus', defaultMinutes: 25 },
    shortBreak: { label: 'Short break', defaultMinutes: 5 },
    longBreak: { label: 'Long break', defaultMinutes: 15 },
};

// FOCUS-11: the Pomodoro cycle. 25 min focus, 5 min break, repeat; a 15 min break after round 4.
export const POMODORO = { focus: 25, short: 5, long: 15, rounds: 4 };

const readJSON = (key, fallback) => {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
    } catch {
        return fallback;
    }
};
const writeJSON = (key, value) => {
    try {
        if (value === null || value === undefined) localStorage.removeItem(key);
        else localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // storage unavailable
    }
};

export const TimerProvider = ({ children }) => {
    // Persistent state
    const [duration, setDuration] = useState(() => {
        const saved = syncedStore.getRaw('focus_duration'); // SYNC-2: the chosen length follows the person
        return saved ? parseInt(saved, 10) : 25;
    });

    const [mode, setMode] = useState(() => {
        return localStorage.getItem('focus_mode') || 'setup'; // setup, running, completed, paused
    });

    const [timeLeft, setTimeLeft] = useState(() => {
        const saved = localStorage.getItem('focus_timeLeft');
        return saved ? parseInt(saved, 10) : 25 * 60;
    });

    const [isActive, setIsActive] = useState(() => {
        return localStorage.getItem('focus_isActive') === 'true';
    });

    // Focus Time redesign: what kind of session, which task, stray thoughts, last result.
    const [sessionType, setSessionType] = useState(() => localStorage.getItem('focus_session_type') || 'focus');
    const [linkedTask, setLinkedTask] = useState(() => readJSON('focus_linked_task', null));
    const [parked, setParked] = useState(() => syncedStore.get('focus_parking_lot', []));
    const [lastSession, setLastSession] = useState(() => readJSON('focus_last_session', null));

    // Pomodoro cycle: { on, round } (round 1..4 of the focus session this cycle is at). Moves on by itself.
    const [cycle, setCycle] = useState(() => readJSON('focus_cycle', { on: false, round: 1 }));
    const advanceRef = useRef(null);
    const endTimeRef = useRef(null);
    const intervalRef = useRef(null);
    const sessionStartRef = useRef(localStorage.getItem('focus_session_start'));

    // Latest values for the interval callback, which is created once per run.
    const latest = useRef({});
    latest.current = { duration, sessionType, linkedTask, timeLeft, mode, cycle };

    // Focus History Tracking
    const [focusHistory, setFocusHistory] = useState(() => {
        const saved = syncedStore.getRaw('focus_history');
        try { return saved ? JSON.parse(saved) : []; } catch { return []; }
    });

    const [dailyGoalHours, setDailyGoalHours] = useState(() => {
        const saved = syncedStore.getRaw('focus_daily_goal');
        return saved ? parseFloat(saved) : 1.5;
    });

    // Track current date to force re-renders on day change
    const [currentDate, setCurrentDate] = useState(format(new Date(), 'yyyy-MM-dd'));

    useEffect(() => {
        const checkDate = () => {
            const nowStr = format(new Date(), 'yyyy-MM-dd');
            if (nowStr !== currentDate) {
                setCurrentDate(nowStr);
            }
        };

        const timer = setInterval(checkDate, 60000); // Check every minute
        return () => clearInterval(timer);
    }, [currentDate]);

    // Initialize end time from storage if active
    useEffect(() => {
        const savedEndTime = localStorage.getItem('focus_endTime');
        if (savedEndTime && isActive) {
            endTimeRef.current = parseInt(savedEndTime, 10);
        }
    }, []);

    // Persist history and goal
    // SYNC-2: history, daily goal, chosen length and the parking lot sync; the running state below stays on this PC.
    useEffect(() => {
        syncedStore.setRaw('focus_history', JSON.stringify(focusHistory), '[]');
    }, [focusHistory]);

    useEffect(() => {
        syncedStore.setRaw('focus_daily_goal', String(dailyGoalHours), '1.5');
    }, [dailyGoalHours]);

    // Changes that arrive from another device. The length is ignored while a session is running or paused.
    useEffect(() => {
        const offs = [
            syncedStore.subscribe('focus_history', ({ remote, raw }) => {
                if (!remote) return;
                try { setFocusHistory(JSON.parse(raw) || []); } catch { /* keep ours */ }
            }),
            syncedStore.subscribe('focus_daily_goal', ({ remote, raw }) => {
                const n = parseFloat(raw);
                if (remote && Number.isFinite(n)) setDailyGoalHours(n);
            }),
            syncedStore.subscribe('focus_duration', ({ remote, raw }) => {
                const n = parseInt(raw, 10);
                const m = latest.current.mode;
                if (remote && Number.isFinite(n) && n > 0 && latest.current.sessionType === 'focus' && m !== 'running' && m !== 'paused') {
                    setDuration(n);
                    if (m === 'setup') setTimeLeft(n * 60);
                }
            }),
            syncedStore.subscribe('focus_parking_lot', ({ remote }) => {
                if (remote) setParked(syncedStore.get('focus_parking_lot', []));
            }),
        ];
        return () => offs.forEach(o => o());
    }, []);

    useEffect(() => { localStorage.setItem('focus_session_type', sessionType); }, [sessionType]);
    useEffect(() => { writeJSON('focus_linked_task', linkedTask); }, [linkedTask]);
    useEffect(() => { syncedStore.setRaw('focus_parking_lot', JSON.stringify(parked), '[]'); }, [parked]);
    useEffect(() => { writeJSON('focus_last_session', lastSession); }, [lastSession]);
    useEffect(() => { writeJSON('focus_cycle', cycle); }, [cycle]);
    useEffect(() => () => clearTimeout(advanceRef.current), []);

    // Computed Properties
    const getTodayMinutes = () => {
        const today = new Date();
        const entry = focusHistory.find(h => isSameDay(parseISO(h.date), today));
        return entry ? entry.minutes : 0;
    };

    const getYesterdayMinutes = () => {
        const yesterday = subDays(new Date(), 1);
        const entry = focusHistory.find(h => isSameDay(parseISO(h.date), yesterday));
        return entry ? entry.minutes : 0;
    };

    const getStreak = () => {
        let streak = 0;
        let checkDate = new Date();
        // Use current daily goal for calculation.
        // Note: Ideally history would track goal at that time, but simplicity dictates using current goal.
        const goalMinutes = Math.max(1, dailyGoalHours * 60);

        while (true) {
            const entry = focusHistory.find(h => isSameDay(parseISO(h.date), checkDate));
            const minutes = entry ? entry.minutes : 0;

            if (minutes >= goalMinutes) {
                streak++;
                checkDate = subDays(checkDate, 1);
            } else {
                // If it's today and we haven't met the goal yet, we don't break the streak,
                // we just don't count today and check yesterday.
                if (isSameDay(checkDate, new Date())) {
                    checkDate = subDays(checkDate, 1);
                    continue;
                }
                // If a past day didn't meet the goal, streak is broken.
                break;
            }
        }
        return streak;
    };

    // SYNC-2: the chosen focus length syncs. A break's length (5, 15) is only a moment of this session, so it is not stored.
    useEffect(() => {
        // The Pomodoro cycle's fixed 25 minutes must not replace the length you chose for Focus.
        if (latest.current.sessionType === 'focus' && !latest.current.cycle?.on) syncedStore.setRaw('focus_duration', String(duration), '25');
    }, [duration]);

    // Save state to localStorage whenever it changes
    useEffect(() => {
        localStorage.setItem('focus_mode', mode);
        localStorage.setItem('focus_timeLeft', timeLeft);
        localStorage.setItem('focus_isActive', isActive);
        if (endTimeRef.current) {
            localStorage.setItem('focus_endTime', endTimeRef.current);
        } else {
            localStorage.removeItem('focus_endTime');
        }
    }, [duration, mode, timeLeft, isActive]);

    // Timer tick logic
    useEffect(() => {
        if (isActive && mode === 'running') {
            if (!endTimeRef.current) {
                // If we just started or reloaded and lost ref, reset based on timeLeft
                endTimeRef.current = Date.now() + (timeLeft * 1000);
            }

            intervalRef.current = setInterval(() => {
                const now = Date.now();
                const remaining = Math.ceil((endTimeRef.current - now) / 1000);

                if (remaining <= 0) {
                    handleComplete();
                } else {
                    setTimeLeft(remaining);
                }
            }, 1000);
        } else {
            clearInterval(intervalRef.current);
            endTimeRef.current = null;
        }

        return () => clearInterval(intervalRef.current);
    }, [isActive, mode]);

    const recordSession = (minutes, interrupted, id) => {
        const { sessionType: type, linkedTask: task } = latest.current;
        if (type !== 'focus' || minutes < 1) return;
        sessionService.record({
            id,
            taskId: task?.id || null,
            startAt: sessionStartRef.current || undefined,
            minutes,
            interrupted,
        }).catch((err) => console.error('Failed to record focus session:', err));
    };

    // Optional `minutesOverride` starts a session of that length right away
    // (used by "Start 2-minute rest"). Event objects passed by onClick are ignored.
    const startTimer = (minutesOverride) => {
        clearTimeout(advanceRef.current);
        const minutes = typeof minutesOverride === 'number' ? minutesOverride : duration;
        if (minutes !== duration) setDuration(minutes);
        latest.current.duration = minutes;
        const now = Date.now();
        const end = now + (minutes * 60 * 1000);
        endTimeRef.current = end;
        sessionStartRef.current = new Date(now).toISOString();
        localStorage.setItem('focus_session_start', sessionStartRef.current);
        setLastSession(null);
        setTimeLeft(minutes * 60);
        setIsActive(true);
        setMode('running');
        playSound('timerStart'); // UI-5 (this context lives in the main window; the mini timer only sends commands)
    };

    const pauseTimer = () => {
        playSound('timerPause');
        setIsActive(false);
        setMode('paused');
        endTimeRef.current = null; // Clear end time as we are pausing
    };

    const resumeTimer = () => {
        const now = Date.now();
        const end = now + (timeLeft * 1000);
        endTimeRef.current = end;
        setIsActive(true);
        setMode('running');
        playSound('timerResume');
    };

    // Stopping early still records the minutes focused (marked as interrupted).
    // With { summary: true } (the End button) a focus session of 1+ minutes ends on the session-end card,
    // which says "12 minutes is still focus". Otherwise the timer simply goes back to setup.
    const stopTimer = (opts) => {
        clearTimeout(advanceRef.current);
        const { mode: m, timeLeft: left, duration: d, sessionType: type, linkedTask: task } = latest.current;
        let showSummary = false;
        if (m === 'running' || m === 'paused') {
            const mins = elapsedMinutes(left, d);
            const sid = type === 'focus' && mins >= 1 ? uuidv4() : undefined;
            recordSession(mins, true, sid);
            if (opts && opts.summary === true && type === 'focus' && mins >= 1) {
                showSummary = true;
                setLastSession({
                    type, minutes: mins, interrupted: true, sessionId: sid,
                    taskId: task?.id || null, taskTitle: task?.title || null, endedAt: new Date().toISOString(),
                });
            }
        }
        setIsActive(false);
        setMode(showSummary ? 'completed' : 'setup');
        setTimeLeft(showSummary ? 0 : duration * 60);
        endTimeRef.current = null;
        sessionStartRef.current = null;
        localStorage.removeItem('focus_session_start');
    };

    const handleComplete = () => {
        const { duration: d, sessionType: type, linkedTask: task } = latest.current;
        setIsActive(false);
        setMode('completed');
        setTimeLeft(0);
        endTimeRef.current = null;

        const minutesToAdd = parseInt(d, 10) || 0; // Ensure number
        const sessionId = type === 'focus' && minutesToAdd >= 1 ? uuidv4() : null;

        // Only focus sessions count as focus time (breaks used to be counted too).
        if (type === 'focus') {
            const todayStr = format(new Date(), 'yyyy-MM-dd');
            setFocusHistory(prev => {
                const existingIndex = prev.findIndex(h => h.date === todayStr);
                if (existingIndex >= 0) {
                    const newHistory = [...prev];
                    newHistory[existingIndex] = { ...newHistory[existingIndex], minutes: newHistory[existingIndex].minutes + minutesToAdd };
                    return newHistory;
                }
                return [...prev, { date: todayStr, minutes: minutesToAdd }];
            });
            recordSession(minutesToAdd, false, sessionId);
        }

        setLastSession({
            type,
            minutes: minutesToAdd,
            sessionId,
            taskId: task?.id || null,
            taskTitle: task?.title || null,
            endedAt: new Date().toISOString(),
        });
        sessionStartRef.current = null;
        localStorage.removeItem('focus_session_start');

        // Pomodoro: after a few seconds (the end chime and card), the next phase starts by itself.
        const cyc = latest.current.cycle;
        if (cyc?.on) {
            const wasFocus = type === 'focus';
            const nextRound = wasFocus ? cyc.round : (cyc.round >= POMODORO.rounds ? 1 : cyc.round + 1);
            const nextType = wasFocus ? (cyc.round >= POMODORO.rounds ? 'longBreak' : 'shortBreak') : 'focus';
            const nextMins = nextType === 'focus' ? POMODORO.focus : nextType === 'longBreak' ? POMODORO.long : POMODORO.short;
            setCycle({ on: true, round: nextRound });
            clearTimeout(advanceRef.current);
            advanceRef.current = setTimeout(() => {
                if (!latest.current.cycle?.on || latest.current.mode !== 'completed') return;
                setSessionType(nextType);
                latest.current.sessionType = nextType;
                startTimer(nextMins);
            }, 5000);
        }
    };

    // Start the cycle from round 1 (the Pomodoro tab). The first phase starts when the person presses Start.
    const startPomodoro = () => {
        clearTimeout(advanceRef.current);
        setCycle({ on: true, round: 1 });
        setSessionType('focus');
        setDuration(POMODORO.focus);
        setTimeLeft(POMODORO.focus * 60);
        setMode('setup');
    };
    const endPomodoro = () => { clearTimeout(advanceRef.current); setCycle((c) => ({ ...c, on: false })); };

    const adjustDuration = (amount) => {
        setDuration(prev => Math.max(1, Math.min(180, prev + amount)));
    };

    const setDurationValue = (val) => {
        setDuration(val);
        // Keep the idle clock in step with the chosen duration.
        if (latest.current.mode === 'setup') setTimeLeft(val * 60);
    };

    const formatTime = (seconds) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

    // Distraction parking lot (FOCUS-1)
    const addParked = (text) => {
        const t = String(text || '').trim();
        if (!t) return;
        setParked(prev => [...prev, { id: uuidv4(), text: t, at: new Date().toISOString() }]);
    };
    const removeParked = (id) => setParked(prev => prev.filter(p => p.id !== id));
    const clearParked = () => setParked([]);
    // Undo for a removed thought (UI-1): put it back where it was, unless it is already there.
    const restoreParked = (item, index) => setParked(prev => {
        if (!item || prev.some(p => p.id === item.id)) return prev;
        const next = [...prev];
        next.splice(Math.max(0, Math.min(index ?? next.length, next.length)), 0, item);
        return next;
    });

    const value = {
        duration,
        timeLeft,
        isActive,
        mode,
        startTimer,
        pauseTimer,
        resumeTimer,
        stopTimer,
        adjustDuration,
        setDuration: setDurationValue,
        setMode,
        formatTime,
        focusHistory,
        dailyGoalHours,
        setDailyGoalHours,
        getTodayMinutes,
        getYesterdayMinutes,
        getStreak,
        // Focus Time redesign
        sessionType,
        setSessionType,
        linkedTask,
        setLinkedTask,
        parked,
        addParked,
        removeParked,
        clearParked,
        restoreParked,
        lastSession,
        setLastSession,
        cycle,
        startPomodoro,
        endPomodoro,
    };

    return (
        <TimerContext.Provider value={value}>
            {children}
        </TimerContext.Provider>
    );
};
