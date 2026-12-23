// WEB-ONLY. All the state and handlers of the Today (Dashboard) page, for the phone card stack.
// MIRRORS src/pages/Dashboard.jsx @ f6e1ebf
// Same contexts, services and keys as the desktop page (wellness_checkin, dashboardWidgets, dashboardOrder, day_closed...).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { addDays, endOfDay, format, getDayOfYear, startOfDay } from 'date-fns';
import { useTasks } from '../../../../context/TasksContext';
import { useGoals } from '../../../../context/GoalsContext';
import { useTimerContext } from '../../../../context/TimerContext';
import { useProfile } from '../../../../context/ProfileContext';
import { useHabits } from '../../../../context/HabitsContext';
import { useSettings } from '../../../../context/SettingsContext';
import { useToast } from '../../../../context/ToastContext';
import { noteService, captureToNote } from '../../../../services/noteService';
import { calendarService } from '../../../../services/calendarService';
import { readPref, writePref } from '../../../../services/syncedStore';
import { CLOSED_KEY, markDayClosed, moveFocusToTomorrow } from '../../../../services/dayRitual';
import { useSendStepToTasks } from '../../../../components/goals/useSendStepToTasks';
import { dayArc, skyPhase } from '../../../../utils/daySky';
import useAmbientMotion from '../../../../hooks/useAmbientMotion';
import { articles } from '../../../../data/articles';
import { getFocusProgress, completionsOnDay } from '../../../../utils/taskInsights';
import { applyCalendarPrefs, expandEvents, taskBlock, PREFS } from '../../../../utils/calendarInsights';
import { goalStatus, isQuiet, daysSinceActivity, nextStepByGoal } from '../../../../utils/goalInsights';
import {
    CARDS, buildDayStrip, dayKey, dayPhase, focusSuggestions, greetingFor, habitsDueNow, habitsForToday,
    moveCard, normalizeOrder, pickNow, rowGoalProgress, weekShowUp,
} from '../../../../utils/dashboardInsights';

const readJSON = readPref; // SYNC-2: wellness_checkin goes through syncedStore
const writeJSON = (k, v) => writePref(k, v, k === 'wellness_checkin' ? null : undefined);

export { CARDS };

export default function useTodayData() {
    const navigate = useNavigate();
    const { tasks, completions, addTask, updateTaskStatus, setTodayFocus, refreshTasks } = useTasks();
    const { goals, getOpenSteps } = useGoals();
    const { isActive, timeLeft, formatTime, linkedTask, getTodayMinutes, dailyGoalHours, setDailyGoalHours, focusHistory } = useTimerContext();
    const { profile } = useProfile();
    const { habits, setHabitLog } = useHabits();
    const { settings, updateSettings } = useSettings();
    const { showToast } = useToast() || {};
    const sendStep = useSendStepToTasks();

    applyCalendarPrefs(settings.general);
    const widgets = settings.dashboardWidgets || {};
    const order = normalizeOrder(settings.dashboardOrder);
    const cal = settings.calendar || {};

    const [now, setNow] = useState(() => new Date());
    const [events, setEvents] = useState([]);
    const [sessions, setSessions] = useState([]);
    const [openSteps, setOpenSteps] = useState([]);
    const [notes, setNotes] = useState([]);
    const [nowIndex, setNowIndex] = useState(0);
    const [closing, setClosing] = useState(false);
    const [pickerOpen, setPickerOpen] = useState(false);
    const [busyStep, setBusyStep] = useState(null);
    const [closedDay, setClosedDay] = useState(() => localStorage.getItem(CLOSED_KEY));
    const [checkin, setCheckinState] = useState(() => {
        const saved = readJSON('wellness_checkin', null);
        return saved?.day === dayKey() ? saved : { day: dayKey(), energy: null, stress: null };
    });

    useEffect(() => {
        const t = setInterval(() => setNow(new Date()), 60 * 1000);
        return () => clearInterval(t);
    }, []);
    const today = dayKey(now);

    const loadDay = useCallback(async () => {
        const from = startOfDay(new Date());
        const to = addDays(from, 1);
        try {
            const [ev, ss, steps, ns] = await Promise.all([
                calendarService.getEvents(),
                calendarService.getFocusSessions(from.toISOString(), to.toISOString()),
                getOpenSteps(),
                noteService.getAll(),
            ]);
            setEvents(ev || []);
            setSessions((ss || []).map((s) => {
                const start = new Date(s.start_at);
                const end = s.end_at ? new Date(s.end_at) : new Date(start.getTime() + (Number(s.duration_minutes) || 0) * 60000);
                return { ...s, start, end };
            }).filter((s) => (s.end - s.start) >= 5 * 60000));
            setOpenSteps(steps || []);
            setNotes((ns || []).filter((n) => !n.trashed_at && !Number(n.archived) && !Number(n.inbox)).slice(0, 3));
        } catch (err) {
            console.error('Today: failed to load the day', err);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { loadDay(); }, [loadDay, today]);

    /* ---------- Derived ---------- */
    const phase = dayPhase({ now, workEnd: cal.workEnd, workStart: cal.workStart });
    const closedToday = closedDay === today;
    const focus = useMemo(() => getFocusProgress({ tasks, completions, now }), [tasks, completions, now]);
    const suggestions = useMemo(() => focusSuggestions(tasks, now), [tasks, now]);
    const todaysHabits = useMemo(() => habitsForToday(habits), [habits]);
    const todayEvents = useMemo(() => expandEvents(events, startOfDay(now), endOfDay(now)), [events, now]);
    const strip = useMemo(() => buildDayStrip({
        now,
        events: todayEvents,
        taskBlocks: tasks.filter((t) => t.status !== 'completed').map((t) => ({ ...t, ...taskBlock(t) })).filter((t) => t.start && dayKey(t.start) === today),
        sessions,
        workStart: cal.workStart,
        workEnd: cal.workEnd,
    }), [now, todayEvents, tasks, sessions, cal.workStart, cal.workEnd, today]);
    const dueToday = tasks.filter((t) => t.status !== 'completed' && t.due_at && dayKey(new Date(t.due_at)) === today && !taskBlock(t) && !focus.open.some((f) => f.id === t.id));
    const minutes = getTodayMinutes();
    const week = weekShowUp({ now, focusHistory, completions, habits, weekStartsOn: settings.general?.weekStartsOn === 0 ? 0 : 1 });

    const candidates = useMemo(() => pickNow({
        now, phase,
        timer: isActive ? { isActive, left: formatTime(timeLeft), taskTitle: linkedTask?.title } : null,
        events: todayEvents,
        focusOpen: focus.open,
        pendingCount: tasks.filter((t) => t.status !== 'completed').length,
        habitsDue: habitsDueNow(todaysHabits, phase),
        closedToday,
        focusDoneCount: focus.done,
    }), [now, phase, isActive, timeLeft, formatTime, linkedTask, todayEvents, focus, tasks, todaysHabits, closedToday]);

    const goalRows = useMemo(() => {
        const next = nextStepByGoal(openSteps);
        return goals.filter((g) => goalStatus(g) === 'active').slice(0, 3).map((g) => {
            const step = next[g.id] || null;
            const linked = step?.task_id ? tasks.find((t) => t.id === step.task_id) : null;
            return {
                goal: g, step, progress: rowGoalProgress(g),
                quiet: isQuiet(g, now), quietDays: daysSinceActivity(g, now),
                inToday: Boolean(linked && linked.focus_date === today && linked.status !== 'completed'),
            };
        });
    }, [goals, openSteps, tasks, now, today]);

    const sky = skyPhase(now);
    const arc = useMemo(() => dayArc({ now, workStart: cal.workStart, workEnd: cal.workEnd, hour12: PREFS.hour12 }), [now, cal.workStart, cal.workEnd, PREFS.hour12]);
    const still = useAmbientMotion({ focusRunning: isActive }); // DASH-4: clouds and stars hold still during a session
    const article = articles.length ? articles[getDayOfYear(now) % articles.length] : null;

    /* ---------- Actions ---------- */
    const toast = (msg) => showToast?.(msg, 'success');
    const startFocus = (task) => navigate('/focus', { state: task ? { autoStart: true, taskId: task.id, taskTitle: task.title, timestamp: Date.now() } : { autoStart: true, timestamp: Date.now() } });
    const checkHabit = (h) => setHabitLog(h.id, new Date(), h.completedToday ? null : 'done');
    const pick = async (t) => { await setTodayFocus([t.id], true); };
    const completeTask = async (t) => { await updateTaskStatus(t.id, 'completed'); };
    const removeFromToday = async (t) => { await setTodayFocus([t.id], false); };

    const onNowAction = (c) => {
        switch (c.action) {
            case 'focusTask': return startFocus(c.payload);
            case 'openFocus': return isActive ? navigate('/focus') : startFocus(null);
            case 'openCalendar': return navigate('/calendar');
            case 'checkHabit': return checkHabit(c.payload);
            case 'plan':
                setPickerOpen(true);
                document.querySelector('[data-card="tasks"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                return undefined;
            case 'closeDay': return setClosing(true);
            case 'reopenDay': localStorage.removeItem(CLOSED_KEY); setClosedDay(null); return undefined;
            default: return undefined;
        }
    };

    const doStepToday = async (goal, step) => {
        setBusyStep(step.id);
        try {
            let taskId = step.task_id;
            const linked = taskId ? tasks.find((t) => t.id === taskId) : null;
            if (!linked || linked.status === 'completed') {
                const { task } = await sendStep({ step, goalTitle: goal.title, goalEmoji: goal.emoji });
                taskId = task?.id;
            }
            if (taskId) await setTodayFocus([taskId], true);
            await loadDay();
            toast('Added to today.');
        } finally {
            setBusyStep(null);
        }
    };

    const addFromCapture = async (p) => {
        let due = null;
        if (p.start) due = p.start.toISOString();
        else if (p.date) { const d = new Date(p.date); d.setHours(17, 0, 0, 0); due = d.toISOString(); }
        await addTask({ title: p.title, category: 'General', priority: 0, due_at: due });
    };
    const addNote = async (text) => {
        const { title, content } = captureToNote(text);
        await noteService.create({ title, content, inbox: 1 });
    };

    const setCheckin = (patch) => {
        const next = { ...checkin, ...patch, day: dayKey() };
        setCheckinState(next);
        writeJSON('wellness_checkin', next);
    };

    const moveToTomorrow = async (moveIds, dropIds) => {
        await moveFocusToTomorrow(moveIds, dropIds);
        await refreshTasks();
    };
    const finishDay = () => {
        markDayClosed(today);
        setClosedDay(today);
        setClosing(false);
        setNowIndex(0);
    };

    // Customize (same settings keys as the desktop edit mode)
    const toggleCard = (id) => updateSettings({ dashboardWidgets: { ...widgets, [id]: widgets[id] === false } });
    const move = (id, dir) => updateSettings({ dashboardOrder: moveCard(order, id, dir) });
    const setOrder = (ids) => updateSettings({ dashboardOrder: normalizeOrder(ids) });

    /** Pull to refresh: reload the day, the tasks and the note list. */
    const refresh = async () => {
        setNow(new Date());
        await Promise.all([loadDay(), refreshTasks?.()]);
    };

    return {
        navigate, now, today, phase, profile, settings, widgets, order, cards: CARDS,
        tasks, completions, focus, suggestions, todaysHabits, todayEvents, strip, dueToday, minutes, week, candidates,
        goalRows, article, notes, checkin, closing, setClosing, closedToday, pickerOpen, setPickerOpen, busyStep, nowIndex, setNowIndex,
        dailyGoalHours, setDailyGoalHours, doneToday: completionsOnDay(completions, now), habits, greeting: greetingFor(now),
        date: format(now, 'EEEE, MMMM d'),
        startFocus, checkHabit, pick, completeTask, removeFromToday, onNowAction, doStepToday, addFromCapture, addNote, setCheckin,
        moveToTomorrow, finishDay, still, sky, arc, toggleCard, move, setOrder, refresh,
    };
}
