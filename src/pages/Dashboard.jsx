import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { addDays, endOfDay, format, getDayOfYear, startOfDay } from 'date-fns';
import { ArrowRight, CheckCircle, Repeat, Settings2, StickyNote, Target, Timer, Leaf, Check } from '../components/icons';
import { useTasks } from '../context/TasksContext';
import { useGoals } from '../context/GoalsContext';
import { useTimerContext } from '../context/TimerContext';
import { useProfile } from '../context/ProfileContext';
import { useHabits } from '../context/HabitsContext';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import { noteService, captureToNote } from '../services/noteService';
import { calendarService } from '../services/calendarService';
import { readPref, writePref } from '../services/syncedStore';
import { CLOSED_KEY, markDayClosed, moveFocusToTomorrow } from '../services/dayRitual';
import { useSendStepToTasks } from '../components/goals/useSendStepToTasks';
import { articles } from '../data/articles';
import { getFocusProgress, completionsOnDay } from '../utils/taskInsights';
import { applyCalendarPrefs, expandEvents, taskBlock } from '../utils/calendarInsights';
import { goalStatus, isQuiet, daysSinceActivity, nextStepByGoal } from '../utils/goalInsights';
import {
    CARDS, buildDayStrip, dayKey, fmtMins, dayPhase, focusSuggestions, greetingFor, habitsDueNow, habitsForToday,
    moveCard, normalizeOrder, pickNow, PRESETS, presetSettings, SIDE_CARDS, rowGoalProgress, weekShowUp,
} from '../utils/dashboardInsights';
import {
    Card, CloseDay, DayStrip, FocusProgress, GoalSteps, HabitsToday, NowCard, QuickCapture, SoonRow, TodayThree, WellnessCorner,
} from '../components/dashboard/DashboardParts';
import '../components/tasks/tasks.css';
import '../components/goals/goals.css';
import '../components/dashboard/dashboard.css';

/*
 * Dashboard = "Today" (DASH-1). Answers "what should I do right now?" and changes
 * with the time of day: plan in the morning, do during the day, close in the evening.
 * Brief: docs/phase-one/briefs/dashboard.md
 */

const readJSON = readPref; // SYNC-2: wellness_checkin goes through syncedStore
const writeJSON = (k, v) => writePref(k, v, k === 'wellness_checkin' ? null : undefined);

const Dashboard = () => {
    const navigate = useNavigate();
    const { tasks, completions, addTask, deleteTask, updateTaskStatus, setTodayFocus, refreshTasks } = useTasks();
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
    const collapsed = settings.dashboardCollapsed || {};
    const cal = settings.calendar || {};

    const [now, setNow] = useState(() => new Date());
    const [events, setEvents] = useState([]);
    const [sessions, setSessions] = useState([]);
    const [openSteps, setOpenSteps] = useState([]);
    const [notes, setNotes] = useState([]);
    const [nowIndex, setNowIndex] = useState(0);
    const [editing, setEditing] = useState(false);
    const [closing, setClosing] = useState(false);
    const [pickerOpen, setPickerOpen] = useState(false);
    const [busyStep, setBusyStep] = useState(null);
    const [closedDay, setClosedDay] = useState(() => localStorage.getItem(CLOSED_KEY));
    const [checkin, setCheckinState] = useState(() => {
        const saved = readJSON('wellness_checkin', null);
        return saved?.day === dayKey() ? saved : { day: dayKey(), energy: null, stress: null };
    });

    // Keep "now" fresh (the strip, the Now card and the phase move with the clock).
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
            setSessions((ss || []).map(s => {
                const start = new Date(s.start_at);
                const end = s.end_at ? new Date(s.end_at) : new Date(start.getTime() + (Number(s.duration_minutes) || 0) * 60000);
                return { ...s, start, end };
            }).filter(s => (s.end - s.start) >= 5 * 60000));
            setOpenSteps(steps || []);
            setNotes((ns || []).filter(n => !n.trashed_at && !Number(n.archived) && !Number(n.inbox)).slice(0, 3));
        } catch (err) {
            console.error('Dashboard: failed to load the day', err);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { loadDay(); }, [loadDay, today]);

    /* ---------- Derived ---------- */

    const phase = dayPhase({ now, workEnd: cal.workEnd, windDown: settings.wellness?.windDown });
    const closedToday = closedDay === today;
    const focus = useMemo(() => getFocusProgress({ tasks, completions, now }), [tasks, completions, now]);
    const suggestions = useMemo(() => focusSuggestions(tasks, now), [tasks, now]);
    // Open tasks the picker cannot show (it lists the 5 most useful): drives the "Open tasks" button.
    const moreOpen = useMemo(() => Math.max(0, focusSuggestions(tasks, now, 9999).length - suggestions.length), [tasks, now, suggestions]);
    const todaysHabits = useMemo(() => habitsForToday(habits), [habits]);
    const todayEvents = useMemo(() => expandEvents(events, startOfDay(now), endOfDay(now)), [events, now]);
    const strip = useMemo(() => buildDayStrip({
        now,
        events: todayEvents,
        taskBlocks: tasks.filter(t => t.status !== 'completed').map(t => ({ ...t, ...taskBlock(t) })).filter(t => t.start && dayKey(t.start) === today),
        sessions,
        workStart: cal.workStart,
        workEnd: cal.workEnd,
    }), [now, todayEvents, tasks, sessions, cal.workStart, cal.workEnd, today]);
    // Today's picks that are already done: shown struck out at the bottom of What matters today.
    const doneFocus = useMemo(() => tasks.filter(t => t.status === 'completed' && t.focus_date === today), [tasks, today]);
    const dueToday = tasks.filter(t => t.status !== 'completed' && t.due_at && dayKey(new Date(t.due_at)) === today && !taskBlock(t) && !focus.open.some(f => f.id === t.id));
    const minutes = getTodayMinutes();
    const week = weekShowUp({ now, focusHistory, completions, habits, weekStartsOn: settings.general?.weekStartsOn === 0 ? 0 : 1 });

    const candidates = useMemo(() => pickNow({
        now, phase,
        timer: isActive ? { isActive, left: formatTime(timeLeft), taskTitle: linkedTask?.title } : null,
        events: todayEvents,
        focusOpen: focus.open,
        pendingCount: tasks.filter(t => t.status !== 'completed').length,
        habitsDue: habitsDueNow(todaysHabits, phase),
        closedToday,
        focusDoneCount: focus.done,
    }), [now, phase, isActive, timeLeft, formatTime, linkedTask, todayEvents, focus, tasks, todaysHabits, closedToday]);

    const goalRows = useMemo(() => {
        const next = nextStepByGoal(openSteps);
        return goals.filter(g => goalStatus(g) === 'active').slice(0, 3).map(g => {
            const step = next[g.id] || null;
            const linked = step?.task_id ? tasks.find(t => t.id === step.task_id) : null;
            return {
                goal: g, step, progress: rowGoalProgress(g),
                quiet: isQuiet(g, now), quietDays: daysSinceActivity(g, now),
                inToday: Boolean(linked && linked.focus_date === today && linked.status !== 'completed'),
            };
        });
    }, [goals, openSteps, tasks, now, today]);

    const article = articles.length ? articles[getDayOfYear(now) % articles.length] : null;

    /* ---------- Actions ---------- */

    const toast = (msg) => showToast?.(msg, 'success');
    const startFocus = (task) => navigate('/focus', { state: task ? { autoStart: true, taskId: task.id, taskTitle: task.title, timestamp: Date.now() } : { autoStart: true, timestamp: Date.now() } });
    const checkHabit = (h) => setHabitLog(h.id, new Date(), h.completedToday ? null : 'done');
    const pick = async (t) => { await setTodayFocus([t.id], true); };
    const completeTask = async (t) => { await updateTaskStatus(t.id, 'completed'); };
    const reopenTask = async (t) => { await updateTaskStatus(t.id, 'pending'); };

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
            const linked = taskId ? tasks.find(t => t.id === taskId) : null;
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
        const created = await addTask({ title: p.title, category: '', priority: 0, due_at: due }); // TASK-12: Inbox
        const short = p.title.length > 32 ? `${p.title.slice(0, 31)}…` : p.title;
        showToast?.(due ? `Planned: ${short}` : `Added to Inbox: ${short}. Plan it later in Tasks.`, 'success',
            { action: { label: 'Undo', onClick: () => deleteTask(created.id).then(refreshTasks) } });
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
        markDayClosed(today); // counts toward the Clean Close badge (MOM-2)
        setClosedDay(today);
        setClosing(false);
        setNowIndex(0);
    };

    // Customize
    const toggleCard = (id) => updateSettings({ dashboardWidgets: { ...widgets, [id]: widgets[id] === false } });
    const fold = (id) => updateSettings({ dashboardCollapsed: { ...collapsed, [id]: !collapsed[id] } });
    const applyPreset = (preset) => updateSettings({ ...presetSettings(preset), dashboardWidgets: { ...presetSettings(preset).dashboardWidgets, dayStrip: widgets.dayStrip !== false } });
    // DASH-3: two groups (beside the Now card, and below it). Moving happens inside a group.
    const sideIds = order.filter(id => SIDE_CARDS.includes(id));
    const belowIds = order.filter(id => !SIDE_CARDS.includes(id));
    const move = (id, dir) => {
        const side = SIDE_CARDS.includes(id);
        const moved = moveCard(side ? sideIds : belowIds, id, dir);
        updateSettings({ dashboardOrder: side ? [...moved, ...belowIds] : [...sideIds, ...moved] });
    };

    /* ---------- Cards ---------- */

    const shown = (ids) => (editing ? ids : ids.filter(id => widgets[id] !== false));
    const renderCard = (id, i, list) => {
        const summaries = {
            tasks: focus.total === 0 ? 'Nothing picked yet' : `${focus.done} of ${focus.total} done`,
            habits: todaysHabits.length === 0 ? 'None due today' : `${todaysHabits.filter(h => h.completedToday).length} of ${todaysHabits.length} checked in`,
            dailyProgress: `${fmtMins(minutes)} of ${fmtMins(Math.max(1, dailyGoalHours * 60))} focused`,
            goals: goalRows.length === 0 ? 'No active goals' : (goalRows[0].step ? `Next: ${goalRows[0].step.title}` : `${goalRows.length} active`),
            dailyArticle: checkin.energy && checkin.stress ? 'Checked in' : 'How are you right now?',
            notes: 'Capture a task or note',
        };
        const common = { id, editing, hidden: widgets[id] === false, summary: summaries[id], collapsed: collapsed[id], onFold: fold, first: i === 0, last: i === list.length - 1, onMove: move, onToggle: toggleCard };
        const title = CARDS.find(c => c.id === id)?.label;
        switch (id) {
            case 'tasks':
                return (
                    <Card key={id} {...common} title={title} icon={CheckCircle} className="is-tasks"
                        action={<button type="button" className="db-go" onClick={() => navigate('/tasks?focus=true')}>Tasks <ArrowRight size={13} /></button>}>
                        <TodayThree progress={focus} suggestions={suggestions} moreOpen={moreOpen} doneTasks={doneFocus} onReopen={reopenTask} onComplete={completeTask} onFocus={startFocus} onPick={pick}
                            onOpenTasks={() => navigate('/tasks')} pickerOpen={pickerOpen} setPickerOpen={setPickerOpen} />
                    </Card>
                );
            case 'habits':
                return (
                    <Card key={id} {...common} title={title} icon={Repeat}
                        action={<button type="button" className="db-go" onClick={() => navigate('/habits')}>Habits <ArrowRight size={13} /></button>}>
                        <HabitsToday habits={todaysHabits} onCheck={checkHabit} onOpen={() => navigate('/habits')} />
                    </Card>
                );
            case 'dailyProgress':
                return (
                    <Card key={id} {...common} title={title} icon={Timer}>
                        <FocusProgress minutes={minutes} goalHours={dailyGoalHours} onSetGoal={setDailyGoalHours} week={week} />
                    </Card>
                );
            case 'goals':
                return (
                    <Card key={id} {...common} title={title} icon={Target}
                        action={<button type="button" className="db-go" onClick={() => navigate('/goals')}>Goals <ArrowRight size={13} /></button>}>
                        <GoalSteps goals={goalRows} busyId={busyStep} onDoToday={doStepToday} onOpen={(g) => navigate(`/goals/${g.id}`)} onOpenAll={() => navigate('/goals')} />
                    </Card>
                );
            case 'dailyArticle':
                return (
                    <Card key={id} {...common} title={title} icon={Leaf}
                        action={<button type="button" className="db-go" onClick={() => navigate('/wellness')}>Wellness <ArrowRight size={13} /></button>}>
                        <WellnessCorner checkin={checkin} onCheckin={setCheckin} article={article}
                            onOpenArticle={() => navigate(`/wellness?articleId=${article.id}`)}
                            onOpenWellness={(q) => navigate(`/wellness${q ? `?${q}` : ''}`)} />
                    </Card>
                );
            case 'notes':
                return (
                    <Card key={id} {...common} title={title} icon={StickyNote}>
                        <QuickCapture notes={notes} onAddTask={addFromCapture} onAddNote={async (t) => { await addNote(t); }}
                            onOpenNotes={(n) => navigate(n?.id ? `/notes?note=${n.id}` : '/notes')} />
                    </Card>
                );
            default:
                return null;
        }
    };

    const doneToday = completionsOnDay(completions, now);

    return (
        <div className={`db-page is-${phase}`}>
            <div className="db-bar">
                {editing ? (
                    <>
                        <span className="db-sub">Pick a layout, or move and hide cards yourself. Saves right away.</span>
                        <span className="db-presets" role="group" aria-label="Layouts">
                            {PRESETS.map(pr => <button key={pr.id} type="button" className="db-preset" title={pr.hint} onClick={() => applyPreset(pr)}>{pr.label}</button>)}
                        </span>
                        <label className="db-toggle">
                            <input type="checkbox" checked={widgets.dayStrip !== false} onChange={() => toggleCard('dayStrip')} /> Show the day timeline
                        </label>
                        <button type="button" className="tk-btn tk-btn-primary" onClick={() => setEditing(false)}><Check size={15} /> Done</button>
                    </>
                ) : (
                    <button type="button" className="db-link is-muted" onClick={() => setEditing(true)}><Settings2 size={14} /> Customize</button>
                )}
            </div>

            {/* DASH-3: two independent columns, so a tall card never leaves a hole beside a short one.
                Left (wide): the Now card with the timeline, then capture and progress.
                Right: What matters today, Habits, Goals, Wellness. Under 900 px: Now, right cards, left cards. */}
            <div className="db-cols">
                <div className="db-col db-left">
                    <NowCard
                        phase={phase}
                        greeting={greetingFor(now)}
                        name={profile.name?.trim().split(/\s+/)[0]}
                        mission={profile.mission}
                        date={format(now, 'EEEE, MMMM d')}
                        candidates={candidates}
                        index={nowIndex}
                        onNext={() => setNowIndex(i => i + 1)}
                        onAction={onNowAction}
                        strip={strip}
                        editing={editing}
                    >
                        {widgets.dayStrip !== false && (
                            <DayStrip strip={strip} allDay={todayEvents.filter(e => e.allDay)} dueToday={dueToday}
                                onFree={() => startFocus(null)} onOpenCalendar={() => navigate(`/calendar?day=${today}`)} onOpenTasks={() => navigate('/tasks')} />
                        )}
                    </NowCard>
                    {shown(belowIds).map((id, i, list) => renderCard(id, i, list))}
                </div>
                <div className="db-col db-right">
                    {shown(sideIds).map((id, i, list) => renderCard(id, i, list))}
                </div>
            </div>

            <SoonRow />

            {closing && (
                <CloseDay
                    doneTasks={doneToday}
                    habitsDone={habits.filter(h => h.completedToday)}
                    minutes={minutes}
                    openFocus={focus.open}
                    onMove={moveToTomorrow}
                    onFinish={finishDay}
                    onDiary={() => { finishDay(); navigate('/diary?new=evening'); }}
                    onClose={() => setClosing(false)}
                />
            )}
        </div>
    );
};

export default Dashboard;
