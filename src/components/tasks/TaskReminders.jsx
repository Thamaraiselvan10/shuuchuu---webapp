import { useEffect, useRef } from 'react';
import { useTasks } from '../../context/TasksContext';
import { sendNativeNotification } from '../../platform';
import { dueReminders, reminderBody, reminderKey } from '../../utils/taskReminders';

/*
 * TASK-15: shows a desktop notification when a task's reminder time comes. Mounted once in App (headless).
 * Works offline; fires while Shuuchuu runs; quiet hours are honoured by sendNativeNotification.
 */
const FIRED_KEY = 'task_reminders_fired';
const readFired = () => { try { return JSON.parse(localStorage.getItem(FIRED_KEY)) || []; } catch { return []; } };

const TaskReminders = () => {
    const { tasks } = useTasks();
    const ref = useRef(tasks);
    ref.current = tasks;

    useEffect(() => {
        const tick = () => {
            const fired = readFired();
            const due = dueReminders(ref.current, fired);
            if (!due.length) return;
            due.forEach((t) => sendNativeNotification({ title: t.title, body: reminderBody(t), route: '/tasks' }));
            // Keep only keys of tasks that still exist, so the list never grows without end.
            const live = new Set(ref.current.map(reminderKey));
            localStorage.setItem(FIRED_KEY, JSON.stringify([...fired.filter(k => live.has(k)), ...due.map(reminderKey)]));
        };
        tick();
        const id = setInterval(tick, 30000);
        return () => clearInterval(id);
    }, []);

    return null;
};

export default TaskReminders;
