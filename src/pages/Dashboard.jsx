import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { addDays, endOfDay, format, getDayOfYear, startOfDay } from 'date-fns';
import { ArrowRight, CheckCircle, Repeat, Settings2, Target, Check } from '../components/icons';
import { useTasks } from '../context/TasksContext';
import { useGoals } from '../context/GoalsContext';
import { useTimerContext } from '../context/TimerContext';
import { useProfile } from '../context/ProfileContext';
import { useHabits } from '../context/HabitsContext';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import { noteService, captureToNote } from '../services/noteService';
import { calendarService } from '../services/calendarService';
import { CLOSED_KEY, markDayClosed, moveFocusToTomorrow } from '../services/dayRitual';
import { useSendStepToTasks } from '../components/goals/useSendStepToTasks';
import { articles } from '../data/articles';
import { getFocusProgress, completionsOnDay } from '../utils/taskInsights';
import { applyCalendarPrefs, expandEvents, taskBlock, PREFS } from '../utils/calendarInsights';
import { SKY_PHASES, dayArc, skyPhase } from '../utils/daySky';
import { useAmbientMotion } from '../hooks/useAmbientMotion';
import { goalStatus, isQuiet, daysSinceActivity, nextStepByGoal } from '../utils/goalInsights';
import {
    CARDS, buildDayStrip, dayKey, dayPhase, focusSuggestions, greetingFor, habitsDueNow, habitsForToday,
    moveCard, normalizeOrder, pickNow, PRESETS, presetSettings, rowGoalProgress, weekShowUp,
} from '../utils/dashboardInsights';
import {
    Card, CloseDay, DayStrip, GoalSteps, HabitsToday, HeroCapture, NowCard, SoonRow, TodayThree, TodaySuggestion,
} from '../components/dashboard/DashboardParts';
import { TodayGlance } from '../components/dashboard/TodayGlance';
import '../components/tasks/tasks.css';
import '../components/goals/goals.css';
import '../components/dashboard/dashboard.css';

/*
 * Dashboard = "Today" (DASH-1). Answers "what should I do right now?" and changes
 * with the time of day: plan in the morning, do during the day, close in the evening.
 * DASH-4 Living sky: a full-width hero (sky scene, your why, Now card, Customize; on its ground band the
 * day timeline, then one row: the quick capture field on the left, "Today at a glance" on the right),
 * then three cards in one row (What matters today, Habits due today, Goal next steps).
 * Briefs: docs/phase-one/briefs/dashboard.md, docs/phase-one/briefs/dashboard-living-sky.md
 */

const Dashboard = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const { tasks, completions, addTask, deleteTask, updateTaskStatus, setTodayFocus, refreshTasks } = useTasks();
    const { goals, getOpenSteps } = useGoals();
    const { isActive, mode: timerMode, timeLeft, formatTime, linkedTask, getTodayMinutes, dailyGoalHours, setDailyGoalHours, focusHistory } = useTimerContext();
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
    const [nowIndex, setNowIndex] = useState(0);
    const [editing, setEditing] = useState(false);
    const [closing, setClosing] = useState(false);
    const [pickerOpen, setPickerOpen] = useState(false);
    const [busyStep, setBusyStep] = useState(null);
    const [closedDay, setClosedDay] = useState(() => localStorage.getItem(CLOSED_KEY));

    // Keep "now" fresh (the strip, the Now card and the phase move with the clock).
    useEffect(() => {
        const t = setInterval(() => setNow(new Date()), 60 * 1000);
        return () => clearInterval(t);
    }, []);
    const today = dayKey(now);

    // Today's focus sessions (pomodoro_sessions) for the day strip, which drops the ones under 5 minutes (see `strip` below).
    const loadSessions = useCallback(async () => {
        const from = startOfDay(new Date());
        const to = addDays(from, 1);
        try {
            const ss = await calendarService.getFocusSessions(from.toISOString(), to.toISOString());
            setSessions((ss || []).map(s => {
                const start = new Date(s.start_at);
                const end = s.end_at ? new Date(s.end_at) : new Date(start.getTime() + (Number(s.duration_minutes) || 0) * 60000);
                return { ...s, start, end };
            }));
        } catch (err) {
            console.error('Dashboard: failed to load focus sessions', err);
        }
    }, []);

    const loadDay = useCallback(async () => {
        try {
            const [ev, steps] = await Promise.all([
                calendarService.getEvents(),
                getOpenSteps(),
                loadSessions(),
            ]);
            setEvents(ev || []);
            setOpenSteps(steps || []);
        } catch (err) {
            console.error('Dashboard: failed to load the day', err);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [loadSessions]);
    useEffect(() => { loadDay(); }, [loadDay, today]);

    // DASH-4 P4: a focus session that ends while Today is open shows up in the list (and the strip)
    // right away. The signal is the timer leaving running/paused (finished, stopped or ended early);
    // TimerContext writes the pomodoro_sessions row first, and the main process answers in order.
    const prevMode = useRef(timerMode);
    useEffect(() => {
        const was = prevMode.current;
        prevMode.current = timerMode;
        if ((was === 'running' || was === 'paused') && timerMode !== 'running' && timerMode !== 'paused') loadSessions();
    }, [timerMode, loadSessions]);

    /* ---------- Derived ---------- */

    const phase = dayPhase({ now, workEnd: cal.workEnd, workStart: cal.workStart });
    const closedToday = closedDay === today;
    // DASH-4: Living sky. The sky follows the clock; the sun or moon follows your working hours.
    let sky = skyPhase(now);
    // Dev-only phase preview: #/?sky=dawn|day|dusk|night shows that sky (for screenshots and design checks).
    // Guarded by import.meta.env.DEV, so a built app always follows the clock.
    if (import.meta.env.DEV) {
        const q = new URLSearchParams(location.search).get('sky');
        if (SKY_PHASES.includes(q)) sky = q;
    }
    const realArc = useMemo(() => dayArc({ now, workStart: cal.workStart, workEnd: cal.workEnd, hour12: PREFS.hour12 }),
        // PREFS.hour12 is set by applyCalendarPrefs from settings.general above.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [now, cal.workStart, cal.workEnd, PREFS.hour12]);
    // Dev-only too: &arc=0..1 puts the sun at that point of the working-hours arc (track shown).
    const devArc = import.meta.env.DEV ? new URLSearchParams(location.search).get('arc') : null;
    const arc = useMemo(() => {
        if (!import.meta.env.DEV || (sky === skyPhase(now) && devArc == null)) return realArc;
        const p = devArc != null && Number.isFinite(Number(devArc)) ? Math.min(1, Math.max(0, Number(devArc))) : realArc.p;
        return { ...realArc, p, inWork: devArc != null ? true : realArc.inWork, body: sky === 'night' ? 'moon' : 'sun' };
    }, [realArc, sky, now, devArc]);
    const still = useAmbientMotion({ focusRunning: isActive });
    const focus = useMemo(() => getFocusProgress({ tasks, completions, now }), [tasks, completions, now]);
    const suggestions = useMemo(() => focusSuggestions(tasks, now), [tasks, now]);
    // Open tasks the picker cannot show (it lists the 5 most useful): drives the "Open tasks" button.
    const moreOpen = useMemo(() => Math.max(0, focusSuggestions(tasks, now, 9999).length - suggestions.length), [tasks, now, suggestions]);
    const todaysHabits = useMemo(() => habitsForToday(habits), [habits]);
    // The strip leaves out slivers under 5 minutes.
    const stripSessions = useMemo(() => sessions.filter(s => (s.end - s.start) >= 5 * 60000), [sessions]);
    const todayEvents = useMemo(() => expandEvents(events, startOfDay(now), endOfDay(now)), [events, now]);
    const strip = useMemo(() => buildDayStrip({
        now,
        events: todayEvents,
        taskBlocks: tasks.filter(t => t.status !== 'completed').map(t => ({ ...t, ...taskBlock(t) })).filter(t => t.start && dayKey(t.start) === today),
        sessions: stripSessions,
        workStart: cal.workStart,
        workEnd: cal.workEnd,
    }), [now, todayEvents, tasks, stripSessions, cal.workStart, cal.workEnd, today]);
    // Today's picks that are already done: shown struck out at the bottom of What matters today.
    const doneFocus = useMemo(() => tasks.filter(t => t.status === 'completed' && t.focus_date === today), [tasks, today]);
    const dueToday = tasks.filter(t => t.status !== 'completed' && t.due_at && dayKey(new Date(t.due_at)) === today && !taskBlock(t) && !focus.open.some(f => f.id === t.id));
    const minutes = getTodayMinutes();
    // DASH-4 P4: the focus week (only days with focus) for the seven circles inside the focus stat.
    const week = useMemo(() => {
        const w = weekShowUp({ now, focusHistory, weekStartsOn: settings.general?.weekStartsOn === 0 ? 0 : 1 });
        if (minutes <= 0) return w;
        const days = w.days.map(d => (d.isToday ? { ...d, showed: true } : d));
        return { ...w, days, count: days.filter(d => d.showed).length };
    }, [now, focusHistory, settings.general?.weekStartsOn, minutes]);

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
        showToast?.('Saved to your Notes inbox.', 'success', { action: { label: 'Open Notes', onClick: () => navigate('/notes') } });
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
    // Presets choose cards only: the day timeline and the glance row keep their own toggles.
    const applyPreset = (preset) => updateSettings({ ...presetSettings(preset), dashboardWidgets: { ...presetSettings(preset).dashboardWidgets, dayStrip: widgets.dayStrip !== false, glance: widgets.glance !== false, dailyArticle: widgets.dailyArticle !== false, soon: widgets.soon === true } });
    const showSuggestion = widgets.dailyArticle !== false;
    const showGlance = widgets.glance !== false;

    // DASH-4 P3: a glance tile opens what it counts. A card on this page is unfolded and scrolled
    // into view (next frame, after the unfold renders); a hidden card sends you to its section.
    const openFromGlance = (id) => {
        if (id === 'focus') return navigate('/focus');
        if (widgets[id] === false) return navigate(id === 'tasks' ? '/tasks?focus=true' : '/habits');
        if (collapsed[id]) updateSettings({ dashboardCollapsed: { ...collapsed, [id]: false } });
        if (id === 'tasks' && focus.total === 0) setPickerOpen(true);
        const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        requestAnimationFrame(() => {
            document.querySelector(`[data-card="${id}"]`)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
        });
        return undefined;
    };
    // DASH-4 P4: one ordered, wrapping grid; Customize moves a card left or right in the saved order.
    const move = (id, dir) => updateSettings({ dashboardOrder: moveCard(order, id, dir) });

    /* ---------- Cards ---------- */

    const shown = (ids) => (editing ? ids : ids.filter(id => widgets[id] !== false));
    const renderCard = (id, i, list) => {
        const summaries = {
            tasks: focus.total === 0 ? 'Nothing picked yet' : `${focus.done} of ${focus.total} done`,
            habits: todaysHabits.length === 0 ? 'None due today' : `${todaysHabits.filter(h => h.completedToday).length} of ${todaysHabits.length} checked in`,
            goals: goalRows.length === 0 ? 'No active goals yet' : (goalRows[0].step ? `Next: ${goalRows[0].step.title}` : `${goalRows.length} active`),
        };
        const common = { id, editing, hidden: widgets[id] === false, summary: summaries[id], collapsed: collapsed[id], onFold: fold, first: i === 0, last: i === list.length - 1, onMove: move, onToggle: toggleCard };
        const title = CARDS.find(c => c.id === id)?.label;
        switch (id) {
            case 'tasks':
                return (
                    <Card key={id} {...common} title={title} icon={CheckCircle} className="is-tasks"
                        action={<button type="button" className="db-go" onClick={() => navigate('/tasks?focus=true')} title="Open Tasks"><span className="db-go-text">Tasks</span> <ArrowRight size={13} /></button>}>
                        <TodayThree progress={focus} suggestions={suggestions} moreOpen={moreOpen} doneTasks={doneFocus} onReopen={reopenTask} onComplete={completeTask} onFocus={startFocus} onPick={pick}
                            onOpenTasks={() => navigate('/tasks')} pickerOpen={pickerOpen} setPickerOpen={setPickerOpen} />
                    </Card>
                );
            case 'habits':
                return (
                    <Card key={id} {...common} title={title} icon={Repeat}
                        action={<button type="button" className="db-go" onClick={() => navigate('/habits')} title="Open Habits"><span className="db-go-text">Habits</span> <ArrowRight size={13} /></button>}>
                        <HabitsToday habits={todaysHabits} onCheck={checkHabit} onOpen={() => navigate('/habits')} />
                    </Card>
                );
            case 'goals':
                return (
                    <Card key={id} {...common} title={title} icon={Target}
                        action={<button type="button" className="db-go" onClick={() => navigate('/goals')} title="Open Goals"><span className="db-go-text">Goals</span> <ArrowRight size={13} /></button>}>
                        <GoalSteps goals={goalRows} busyId={busyStep} onDoToday={doStepToday} onOpen={(g) => navigate(`/goals/${g.id}`)} onOpenAll={() => navigate('/goals')} />
                    </Card>
                );
            default:
                return null;
        }
    };

    const doneToday = completionsOnDay(completions, now);

    return (
        <div className={`db-page is-${phase} ${editing ? 'is-editing' : ''}`}>
            {/* DASH-4 P4: while customizing, the bar with layouts and toggles sits above the hero.
                Otherwise Customize is a small ghost button in the hero's top-right corner (no empty band above the hero). */}
            {editing && (
                <div className="db-bar is-editing">
                    <span className="db-sub">Pick a layout, or move and hide cards yourself. Saves right away.</span>
                    <span className="db-presets" role="group" aria-label="Layouts">
                        {PRESETS.map(pr => <button key={pr.id} type="button" className="db-preset" title={pr.hint} onClick={() => applyPreset(pr)}>{pr.label}</button>)}
                    </span>
                    <label className="db-toggle">
                        <input type="checkbox" checked={widgets.dayStrip !== false} onChange={() => toggleCard('dayStrip')} /> Show the day timeline
                    </label>
                    <label className="db-toggle">
                        <input type="checkbox" checked={showGlance} onChange={() => toggleCard('glance')} /> Show today at a glance
                    </label>
                    <label className="db-toggle">
                        <input type="checkbox" checked={showSuggestion} onChange={() => toggleCard('dailyArticle')} /> Show the wellness suggestion
                    </label>
                    <button type="button" className="tk-btn tk-btn-primary" onClick={() => setEditing(false)}><Check size={15} /> Done</button>
                </div>
            )}

            {/* DASH-4: the hero (sky + Now card + day timeline on its ground band), full width above the cards. */}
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
                sky={sky}
                arc={arc}
                still={still}
                closed={closedToday}
                /* DASH-4 P4: today's Wellness read as one quiet chip on the sky (replaces the Wellness card;
                   Customize > Show the wellness suggestion, key dailyArticle). Opens the Wellness reader. */
                suggestion={showSuggestion && article ? (
                    <TodaySuggestion article={article} disabled={editing} onOpen={() => navigate(`/wellness?articleId=${article.id}`)} />
                ) : null}
                customize={editing ? null : (
                    <button type="button" className="db-hero-customize" onClick={() => setEditing(true)}><Settings2 size={14} /> Customize</button>
                )}
                /* DASH-4 P5: under the timeline one row on the ground band: the quick capture field (always on)
                   on the left, the three stats on the right (Customize > Show today at a glance). */
                capture={<HeroCapture onAddTask={addFromCapture} onAddNote={addNote} disabled={editing} />}
                glance={showGlance ? (
                    <TodayGlance minutes={minutes} goalHours={dailyGoalHours} onSetGoal={setDailyGoalHours} editing={editing} focus={focus} habits={todaysHabits} week={week} onOpen={openFromGlance} still={still} />
                ) : null}
            >
                {widgets.dayStrip !== false && (
                    <DayStrip strip={strip} allDay={todayEvents.filter(e => e.allDay)} dueToday={dueToday}
                        onFree={() => startFocus(null)} onOpenCalendar={() => navigate(`/calendar?day=${today}`)} onOpenTasks={() => navigate('/tasks')} />
                )}
            </NowCard>

            {/* DASH-4 P5: the three cards in one grid, in the saved order (default: What matters today, Habits due
                today, Goal next steps). 3 across on wide screens, 2 + 1 (the third spans) in the middle, one column
                below (dashboard.css, container query on .db-cards). Bottoms line up per row. */}
            {(() => {
                const list = shown(order);
                if (list.length === 0) return null;
                return (
                    <div className="db-cards">
                        <div className={`db-cols is-grid is-n${Math.min(6, list.length)}`}>
                            {list.map((id, i, all) => renderCard(id, i, all))}
                        </div>
                    </div>
                );
            })()}

            {widgets.soon === true && <SoonRow />}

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
