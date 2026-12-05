import { v4 as uuidv4 } from 'uuid';
import { dbQuery } from '../platform';

/**
 * Focus session records (pomodoro_sessions table, created in database.cjs).
 * One row per focus session: finished (interrupted = 0) or stopped early (interrupted = 1).
 * Breaks are not recorded. Later phases read this for Momentum (ANTI-1) and Weekly Recap.
 */
export const sessionService = {
    record: async ({ id, taskId = null, startAt, endAt, minutes, interrupted = false, type = 'focus' }) => {
        const row = {
            id: id || uuidv4(),
            task_id: taskId,
            start_at: startAt || new Date(Date.now() - minutes * 60000).toISOString(),
            end_at: endAt || new Date().toISOString(),
            duration_minutes: Math.max(0, Math.round(minutes)),
            interrupted: interrupted ? 1 : 0,
            type,
        };
        await dbQuery(
            `INSERT INTO pomodoro_sessions (id, task_id, start_at, end_at, duration_minutes, interrupted, type)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [row.id, row.task_id, row.start_at, row.end_at, row.duration_minutes, row.interrupted, row.type]
        );
        return row;
    },

    /** Total focused minutes on one task, across all its sessions. */
    minutesForTask: async (taskId) => {
        if (!taskId) return 0;
        const rows = await dbQuery(
            `SELECT COALESCE(SUM(duration_minutes), 0) AS total FROM pomodoro_sessions WHERE task_id = ? AND type = 'focus'`,
            [taskId]
        );
        return Number(rows?.[0]?.total) || 0;
    },

    /** Sessions since a given ISO time, newest first. */
    since: async (isoDate) => {
        const rows = await dbQuery(
            `SELECT * FROM pomodoro_sessions WHERE start_at >= ? AND type = 'focus' ORDER BY start_at DESC`,
            [isoDate]
        );
        return Array.isArray(rows) ? rows : [];
    },
};
