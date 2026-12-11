import { format, parseISO, isValid } from 'date-fns';
import { dbQuery } from '../platform';

/*
 * Profile data (brief: docs/phase-one/briefs/profile-settings.md).
 * Everything is computed from tables the app already has: no new tables, no network.
 */

const dayOf = (iso) => {
    const d = iso ? parseISO(iso) : null;
    return d && isValid(d) ? format(d, 'yyyy-MM-dd') : null;
};

export const profileService = {
    /**
     * { byDay: Map<yyyy-MM-dd, {focus, tasks, habits, diary, steps}>, sessions: [{hour, minutes}],
     *   totals: {...}, firstDay }
     */
    load: async () => {
        const [sessions, comps, habitLogs, diary, steps, goals, firsts] = await Promise.all([
            dbQuery("SELECT start_at, duration_minutes FROM pomodoro_sessions WHERE type = 'focus'"),
            dbQuery('SELECT completed_at FROM task_completions'),
            dbQuery("SELECT day, completed_at FROM habit_logs WHERE kind IS NULL OR kind != 'skip'"),
            dbQuery('SELECT entry_date FROM diary_entries WHERE entry_date IS NOT NULL'),
            dbQuery('SELECT done_at FROM goal_steps WHERE done = 1 AND done_by IS NULL AND done_at IS NOT NULL'),
            dbQuery("SELECT COUNT(*) AS n FROM goals WHERE shared_id IS NULL AND status IN ('achieved', 'completed')"),
            dbQuery(`SELECT MIN(c) AS d FROM (
                SELECT MIN(created_at) AS c FROM tasks UNION ALL SELECT MIN(created_at) FROM goals
                UNION ALL SELECT MIN(created_at) FROM habits UNION ALL SELECT MIN(created_at) FROM notes)`),
        ]);

        const byDay = new Map();
        const bump = (day, key, n = 1) => {
            if (!day) return;
            if (!byDay.has(day)) byDay.set(day, { focus: 0, tasks: 0, habits: 0, diary: 0, steps: 0 });
            byDay.get(day)[key] += n;
        };

        const focusSessions = [];
        let focusMinutes = 0;
        (sessions || []).forEach(s => {
            const m = Number(s.duration_minutes) || 0;
            focusMinutes += m;
            bump(dayOf(s.start_at), 'focus', m);
            const d = parseISO(s.start_at);
            if (isValid(d)) focusSessions.push({ hour: d.getHours(), minutes: m });
        });
        (comps || []).forEach(c => bump(dayOf(c.completed_at), 'tasks'));
        (habitLogs || []).forEach(h => bump(h.day || dayOf(h.completed_at), 'habits'));
        const diaryDays = new Set();
        (diary || []).forEach(e => { diaryDays.add(e.entry_date); bump(e.entry_date, 'diary'); });
        (steps || []).forEach(s => bump(dayOf(s.done_at), 'steps'));

        const days = [...byDay.keys()].sort();
        const created = dayOf(firsts?.[0]?.d);
        const firstDay = [days[0], created].filter(Boolean).sort()[0] || null;

        return {
            byDay,
            sessions: focusSessions,
            firstDay,
            totals: {
                daysActive: byDay.size,
                focusMinutes,
                tasksDone: (comps || []).length,
                habitCheckins: (habitLogs || []).length,
                goalsAchieved: Number(goals?.[0]?.n) || 0,
                stepsDone: (steps || []).length,
                diaryDays: diaryDays.size,
            },
        };
    },
};
