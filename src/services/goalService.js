import { v4 as uuidv4 } from 'uuid';
import { dbQuery } from "../platform";
import { captureRows, restoreRows } from './restoreService';

/*
 * Goals & Projects data (brief: docs/phase-one/briefs/goals.md).
 *
 * Goal -> milestones (table goal_phases) -> steps (goal_steps).
 * goal_activity is the logbook. assignee_id / actor_id / done_by are NULL for "me"; on a shared goal (SOC-10) a partner is their Grove
 * user id and '' means nobody. Rows of a shared goal carry shared_id so they reach the partners.
 */

const now = () => new Date().toISOString();

// SOC-10: rows of a shared goal carry shared_id = the goal id (that is what queues them for the partners). NULL for a personal goal.
const sharedIdOf = async (goalId) => {
    const rows = await dbQuery('SELECT shared_id FROM goals WHERE id = ?', [goalId]);
    return rows?.[0]?.shared_id || null;
};

const buildUpdate = (table, id, updates) => {
    const keys = Object.keys(updates);
    const fields = keys.map(key => `${key} = ?`).join(', ');
    const values = [...keys.map(k => updates[k]), now(), id];
    return [`UPDATE ${table} SET ${fields}, updated_at = ? WHERE id = ?`, values];
};

export const goalService = {
    // ---------- Goals ----------

    getAllGoals: async () => {
        const sql = `
            SELECT
                g.*,
                (SELECT COUNT(*) FROM goal_phases WHERE goal_id = g.id) as total_phases,
                (SELECT COUNT(*) FROM goal_phases WHERE goal_id = g.id AND status = 'completed') as completed_phases,
                (SELECT COUNT(*) FROM goal_steps WHERE goal_id = g.id) as total_steps,
                (SELECT COUNT(*) FROM goal_steps WHERE goal_id = g.id AND done = 1) as done_steps,
                (SELECT MAX(created_at) FROM goal_activity WHERE goal_id = g.id) as last_activity_at
            FROM goals g
            ORDER BY g.created_at DESC
        `;
        return await dbQuery(sql);
    },

    createGoal: async (goal) => {
        const ts = now();
        const newGoal = {
            id: uuidv4(),
            title: goal.title,
            description: goal.description || '',
            why: goal.why || '',
            emoji: goal.emoji || '🎯',
            color: goal.color || 'blue',
            start_date: goal.start_date || ts,
            deadline: goal.deadline || null,
            category: goal.category || '',
            priority: goal.priority || 0,
            status: goal.status || 'active',
            created_at: ts,
            updated_at: ts
        };

        await dbQuery(`
            INSERT INTO goals (id, title, description, why, emoji, color, start_date, deadline, category, priority, status, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            newGoal.id, newGoal.title, newGoal.description, newGoal.why, newGoal.emoji, newGoal.color,
            newGoal.start_date, newGoal.deadline, newGoal.category, newGoal.priority, newGoal.status,
            newGoal.created_at, newGoal.updated_at
        ]);

        return newGoal;
    },

    updateGoal: async (id, updates) => {
        const [sql, values] = buildUpdate('goals', id, updates);
        await dbQuery(sql, values);
        return { id, ...updates };
    },

    deleteGoal: async (id) => {
        // sql.js does not enforce ON DELETE CASCADE, so remove children explicitly.
        await dbQuery('DELETE FROM goal_steps WHERE goal_id = ?', [id]);
        await dbQuery('DELETE FROM goal_activity WHERE goal_id = ?', [id]);
        await dbQuery('DELETE FROM goal_phases WHERE goal_id = ?', [id]);
        await dbQuery('DELETE FROM goals WHERE id = ?', [id]);
        return { success: true };
    },

    // ---------- Milestones (goal_phases) ----------

    getPhasesByGoalId: async (goalId) => {
        return await dbQuery('SELECT * FROM goal_phases WHERE goal_id = ? ORDER BY order_index ASC', [goalId]);
    },

    /** Every milestone (light columns), for the Timeline view. */
    getAllPhases: async () => {
        return await dbQuery('SELECT id, goal_id, title, deadline, status, order_index FROM goal_phases ORDER BY order_index ASC');
    },

    createPhase: async (phase) => {
        const ts = now();
        const newPhase = {
            id: uuidv4(),
            goal_id: phase.goal_id,
            title: phase.title,
            description: phase.description || '',
            start_date: phase.start_date || null,
            deadline: phase.deadline || null,
            status: 'pending',
            order_index: phase.order_index || 0,
            created_at: ts,
            updated_at: ts
        };
        const sharedId = await sharedIdOf(newPhase.goal_id);

        await dbQuery(`
            INSERT INTO goal_phases (id, goal_id, title, description, start_date, deadline, status, order_index, created_at, updated_at, shared_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            newPhase.id, newPhase.goal_id, newPhase.title, newPhase.description,
            newPhase.start_date, newPhase.deadline, newPhase.status,
            newPhase.order_index, newPhase.created_at, newPhase.updated_at, sharedId
        ]);

        return newPhase;
    },

    updatePhase: async (id, updates) => {
        const [sql, values] = buildUpdate('goal_phases', id, updates);
        await dbQuery(sql, values);
        return { id, ...updates };
    },

    deletePhase: async (id) => {
        await dbQuery('DELETE FROM goal_steps WHERE phase_id = ?', [id]);
        await dbQuery('DELETE FROM goal_phases WHERE id = ?', [id]);
        return { success: true };
    },

    // ---------- Steps ----------

    getStepsByGoalId: async (goalId) => {
        return await dbQuery('SELECT * FROM goal_steps WHERE goal_id = ? ORDER BY order_index ASC, created_at ASC', [goalId]);
    },

    /** Open steps across all goals, for the "Next steps" strip on the home page. */
    getOpenSteps: async () => {
        return await dbQuery(`
            SELECT s.*, g.title as goal_title, g.emoji as goal_emoji, g.color as goal_color
            FROM goal_steps s
            JOIN goals g ON g.id = s.goal_id
            LEFT JOIN goal_phases p ON p.id = s.phase_id
            WHERE s.done = 0 AND (g.status IS NULL OR g.status = 'active')
              AND (s.shared_id IS NULL OR s.assignee_id IS NULL OR s.assignee_id = '') -- SOC-10: a partner's step is not my next step
            ORDER BY COALESCE(p.order_index, 0) ASC, s.order_index ASC, s.created_at ASC
        `);
    },

    /** Steps finished since a date (ISO), for the momentum line. */
    getStepsDoneSince: async (sinceIso) => {
        return await dbQuery('SELECT id, goal_id, done_at FROM goal_steps WHERE done = 1 AND done_by IS NULL AND done_at >= ?', [sinceIso]);
    },

    createStep: async (step) => {
        const ts = now();
        const newStep = {
            id: uuidv4(),
            goal_id: step.goal_id,
            phase_id: step.phase_id || null,
            title: step.title,
            done: 0,
            done_at: null,
            estimate_minutes: step.estimate_minutes || 0,
            due_at: step.due_at || null,
            assignee_id: null,
            task_id: null,
            order_index: step.order_index || 0,
            created_at: ts,
            updated_at: ts
        };
        // SOC-10: on a shared goal a new step is assigned to nobody ('') until someone takes it (NULL would read as "me").
        const sharedId = await sharedIdOf(newStep.goal_id);
        newStep.assignee_id = step.assignee_id !== undefined && step.assignee_id !== null ? step.assignee_id : (sharedId ? '' : null);

        await dbQuery(`
            INSERT INTO goal_steps (id, goal_id, phase_id, title, done, done_at, estimate_minutes, due_at, assignee_id, task_id, order_index, created_at, updated_at, shared_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            newStep.id, newStep.goal_id, newStep.phase_id, newStep.title, newStep.done, newStep.done_at,
            newStep.estimate_minutes, newStep.due_at, newStep.assignee_id, newStep.task_id,
            newStep.order_index, newStep.created_at, newStep.updated_at, sharedId
        ]);

        return newStep;
    },

    updateStep: async (id, updates) => {
        const [sql, values] = buildUpdate('goal_steps', id, updates);
        await dbQuery(sql, values);
        return { id, ...updates };
    },

    deleteStep: async (id) => {
        await dbQuery('DELETE FROM goal_steps WHERE id = ?', [id]);
        return { success: true };
    },

    // ---------- Undo (UI-1) ----------
    // What deletePhase / deleteStep remove, captured first so Undo restores the same ids.

    capturePhase: (id) => captureRows([['goal_phases', 'id = ?', [id]], ['goal_steps', 'phase_id = ?', [id]]]),
    captureStep: (id) => captureRows([['goal_steps', 'id = ?', [id]]]),
    restoreCaptured: (captured) => restoreRows(captured),

    // ---------- Logbook (goal_activity) ----------

    logActivity: async (goalId, type, payload = {}) => {
        const sharedId = await sharedIdOf(goalId);
        await dbQuery(
            'INSERT INTO goal_activity (id, goal_id, actor_id, type, payload, created_at, shared_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [uuidv4(), goalId, null, type, JSON.stringify(payload), now(), sharedId]
        );
    },

    getActivity: async (goalId, limit = 50) => {
        const rows = await dbQuery(
            'SELECT * FROM goal_activity WHERE goal_id = ? ORDER BY created_at DESC LIMIT ?',
            [goalId, limit]
        );
        return rows.map(r => {
            let payload = {};
            try { payload = r.payload ? JSON.parse(r.payload) : {}; } catch { /* keep empty */ }
            return { ...r, payload };
        });
    }
};
