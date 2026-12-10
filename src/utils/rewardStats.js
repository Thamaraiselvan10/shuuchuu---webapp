import { getDay, parseISO } from 'date-fns';
import { bestStreak, dayKey, showUpStreak, weekKey } from './rewardRules';
import { habitStats, isScheduledOn } from './habitInsights';

/*
 * One pass over everything you did (MOM-6, MOM-7). Pure: no React, no database. rewardService reads the rows
 * and hands them in; this returns the lifetime stats for badges, today's stats and this week's stats for quests.
 * Every number comes from a real activity table (D-25). Nothing here reads diary text: only entry dates.
 * Numbers and sources: docs/phase-one/ECONOMY.md.
 */

const BREAK_KINDS = new Set(['eyes', 'stretch', 'water', 'walk', 'sigh']); // screen-break practices (src/data/practices.js)
const num = (v) => Number(v) || 0;
const dayOf = (iso) => (iso ? dayKey(new Date(iso)) : null);

/** Days you showed up: a focus session (5+ min), a finished task, or a habit check-in. */
export const activeDaysFrom = ({ completions, sessions, habitLogs }) => {
    const s = new Set();
    for (const c of completions) s.add(dayKey(new Date(c.completed_at)));
    for (const x of sessions) if (num(x.duration_minutes) >= 5 && x.start_at) s.add(dayKey(new Date(x.start_at)));
    for (const l of habitLogs) if (l.kind !== 'skip') s.add(l.day);
    return [...s].sort();
};

const blank = () => ({
    tasks: new Set(), high: 0, focusPick: 0, focusMin: 0, longest: 0, full: 0, earlySessions: 0, firstEnd: Infinity,
    habits: new Set(), steps: 0, wellness: 0, wellSeconds: 0, notes: 0, events: 0, diary: 0, breakAfter: 0,
});

/**
 * data: { completions, tasks, sessions, habitLogs, habits, goals, steps (done_at list), diaryDays, wellness, notes, events,
 *         plants, roomPlaced, restarts }
 * opts: { now, freezes, closedDays }
 * Returns { stats, today, week, caps }.
 */
export const computeAll = (data, { now = new Date(), freezes = null, closedDays = [] } = {}) => {
    const today = dayKey(now);
    const wk = weekKey(now);
    const days = new Map();
    const D = (k) => { let d = days.get(k); if (!d) { d = blank(); days.set(k, d); } return d; };

    // Tasks
    const doneIds = new Set();
    let earlyTasks = 0;
    for (const c of data.completions) {
        const at = new Date(c.completed_at);
        const d = D(dayKey(at));
        d.tasks.add(c.task_id || c.id);
        doneIds.add(c.task_id || c.id);
        if (num(c.priority) >= 2) d.high++;
        if (num(c.was_focus) === 1) d.focusPick++;
        const h = at.getHours();
        if (h >= 4 && h < 9) earlyTasks++;
    }
    // Focus sessions
    let focusMinutes = 0, longestSession = 0, focusSessions = 0, fullSessions = 0;
    for (const s of data.sessions) {
        const m = num(s.duration_minutes);
        focusMinutes += m;
        longestSession = Math.max(longestSession, m);
        if (!s.start_at) continue;
        const st = new Date(s.start_at);
        const d = D(dayKey(st));
        d.focusMin += m;
        d.longest = Math.max(d.longest, m);
        if (m >= 10) focusSessions++;
        if (m >= 10 && st.getHours() < 10) d.earlySessions++;
        if (m >= 25) { d.full++; if (!num(s.interrupted)) fullSessions++; }
        const end = s.end_at ? new Date(s.end_at).getTime() : st.getTime() + m * 60000;
        if (m >= 5) d.firstEnd = Math.min(d.firstEnd, end);
    }
    // Habits: check-ins, perfect days (every habit scheduled that day is checked, at least two)
    const liveHabits = data.habits.filter(h => !h.status || h.status === 'active');
    for (const l of data.habitLogs) if (l.kind !== 'skip') D(l.day).habits.add(l.habit_id);
    const scheduledOn = (k) => {
        const date = parseISO(k);
        return liveHabits.filter(h => (!h.created_at || dayOf(h.created_at) <= k) && isScheduledOn(h, date));
    };
    const perfect = (k) => {
        const sch = scheduledOn(k);
        const got = D(k).habits;
        return sch.length >= 2 && sch.every(h => got.has(h.id));
    };
    const habitDays = data.habitLogs.filter(l => l.kind !== 'skip').map(l => l.day);
    const perfectSet = new Set([...new Set(habitDays)].filter(perfect));
    const byHabit = {};
    for (const l of data.habitLogs) (byHabit[l.habit_id] ||= []).push(l);
    const bestHabitStreak = data.habits.reduce((m, h) => Math.max(m, habitStats({ ...h, logs: byHabit[h.id] || [] }).best || 0), 0);
    // Goal steps, wellness, notes, events, diary
    for (const s of data.steps) { const k = dayOf(s.done_at); if (k) D(k).steps++; }
    const kinds = new Set();
    let wellSeconds = 0;
    for (const w of data.wellness) {
        const d = D(dayOf(w.created_at));
        d.wellness++;
        kinds.add(w.kind);
        wellSeconds += num(w.seconds);
        if (BREAK_KINDS.has(w.kind) && new Date(w.created_at).getTime() >= d.firstEnd) d.breakAfter++;
    }
    for (const n of data.notes) D(dayOf(n.created_at)).notes++;
    for (const e of data.events) { const k = dayOf(e.created_at); if (k) D(k).events++; }
    for (const k of data.diaryDays) D(k).diary = 1;

    // Lifetime
    const active = activeDaysFrom(data);
    const frozen = freezes?.frozenDays || [];
    let bestDayFocus = 0, bestDayTasks = 0, bestDaySteps = 0, decemberFocus = 0;
    for (const [k, d] of days) {
        bestDayFocus = Math.max(bestDayFocus, d.focusMin);
        bestDayTasks = Math.max(bestDayTasks, d.tasks.size);
        bestDaySteps = Math.max(bestDaySteps, d.steps);
        if (k.slice(5, 7) === '12') decemberFocus += d.focusMin;
    }
    const weekDays = {};
    for (const k of active) (weekDays[weekKey(parseISO(k))] ||= new Set()).add(getDay(parseISO(k)));
    const first = active[0];
    const firstWeekDays = first ? active.filter(k => (parseISO(k) - parseISO(first)) / 86400000 < 7).length : 0;
    const sections = [doneIds.size > 0 || data.tasks.length > 0, data.sessions.length > 0, data.habits.length > 0, data.goals.length > 0,
        data.notes.length > 0, data.diaryDays.length > 0, data.wellness.length > 0, data.events.length > 0, data.plants > 0 || data.roomPlaced > 0];
    const stats = {
        tasksDone: doneIds.size,
        focusSessions,
        focusMinutes,
        longestSession,
        bestHabitStreak,
        showUpStreak: showUpStreak(active, frozen, now),
        bestShowUpStreak: bestStreak(active, frozen),
        planDays: new Set(data.completions.filter(c => num(c.was_focus) === 1).map(c => dayKey(new Date(c.completed_at)))).size,
        closedDays: closedDays.length,
        goalsAchieved: data.goals.filter(g => g.status === 'achieved' || g.status === 'completed').length,
        stepsDone: data.steps.length,
        diaryDays: data.diaryDays.length,
        wellnessCount: data.wellness.length,
        comebacks: num(data.restarts),
        earlyTasks,
        activeDays: active,
        // MOM-7
        fullSessions, bestDayFocus, bestDayTasks, bestDaySteps,
        plannedTasks: data.tasks.filter(t => t.planned_start).length,
        habitCheckins: habitDays.length,
        perfectDays: perfectSet.size,
        goalsCreated: data.goals.length,
        notesCount: data.notes.length,
        sketches: data.notes.filter(n => num(n.has_sketch)).length,
        wellnessKinds: kinds.size,
        wellnessMinutes: Math.floor(wellSeconds / 60),
        activeDayCount: active.length,
        fullWeeks: Object.values(weekDays).filter(s => s.size === 7).length,
        sectionsTried: sections.filter(Boolean).length,
        plantsPlanted: num(data.plants),
        decemberDays: active.filter(k => k.slice(5, 7) === '12').length,
        decemberFocus,
        firstWeekDays,
        newYearDay: active.some(k => k.slice(5) === '01-01') ? 1 : 0,
    };

    // Today and this week (quests)
    const t = days.get(today) || blank();
    const sch = scheduledOn(today);
    const todayStats = {
        tasksDone: t.tasks.size, focusMinutes: t.focusMin, longestSession: t.longest, habitsChecked: t.habits.size,
        focusTaskDone: t.focusPick, wellness: t.wellness, diary: t.diary,
        highTasksDone: t.high, fullSessions: t.full, earlySessions: t.earlySessions, notesToday: t.notes, stepsToday: t.steps,
        eventsToday: t.events, breakAfter: t.breakAfter,
        habitsAllDone: sch.length >= 1 && sch.every(h => t.habits.has(h.id)) ? 1 : 0,
        closedToday: closedDays.includes(today) ? 1 : 0,
    };
    const week = { focusMinutes: 0, tasksDone: 0, habitsChecked: 0, stepsDone: 0, wellness: 0, diaryDays: 0, showUpDays: 0, perfectDays: 0 };
    for (const [k, d] of days) {
        if (weekKey(parseISO(k)) !== wk) continue;
        week.focusMinutes += d.focusMin;
        week.tasksDone += d.tasks.size;
        week.habitsChecked += d.habits.size;
        week.stepsDone += d.steps;
        week.wellness += d.wellness;
        week.diaryDays += d.diary;
        if (perfectSet.has(k)) week.perfectDays++;
    }
    week.showUpDays = active.filter(k => weekKey(parseISO(k)) === wk).length;
    const caps = { habits1: liveHabits.length >= 1, habits2: liveHabits.length >= 2, goalsOpen: num(data.openSteps) > 0 };
    return { stats, today: todayStats, week, caps };
};
