// WEB-ONLY. Everything the Tasks page does besides drawing windows: categories, task actions, new-task flow, menus.
// MIRRORS src/pages/Tasks.jsx @ f6e1ebf
// Same services, same storage keys (task_categories_v2, task_categories_hidden_v1, task_default_categories_pruned,
// tasks_nudges_dismissed, tasks_carryover_dismissed_day, tasks_done_today_open): a phone and a desktop share their data.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, CalendarPlus, CheckCircle2, Circle, Flag, FolderOpen, Loader, Pin, PinOff, Play, Plus, Trash2 } from '../../../../components/icons';
import { useTasks } from '../../../../context/TasksContext';
import { useToast } from '../../../../context/ToastContext';
import { useConfirm } from '../../../../context/ConfirmContext';
import { useTimerContext } from '../../../../context/TimerContext';
import { useSettings } from '../../../../context/SettingsContext';
import { deleteWithUndo } from '../../../../utils/undo';
import { moveFocusToTomorrow } from '../../../../services/dayRitual';
import { syncedStore } from '../../../../services/syncedStore';
import { iconForName } from '../../../../data/categoryIcons';
import {
    dayKey, isInTodayFocus, getCarryOverCandidates, getFocusProgress, buildNudges, computeProgress, categoryStats,
    completionsOnDay, truncate, MAX_VISIBLE_NUDGES, LEGACY_DEFAULT_CATEGORIES, rescheduleDueDate,
} from '../../../../utils/taskInsights';
import { useSheet } from '../../components/Sheet';
import { useActionSheet } from '../../components/ActionSheet';
import NewCategoryForm from './NewCategoryForm';
import TaskSheet from './TaskSheet';
import FilterSheet from './FilterSheet';

export const CATEGORY_LIMIT = 15;
const CATS_KEY = 'task_categories_v2';
const HIDDEN_KEY = 'task_categories_hidden_v1';

const readStore = (key, fallback) => {
    try {
        const raw = localStorage.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
    } catch {
        return fallback;
    }
};
const writeStore = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
};

const parseCategories = (raw) => {
    try {
        const parsed = raw ? JSON.parse(raw) : null;
        return Array.isArray(parsed) ? parsed.filter((c) => c.name !== "Today's Focus") : null;
    } catch { return null; }
};

const initialCategories = () => {
    try {
        const parsed = parseCategories(syncedStore.getRaw(CATS_KEY));
        if (parsed) return parsed;
        const old = localStorage.getItem('task_categories');
        if (old) {
            const list = JSON.parse(old);
            if (Array.isArray(list)) return list.map((name) => ({ name, icon: iconForName(name) }));
        }
    } catch (e) {
        console.error('Failed to load categories:', e);
    }
    return [];
};

/** Categories as shared state: every screen instance (root, category page, tablet pane) sees every change. */
function useCategories(tasks, loading) {
    const [categories, setCats] = useState(initialCategories);
    const latest = useRef(categories);
    latest.current = categories;
    const [hidden, setHiddenState] = useState(() => syncedStore.get(HIDDEN_KEY, []));
    const hiddenRef = useRef(hidden);
    hiddenRef.current = hidden;

    useEffect(() => syncedStore.subscribe(CATS_KEY, ({ raw }) => {
        const list = parseCategories(raw);
        if (list) setCats(list);
    }), []);
    useEffect(() => syncedStore.subscribe(HIDDEN_KEY, () => setHiddenState(syncedStore.get(HIDDEN_KEY, []))), []);

    const updateCategories = useCallback((fn) => {
        const prev = latest.current;
        const next = fn(prev);
        if (next === prev) return;
        latest.current = next;
        setCats(next);
        const str = JSON.stringify(next);
        if (str !== (syncedStore.getRaw(CATS_KEY) ?? '[]')) syncedStore.setRaw(CATS_KEY, str);
    }, []);
    const updateHidden = useCallback((fn) => {
        const prev = hiddenRef.current;
        const next = fn(prev);
        if (next === prev) return;
        hiddenRef.current = next;
        setHiddenState(next);
        const str = JSON.stringify(next);
        if (str !== (syncedStore.getRaw(HIDDEN_KEY) ?? '[]')) syncedStore.setRaw(HIDDEN_KEY, str);
    }, []);

    // One-time cleanup of the categories older versions created on their own (only the empty ones).
    useEffect(() => {
        if (loading || readStore('task_default_categories_pruned', false)) return;
        const used = new Set(tasks.map((t) => t.category));
        updateCategories((prev) => {
            const next = prev.filter((c) => !LEGACY_DEFAULT_CATEGORIES.includes(c.name) || used.has(c.name));
            return next.length === prev.length ? prev : next;
        });
        writeStore('task_default_categories_pruned', true);
    }, [loading, tasks, updateCategories]);

    // Add categories from existing tasks (unless the person deleted them).
    useEffect(() => {
        if (!tasks.length) return;
        const used = [...new Set(tasks.map((t) => t.category).filter(Boolean))];
        updateCategories((prev) => {
            const names = prev.map((c) => c.name);
            const add = used.filter((n) => !names.includes(n) && !hidden.includes(n)).map((name) => ({ name, icon: iconForName(name) }));
            return add.length ? [...prev, ...add] : prev;
        });
    }, [tasks, hidden, updateCategories]);

    return { categories, hidden, updateCategories, updateHidden };
}

export function useNow() {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const id = setInterval(() => setNow(new Date()), 60000);
        return () => clearInterval(id);
    }, []);
    return now;
}

/**
 * The hub. Call it once per screen; render <TaskDialogs hub={hub} /> once next to it.
 */
/** An action sheet pops its own history entry as it closes; opening another layer in the same tick gets that pop (and closes at once). */
const afterSheet = (fn) => setTimeout(fn, 320);

export function useTaskHub() {
    const {
        tasks, completions, loading, addTask, deleteTaskWithUndo, updateTask, updateTaskStatus, updateTaskPriority, setTodayFocus, refreshTasks, deleteTask,
    } = useTasks();
    const { showToast } = useToast();
    const confirm = useConfirm();
    const timer = useTimerContext();
    const navigate = useNavigate();
    const sheet = useSheet();
    const { choose } = useActionSheet();
    const now = useNow();

    const { categories, updateCategories, updateHidden } = useCategories(tasks, loading);
    const categoriesByName = useMemo(() => Object.fromEntries(categories.map((c) => [c.name, c])), [categories]);
    const atLimit = categories.length >= CATEGORY_LIMIT;

    // dialogs
    const [newTask, setNewTask] = useState({ open: false, category: '', toToday: false });
    const [pickerOpen, setPickerOpen] = useState(false);
    const [reschedule, setReschedule] = useState({ open: false, one: null });
    const pendingAfterCategory = useRef(null);
    // TASK-9: the category quick capture adds to (last used, kept on this device).
    const [captureCategory, setCaptureCategory] = useState(() => readStore('tasks_capture_category', ''));
    const captureWaiting = useRef(false);
    const chooseCaptureCategory = useCallback((name) => { setCaptureCategory(name); writeStore('tasks_capture_category', name); }, []);
    const newTaskOpenRef = useRef(false);
    newTaskOpenRef.current = newTask.open;
    const categoriesRef = useRef(categories);
    categoriesRef.current = categories;

    /* ---------- categories ---------- */
    const createCategory = useCallback((draft) => {
        const name = draft.name.trim();
        if (!name) return false;
        if (categoriesRef.current.length >= CATEGORY_LIMIT) return false;
        if (categoriesRef.current.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
            showToast('Category already exists', 'error');
            return false;
        }
        const category = { name, icon: draft.icon, ...(Number.isFinite(draft.hue) ? { hue: draft.hue } : {}) };
        updateHidden((prev) => (prev.includes(name) ? prev.filter((n) => n !== name) : prev));
        updateCategories((prev) => [...prev, category]);
        showToast('Category created!', 'success');
        if (captureWaiting.current) {
            // TASK-9: the capture field was waiting for a category; select it, the text is still there.
            chooseCaptureCategory(name);
            captureWaiting.current = false;
        } else if (newTaskOpenRef.current) {
            setNewTask((p) => ({ ...p, category: name }));
        } else if (pendingAfterCategory.current) {
            setNewTask({ open: true, category: name, toToday: pendingAfterCategory.current.toToday });
        }
        pendingAfterCategory.current = null;
        return true;
    }, [showToast, updateCategories, updateHidden, chooseCaptureCategory]);

    const openNewCategory = useCallback(() => {
        if (categoriesRef.current.length >= CATEGORY_LIMIT) return;
        sheet.open({
            title: categoriesRef.current.length === 0 ? 'Create your first category' : 'New category',
            detents: ['large'],
            dirty: false,
            onClose: () => { pendingAfterCategory.current = null; captureWaiting.current = false; },
            content: ({ close }) => (
                <NewCategoryForm first={categoriesRef.current.length === 0} onCreate={(draft) => { if (createCategory(draft)) close(); }} onCancel={close} />
            ),
        });
    }, [sheet, createCategory]);

    // TASK-9: one-line capture. Estimate stays "Not sure" unless the text says "for 1h". Undo removes the new task.
    const handleQuickCapture = useCallback(async ({ title, due, estimate, toFocus }) => {
        const list = categoriesRef.current;
        const name = list.some((c) => c.name === captureCategory) ? captureCategory : list[0]?.name;
        if (!name) {
            // D-19: a task needs a category. Ask for one; the text stays in the field.
            captureWaiting.current = true;
            openNewCategory();
            return false;
        }
        try {
            const created = await addTask({
                title,
                category: name,
                due_at: due ? due.toISOString() : null,
                estimated_minutes: estimate || 0,
                focus_date: toFocus ? dayKey() : null,
                is_today_focus: toFocus ? 1 : 0,
            });
            showToast(toFocus ? `Added to today: ${truncate(title, 32)}` : `Added to ${name}: ${truncate(title, 32)}`, 'success', {
                action: { label: 'Undo', onClick: () => deleteTask(created.id) },
            });
            return true;
        } catch {
            showToast('Could not save the task. Restart the app if this keeps happening.', 'error');
            return false;
        }
    }, [captureCategory, addTask, deleteTask, showToast, openNewCategory]);

    const openNewTask = useCallback((categoryName, { toToday = false } = {}) => {
        const list = categoriesRef.current;
        if (list.length === 0) {
            pendingAfterCategory.current = { toToday };
            openNewCategory();
            return;
        }
        const valid = list.some((c) => c.name === categoryName);
        setNewTask({ open: true, category: valid ? categoryName : list[0].name, toToday });
    }, [openNewCategory]);

    const removeCategory = useCallback((name) => {
        updateHidden((prev) => (prev.includes(name) ? prev : [...prev, name]));
        updateCategories((prev) => prev.filter((c) => c.name !== name));
    }, [updateCategories, updateHidden]);

    const deleteCategory = useCallback(async (category) => {
        const { name } = category;
        const inside = tasks.filter((t) => t.category === name);
        if (inside.length === 0) {
            const index = categoriesRef.current.findIndex((c) => c.name === name);
            await deleteWithUndo({
                message: `Category "${name}" deleted.`,
                remove: () => removeCategory(name),
                restore: () => {
                    updateHidden((prev) => prev.filter((n) => n !== name));
                    updateCategories((prev) => {
                        if (prev.some((c) => c.name === name)) return prev;
                        const next = [...prev];
                        next.splice(Math.min(index, next.length), 0, category);
                        return next;
                    });
                },
            });
            return true;
        }
        const others = categoriesRef.current.filter((c) => c.name !== name);
        const n = inside.length;
        const ok = await confirm({
            title: `Delete “${name}”?`,
            body: `${n} ${n === 1 ? 'task is' : 'tasks are'} in it. ${n === 1 ? 'It keeps' : 'They keep'} the details, but won't be listed under a category.`,
            tone: 'danger',
            confirmLabel: 'Delete category',
            cancelLabel: 'Keep it',
            alternative: others.length ? {
                label: 'Move tasks and delete',
                choices: others.map((c) => ({ value: c.name, label: c.name })),
                choiceLabel: 'Move tasks to',
                choicePlaceholder: 'Choose a category',
                onSelect: async (target) => {
                    if (!target) return;
                    for (const t of inside) await updateTask(t.id, { category: target });
                    removeCategory(name);
                    showToast(`${n} ${n === 1 ? 'task' : 'tasks'} moved to ${target}. "${name}" deleted.`, 'success');
                },
            } : null,
        });
        if (ok) {
            removeCategory(name);
            showToast(`Category "${name}" deleted`, 'success');
        }
        return Boolean(ok);
    }, [tasks, confirm, removeCategory, updateHidden, updateCategories, updateTask, showToast]);

    /* ---------- tasks ---------- */
    const handleCreateTask = useCallback(async (task, { addToToday }) => {
        try {
            await addTask(task);
            setNewTask((p) => ({ ...p, open: false }));
            showToast(addToToday ? 'Task created and added to today' : 'Task created', 'success');
        } catch {
            showToast('Could not save the task. Restart the app if this keeps happening.', 'error');
        }
    }, [addTask, showToast]);

    const startFocus = useCallback(async (task) => {
        if (task.status === 'pending') await updateTaskStatus(task.id, 'progress');
        navigate('/focus', { state: { autoStart: true, taskId: task.id, taskTitle: task.title, timestamp: Date.now() } });
    }, [updateTaskStatus, navigate]);

    const removeFromFocus = useCallback(async (task) => {
        await setTodayFocus([task.id], false);
        showToast(`Moved out of today. It's still in ${task.category || 'its category'}.`, 'info', {
            action: { label: 'Undo', onClick: () => setTodayFocus([task.id], true) },
        });
    }, [setTodayFocus, showToast]);

    const addToFocus = useCallback(async (task) => {
        await setTodayFocus([task.id], true);
        showToast('Added to today', 'success');
    }, [setTodayFocus, showToast]);

    const setDue = useCallback(async (task, iso) => {
        await updateTask(task.id, { due_at: iso });
        showToast(iso ? `New date set for ${truncate(task.title, 32)}` : 'Date removed', 'success');
    }, [updateTask, showToast]);

    const moveToTomorrow = useCallback(async (task) => {
        if (task.due_at) await updateTask(task.id, { due_at: rescheduleDueDate('tomorrow', task, new Date()) });
        if (task.focus_date) {
            await moveFocusToTomorrow([task.id], []);
            await refreshTasks();
        }
        showToast(`Moved to tomorrow: ${truncate(task.title, 32)}`, 'success');
    }, [updateTask, refreshTasks, showToast]);

    const openReschedule = useCallback((one = null) => setReschedule({ open: true, one }), []);

    const completeTask = useCallback(async (task) => {
        await updateTaskStatus(task.id, 'completed');
    }, [updateTaskStatus]);

    const choosePriority = useCallback((task) => {
        const prio = Number(task.priority) || 0;
        const mark = (v) => (prio === v ? ' (current)' : '');
        return choose({
            title: 'Priority',
            actions: [
                { label: `High${mark(2)}`, icon: <Flag size={18} color="var(--danger)" />, onSelect: () => updateTaskPriority(task.id, 2) },
                { label: `Medium${mark(1)}`, icon: <Flag size={18} color="#e0a23a" />, onSelect: () => updateTaskPriority(task.id, 1) },
                { label: `Low${mark(0)}`, icon: <Flag size={18} color="#43b86b" />, onSelect: () => updateTaskPriority(task.id, 0) },
            ],
        });
    }, [choose, updateTaskPriority]);
    const chooseStatus = useCallback((task) => choose({
        title: 'Status',
        actions: [
            { label: `To do${task.status === 'pending' ? ' (current)' : ''}`, icon: <Circle size={18} />, onSelect: () => updateTaskStatus(task.id, 'pending') },
            { label: `In progress${task.status === 'progress' ? ' (current)' : ''}`, icon: <Loader size={18} />, onSelect: () => updateTaskStatus(task.id, 'progress') },
            { label: `Done${task.status === 'completed' ? ' (current)' : ''}`, icon: <CheckCircle2 size={18} />, onSelect: () => updateTaskStatus(task.id, 'completed') },
        ],
    }), [choose, updateTaskStatus]);

    /** The same items as the desktop context menu (taskMenuItems); priority and status open a second, short sheet. */
    const taskActions = useCallback((task) => {
        const done = task.status === 'completed';
        const inFocus = isInTodayFocus(task, new Date());
        const hasDate = Boolean(task.due_at || task.focus_date);
        const prio = ['Low', 'Medium', 'High'][Number(task.priority) || 0];
        const status = { pending: 'To do', progress: 'In progress', completed: 'Done' }[task.status] || 'To do';
        return [
            { label: 'Start focus', icon: <Play size={18} />, onSelect: () => startFocus(task), hidden: done },
            inFocus
                ? { label: 'Remove from today', icon: <PinOff size={18} />, onSelect: () => removeFromFocus(task) }
                : { label: "Add to Today's Focus", icon: <Pin size={18} />, onSelect: () => addToFocus(task), hidden: done },
            done
                ? { label: 'Mark not done', icon: <Circle size={18} />, onSelect: () => updateTaskStatus(task.id, 'pending') }
                : { label: 'Mark complete', icon: <CheckCircle2 size={18} />, onSelect: () => updateTaskStatus(task.id, 'completed') },
            { label: 'Move to tomorrow', icon: <CalendarPlus size={18} />, hidden: done || !hasDate, onSelect: () => moveToTomorrow(task) },
            { label: 'Reschedule…', icon: <CalendarClock size={18} />, hidden: done || !task.due_at, onSelect: () => afterSheet(() => openReschedule(task)) },
            { label: `Priority: ${prio}`, icon: <Flag size={18} />, onSelect: () => afterSheet(() => choosePriority(task)) },
            { label: `Status: ${status}`, icon: <Loader size={18} />, onSelect: () => afterSheet(() => chooseStatus(task)) },
            { label: 'Delete task', icon: <Trash2 size={18} />, danger: true, onSelect: () => deleteTaskWithUndo(task.id) },
        ];
    }, [startFocus, removeFromFocus, addToFocus, updateTaskStatus, moveToTomorrow, openReschedule, choosePriority, chooseStatus, deleteTaskWithUndo]);

    // A finger that long-pressed to open the menu must not pick an item on release (some browsers synthesise a click there).
    const openTaskMenu = useCallback((task) => {
        const born = performance.now();
        const guard = (a) => ({ ...a, onSelect: () => { if (performance.now() - born > 450) a.onSelect?.(); } });
        return choose({ title: truncate(task.title, 48), actions: taskActions(task).map(guard) });
    }, [choose, taskActions]);

    const categoryActions = useCallback((category, { open }) => [
        { label: 'Open', icon: <FolderOpen size={18} />, onSelect: () => open(category) },
        { label: 'Add task', icon: <Plus size={18} />, onSelect: () => afterSheet(() => openNewTask(category.name)) },
        { label: 'Delete category', icon: <Trash2 size={18} />, danger: true, onSelect: () => afterSheet(() => deleteCategory(category)) },
    ], [openNewTask, deleteCategory]);

    const hubRef = useRef(null);
    const openTask = useCallback((task) => sheet.open({
        title: 'Task', detents: ['large'],
        // Start focus is the main action: pinned to the bottom so it never hides below the fields.
        footer: task.status === 'completed' ? undefined : ({ close }) => (
            <button type="button" className="mx-btn mx-btn-primary mx-btn-block" onClick={() => { close(); hubRef.current.startFocus(task); }}>
                <Play size={18} fill="currentColor" /> Start focus
            </button>
        ),
        content: ({ close }) => <TaskSheet taskId={task.id} hub={hubRef.current} onClose={close} />,
    }), [sheet]);
    const openFilters = useCallback((prefsId, onClearQuery) => sheet.open({
        title: 'View and filter', detents: ['large'],
        content: () => <FilterSheet prefsId={prefsId} onClearQuery={onClearQuery} />,
    }), [sheet]);

    const hub = {
        // data
        tasks, completions, loading, categories, categoriesByName, atLimit, now, timer, today: dayKey(now),
        // dialogs
        newTask, setNewTask, pickerOpen, setPickerOpen, reschedule, setReschedule,
        // task api
        addTask, updateTask, updateTaskStatus, updateTaskPriority, setTodayFocus, deleteTaskWithUndo, refreshTasks,
        handleCreateTask, startFocus, removeFromFocus, addToFocus, setDue, moveToTomorrow, completeTask, openReschedule,
        capture: { category: captureCategory, setCategory: chooseCaptureCategory, submit: handleQuickCapture },
        openNewTask, openNewCategory, createCategory, deleteCategory, taskActions, openTaskMenu, categoryActions,
        showToast, openTask, openFilters,
    };
    hubRef.current = hub;
    return hub;
}

/** State of the "Today's Focus" pane: nudges, carry-over, done list. */
export function useFocusPane(hub) {
    const { tasks, completions, now, today, showToast, setTodayFocus } = hub;
    const [dismissedNudges, setDismissedNudges] = useState(() => {
        const saved = readStore('tasks_nudges_dismissed', null);
        return saved && saved.day === dayKey() ? saved.ids : [];
    });
    const [carryDismissedDay, setCarryDismissedDay] = useState(() => readStore('tasks_carryover_dismissed_day', null));
    const [doneOpen, setDoneOpen] = useState(() => readStore('tasks_done_today_open', true));

    useEffect(() => { writeStore('tasks_nudges_dismissed', { day: today, ids: dismissedNudges }); }, [dismissedNudges, today]);

    const focusProgress = useMemo(() => getFocusProgress({ tasks, completions, now }), [tasks, completions, now]);
    const workEnd = useSettings().settings.calendar?.workEnd; // TASK-23: time left today ends at the working hours end
    const workStart = useSettings().settings.calendar?.workStart; // TASK-24: an end before the start runs past midnight
    const nudges = useMemo(
        () => buildNudges({ focusTasks: focusProgress.open, now, dismissedIds: dismissedNudges, dayEnd: workEnd, dayStart: workStart }).slice(0, MAX_VISIBLE_NUDGES),
        [focusProgress.open, now, dismissedNudges, workEnd, workStart],
    );
    const carryOverAll = useMemo(() => getCarryOverCandidates(tasks, now), [tasks, now]);
    const carryOver = carryDismissedDay === today ? [] : carryOverAll;
    const carryOverIds = useMemo(() => new Set(carryOverAll.map((t) => t.id)), [carryOverAll]);
    const doneToday = useMemo(() => completionsOnDay(completions, now), [completions, now]);
    const stats = useMemo(() => computeProgress({ completions, tasks, now }), [completions, tasks, now]);

    const carryAdd = async () => {
        const ids = carryOverAll.map((t) => t.id);
        await setTodayFocus(ids, true);
        showToast(ids.length === 1 ? 'Added it back to today' : `Added ${ids.length} tasks back to today`, 'success');
    };
    const carryDismiss = async () => {
        setCarryDismissedDay(today);
        writeStore('tasks_carryover_dismissed_day', today);
        await setTodayFocus(carryOverAll.map((t) => t.id), false);
    };
    const nudgeAction = (nudge) => {
        if (nudge.action === 'reschedule') { hub.openReschedule(); return; }
        const task = focusProgress.open.find((t) => t.id === nudge.taskId);
        if (task) hub.startFocus(task);
    };
    const nudgeDismiss = (nudge) => setDismissedNudges((prev) => (prev.includes(nudge.id) ? prev : [...prev, nudge.id]));
    const toggleDone = () => setDoneOpen((prev) => { writeStore('tasks_done_today_open', !prev); return !prev; });
    const pickerConfirm = async (ids) => {
        await setTodayFocus(ids, true);
        hub.setPickerOpen(false);
        showToast(ids.length === 1 ? 'Added 1 task to today' : `Added ${ids.length} tasks to today`, 'success');
    };
    const completeWithToast = async (task) => {
        await hub.updateTaskStatus(task.id, 'completed');
        const remaining = focusProgress.open.length - 1;
        showToast(remaining > 0 ? `Done: ${truncate(task.title, 32)}. ${remaining} to go.` : "That's everything you picked for today.", 'success');
    };

    return {
        focusProgress, nudges, carryOver, carryOverIds, doneToday, stats, doneOpen, toggleDone,
        carryAdd, carryDismiss, nudgeAction, nudgeDismiss, pickerConfirm, completeWithToast,
        focusMinutesToday: hub.timer?.getTodayMinutes ? hub.timer.getTodayMinutes() : 0,
        categoryStatsFor: (name) => categoryStats({ tasks, completions, categoryName: name, now }),
    };
}
