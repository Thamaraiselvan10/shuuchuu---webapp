import { v4 as uuidv4 } from 'uuid';
import { dbQuery } from "../platform";
import { format, parseISO, isValid, addDays, differenceInCalendarDays } from 'date-fns';

/*
 * Habits data (brief: docs/phase-one/briefs/habits.md).
 * One log row per habit per day: kind = done | more | skip, day = yyyy-MM-dd.
 * Streaks, strength and insights are computed in src/utils/habitInsights.js.
 */

const now = () => new Date().toISOString();
const dayKey = (d) => format(d, 'yyyy-MM-dd');

const FIELDS = [
    'title', 'category', 'emoji', 'color', 'identity', 'tiny_version', 'full_version',
    'cue_type', 'cue', 'place', 'schedule_type', 'schedule_days', 'weekly_target',
    'time_of_day', 'goal_id', 'status', 'is_replacement', 'paused_at', 'shared_habit_id',
];

const withDay = (log) => {
    if (log.day) return log;
    const d = log.completed_at ? parseISO(log.completed_at) : null;
    return { ...log, day: d && isValid(d) ? dayKey(d) : null };
};

export const habitService = {
    /** All habits (any status) with their logs. */
    getAll: async () => {
        const habits = await dbQuery('SELECT * FROM habits ORDER BY created_at ASC');
        const logs = await dbQuery('SELECT * FROM habit_logs ORDER BY completed_at ASC');
        const byHabit = {};
        for (const l of logs) (byHabit[l.habit_id] ||= []).push(withDay(l));
        return habits.map(h => ({
            ...h,
            status: h.status || 'active',
            logs: byHabit[h.id] || [],
        }));
    },

    create: async (habit) => {
        const id = uuidv4();
        const ts = now();
        const row = { status: 'active', ...habit };
        const cols = FIELDS.filter(f => row[f] !== undefined);
        await dbQuery(
            `INSERT INTO habits (id, ${cols.join(', ')}, created_at, updated_at) VALUES (?, ${cols.map(() => '?').join(', ')}, ?, ?)`,
            [id, ...cols.map(c => row[c]), ts, ts]
        );
        return id;
    },

    update: async (id, updates) => {
        const cols = Object.keys(updates).filter(k => FIELDS.includes(k) || k === 'max_streak');
        if (cols.length === 0) return;
        await dbQuery(
            `UPDATE habits SET ${cols.map(c => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = ?`,
            [...cols.map(c => updates[c]), now(), id]
        );
    },

    delete: async (id) => {
        await dbQuery('DELETE FROM habit_logs WHERE habit_id = ?', [id]);
        await dbQuery('DELETE FROM habits WHERE id = ?', [id]);
    },

    /**
     * Set what happened on a day: 'done' | 'more' | 'skip', or null to clear.
     * At most one row per habit per day.
     */
    setLog: async (habitId, date, kind) => {
        const day = dayKey(date);
        const existing = (await dbQuery('SELECT * FROM habit_logs WHERE habit_id = ?', [habitId]))
            .map(withDay)
            .filter(l => l.day === day);
        for (const l of existing) await dbQuery('DELETE FROM habit_logs WHERE id = ?', [l.id]);
        if (!kind) return;
        // Use the real time for today (feeds "usual time"), midday for past days.
        const at = day === dayKey(new Date()) ? new Date() : new Date(`${day}T12:00:00`);
        await dbQuery(
            'INSERT INTO habit_logs (id, habit_id, completed_at, kind, day) VALUES (?, ?, ?, ?, ?)',
            [uuidv4(), habitId, at.toISOString(), kind, day]
        );
    },

    /** Old API kept for the Dashboard: toggles "done" for a date. */
    toggleLog: async (habitId, date) => {
        const day = dayKey(date);
        const logs = (await dbQuery('SELECT * FROM habit_logs WHERE habit_id = ?', [habitId])).map(withDay);
        const has = logs.some(l => l.day === day && l.kind !== 'skip');
        await habitService.setLog(habitId, date, has ? null : 'done');
    },

    pause: async (id) => {
        await habitService.update(id, { status: 'paused', paused_at: now() });
    },

    /** Resume: paused days become rest days, so they never count as misses. */
    resume: async (habit) => {
        const from = habit.paused_at ? parseISO(habit.paused_at) : null;
        if (from && isValid(from)) {
            const today = new Date();
            const days = Math.min(400, differenceInCalendarDays(today, from));
            const logs = (await dbQuery('SELECT * FROM habit_logs WHERE habit_id = ?', [habit.id])).map(withDay);
            const logged = new Set(logs.map(l => l.day));
            for (let i = 0; i < days; i++) {
                const d = addDays(from, i);
                if (logged.has(dayKey(d))) continue;
                await dbQuery(
                    'INSERT INTO habit_logs (id, habit_id, completed_at, kind, day) VALUES (?, ?, ?, ?, ?)',
                    [uuidv4(), habit.id, new Date(`${dayKey(d)}T12:00:00`).toISOString(), 'skip', dayKey(d)]
                );
            }
        }
        await habitService.update(habit.id, { status: 'active', paused_at: null });
    },
};
