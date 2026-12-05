import { useTasks } from '../../context/TasksContext';
import { useGoals } from '../../context/GoalsContext';
import { syncedStore } from '../../services/syncedStore';

/** Register the goal as a list in Tasks (with its emoji) so sent steps land in a named folder. */
export const ensureTaskCategory = (name, icon) => {
    try {
        const raw = syncedStore.getRaw('task_categories_v2');
        const list = raw ? JSON.parse(raw) : [];
        if (Array.isArray(list) && !list.some(c => c.name === name)) {
            syncedStore.setRaw('task_categories_v2', JSON.stringify([...list, { name, icon: icon || 'lucide:Target' }])); // SYNC-2
        }
    } catch {
        // Tasks still picks the category up from the task itself.
    }
};

/**
 * GOAL-2 / D-7: Goals plans, Tasks does. Turns a goal step into a task (in a
 * list named after the goal), links it, and logs it. `extra` can carry
 * planned_start / planned_minutes when the Calendar schedules it.
 * Used by GoalDetails ("→ Tasks") and Calendar (drag a step onto the grid).
 */
export const useSendStepToTasks = () => {
    const { addTask } = useTasks();
    const { updateStep, logActivity } = useGoals();

    return async ({ step, goalTitle, goalEmoji, phaseTitle, extra = {} }) => {
        const category = String(goalTitle || 'Goal').slice(0, 40);
        ensureTaskCategory(category, goalEmoji);
        const task = await addTask({
            title: step.title,
            category,
            priority: 1,
            estimated_minutes: step.estimate_minutes || 0,
            due_at: step.due_at || null,
            description: `Step from goal "${goalTitle}"${phaseTitle ? `, milestone "${phaseTitle}"` : ''}.`,
            ...extra,
        });
        if (task?.id) await updateStep(step.id, { task_id: task.id });
        await logActivity(step.goal_id, 'step_sent', { title: step.title });
        return { task, category };
    };
};
