import { useEffect, useState } from 'react';
import { subscribeSubtaskCounts } from '../services/subtaskService';

/** TASK-15: { done, total, items } of a task's subtasks, or null when it has none. Shared, loaded once. */
export const useSubtaskCount = (taskId) => {
    const [value, setValue] = useState(null);
    useEffect(() => subscribeSubtaskCounts((map) => setValue(map[taskId] || null)), [taskId]);
    return value;
};
