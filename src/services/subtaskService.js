import { v4 as uuidv4 } from 'uuid';
import { dbQuery } from '../platform';

/*
 * TASK-15: one level of subtasks under a task. Rows sync like goal_steps (updated_at, order_index).
 * Never nested: a subtask has no children.
 */
export const subtaskService = {
    all: async () => dbQuery('SELECT * FROM subtasks ORDER BY order_index ASC, created_at ASC'),

    forTask: async (taskId) => dbQuery('SELECT * FROM subtasks WHERE task_id = ? ORDER BY order_index ASC, created_at ASC', [taskId]),

    create: async (taskId, title, orderIndex = 0) => {
        const now = new Date().toISOString();
        const row = { id: uuidv4(), task_id: taskId, title: title.trim(), is_done: 0, order_index: orderIndex, created_at: now, updated_at: now };
        await dbQuery(
            'INSERT INTO subtasks (id, task_id, title, is_done, order_index, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [row.id, row.task_id, row.title, 0, row.order_index, now, now],
        );
        return row;
    },

    update: async (id, patch) => {
        const keys = Object.keys(patch);
        if (!keys.length) return;
        await dbQuery(`UPDATE subtasks SET ${keys.map(k => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, [...Object.values(patch), new Date().toISOString(), id]);
    },

    remove: async (id) => dbQuery('DELETE FROM subtasks WHERE id = ?', [id]),

    /** Writes the new order for the given ids (top to bottom). */
    reorder: async (ids) => {
        for (let i = 0; i < ids.length; i += 1) await subtaskService.update(ids[i], { order_index: i });
    },
};

/* A tiny shared store so every task row can show "2/5" without loading rows one by one. */
let cache = null;
const listeners = new Set();
const load = async () => {
    try {
        const rows = await subtaskService.all();
        const map = {};
        rows.forEach((r) => { const m = map[r.task_id] || (map[r.task_id] = { done: 0, total: 0, items: [] }); m.items.push(r); m.total += 1; if (Number(r.is_done)) m.done += 1; });
        cache = map;
    } catch { cache = cache || {}; }
    listeners.forEach((fn) => fn(cache));
};
export const refreshSubtaskCounts = () => load();
export const subscribeSubtaskCounts = (fn) => {
    listeners.add(fn);
    if (cache) fn(cache); else load();
    return () => listeners.delete(fn);
};
