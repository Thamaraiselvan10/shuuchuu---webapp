import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { startOfWeek, subDays } from 'date-fns';
import { taskService } from '../services/taskService';
import { useCelebration } from './CelebrationContext';
import { useSettings } from './SettingsContext';
import { dayKey, isInTodayFocus } from '../utils/taskInsights';
import { deleteWithUndo } from '../utils/undo';
import { syncedStore } from '../services/syncedStore';
import { play as playSound } from '../services/sound';

const TasksContext = createContext();

export const useTasks = () => {
    const context = useContext(TasksContext);
    if (!context) {
        throw new Error('useTasks must be used within a TasksProvider');
    }
    return context;
};

// Completions are loaded from the start of last week, enough for
// "this week vs this time last week" and the "done this week" numbers.
const completionsWindowStart = () =>
    subDays(startOfWeek(new Date(), { weekStartsOn: 1 }), 7).toISOString();

export const TasksProvider = ({ children }) => {
    const [tasks, setTasks] = useState([]);
    const [completions, setCompletions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const { triggerCelebration } = useCelebration();
    const { settings } = useSettings();

    // Latest tasks, for status-change bookkeeping without stale closures.
    const tasksRef = useRef(tasks);
    useEffect(() => { tasksRef.current = tasks; }, [tasks]);

    const refreshCompletions = useCallback(async () => {
        try {
            const rows = await taskService.getCompletionsSince(completionsWindowStart());
            setCompletions(Array.isArray(rows) ? rows : []);
        } catch (err) {
            console.error('Failed to fetch task completions:', err);
        }
    }, []);

    const refreshTasks = useCallback(async () => {
        try {
            // Don't set loading to true for background refreshes
            const data = await taskService.getAll();

            // Auto delete done tasks. Their completion history stays in task_completions.
            const autoDeleteEnabled = settings?.autoDeleteDoneTasks ?? true;
            if (autoDeleteEnabled) {
                const hoursLimit = settings?.autoDeleteDoneTasksHours || 1;
                const now = new Date();

                const tasksToKeep = [];
                for (const task of data) {
                    if (task.status === 'completed' && task.updated_at) {
                        const updatedTime = new Date(task.updated_at);
                        const diffHours = (now - updatedTime) / (1000 * 60 * 60);
                        if (diffHours >= hoursLimit) {
                            try {
                                await taskService.delete(task.id);
                                continue; // Skip keeping this task
                            } catch (e) {
                                console.error('Failed to auto-delete task:', e);
                            }
                        }
                    }
                    tasksToKeep.push(task);
                }
                setTasks(tasksToKeep);
            } else {
                setTasks(data);
            }

            setError(null);
        } catch (err) {
            console.error('Failed to fetch tasks:', err);
            setError(err);
        } finally {
            setLoading(false);
        }
        await refreshCompletions();
    }, [settings?.autoDeleteDoneTasks, settings?.autoDeleteDoneTasksHours, refreshCompletions]);

    // Initial load
    useEffect(() => {
        refreshTasks();
    }, [refreshTasks]);

    // Calendar redesign, one time: events that used to be tasks moved to the
    // events table (database.cjs). Drop their now-empty lists from Tasks.
    useEffect(() => {
        if (loading || localStorage.getItem('calendar_event_lists_cleaned')) return;
        try {
            const raw = syncedStore.getRaw('task_categories_v2');
            const list = raw ? JSON.parse(raw) : [];
            if (Array.isArray(list)) {
                const keep = list.filter(c => !['Event', 'Meeting'].includes(c.name) || tasks.some(t => t.category === c.name));
                if (keep.length !== list.length) syncedStore.setRaw('task_categories_v2', JSON.stringify(keep));
            }
            localStorage.setItem('calendar_event_lists_cleaned', '1');
        } catch {
            // storage unavailable
        }
    }, [loading, tasks]);

    // Poll for updates (every minute)
    useEffect(() => {
        const interval = setInterval(refreshTasks, 60000);
        return () => clearInterval(interval);
    }, [refreshTasks]);

    /**
     * Keep the completion log in step with status changes, whichever path
     * changed the status (checkbox, kanban drag, edit form, calendar).
     */
    const recordStatusChange = async (taskId, oldStatus, newStatus) => {
        if (!newStatus || oldStatus === newStatus) return;
        const task = tasksRef.current.find(t => t.id === taskId);
        if (!task) return;
        // UI-5: a pop for a finished task; a small fanfare when that was the last of today's focus.
        if (newStatus === 'completed') {
            const focus = tasksRef.current.filter(t => isInTodayFocus(t));
            const lastOne = isInTodayFocus(task) && focus.length >= 2 && focus.every(t => t.id === taskId || t.status === 'completed');
            playSound(lastOne ? 'focusAllDone' : 'taskDone');
        }
        try {
            if (newStatus === 'completed') {
                await taskService.logCompletion(task, { wasFocus: isInTodayFocus(task) });
            } else if (oldStatus === 'completed') {
                await taskService.removeLatestCompletion(taskId);
            }
        } catch (err) {
            console.error('Failed to record task completion:', err);
        }
    };

    // CRUD Wrappers that automatically update state
    const addTask = async (taskData) => {
        try {
            // Returns the created task (truthy, so callers that only check success still work).
            // Goals uses its id to link a step to the task it sent (GOAL-2).
            const created = await taskService.create(taskData);
            await refreshTasks();
            return created;
        } catch (err) {
            console.error('Failed to add task:', err);
            throw err;
        }
    };

    const updateTask = async (id, updates) => {
        try {
            const oldStatus = tasksRef.current.find(t => t.id === id)?.status;
            await taskService.update(id, updates);
            if ('status' in updates) {
                checkCategoryCompletion(id, updates.status);
                await recordStatusChange(id, oldStatus, updates.status);
            }
            await refreshTasks();
            return true;
        } catch (err) {
            console.error('Failed to update task:', err);
            throw err;
        }
    };

    const deleteTask = async (id) => {
        try {
            await taskService.delete(id);
            await refreshTasks();
            return true;
        } catch (err) {
            console.error('Failed to delete task:', err);
            throw err;
        }
    };

    /** Delete at once and offer Undo (UI-1). Undo puts the task back with the same id. */
    const deleteTaskWithUndo = async (id) => {
        const captured = await taskService.capture(id);
        await deleteWithUndo({
            message: 'Task deleted.',
            remove: () => deleteTask(id),
            restore: async () => { await taskService.restore(captured); await refreshTasks(); },
        });
    };

    const checkCategoryCompletion = (taskId, upcomingStatus) => {
        if (upcomingStatus !== 'completed') return;
        const task = tasks.find(t => t.id === taskId);
        if (!task || !task.category || task.category === 'General') return;

        // Find uncompleted tasks in this category
        const uncompletedInCategory = tasks.filter(t => t.category === task.category && t.status !== 'completed');

        // If the only uncompleted task corresponds to this taskId, then completing it finishes the category.
        if (uncompletedInCategory.length === 1 && uncompletedInCategory[0].id === taskId) {
            triggerCelebration('tasks_category', task.category);
        }
    };

    const toggleTaskStatus = async (id, currentStatus) => {
        try {
            // The service cycles pending -> progress -> completed -> pending
            // and returns the status it actually set.
            const newStatus = await taskService.toggleStatus(id, currentStatus);
            checkCategoryCompletion(id, newStatus);
            await recordStatusChange(id, currentStatus, newStatus);
            await refreshTasks();
            return true;
        } catch (err) {
            console.error('Failed to toggle task status:', err);
            throw err;
        }
    };

    // Direct status update for Kanban moves
    const updateTaskStatus = async (id, newStatus) => {
        try {
            const oldStatus = tasksRef.current.find(t => t.id === id)?.status;
            checkCategoryCompletion(id, newStatus);
            await taskService.updateStatus(id, newStatus);
            await recordStatusChange(id, oldStatus, newStatus);
            await refreshTasks();
            return true;
        } catch (err) {
            console.error('Failed to update task status:', err);
            throw err;
        }
    };

    // Direct priority update for Priority column moves
    const updateTaskPriority = async (id, newPriority) => {
        try {
            await taskService.updatePriority(id, newPriority);
            await refreshTasks();
            return true;
        } catch (err) {
            console.error('Failed to update task priority:', err);
            throw err;
        }
    };

    /** Put tasks into today's focus (inFocus = true) or take them out (false). */
    const setTodayFocus = async (ids, inFocus) => {
        if (!ids || ids.length === 0) return true;
        try {
            await taskService.setFocusDay(ids, inFocus ? dayKey() : null);
            await refreshTasks();
            return true;
        } catch (err) {
            console.error('Failed to update today\'s focus:', err);
            throw err;
        }
    };

    const value = {
        tasks,
        completions,
        loading,
        error,
        refreshTasks,
        addTask,
        updateTask,
        deleteTask,
        deleteTaskWithUndo,
        toggleTaskStatus,
        updateTaskStatus,
        updateTaskPriority,
        setTodayFocus
    };

    return (
        <TasksContext.Provider value={value}>
            {children}
        </TasksContext.Provider>
    );
};
