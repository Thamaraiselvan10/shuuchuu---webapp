import { v4 as uuidv4 } from 'uuid';
import { dbQuery } from "../platform";
import { captureRows, restoreRows } from './restoreService';

export const taskService = {
    getAll: async () => {
        return await dbQuery('SELECT * FROM tasks ORDER BY created_at DESC');
    },

    create: async (task) => {
        const newTask = {
            id: uuidv4(),
            title: task.title,
            description: task.description || '',
            category: task.category || '', // TASK-12: no category = Inbox (D-19 changed)
            priority: task.priority || 0,
            is_today_focus: task.is_today_focus ? 1 : 0,
            focus_date: task.focus_date || null,
            status: 'pending',
            due_at: task.due_at || null,
            estimated_minutes: task.estimated_minutes || 0,
            // Calendar: when the task will be done (due_at stays the deadline).
            planned_start: task.planned_start || null,
            planned_minutes: task.planned_minutes || null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
        };

        const sql = `
      INSERT INTO tasks (id, title, description, category, priority, is_today_focus, focus_date, status, due_at, estimated_minutes, planned_start, planned_minutes, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

        await dbQuery(sql, [
            newTask.id, newTask.title, newTask.description, newTask.category, newTask.priority, newTask.is_today_focus,
            newTask.focus_date, newTask.status, newTask.due_at, newTask.estimated_minutes, newTask.planned_start,
            newTask.planned_minutes, newTask.created_at, newTask.updated_at
        ]);

        return newTask;
    },

    update: async (id, updates) => {
        const fields = Object.keys(updates).map(key => `${key} = ?`).join(', ');
        const values = [...Object.values(updates), new Date().toISOString(), id];

        const sql = `UPDATE tasks SET ${fields}, updated_at = ? WHERE id = ?`;
        await dbQuery(sql, values);
        return { id, ...updates };
    },

    delete: async (id) => {
        await dbQuery('DELETE FROM subtasks WHERE task_id = ?', [id]); // TASK-15
        await dbQuery('DELETE FROM tasks WHERE id = ?', [id]);
        // NOTE-11: a deleted task takes its note links with it; the notes stay.
        await dbQuery("DELETE FROM note_links WHERE target_type = 'task' AND target_id = ?", [id]);
        return { success: true };
    },

    /** Everything delete(id) removes, so Undo can put it back with the same ids (UI-1). */
    capture: (id) => captureRows([['tasks', 'id = ?', [id]], ['subtasks', 'task_id = ?', [id]], ['note_links', "target_type = 'task' AND target_id = ?", [id]]]),
    restore: (captured) => restoreRows(captured),

    toggleStatus: async (id, currentStatus) => {
        // 3-state cycle: pending -> progress -> completed -> pending
        let newStatus;
        if (currentStatus === 'pending') {
            newStatus = 'progress';
        } else if (currentStatus === 'progress') {
            newStatus = 'completed';
        } else {
            newStatus = 'pending';
        }
        await dbQuery('UPDATE tasks SET status = ?, updated_at = ? WHERE id = ?', [newStatus, new Date().toISOString(), id]);
        return newStatus;
    },

    // Direct status update for Kanban drag-and-drop style operations
    updateStatus: async (id, newStatus) => {
        await dbQuery('UPDATE tasks SET status = ?, updated_at = ? WHERE id = ?', [newStatus, new Date().toISOString(), id]);
        return newStatus;
    },

    // Update priority for priority column moves
    updatePriority: async (id, newPriority) => {
        await dbQuery('UPDATE tasks SET priority = ?, updated_at = ? WHERE id = ?', [newPriority, new Date().toISOString(), id]);
        return newPriority;
    },

    // Today's Focus (TASK-1): put tasks in, or take them out of, a given day's focus.
    // `dayKey` is YYYY-MM-DD, or null to remove from focus.
    setFocusDay: async (ids, dayKey) => {
        const now = new Date().toISOString();
        for (const id of ids) {
            await dbQuery(
                'UPDATE tasks SET focus_date = ?, is_today_focus = ?, updated_at = ? WHERE id = ?',
                [dayKey, dayKey ? 1 : 0, now, id]
            );
        }
        return { success: true };
    },

    // Completion log (TASK-3, progress stats). Survives task auto-delete.
    logCompletion: async (task, { wasFocus = false } = {}) => {
        const row = {
            id: uuidv4(),
            task_id: task.id,
            title: task.title,
            category: task.category || 'General',
            priority: task.priority || 0,
            estimated_minutes: task.estimated_minutes || 0,
            was_focus: wasFocus ? 1 : 0,
            completed_at: new Date().toISOString()
        };
        await dbQuery(
            `INSERT INTO task_completions (id, task_id, title, category, priority, estimated_minutes, was_focus, completed_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [row.id, row.task_id, row.title, row.category, row.priority, row.estimated_minutes, row.was_focus, row.completed_at]
        );
        return row;
    },

    // When a task is marked not-done again, remove its latest completion so stats stay honest.
    removeLatestCompletion: async (taskId) => {
        await dbQuery(
            `DELETE FROM task_completions WHERE id = (
                SELECT id FROM task_completions WHERE task_id = ? ORDER BY completed_at DESC LIMIT 1
            )`,
            [taskId]
        );
        return { success: true };
    },

    getCompletionsSince: async (isoDate) => {
        return await dbQuery(
            'SELECT * FROM task_completions WHERE completed_at >= ? ORDER BY completed_at DESC',
            [isoDate]
        );
    }
};
