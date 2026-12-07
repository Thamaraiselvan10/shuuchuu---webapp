// MIRRORS src/pages/Calendar.jsx @ 114133f
// WEB-ONLY. Everything Calendar.jsx knows (model build, scheduling, find a time, recurrence delete, rest days, week planner data,
// quick add) without its markup. Same services, same storage keys (calendar_view, calendar_create_kind, calendar_quick_kind,
// calendar_plan_dismissed), no new keys. The phone UI (index.jsx and friends) only renders this.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
    addDays, addMinutes, addWeeks, differenceInCalendarDays, differenceInMinutes, format, isSameDay, isToday, isValid, parseISO,
    startOfDay, startOfWeek, subWeeks,
} from 'date-fns';
import { useTasks } from '../../../../context/TasksContext';
import { useGoals } from '../../../../context/GoalsContext';
import { useHabits } from '../../../../context/HabitsContext';
import { useSettings } from '../../../../context/SettingsContext';
import { useToast } from '../../../../context/ToastContext';
import { deleteWithUndo } from '../../../../utils/undo';
import { calendarService } from '../../../../services/calendarService';
import { readPref, writePref } from '../../../../services/syncedStore';
import { sessionService } from '../../../../services/sessionService';
import { noteService } from '../../../../services/noteService';
import { useSendStepToTasks } from '../../../../components/goals/useSendStepToTasks';
import { indianHolidays } from '../../../../data/indianHolidays';
import { NOTE_TEMPLATES } from '../../../../data/noteTemplates';
import { goalStatus } from '../../../../utils/goalInsights';
import { isScheduledOn, logMap } from '../../../../utils/habitInsights';
import {
    WEEK, applyCalendarPrefs, dayKey, dayLoad, describeParsed, expandEvents, findSlot, fmtRange, freshStartLabel,
    parseQuickAdd, plural, restForDay, taskBlock, taskMinutes, toDate,
} from '../../../../utils/calendarInsights';
import { useActionSheet } from '../../components/ActionSheet';

export const LAYERS = [
    { id: 'events', label: 'Events' },
    { id: 'tasks', label: 'Tasks' },
    { id: 'goals', label: 'Goals' },
    { id: 'habits', label: 'Habits' },
    { id: 'focus', label: 'Focus sessions' },
    { id: 'holidays', label: 'Holidays' },
];
export const VIEWS = ['day', '3day', 'week', 'agenda'];
const DESKTOP_VIEWS = ['day', 'week', 'month', 'agenda']; // values calendar_view may hold; '3day' is phone-only and never written
const ALLDAY_ORDER = { target: 0, milestone: 1, due: 2, step: 3, event: 4, habits: 5 };
const pushTo = (map, key, item) => { if (!map.has(key)) map.set(key, []); map.get(key).push(item); };

export const weekOf = (d) => {
    const s = startOfWeek(d, WEEK);
    return Array.from({ length: 7 }, (_, i) => addDays(s, i));
};

export function useCalendarModel({ extraDays = [] } = {}) {
    const navigate = useNavigate();
    const { showToast } = useToast();
    const { choose } = useActionSheet();
    const { settings, updateSettings } = useSettings();
    applyCalendarPrefs(settings.general);
    const cal = settings.calendar;
    const layers = cal.layers;
    const { tasks, updateTask, updateTaskStatus, addTask } = useTasks();
    const { goals, getAllMilestones, getStepsDoneSince, refreshGoals } = useGoals();
    const { habits } = useHabits();
    const sendStep = useSendStepToTasks();

    const [params, setParams] = useSearchParams();
    const [view, setView] = useState(() => {
        const q = params.get('view');
        if (VIEWS.includes(q)) return q;
        const saved = readPref('calendar_view', 'day');
        return ['day', 'week', 'agenda'].includes(saved) ? saved : 'day';
    });
    const [anchor, setAnchor] = useState(() => {
        const d = params.get('day') ? parseISO(params.get('day')) : null;
        return d && isValid(d) ? d : new Date();
    });
    const [planRequested, setPlanRequested] = useState(() => params.get('plan') === '1');
    // Deep links: /calendar?day=YYYY-MM-DD opens that day, /calendar?plan=1 opens the week planner. Consumed once, then cleared.
    useEffect(() => {
        const day = params.get('day');
        const plan = params.get('plan');
        if (!day && !plan) return;
        if (day) {
            const d = parseISO(day);
            if (isValid(d)) { setAnchor(d); setView('day'); }
        }
        if (plan === '1') setPlanRequested(true);
        setParams({}, { replace: true });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [params]);

    const [now, setNow] = useState(() => new Date());
    const [events, setEvents] = useState([]);
    const [rest, setRest] = useState([]);
    const [milestones, setMilestones] = useState([]);
    const [datedSteps, setDatedSteps] = useState([]);
    const [openSteps, setOpenSteps] = useState([]);
    const [sessions, setSessions] = useState([]);
    const [lookBack, setLookBack] = useState({ tasksDone: 0, focusMinutes: 0, stepsDone: 0 });
    const [quick, setQuick] = useState('');
    const [quickKind, setQuickKind] = useState(() => readPref('calendar_quick_kind', 'event'));
    const [planDismissed, setPlanDismissed] = useState(() => readPref('calendar_plan_dismissed', null));

    useEffect(() => { if (DESKTOP_VIEWS.includes(view)) writePref('calendar_view', view); }, [view]);
    useEffect(() => writePref('calendar_quick_kind', quickKind), [quickKind]);
    useEffect(() => { const t = setInterval(() => setNow(new Date()), 60 * 1000); return () => clearInterval(t); }, []);

    /* ---------- Range ---------- */

    // The days the grid shows.
    const days = useMemo(() => {
        if (view === 'day') return [startOfDay(anchor)];
        if (view === '3day') return [0, 1, 2].map((i) => addDays(startOfDay(anchor), i));
        if (view === 'week') return weekOf(anchor);
        return Array.from({ length: 14 }, (_, i) => addDays(startOfDay(anchor), i));
    }, [view, anchor]);
    // Data is built for the shown days, the week strip's week and any extra days (month sheet).
    const modelDays = useMemo(() => {
        const byKey = new Map();
        [...days, ...weekOf(anchor), ...extraDays].forEach((d) => byKey.set(dayKey(d), startOfDay(d)));
        return [...byKey.values()].sort((a, b) => a - b);
    }, [days, anchor, extraDays]);
    const rangeStart = startOfDay(modelDays[0]);
    const rangeEnd = addDays(startOfDay(modelDays[modelDays.length - 1]), 1);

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
        calendarService.getFocusSessions(rangeStart.toISOString(), rangeEnd.toISOString()).then((r) => setSessions(r || []));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rangeStart.getTime(), rangeEnd.getTime(), tasks]);

    const goalsById = useMemo(() => Object.fromEntries(goals.map((g) => [g.id, g])), [goals]);
    const holidayMap = useMemo(() => new Map(indianHolidays.map((h) => [h.date, h.title])), []);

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
                        tooltip: late ? `Needs a new date: ${t.title}.` : `Due: ${t.title}`,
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
                if ((Number(s.duration_minutes) || 0) < 5) continue; // accidental starts are noise
                pushTo(sessionsByDay, dayKey(st), { id: s.id, start: st, minutes: Number(s.duration_minutes) || 0, task_title: s.task_title, task_id: s.task_id });
            }
        }

        const habitLogs = layers.habits ? habits.map((h) => ({ h, map: logMap(h) })) : [];
        for (const d of modelDays) {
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
                    const done = dots.filter((x) => x.done).length;
                    const past = d <= today0;
                    pushTo(allDayByDay, k, {
                        id: `h-${k}`, kind: 'habits', title: 'Habits', short: `${done}/${dots.length}`,
                        label: past ? `${done} of ${plural(dots.length, 'habit')}` : plural(dots.length, 'habit'),
                        tooltip: past ? `Habits: ${done} of ${dots.length} done` : `${plural(dots.length, 'habit')} scheduled`,
                        color: 'teal', allDay: true, done: past && done === dots.length, start: d, end: d, ref: { dots, day: d },
                    });
                }
            }

            const busy = (timedByDay.get(k) || []).filter((it) => it.kind === 'task' || it.kind === 'event');
            loadByDay.set(k, dayLoad({ day: d, busy, rest, workStart: cal.workStart, workEnd: cal.workEnd }));
            const ad = allDayByDay.get(k);
            if (ad) ad.sort((a, b) => (ALLDAY_ORDER[a.kind] ?? 9) - (ALLDAY_ORDER[b.kind] ?? 9));
            timedByDay.get(k)?.sort((a, b) => a.start - b.start || a.end - b.end);
        }
        return { timedByDay, allDayByDay, sessionsByDay, restByDay, loadByDay, holidaysByDay, freshByDay, habitDotsByDay };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tasks, events, milestones, datedSteps, sessions, rest, habits, goals, modelDays, layers, cal.workStart, cal.workEnd, now]);

    /* ---------- Unscheduled / next up ---------- */

    const today0 = startOfDay(now);
    const isPlanned = (t) => { const s = toDate(t.planned_start); return s && s >= today0; };
    const lateTasks = useMemo(() => tasks
        .filter((t) => t.status !== 'completed' && toDate(t.due_at) && toDate(t.due_at) < today0 && !isPlanned(t))
        .slice(0, 10), [tasks, today0]); // eslint-disable-line react-hooks/exhaustive-deps
    const openTasks = useMemo(() => tasks
        .filter((t) => t.status !== 'completed' && !isPlanned(t) && !(toDate(t.due_at) && toDate(t.due_at) < today0))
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
        .filter((g) => goalStatus(g) === 'active' && toDate(g.deadline) && toDate(g.deadline) >= today0)
        .sort((a, b) => toDate(a.deadline) - toDate(b.deadline))[0] || null, [goals, today0]); // eslint-disable-line react-hooks/exhaustive-deps

    const weekKey = dayKey(startOfWeek(now, WEEK));
    const showPlanPrompt = [0, 1].includes(now.getDay()) && planDismissed !== weekKey;
    const dismissPlanPrompt = () => { writePref('calendar_plan_dismissed', weekKey); setPlanDismissed(weekKey); };

    /* ---------- Scheduling ---------- */

    const busyAhead = (n = 14, extra = []) => {
        const from = startOfDay(now);
        const to = addDays(from, n);
        const out = [...extra];
        tasks.forEach((t) => { const b = taskBlock(t); if (b && b.end > from && b.start < to && t.status !== 'completed') out.push(b); });
        expandEvents(events, from, to).forEach((o) => { if (!o.allDay) out.push({ start: o.start, end: o.end }); });
        return out;
    };

    const scheduleTask = async (task, start, minutes, { quiet = false } = {}) => {
        const prev = { planned_start: task.planned_start || null, planned_minutes: task.planned_minutes || null, due_at: task.due_at || null };
        const mins = minutes || taskMinutes(task);
        const updates = { planned_start: start.toISOString(), planned_minutes: mins };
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
        ? { task: tasks.find((t) => t.id === payload.id) }
        : { step: openSteps.find((s) => s.id === payload.id) });

    const findTime = async (payload, { day } = {}) => {
        const { task, step } = resolvePayload(payload);
        if (!task && !step) return;
        const minutes = task ? taskMinutes(task) : (step.estimate_minutes || 30);
        const from = day ? (isToday(day) ? now : startOfDay(day)) : now;
        const slot = findSlot({ minutes, busy: busyAhead(day ? differenceInCalendarDays(day, now) + 2 : 14), rest, workStart: cal.workStart, workEnd: cal.workEnd, from, days: day ? 1 : 14 });
        if (!slot) {
            showToast(day ? 'No free slot that day. Try another day or pick a time.' : 'No free slot in the next two weeks.', 'info');
            return;
        }
        if (task) await scheduleTask(task, slot.start, minutes);
        else await scheduleStep(step, slot.start, minutes);
        if (!days.some((d) => isSameDay(d, slot.start))) setAnchor(slot.start);
    };

    /** The touch replacement for dragging from "To plan": the person picked a day and a time. */
    const scheduleAt = async (payload, start) => {
        const { task, step } = resolvePayload(payload);
        if (task) await scheduleTask(task, start);
        else if (step) await scheduleStep(step, start);
        if (!days.some((d) => isSameDay(d, start))) setAnchor(start);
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

    /** `modal` is the ItemModal's `initial` (see ItemModal). */
    const saveItem = async (data, modalInitial) => {
        const editingEvent = modalInitial?.event;
        if (editingEvent) {
            const occ = modalInitial.occurrence;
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
        writePref('calendar_create_kind', data.kind);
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

    /** Returns { openCreate } when the text has no date and the create sheet should open with a title. */
    const submitQuick = async () => {
        const text = quick.trim();
        if (!text) return null;
        const p = parseQuickAdd(text, new Date());
        if (!p.title) return null;
        setQuick('');
        if (quickKind === 'event') {
            if (!p.date) return { openCreate: { start: addMinutes(startOfDay(now), 9 * 60), end: addMinutes(startOfDay(now), 10 * 60), kind: 'event', title: p.title } };
            const start = p.start || startOfDay(p.date);
            const end = p.start ? addMinutes(p.start, p.duration || 60) : addMinutes(startOfDay(p.date), 23 * 60 + 59);
            await calendarService.createEvent({ title: p.title, start_at: start.toISOString(), end_at: end.toISOString(), all_day: !p.start, repeat: p.repeat });
            await loadStatic();
            showToast(`Event added: ${p.title} · ${describeParsed(p)}`, 'success');
            if (!days.some((d) => isSameDay(d, start))) setAnchor(start);
        } else {
            await addTask({
                title: p.title, category: 'Inbox', priority: 1,
                planned_start: p.start ? p.start.toISOString() : null,
                planned_minutes: p.start ? (p.duration || 30) : null,
                estimated_minutes: p.duration || 0,
                due_at: !p.start && p.date ? new Date(`${dayKey(p.date)}T23:59:00`).toISOString() : null,
            });
            showToast(p.start ? `Task planned: ${describeParsed(p)}` : p.date ? `Task due ${format(p.date, 'EEE MMM d')}. Plan it from "To plan".` : 'Task added to "To plan".', 'success');
            if (p.start && !days.some((d) => isSameDay(d, p.start))) setAnchor(p.start);
        }
        return null;
    };

    /* ---------- Rest days ---------- */

    const removeRest = async (ids, message) => {
        const captured = await calendarService.captureRest(ids);
        await deleteWithUndo({
            message,
            remove: async () => { await Promise.all(ids.map((id) => calendarService.deleteRest(id))); await loadStatic(); },
            restore: async () => { await calendarService.restoreCaptured(captured); await loadStatic(); },
        });
    };

    const toggleRestDay = async (day) => {
        const k = dayKey(day);
        const existing = (model.restByDay.get(k) || []).filter((r) => r.all_day);
        if (existing.length) {
            await removeRest(existing.map((r) => r.id), `${format(day, 'EEEE')} is a normal day again.`);
            return;
        }
        await calendarService.addRest({ start_at: startOfDay(day).toISOString(), end_at: addDays(startOfDay(day), 1).toISOString(), all_day: true, label: 'Rest day' });
        showToast(`${format(day, 'EEEE')} is a rest day. Nothing will be suggested there.`, 'success');
        await loadStatic();
    };

    /* ---------- Week planner ---------- */

    const loadLookBack = async () => {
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
            stepsDone: (steps || []).filter((s) => s.done_at < thisWeek.toISOString()).length,
        });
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
            .map((t) => ({ key: `task-${t.id}`, type: 'task', id: t.id, title: t.title, color: 'blue', meta: t.due_at ? `Task · due ${format(new Date(t.due_at), 'EEE MMM d')}` : `Task · ${t.category || 'Inbox'}`, minutes: taskMinutes(t) }));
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
                const t = tasks.find((x) => x.id === rock.id);
                if (t) await scheduleTask(t, slot.start, minutes, { quiet: true });
            } else {
                const s = openSteps.find((x) => x.id === rock.id);
                if (s) await scheduleStep(s, slot.start, minutes, { quiet: true });
            }
        }
        writePref('calendar_plan_dismissed', weekKey);
        setPlanDismissed(weekKey);
        showToast(`${placements.length} big rock${placements.length === 1 ? '' : 's'} on your calendar. The rest fits around them.`, 'success');
    };

    /* ---------- Deleting events: recurrence variants through an action sheet ---------- */

    const deleteWholeEvent = async (ev, message) => {
        const captured = await calendarService.captureEvent(ev.id);
        await deleteWithUndo({
            message,
            remove: async () => { await calendarService.deleteEvent(ev.id); await loadStatic(); },
            restore: async () => { await calendarService.restoreCaptured(captured); await loadStatic(); },
        });
    };

    const deleteOneOccurrence = async (ev, day) => {
        const before = ev.exdates || null;
        await deleteWithUndo({
            message: `Removed ${format(parseISO(day), 'EEE, MMM d')} from "${ev.title}".`,
            remove: async () => { await calendarService.skipOccurrence(ev, day); await loadStatic(); },
            restore: async () => { await calendarService.updateEvent(ev.id, { exdates: before }); await loadStatic(); },
        });
    };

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
        await choose({
            title: `Delete “${ev.title}”?`,
            message: 'This event repeats. Choose what to remove.',
            cancelLabel: 'Keep it',
            actions: [
                { label: 'This event', onSelect: () => deleteOneOccurrence(ev, day) },
                { label: 'This and following', hidden: isFirst, onSelect: () => deleteFollowing(ev, day) },
                { label: 'All events', danger: true, onSelect: () => deleteWholeEvent(ev, 'All events in the series deleted.') },
            ],
        });
    };

    /* ---------- Item actions ---------- */

    const focusedMinutes = (taskId) => sessionService.minutesForTask(taskId);

    /** Meeting notes for an event (NOTE-3): opens existing linked notes or makes one from the template. */
    const takeNotes = async (ev, day) => {
        const existing = await noteService.notesFor('event', ev.id);
        const title = `${ev.title} · ${format(day, 'MMM d')}`;
        const same = existing.find((n) => n.title === title);
        if (same) { navigate(`/notes?note=${same.id}`); return; }
        const tpl = NOTE_TEMPLATES.find((t) => t.id === 'meeting');
        const id = await noteService.createLinked({ title, content: tpl.html, targetType: 'event', targetId: ev.id });
        navigate(`/notes?note=${id}`);
    };

    const startFocus = async (task) => {
        if (task.status === 'pending') await updateTaskStatus(task.id, 'progress');
        navigate('/focus', { state: { autoStart: true, taskId: task.id, taskTitle: task.title, timestamp: Date.now() } });
    };

    /* ---------- Navigation ---------- */

    const step = (dir) => setAnchor((a) => (view === 'day' ? addDays(a, dir) : view === '3day' ? addDays(a, 3 * dir) : view === 'week' ? addWeeks(a, dir) : addDays(a, 14 * dir)));
    const openDay = (d) => { setAnchor(d); setView('day'); };
    const setLayer = (id, on) => updateSettings({ calendar: { ...cal, layers: { ...layers, [id]: on } } });
    const setWorkHours = (patch) => updateSettings({ calendar: { ...cal, ...patch } });

    return {
        // state
        view, setView, anchor, setAnchor, now, days, model, cal, layers, quick, setQuick, quickKind, setQuickKind,
        planRequested, clearPlanRequest: () => setPlanRequested(false),
        // lists
        lateTasks, openTasks, sideSteps, nextUp, nearestGoal, showPlanPrompt, dismissPlanPrompt, openSteps,
        // actions
        scheduleTask, scheduleStep, findTime, scheduleAt, onMoveItem, onResizeItem, saveItem, submitQuick, toggleRestDay, removeRest,
        loadLookBack, lookBack, plannerCandidates, placeAll, applyPlacements,
        deleteEvent, takeNotes, startFocus, focusedMinutes, updateTask, updateTaskStatus,
        step, openDay, setLayer, setWorkHours, parseQuickAdd,
        navigate,
    };
}
