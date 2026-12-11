import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
    addDays, addMinutes, addMonths, addWeeks, differenceInCalendarDays, differenceInMinutes, eachDayOfInterval,
    endOfMonth, endOfWeek, format, isSameDay, isSameMonth, isToday, isValid, parseISO, startOfDay, startOfMonth, startOfWeek, subWeeks,
} from 'date-fns';
import { ChevronLeft, ChevronRight, Layers, CalendarCheck, Play, Check, RotateCcw, ExternalLink, Pencil, Trash2, Wand2, CalendarX, Moon, Plus, CornerDownLeft, FileText } from '../components/icons';
import { useTasks } from '../context/TasksContext';
import { useGoals } from '../context/GoalsContext';
import { useHabits } from '../context/HabitsContext';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import { deleteWithUndo } from '../utils/undo';
import { calendarService } from '../services/calendarService';
import { readPref, writePref } from '../services/syncedStore';
import { sessionService } from '../services/sessionService';
import { useSendStepToTasks } from '../components/goals/useSendStepToTasks';
import TimeGrid from '../components/calendar/TimeGrid';
import MonthGrid from '../components/calendar/MonthGrid';
import AgendaList from '../components/calendar/AgendaList';
import SidePanel from '../components/calendar/SidePanel';
import ItemModal from '../components/calendar/ItemModal';
import ItemPopover from '../components/calendar/ItemPopover';
import WeekPlanner from '../components/calendar/WeekPlanner';
import { indianHolidays } from '../data/indianHolidays';
import { NOTE_TEMPLATES } from '../data/noteTemplates';
import { noteService } from '../services/noteService';
import { goalStatus } from '../utils/goalInsights';
import { isScheduledOn, logMap } from '../utils/habitInsights';
import {
    REPEATS, WEEK, applyCalendarPrefs, dayKey, dayLoad, describeParsed, expandEvents, findSlot, fmtDuration, fmtRange, freshStartLabel,
    parseQuickAdd, plural, restForDay, taskBlock, taskMinutes, toDate, weekRange,
} from '../utils/calendarInsights';
import '../components/tasks/tasks.css';
import '../components/goals/goals.css';
import '../components/calendar/calendar.css';

/*
 * Calendar (brief: docs/phase-one/briefs/calendar.md).
 * All your time in one place, and a place to decide *when*.
 */

const VIEWS = [
    { id: 'day', label: 'Day', key: 'd' },
    { id: 'week', label: 'Week', key: 'w' },
    { id: 'month', label: 'Month', key: 'm' },
    { id: 'agenda', label: 'Agenda', key: 'a' },
];
const LAYERS = [
    { id: 'events', label: 'Events' },
    { id: 'tasks', label: 'Tasks' },
    { id: 'goals', label: 'Goals' },
    { id: 'habits', label: 'Habits' },
    { id: 'focus', label: 'Focus sessions' },
    { id: 'holidays', label: 'Holidays' },
];
const ALLDAY_ORDER = { target: 0, milestone: 1, due: 2, step: 3, event: 4, habits: 5 };

// SYNC-2: calendar_create_kind, calendar_quick_kind and calendar_plan_dismissed follow the person; calendar_view stays on this PC.
const read = readPref;
const write = writePref;
const isTyping = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
const pushTo = (map, key, item) => { if (!map.has(key)) map.set(key, []); map.get(key).push(item); };

const Calendar = () => {
    const navigate = useNavigate();
    const { showToast } = useToast();
    const confirm = useConfirm();
    const { settings, updateSettings } = useSettings();
    // Time format and week start come from Settings > General (applied before anything renders).
    applyCalendarPrefs(settings.general);
    const cal = settings.calendar;
    const layers = cal.layers;
    const { tasks, updateTask, updateTaskStatus, addTask } = useTasks();
    const { goals, getAllMilestones, getStepsDoneSince, refreshGoals } = useGoals();
    const { habits } = useHabits();
    const sendStep = useSendStepToTasks();

    const [view, setView] = useState(() => read('calendar_view', (typeof window !== 'undefined' && window.matchMedia?.('(max-width: 719px)').matches) ? 'day' : 'week')); // WEB-MOBILE: Day view by default on phones (a saved view still wins)
    // Deep link: /calendar?day=2026-03-14 opens that day (used by the Profile year ribbon).
    const [params, setParams] = useSearchParams();
    const [anchor, setAnchor] = useState(() => {
        const d = params.get('day') ? parseISO(params.get('day')) : null;
        return d && isValid(d) ? d : new Date();
    });
    useEffect(() => {
        if (!params.get('day')) return;
        setView('day');
        setParams({}, { replace: true });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const [now, setNow] = useState(() => new Date());
    const [events, setEvents] = useState([]);
    const [rest, setRest] = useState([]);
    const [milestones, setMilestones] = useState([]);
    const [datedSteps, setDatedSteps] = useState([]);
    const [openSteps, setOpenSteps] = useState([]);
    const [sessions, setSessions] = useState([]);
    const [modal, setModal] = useState(null);       // { initial }
    const [pop, setPop] = useState(null);           // { item, rect, focused }
    const [dayMenu, setDayMenu] = useState(null);   // { day, rect }
    const [layersOpen, setLayersOpen] = useState(false);
    const [plannerOpen, setPlannerOpen] = useState(false);
    const [lookBack, setLookBack] = useState({ tasksDone: 0, focusMinutes: 0, stepsDone: 0 });
    const [quick, setQuick] = useState('');
    const [quickKind, setQuickKind] = useState(() => read('calendar_quick_kind', 'event'));
    const [planDismissed, setPlanDismissed] = useState(() => read('calendar_plan_dismissed', null));
    const quickRef = useRef(null);

    useEffect(() => write('calendar_view', view), [view]);
    useEffect(() => write('calendar_quick_kind', quickKind), [quickKind]);
    useEffect(() => { const t = setInterval(() => setNow(new Date()), 60 * 1000); return () => clearInterval(t); }, []);

    /* ---------- Range ---------- */

    const days = useMemo(() => {
        if (view === 'day') return [startOfDay(anchor)];
        if (view === 'week') return weekRange(anchor);
        if (view === 'agenda') return Array.from({ length: 14 }, (_, i) => addDays(startOfDay(anchor), i));
        return eachDayOfInterval({ start: startOfWeek(startOfMonth(anchor), WEEK), end: endOfWeek(endOfMonth(anchor), WEEK) });
    }, [view, anchor]);
    const rangeStart = startOfDay(days[0]);
    const rangeEnd = addDays(startOfDay(days[days.length - 1]), 1);

    /* ---------- Data ---------- */

    const loadStatic = useCallback(async () => {
        const [ev, rs, ms, ds, os] = await Promise.all([
            calendarService.getEvents(), calendarService.getRest(), getAllMilestones(),
            calendarService.getDatedSteps(), calendarService.getOpenSteps(),
        ]);
        setEvents(ev || []);
        setRest(rs || []);
        setMilestones(ms || []);
        setDatedSteps(ds || []);
        setOpenSteps(os || []);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { loadStatic(); }, [loadStatic, goals]);

    useEffect(() => {
        calendarService.getFocusSessions(rangeStart.toISOString(), rangeEnd.toISOString()).then(r => setSessions(r || []));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rangeStart.getTime(), rangeEnd.getTime(), tasks]);

    const goalsById = useMemo(() => Object.fromEntries(goals.map(g => [g.id, g])), [goals]);
    const holidayMap = useMemo(() => new Map(indianHolidays.map(h => [h.date, h.title])), []);

    /* ---------- Items ---------- */

    const model = useMemo(() => {
        const timedByDay = new Map();
        const allDayByDay = new Map();
        const sessionsByDay = new Map();
        const restByDay = new Map();
        const loadByDay = new Map();
        const holidaysByDay = new Map();
        const freshByDay = new Map();
        const habitDotsByDay = new Map();
        const today0 = startOfDay(now);
        const inRange = (d) => d && d >= rangeStart && d < rangeEnd;

        if (layers.tasks) {
            for (const t of tasks) {
                const b = taskBlock(t);
                if (b && inRange(b.start)) {
                    pushTo(timedByDay, dayKey(b.start), {
                        id: `t-${t.id}`, kind: 'task', title: t.title, start: b.start, end: b.end, color: 'blue',
                        done: t.status === 'completed', movable: true, resizable: true, ref: t, sub: t.category,
                    });
                }
                const due = toDate(t.due_at);
                if (due && inRange(due) && t.status !== 'completed' && !(b && isSameDay(b.start, due))) {
                    const late = due < today0;
                    pushTo(allDayByDay, dayKey(due), {
                        id: `d-${t.id}`, kind: 'due', title: t.title, label: t.title, color: late ? 'amber' : 'coral',
                        late, allDay: true, start: due, end: due, ref: t,
                        tooltip: late ? `Needs a new date: ${t.title}. Drag it onto a time.` : `Due: ${t.title}`,
                    });
                }
            }
        }
        if (layers.events) {
            for (const o of expandEvents(events, rangeStart, rangeEnd)) {
                const item = {
                    id: `e-${o.occKey}`, kind: 'event', title: o.title, start: o.start, end: o.end, color: o.color || 'violet',
                    allDay: o.allDay, recurring: o.recurring, movable: !o.recurring && !o.allDay, resizable: !o.recurring && !o.allDay,
                    ref: o, sub: o.place || '',
                };
                pushTo(o.allDay ? allDayByDay : timedByDay, dayKey(o.start), item);
            }
        }
        if (layers.goals) {
            for (const m of milestones) {
                const d = toDate(m.deadline);
                const g = goalsById[m.goal_id];
                if (!d || !inRange(d) || !g || goalStatus(g) === 'achieved') continue;
                pushTo(allDayByDay, dayKey(d), {
                    id: `m-${m.id}`, kind: 'milestone', title: m.title, label: m.title, emoji: '🏁', color: g.color || 'blue',
                    allDay: true, done: m.status === 'completed', start: d, end: d, ref: { goal: g, milestone: m },
                    tooltip: `Milestone of ${g.title}`,
                });
            }
            for (const g of goals) {
                const d = toDate(g.deadline);
                if (!d || !inRange(d) || goalStatus(g) !== 'active') continue;
                pushTo(allDayByDay, dayKey(d), {
                    id: `g-${g.id}`, kind: 'target', title: g.title, label: g.title, tooltip: `Target: ${g.title}`, emoji: g.emoji || '🎯',
                    color: g.color || 'blue', allDay: true, start: d, end: d, ref: { goal: g },
                });
            }
            for (const s of datedSteps) {
                const d = toDate(s.due_at);
                if (!d || !inRange(d) || s.done || s.task_id) continue;
                pushTo(allDayByDay, dayKey(d), {
                    id: `s-${s.id}`, kind: 'step', title: s.title, emoji: s.goal_emoji, color: s.goal_color || 'violet',
                    allDay: true, start: d, end: d, ref: s, tooltip: `Step of ${s.goal_title}`,
                });
            }
        }
        if (layers.focus) {
            for (const s of sessions) {
                const st = toDate(s.start_at);
                if (!st) continue;
                // Sessions under 5 minutes are almost always accidental starts; they'd only be noise here.
                if ((Number(s.duration_minutes) || 0) < 5) continue;
                pushTo(sessionsByDay, dayKey(st), { id: s.id, start: st, minutes: Number(s.duration_minutes) || 0, task_title: s.task_title, task_id: s.task_id });
            }
        }

        const habitLogs = layers.habits ? habits.map(h => ({ h, map: logMap(h) })) : [];
        for (const d of days) {
            const k = dayKey(d);
            restByDay.set(k, restForDay(rest, d));
            if (layers.holidays && holidayMap.has(k)) holidaysByDay.set(k, holidayMap.get(k));
            const fresh = freshStartLabel(d, holidaysByDay.get(k));
            if (fresh) freshByDay.set(k, fresh);

            if (layers.habits) {
                const dots = [];
                for (const { h, map } of habitLogs) {
                    const created = toDate(h.created_at);
                    if (created && startOfDay(created) > d) continue;
                    const kind = map.get(k);
                    const isDone = kind === 'done' || kind === 'more';
                    if (isScheduledOn(h, d) || isDone) dots.push({ id: h.id, color: h.color || 'teal', done: isDone, title: h.title });
                }
                if (dots.length) {
                    habitDotsByDay.set(k, dots);
                    const done = dots.filter(x => x.done).length;
                    const past = d <= today0;
                    pushTo(allDayByDay, k, {
                        id: `h-${k}`, kind: 'habits', title: 'Habits', short: `${done}/${dots.length}`,
                        label: past ? `${done} of ${plural(dots.length, 'habit')}` : plural(dots.length, 'habit'),
                        tooltip: past ? `Habits: ${done} of ${dots.length} done` : `${plural(dots.length, 'habit')} scheduled`,
                        color: 'teal', allDay: true, done: past && done === dots.length, start: d, end: d, ref: { dots, day: d },
                    });
                }
            }

            const busy = (timedByDay.get(k) || []).filter(it => it.kind === 'task' || it.kind === 'event');
            loadByDay.set(k, dayLoad({ day: d, busy, rest, workStart: cal.workStart, workEnd: cal.workEnd }));
            const ad = allDayByDay.get(k);
            if (ad) ad.sort((a, b) => (ALLDAY_ORDER[a.kind] ?? 9) - (ALLDAY_ORDER[b.kind] ?? 9));
            timedByDay.get(k)?.sort((a, b) => a.start - b.start || a.end - b.end);
        }
        return { timedByDay, allDayByDay, sessionsByDay, restByDay, loadByDay, holidaysByDay, freshByDay, habitDotsByDay };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tasks, events, milestones, datedSteps, sessions, rest, habits, goals, days, layers, cal.workStart, cal.workEnd, now]);

    /* ---------- Side panel lists ---------- */

    const today0 = startOfDay(now);
    const isPlanned = (t) => { const s = toDate(t.planned_start); return s && s >= today0; };
    const lateTasks = useMemo(() => tasks
        .filter(t => t.status !== 'completed' && toDate(t.due_at) && toDate(t.due_at) < today0 && !isPlanned(t))
        .slice(0, 10), [tasks, today0]); // eslint-disable-line react-hooks/exhaustive-deps
    const openTasks = useMemo(() => tasks
        .filter(t => t.status !== 'completed' && !isPlanned(t) && !(toDate(t.due_at) && toDate(t.due_at) < today0))
        .sort((a, b) => {
            const fa = a.focus_date === dayKey(now) ? 0 : 1;
            const fb = b.focus_date === dayKey(now) ? 0 : 1;
            if (fa !== fb) return fa - fb;
            const da = toDate(a.due_at)?.getTime() ?? Infinity;
            const db = toDate(b.due_at)?.getTime() ?? Infinity;
            if (da !== db) return da - db;
            return (b.priority || 0) - (a.priority || 0);
        })
        .slice(0, 25), [tasks, today0]); // eslint-disable-line react-hooks/exhaustive-deps
    const sideSteps = openSteps.slice(0, 15);

    const nextUp = useMemo(() => {
        const k = dayKey(now);
        const todayItems = [];
        for (const t of tasks) {
            const b = taskBlock(t);
            if (b && dayKey(b.start) === k && b.end > now && t.status !== 'completed') todayItems.push({ id: `t-${t.id}`, kind: 'task', title: t.title, ...b, color: 'blue', ref: t, movable: true });
        }
        for (const o of expandEvents(events, today0, addDays(today0, 1))) {
            if (!o.allDay && o.end > now) todayItems.push({ id: `e-${o.occKey}`, kind: 'event', title: o.title, start: o.start, end: o.end, color: o.color || 'violet', ref: o, recurring: o.recurring });
        }
        return todayItems.sort((a, b) => a.start - b.start).slice(0, 4);
    }, [tasks, events, now]); // eslint-disable-line react-hooks/exhaustive-deps

    const nearestGoal = useMemo(() => goals
        .filter(g => goalStatus(g) === 'active' && toDate(g.deadline) && toDate(g.deadline) >= today0)
        .sort((a, b) => toDate(a.deadline) - toDate(b.deadline))[0] || null, [goals, today0]); // eslint-disable-line react-hooks/exhaustive-deps

    const weekKey = dayKey(startOfWeek(now, WEEK));
    const showPlanPrompt = [0, 1].includes(now.getDay()) && planDismissed !== weekKey;

    /* ---------- Scheduling ---------- */

    /** Busy blocks from now for the next `n` days (for Find a time). */
    const busyAhead = (n = 14, extra = []) => {
        const from = startOfDay(now);
        const to = addDays(from, n);
        const out = [...extra];
        tasks.forEach(t => { const b = taskBlock(t); if (b && b.end > from && b.start < to && t.status !== 'completed') out.push(b); });
        expandEvents(events, from, to).forEach(o => { if (!o.allDay) out.push({ start: o.start, end: o.end }); });
        return out;
    };

    const scheduleTask = async (task, start, minutes, { quiet = false } = {}) => {
        const prev = { planned_start: task.planned_start || null, planned_minutes: task.planned_minutes || null, due_at: task.due_at || null };
        const mins = minutes || taskMinutes(task);
        const updates = { planned_start: start.toISOString(), planned_minutes: mins };
        // A late task that gets a new time also gets a new due date (no more "needs a new date").
        const due = toDate(task.due_at);
        if (due && due < startOfDay(now)) updates.due_at = new Date(`${dayKey(start)}T23:59:00`).toISOString();
        await updateTask(task.id, updates);
        if (!quiet) {
            showToast(`Planned: ${format(start, 'EEE MMM d')}, ${fmtRange(start, addMinutes(start, mins))}`, 'success', {
                action: { label: 'Undo', onClick: () => updateTask(task.id, prev) },
            });
        }
    };

    const scheduleStep = async (step, start, minutes, { quiet = false } = {}) => {
        const mins = minutes || step.estimate_minutes || 30;
        await sendStep({
            step, goalTitle: step.goal_title, goalEmoji: step.goal_emoji, phaseTitle: step.phase_title,
            extra: { planned_start: start.toISOString(), planned_minutes: mins, estimated_minutes: step.estimate_minutes || mins },
        });
        await Promise.all([loadStatic(), refreshGoals()]);
        if (!quiet) showToast(`Sent to Tasks and planned: ${format(start, 'EEE')} ${fmtRange(start, addMinutes(start, mins))}`, 'success');
    };

    const resolvePayload = (payload) => (payload.type === 'task'
        ? { task: tasks.find(t => t.id === payload.id) }
        : { step: openSteps.find(s => s.id === payload.id) });

    const findTime = async (payload, { day } = {}) => {
        const { task, step } = resolvePayload(payload);
        if (!task && !step) return;
        const minutes = task ? taskMinutes(task) : (step.estimate_minutes || 30);
        const from = day ? (isToday(day) ? now : startOfDay(day)) : now;
        const slot = findSlot({ minutes, busy: busyAhead(day ? differenceInCalendarDays(day, now) + 2 : 14), rest, workStart: cal.workStart, workEnd: cal.workEnd, from, days: day ? 1 : 14 });
        if (!slot) {
            showToast(day ? 'No free slot that day. Try another day or drag it to a time.' : 'No free slot in the next two weeks.', 'info');
            return;
        }
        if (task) await scheduleTask(task, slot.start, minutes);
        else await scheduleStep(step, slot.start, minutes);
        if (!days.some(d => isSameDay(d, slot.start))) setAnchor(slot.start);
    };

    const onDropExternal = async (payload, start, opts = {}) => {
        if (opts.fitInDay) { await findTime(payload, { day: start }); return; }
        const { task, step } = resolvePayload(payload);
        if (task) await scheduleTask(task, start);
        else if (step) await scheduleStep(step, start);
    };

    const onMoveItem = async (item, newStart) => {
        if (item.kind === 'task') {
            await scheduleTask(item.ref, newStart, taskMinutes(item.ref));
        } else if (item.kind === 'event') {
            const len = differenceInMinutes(item.end, item.start);
            await calendarService.updateEvent(item.ref.id, { start_at: newStart.toISOString(), end_at: addMinutes(newStart, len).toISOString() });
            await loadStatic();
        }
    };

    const onResizeItem = async (item, minutes) => {
        if (item.kind === 'task') await updateTask(item.ref.id, { planned_minutes: minutes });
        else if (item.kind === 'event') {
            await calendarService.updateEvent(item.ref.id, { end_at: addMinutes(item.start, minutes).toISOString() });
            await loadStatic();
        }
    };

    /* ---------- Create / edit ---------- */

    const openCreate = (start, end, extra = {}) => setModal({ initial: { start, end, kind: read('calendar_create_kind', 'event'), ...extra } });

    const saveItem = async (data) => {
        const editingEvent = modal?.initial?.event;
        if (editingEvent) {
            const occ = modal.initial.occurrence;
            // Editing a repeating series from one occurrence keeps the series' first date.
            const keepStart = editingEvent.repeat && occ ? toDate(editingEvent.start_at) : null;
            const start = keepStart ? new Date(keepStart.getFullYear(), keepStart.getMonth(), keepStart.getDate(), data.start.getHours(), data.start.getMinutes()) : data.start;
            await calendarService.updateEvent(editingEvent.id, {
                title: data.title, start_at: start.toISOString(), end_at: addMinutes(start, data.minutes).toISOString(),
                all_day: data.allDay, place: data.place, color: data.color, repeat: data.repeat || null, notes: data.notes,
            });
            await loadStatic();
            showToast('Event updated', 'success');
            return;
        }
        write('calendar_create_kind', data.kind);
        if (data.kind === 'event') {
            await calendarService.createEvent({
                title: data.title, start_at: data.start.toISOString(), end_at: data.end.toISOString(), all_day: data.allDay,
                place: data.place, color: data.color, repeat: data.repeat || null, notes: data.notes,
            });
            await loadStatic();
            showToast(`Added: ${data.title}`, 'success');
        } else if (data.kind === 'task') {
            await addTask({
                title: data.title, category: 'Inbox', priority: 1, planned_start: data.start.toISOString(),
                planned_minutes: data.minutes, estimated_minutes: data.minutes,
            });
            showToast(`Task planned: ${format(data.start, 'EEE')} ${fmtRange(data.start, data.end)} (in Tasks, Inbox)`, 'success');
        } else {
            await calendarService.addRest({ start_at: data.start.toISOString(), end_at: data.end.toISOString(), all_day: data.allDay, label: data.title || 'Rest' });
            await loadStatic();
            showToast('Rest protected. Find a time will leave it free.', 'success');
        }
    };

    const submitQuick = async () => {
        const text = quick.trim();
        if (!text) return;
        const p = parseQuickAdd(text, new Date());
        if (!p.title) return;
        setQuick('');
        if (quickKind === 'event') {
            if (!p.date) { openCreate(addMinutes(startOfDay(now), 9 * 60), addMinutes(startOfDay(now), 10 * 60), { kind: 'event', title: p.title }); return; }
            const start = p.start || startOfDay(p.date);
            const end = p.start ? addMinutes(p.start, p.duration || 60) : addMinutes(startOfDay(p.date), 23 * 60 + 59);
            await calendarService.createEvent({ title: p.title, start_at: start.toISOString(), end_at: end.toISOString(), all_day: !p.start, repeat: p.repeat });
            await loadStatic();
            showToast(`Event added: ${p.title} · ${describeParsed(p)}`, 'success');
            if (!days.some(d => isSameDay(d, start))) setAnchor(start);
        } else {
            await addTask({
                title: p.title, category: 'Inbox', priority: 1,
                planned_start: p.start ? p.start.toISOString() : null,
                planned_minutes: p.start ? (p.duration || 30) : null,
                estimated_minutes: p.duration || 0,
                due_at: !p.start && p.date ? new Date(`${dayKey(p.date)}T23:59:00`).toISOString() : null,
            });
            showToast(p.start ? `Task planned: ${describeParsed(p)}` : p.date ? `Task due ${format(p.date, 'EEE MMM d')}. Plan it from "To plan".` : 'Task added to "To plan".', 'success');
            if (p.start && !days.some(d => isSameDay(d, p.start))) setAnchor(p.start);
        }
    };

    /* ---------- Rest days ---------- */

    // Small and reversible: remove at once, Undo puts the same rest block(s) back (UI-1).
    const removeRest = async (ids, message) => {
        const captured = await calendarService.captureRest(ids);
        await deleteWithUndo({
            message,
            remove: async () => { await Promise.all(ids.map(id => calendarService.deleteRest(id))); await loadStatic(); },
            restore: async () => { await calendarService.restoreCaptured(captured); await loadStatic(); },
        });
    };

    const toggleRestDay = async (day) => {
        const k = dayKey(day);
        const existing = (model.restByDay.get(k) || []).filter(r => r.all_day);
        if (existing.length) {
            await removeRest(existing.map(r => r.id), `${format(day, 'EEEE')} is a normal day again.`);
            return;
        } else {
            await calendarService.addRest({ start_at: startOfDay(day).toISOString(), end_at: addDays(startOfDay(day), 1).toISOString(), all_day: true, label: 'Rest day' });
            showToast(`${format(day, 'EEEE')} is a rest day. Nothing will be suggested there.`, 'success');
        }
        await loadStatic();
    };

    /* ---------- Week planner ---------- */

    const openPlanner = async () => {
        const thisWeek = startOfWeek(now, WEEK);
        const lastWeek = subWeeks(thisWeek, 1);
        const [comp, sess, steps] = await Promise.all([
            calendarService.getCompletionsBetween(lastWeek.toISOString(), thisWeek.toISOString()),
            calendarService.getFocusSessions(lastWeek.toISOString(), thisWeek.toISOString()),
            getStepsDoneSince(lastWeek.toISOString()),
        ]);
        setLookBack({
            tasksDone: (comp || []).length,
            focusMinutes: (sess || []).reduce((s, r) => s + (Number(r.duration_minutes) || 0), 0),
            stepsDone: (steps || []).filter(s => s.done_at < thisWeek.toISOString()).length,
        });
        setPlannerOpen(true);
    };

    const plannerCandidates = useMemo(() => {
        const seen = new Set();
        const stepRocks = [];
        for (const s of openSteps) {
            if (seen.has(s.goal_id)) continue;
            seen.add(s.goal_id);
            stepRocks.push({ key: `step-${s.id}`, type: 'step', id: s.id, title: s.title, emoji: s.goal_emoji, color: s.goal_color, meta: `Next step of ${s.goal_title}`, minutes: s.estimate_minutes || 60 });
        }
        const taskRocks = [...lateTasks, ...openTasks]
            .sort((a, b) => (b.priority || 0) - (a.priority || 0))
            .slice(0, 6)
            .map(t => ({ key: `task-${t.id}`, type: 'task', id: t.id, title: t.title, color: 'blue', meta: t.due_at ? `Task · due ${format(new Date(t.due_at), 'EEE MMM d')}` : `Task · ${t.category || 'Inbox'}`, minutes: taskMinutes(t) }));
        return [...stepRocks.slice(0, 5), ...taskRocks];
    }, [openSteps, lateTasks, openTasks]);

    const placeAll = (rocks) => {
        const placed = [];
        const busy = busyAhead(14);
        for (const rock of rocks) {
            const slot = findSlot({ minutes: Math.max(30, rock.minutes || 60), busy, rest, workStart: cal.workStart, workEnd: cal.workEnd, from: now });
            if (slot) busy.push(slot);
            placed.push({ rock, slot });
        }
        return placed;
    };

    const applyPlacements = async (placements) => {
        for (const { rock, slot } of placements) {
            const minutes = differenceInMinutes(slot.end, slot.start);
            if (rock.type === 'task') {
                const t = tasks.find(x => x.id === rock.id);
                if (t) await scheduleTask(t, slot.start, minutes, { quiet: true });
            } else {
                const s = openSteps.find(x => x.id === rock.id);
                if (s) await scheduleStep(s, slot.start, minutes, { quiet: true });
            }
        }
        write('calendar_plan_dismissed', weekKey);
        setPlanDismissed(weekKey);
        showToast(`${placements.length} big rock${placements.length === 1 ? '' : 's'} on your calendar. The rest fits around them.`, 'success');
    };

    /* ---------- Deleting events (UI-1) ---------- */

    const deleteWholeEvent = async (ev, message) => {
        const captured = await calendarService.captureEvent(ev.id);
        await deleteWithUndo({
            message,
            remove: async () => { await calendarService.deleteEvent(ev.id); await loadStatic(); },
            restore: async () => { await calendarService.restoreCaptured(captured); await loadStatic(); },
        });
    };

    // One occurrence: add its day to exdates. Undo puts the old list back.
    const deleteOneOccurrence = async (ev, day) => {
        const before = ev.exdates || null;
        await deleteWithUndo({
            message: `Removed ${format(parseISO(day), 'EEE, MMM d')} from "${ev.title}".`,
            remove: async () => { await calendarService.skipOccurrence(ev, day); await loadStatic(); },
            restore: async () => { await calendarService.updateEvent(ev.id, { exdates: before }); await loadStatic(); },
        });
    };

    // This day and every later one: end the series the day before. Undo puts the old end back.
    const deleteFollowing = async (ev, day) => {
        const before = ev.repeat_until || null;
        await deleteWithUndo({
            message: `"${ev.title}" now ends before ${format(parseISO(day), 'EEE, MMM d')}.`,
            remove: async () => { await calendarService.endSeriesBefore(ev, day); await loadStatic(); },
            restore: async () => { await calendarService.updateEvent(ev.id, { repeat_until: before }); await loadStatic(); },
        });
    };

    /** A single event deletes at once with Undo. A repeating one asks which part: this event, this and following, or all. */
    const deleteEvent = async (ev, occurrence) => {
        if (!ev.repeat) { await deleteWholeEvent(ev, 'Event deleted.'); return; }
        const day = dayKey(occurrence || toDate(ev.start_at));
        const isFirst = day <= dayKey(toDate(ev.start_at));
        const alternatives = [{ label: 'This event', onSelect: () => deleteOneOccurrence(ev, day) }];
        if (!isFirst) alternatives.push({ label: 'This and following', onSelect: () => deleteFollowing(ev, day) });
        const all = await confirm({
            title: `Delete “${ev.title}”?`,
            body: 'This event repeats. Choose what to remove.',
            tone: 'danger',
            confirmLabel: 'All events',
            cancelLabel: 'Keep it',
            alternatives,
        });
        if (all) await deleteWholeEvent(ev, 'All events in the series deleted.');
    };

    /* ---------- Popover ---------- */

    const onItemClick = async (item, rect) => {
        setPop({ item, rect, focused: null });
        if (item.kind === 'task') {
            const mins = await sessionService.minutesForTask(item.ref.id);
            setPop(p => (p && p.item.id === item.id ? { ...p, focused: mins } : p));
        }
    };

    /** Meeting notes for an event (NOTE-3): opens existing linked notes or makes one from the template. */
    const takeNotes = async (ev, day) => {
        const existing = await noteService.notesFor('event', ev.id);
        const title = `${ev.title} · ${format(day, 'MMM d')}`;
        const same = existing.find(n => n.title === title);
        if (same) { navigate(`/notes?note=${same.id}`); return; }
        const tpl = NOTE_TEMPLATES.find(t => t.id === 'meeting');
        const id = await noteService.createLinked({ title, content: tpl.html, targetType: 'event', targetId: ev.id });
        navigate(`/notes?note=${id}`);
    };

    const startFocus = async (task) => {
        if (task.status === 'pending') await updateTaskStatus(task.id, 'progress');
        navigate('/focus', { state: { autoStart: true, taskId: task.id, taskTitle: task.title, timestamp: Date.now() } });
    };

    const popoverProps = () => {
        if (!pop) return null;
        const it = pop.item;
        const when = it.allDay ? format(it.start, 'EEEE, MMM d') : `${format(it.start, 'EEE, MMM d')} · ${fmtRange(it.start, it.end)}`;
        switch (it.kind) {
            case 'task': {
                const t = it.ref;
                const planned = taskMinutes(t);
                return {
                    title: t.title, color: 'blue',
                    lines: [when, t.category && `In Tasks: ${t.category}`, t.due_at && `Due ${format(new Date(t.due_at), 'EEE MMM d')}`,
                        pop.focused != null && (pop.focused > 0 ? `Focused ${fmtDuration(pop.focused)} of ${fmtDuration(planned)} planned` : `Planned ${fmtDuration(planned)}. No focus time yet.`)],
                    actions: [
                        { label: 'Focus', icon: <Play size={13} />, primary: true, onClick: () => startFocus(t), hidden: t.status === 'completed' },
                        { label: 'Done', icon: <Check size={13} />, onClick: () => updateTaskStatus(t.id, 'completed'), hidden: t.status === 'completed' },
                        { label: 'Reopen', icon: <RotateCcw size={13} />, onClick: () => updateTaskStatus(t.id, 'pending'), hidden: t.status !== 'completed' },
                        { label: 'Unplan', icon: <CalendarX size={13} />, onClick: () => updateTask(t.id, { planned_start: null, planned_minutes: null }) },
                        { label: 'Open Tasks', icon: <ExternalLink size={13} />, onClick: () => navigate('/tasks') },
                    ],
                };
            }
            case 'event': {
                const ev = it.ref;
                return {
                    title: ev.title, color: ev.color || 'violet',
                    lines: [when, ev.place && `Place: ${ev.place}`, ev.repeat && `Repeats: ${REPEATS.find(r => r.id === ev.repeat)?.label.toLowerCase()}`, ev.notes],
                    actions: [
                        { label: 'Edit', icon: <Pencil size={13} />, primary: true, onClick: () => setModal({ initial: { event: ev, occurrence: it.start } }) },
                        { label: 'Take notes', icon: <FileText size={13} />, onClick: () => takeNotes(ev, it.start) },
                        { label: ev.repeat ? 'Delete…' : 'Delete', icon: <Trash2 size={13} />, danger: true, onClick: () => deleteEvent(ev, it.start) },
                    ],
                };
            }
            case 'due': {
                const t = it.ref;
                return {
                    title: t.title, color: it.late ? 'amber' : 'coral',
                    lines: [it.late ? `Was due ${format(it.start, 'EEE MMM d')}. Needs a new date.` : `Due ${format(it.start, 'EEEE, MMM d')}`, 'Drag it onto a time, or let Find a time pick one.'],
                    actions: [
                        { label: 'Find a time', icon: <Wand2 size={13} />, primary: true, onClick: () => findTime({ type: 'task', id: t.id }) },
                        { label: 'Open Tasks', icon: <ExternalLink size={13} />, onClick: () => navigate('/tasks') },
                    ],
                };
            }
            case 'milestone':
            case 'target':
                return {
                    title: it.kind === 'target' ? `Target: ${it.ref.goal.title}` : it.title, color: it.color, emoji: it.emoji,
                    lines: [format(it.start, 'EEEE, MMM d'), it.kind === 'milestone' && `Milestone of ${it.ref.goal.title}${it.done ? ' · reached ✓' : ''}`],
                    actions: [{ label: 'Open goal', icon: <ExternalLink size={13} />, primary: true, onClick: () => navigate(`/goals/${it.ref.goal.id}`) }],
                };
            case 'step':
                return {
                    title: it.title, color: it.color, emoji: it.emoji,
                    lines: [`Due ${format(it.start, 'EEEE, MMM d')}`, `Step of ${it.ref.goal_title}`],
                    actions: [
                        { label: 'Find a time', icon: <Wand2 size={13} />, primary: true, onClick: () => findTime({ type: 'step', id: it.ref.id }), hidden: !openSteps.some(s => s.id === it.ref.id) },
                        { label: 'Open goal', icon: <ExternalLink size={13} />, onClick: () => navigate(`/goals/${it.ref.goal_id}`) },
                    ],
                };
            case 'habits':
                return {
                    title: `Habits · ${format(it.start, 'EEE MMM d')}`, color: 'teal', glyph: 'sprout',
                    lines: it.ref.dots.map(d => `${d.done ? '✓' : '○'} ${d.title}`),
                    actions: [{ label: 'Open Habits', icon: <ExternalLink size={13} />, primary: true, onClick: () => navigate('/habits') }],
                };
            case 'rest':
                return {
                    title: it.title, color: 'slate', emoji: '🌙',
                    lines: [it.ref.all_day ? `${format(it.start, 'EEEE')} is a rest day.` : fmtRange(it.start, it.end), 'Find a time never plans anything here.'],
                    actions: [{ label: 'Remove rest', icon: <Trash2 size={13} />, onClick: () => removeRest([it.ref.id], it.ref.all_day ? `${format(it.start, 'EEEE')} is a normal day again.` : 'Rest block removed.') }],
                };
            default:
                return { title: it.title, lines: [when], actions: [] };
        }
    };

    /* ---------- Navigation + keys ---------- */

    const step = (dir) => setAnchor(a => (
        view === 'day' ? addDays(a, dir) : view === 'week' ? addWeeks(a, dir) : view === 'month' ? addMonths(a, dir) : addDays(a, 14 * dir)
    ));
    const openDay = (d) => { setAnchor(d); setView('day'); };

    useEffect(() => {
        const onKey = (e) => {
            if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey || modal || plannerOpen) return;
            const k = e.key.toLowerCase();
            if (k === 't') setAnchor(new Date());
            else if (e.key === 'ArrowLeft') step(-1);
            else if (e.key === 'ArrowRight') step(1);
            else if (k === 'n') { e.preventDefault(); quickRef.current?.focus(); }
            else {
                const v = VIEWS.find(x => x.key === k);
                if (v) setView(v.id);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });

    const title = view === 'day' ? format(anchor, 'EEEE, MMMM d')
        : view === 'week' ? (isSameMonth(days[0], days[6]) ? `${format(days[0], 'MMMM d')} – ${format(days[6], 'd, yyyy')}` : `${format(days[0], 'MMM d')} – ${format(days[6], 'MMM d, yyyy')}`)
            : view === 'month' ? format(anchor, 'MMMM yyyy')
                : `${format(days[0], 'MMM d')} – ${format(days[13], 'MMM d')}`;

    const parsed = quick.trim() ? parseQuickAdd(quick, now) : null;
    const pp = popoverProps();
    const setLayer = (id, on) => updateSettings({ calendar: { ...cal, layers: { ...layers, [id]: on } } });

    return (
        <div className="gl-page cl-page">
            <div className="cl-frame">
                <header className="cl-head">
                    <div className="cl-head-left">
                        <div className="cl-nav">
                            <button type="button" className="tk-btn tk-btn-ghost cl-today" onClick={() => setAnchor(new Date())} title="Today (T)">Today</button>
                            <button type="button" className="tk-icon-btn" onClick={() => step(-1)} aria-label="Previous" title="Previous (←)"><ChevronLeft size={18} /></button>
                            <button type="button" className="tk-icon-btn" onClick={() => step(1)} aria-label="Next" title="Next (→)"><ChevronRight size={18} /></button>
                        </div>
                        <h1 className="tk-title cl-title">{title}</h1>
                    </div>

                    <div className="cl-quick">
                        <div className="gl-seg cl-quick-seg" role="radiogroup" aria-label="Quick add type">
                            <button type="button" role="radio" aria-checked={quickKind === 'event'} className={`gl-seg-btn ${quickKind === 'event' ? 'is-on' : ''}`} onClick={() => setQuickKind('event')}>Event</button>
                            <button type="button" role="radio" aria-checked={quickKind === 'task'} className={`gl-seg-btn ${quickKind === 'task' ? 'is-on' : ''}`} onClick={() => setQuickKind('task')}>Task</button>
                        </div>
                        <input
                            ref={quickRef}
                            className="cl-quick-input"
                            value={quick}
                            onChange={(e) => setQuick(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') submitQuick(); if (e.key === 'Escape') { setQuick(''); e.currentTarget.blur(); } }}
                            placeholder={quickKind === 'event' ? 'Quick add: "Call mom Fri 7:30pm"' : 'Quick add: "Write report tomorrow 10am for 1h"'}
                            aria-label="Quick add"
                        />
                        {quick.trim() ? <CornerDownLeft size={15} className="cl-quick-enter" aria-hidden="true" /> : <span className="cl-kbd" title="Keyboard: N quick add · T today · ← → move · D W M A views">N</span>}
                        {parsed && parsed.title && <span className="cl-quick-preview"><strong>{parsed.title}</strong> · {describeParsed(parsed)}</span>}
                    </div>

                    <div className="cl-head-right">
                        <div className="gl-seg" role="radiogroup" aria-label="View">
                            {VIEWS.map(v => (
                                <button key={v.id} type="button" role="radio" aria-checked={view === v.id} title={`${v.label} (${v.key.toUpperCase()})`}
                                    className={`gl-seg-btn ${view === v.id ? 'is-on' : ''}`} onClick={() => setView(v.id)}>{v.label}</button>
                            ))}
                        </div>
                        <div className="cl-layers-wrap">
                            <button type="button" className="tk-btn tk-btn-ghost" onClick={() => setLayersOpen(o => !o)} aria-expanded={layersOpen}><Layers size={15} /> Show</button>
                            {layersOpen && (
                                <div className="cl-layers" onMouseLeave={() => setLayersOpen(false)}>
                                    <span className="tk-eyebrow">Show on calendar</span>
                                    {LAYERS.map(l => (
                                        <label key={l.id} className="cl-check">
                                            <input type="checkbox" checked={layers[l.id] !== false} onChange={(e) => setLayer(l.id, e.target.checked)} /> {l.label}
                                        </label>
                                    ))}
                                    <span className="tk-eyebrow">Working hours</span>
                                    <div className="cl-hours">
                                        <input type="time" className="gl-input" step={900} value={cal.workStart} onChange={(e) => updateSettings({ calendar: { ...cal, workStart: e.target.value } })} aria-label="Work starts" />
                                        <span>to</span>
                                        <input type="time" className="gl-input" step={900} value={cal.workEnd} onChange={(e) => updateSettings({ calendar: { ...cal, workEnd: e.target.value } })} aria-label="Work ends" />
                                    </div>
                                    <p className="gl-hint">Load bars and Find a time use these hours.</p>
                                </div>
                            )}
                        </div>
                        <button type="button" className="tk-btn tk-btn-ghost" onClick={openPlanner}><CalendarCheck size={15} /> Plan week</button>
                        <button type="button" className="tk-btn tk-btn-primary" onClick={() => openCreate(addMinutes(startOfDay(anchor), Math.max(9 * 60, Math.ceil((now.getHours() * 60 + now.getMinutes()) / 30) * 30)), null)}>
                            <Plus size={16} /> New
                        </button>
                    </div>
                </header>

                <div className={`cl-body ${view === 'month' ? 'is-month' : ''}`}>
                    <main className="cl-main">
                        {(view === 'day' || view === 'week') && (
                            <TimeGrid
                                days={days}
                                {...model}
                                workStart={cal.workStart}
                                workEnd={cal.workEnd}
                                now={now}
                                onCreateRange={(s, e) => openCreate(s, e)}
                                onMoveItem={onMoveItem}
                                onResizeItem={onResizeItem}
                                onDropExternal={onDropExternal}
                                onItemClick={onItemClick}
                                onDayHeaderClick={openDay}
                                onDayMenu={(day, rect) => setDayMenu({ day, rect })}
                            />
                        )}
                        {view === 'month' && (
                            <MonthGrid days={days} anchor={anchor} {...model} onPickDay={openDay} onItemClick={onItemClick} onDropExternal={onDropExternal} />
                        )}
                        {view === 'agenda' && (
                            <AgendaList days={days} {...model} onItemClick={onItemClick} onPickDay={openDay} />
                        )}
                    </main>
                    <SidePanel
                        lateTasks={layers.tasks ? lateTasks : []}
                        openTasks={layers.tasks ? openTasks : []}
                        openSteps={layers.goals ? sideSteps : []}
                        nextUp={nextUp}
                        nearestGoal={nearestGoal}
                        showPlanPrompt={showPlanPrompt}
                        onPlanWeek={openPlanner}
                        onDismissPrompt={() => { write('calendar_plan_dismissed', weekKey); setPlanDismissed(weekKey); }}
                        onFindTime={(payload) => findTime(payload)}
                        onItemClick={onItemClick}
                    />
                </div>
            </div>

            {pop && pp && <ItemPopover rect={pop.rect} {...pp} onClose={() => setPop(null)} />}
            {dayMenu && (
                <ItemPopover
                    rect={dayMenu.rect}
                    title={format(dayMenu.day, 'EEEE, MMM d')}
                    color="slate"
                    lines={[]}
                    actions={[
                        { label: 'New here', icon: <Plus size={13} />, primary: true, onClick: () => openCreate(addMinutes(startOfDay(dayMenu.day), 9 * 60), addMinutes(startOfDay(dayMenu.day), 10 * 60)) },
                        {
                            label: (model.restByDay.get(dayKey(dayMenu.day)) || []).some(r => r.all_day) ? 'Make it a normal day' : 'Mark as rest day',
                            icon: <Moon size={13} />, onClick: () => toggleRestDay(dayMenu.day),
                        },
                        { label: 'Open day', icon: <ExternalLink size={13} />, onClick: () => openDay(dayMenu.day), hidden: view === 'day' },
                    ]}
                    onClose={() => setDayMenu(null)}
                />
            )}

            <ItemModal
                isOpen={Boolean(modal)}
                initial={modal?.initial}
                onClose={() => setModal(null)}
                onSave={saveItem}
                onDelete={() => deleteEvent(modal.initial.event, modal.initial.occurrence)}
            />
            <WeekPlanner
                isOpen={plannerOpen}
                onClose={() => setPlannerOpen(false)}
                lookBack={lookBack}
                candidates={plannerCandidates}
                placeAll={placeAll}
                onApply={applyPlacements}
            />
        </div>
    );
};

export default Calendar;
