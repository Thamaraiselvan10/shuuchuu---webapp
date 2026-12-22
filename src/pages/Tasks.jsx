import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import {
    Plus, Play, Pin, PinOff, CheckCircle2, Circle, CalendarPlus, CalendarClock, Trash2, FolderOpen, Inbox, CalendarDays, ArrowDownUp,
} from '../components/icons';
import { useTasks } from '../context/TasksContext';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import { deleteWithUndo } from '../utils/undo';
import { useTimerContext } from '../context/TimerContext';
import Modal from '../components/Modal';
import ActionMenu from '../components/ActionMenu';
import { moveFocusToTomorrow } from '../services/dayRitual';
import TaskWindow from '../components/TaskWindow';
import CategoryIcon from '../components/CategoryIcon';
import CategoryIconPicker from '../components/CategoryIconPicker';
import { DEFAULT_CATEGORY_ICON, iconForName } from '../data/categoryIcons';
import ProgressPanel from '../components/tasks/ProgressPanel';
import TaskDetail from '../components/tasks/TaskDetail';
import RescheduleModal from '../components/tasks/RescheduleModal';
import { TaskGroup, TabEmpty, TodayList, SortContext } from '../components/tasks/TaskLists';
import { TasksNav, CategoryFilter } from '../components/tasks/TasksNav';
import TaskComposer from '../components/tasks/TaskComposer';
import { splitTasks, SORT_OPTIONS } from '../utils/taskPlan';
import NewTaskModal from '../components/tasks/NewTaskModal';
import TaskDock from '../components/tasks/TaskDock';
import QuickCapture from '../components/tasks/QuickCapture';

const FOCUS_WINDOW_NAME = "Today's Focus";
import {
    dayKey, isInTodayFocus, getCarryOverCandidates, getFocusProgress, buildNudges,
    computeProgress, completionsOnDay, truncate, MAX_VISIBLE_NUDGES,
    LEGACY_DEFAULT_CATEGORIES, rescheduleDueDate,
} from '../utils/taskInsights';
import { syncedStore } from '../services/syncedStore';
import '../components/tasks/tasks.css';
import Wordmark from '../components/brand/Wordmark';

// Per-viewer UI memory. Storage can be unavailable; the page works without it.
const readStore = (key, fallback) => {
    try {
        const raw = localStorage.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
    } catch {
        return fallback;
    }
};
const writeStore = (key, value) => {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // ignore
    }
};

// SYNC-2: the category list and the hidden-category list follow the person (syncedStore, app_meta state:*).
const parseCategories = (raw) => {
    try {
        const parsed = raw ? JSON.parse(raw) : null;
        // Filter out Today's Focus if it exists (cleanup)
        return Array.isArray(parsed) ? parsed.filter(c => c.name !== "Today's Focus") : null;
    } catch { return null; }
};

const Tasks = () => {
    const {
        tasks, completions, loading, addTask, deleteTaskWithUndo, toggleTaskStatus, updateTask,
        updateTaskStatus, updateTaskPriority, setTodayFocus, refreshTasks, deleteTask,
    } = useTasks();
    const { showToast } = useToast();
    const confirm = useConfirm();
    const timer = useTimerContext();
    const navigate = useNavigate();

    // Categories with icons
    const [categories, setCategories] = useState(() => {
        try {
            const parsed = parseCategories(syncedStore.getRaw('task_categories_v2'));
            if (parsed) return parsed;

            // Migrate from old format
            const oldCategories = localStorage.getItem('task_categories');
            if (oldCategories) {
                const oldList = JSON.parse(oldCategories);
                if (Array.isArray(oldList)) {
                    return oldList.map(name => ({
                        name,
                        icon: getDefaultIcon(name)
                    }));
                }
            }
        } catch (e) {
            console.error('Failed to load categories:', e);
        }

        // No ready-made categories: the user creates their own (ownership, own mental model).
        return [];
    });

    // Window management state - persist open windows across navigation
    const [openWindows, setOpenWindows] = useState(() => {
        const saved = sessionStorage.getItem('desktop_open_windows');
        return saved ? JSON.parse(saved) : [];
    });
    const [restoreFrom, setRestoreFrom] = useState(null); // TASK-7: chip centre the restored window grows from
    const [minimizedWindows, setMinimizedWindows] = useState(() => {
        const saved = sessionStorage.getItem('desktop_minimized_windows');
        return saved ? JSON.parse(saved) : [];
    });
    // TASK-8: positions are per launch (sessionStorage), never kept across restarts; the old localStorage copy is dropped.
    const [windowPositions, setWindowPositions] = useState(() => {
        try { localStorage.removeItem('desktop_window_positions'); } catch { /* storage unavailable */ }
        try { const saved = sessionStorage.getItem('desktop_window_positions'); return saved ? JSON.parse(saved) : {}; } catch { return {}; }
    });
    const [windowSizes, setWindowSizes] = useState(() => {
        const saved = sessionStorage.getItem('desktop_window_sizes');
        return saved ? JSON.parse(saved) : {};
    });
    const [topZIndex, setTopZIndex] = useState(1);

    // Modal states
    const [isNewTaskModalOpen, setIsNewTaskModalOpen] = useState(false);
    const [isNewCategoryModalOpen, setIsNewCategoryModalOpen] = useState(false);
    const [sortBy, setSortBy] = useState(() => (['due', 'priority', 'newest', 'oldest'].includes(localStorage.getItem('tasks_sort')) ? localStorage.getItem('tasks_sort') : 'due')); // TASK-16
    const [sortMenu, setSortMenu] = useState(null);
    const [isRescheduleOpen, setIsRescheduleOpen] = useState(false);
    // One task sent to the reschedule dialog from its menu (UI-2). Null means the overdue list.
    const [rescheduleOne, setRescheduleOne] = useState(null);
    const [isContentBlurred, setIsContentBlurred] = useState(() => {
        const saved = localStorage.getItem('isContentBlurred');
        return saved ? JSON.parse(saved) : false;
    });

    const toggleContentBlur = () => {
        setIsContentBlurred(!isContentBlurred);
    };

    // Persist blur state and auto-clean
    useEffect(() => {
        if (openWindows.length === 0 && isContentBlurred) {
            setIsContentBlurred(false);
            localStorage.setItem('isContentBlurred', 'false');
        }
    }, [openWindows]);

    useEffect(() => {
        localStorage.setItem('isContentBlurred', JSON.stringify(isContentBlurred));
    }, [isContentBlurred]);

    // New task form: which category it opens with, and whether "Add to today" starts on.
    const [taskFormDefaults, setTaskFormDefaults] = useState({ category: '', toToday: false });
    // When there are no categories yet, creating a task first asks for a category,
    // then continues to the task form.
    const [pendingTaskAfterCategory, setPendingTaskAfterCategory] = useState(null);

    // TASK-9: the category quick capture adds to (last used, kept on this device).
    const [captureCategory, setCaptureCategory] = useState(() => readStore('tasks_capture_category', ''));
    const [captureWaitingForCategory, setCaptureWaitingForCategory] = useState(false);
    const chooseCaptureCategory = (name) => { setCaptureCategory(name); writeStore('tasks_capture_category', name); };

    // TASK-13: three places (Inbox, Today, Planned later) and an optional category filter. The tab is kept on this device.
    const [tab, setTabState] = useState(() => { const t = readStore('tasks_tab', 'today'); return ['inbox', 'today', 'planned'].includes(t) ? t : 'today'; });
    const setTab = (t) => { setTabState(t); writeStore('tasks_tab', t); };
    const [catFilter, setCatFilter] = useState('');
    const [detailId, setDetailId] = useState(null); // TASK-15: the open details popup
    const [composer, setComposer] = useState(null); // TASK-14: null (closed) or { key, category, date }
    useEffect(() => { setComposer(null); }, [tab]); // a fresh tab starts with the quiet "Add task" row, not an open box

    // New category form
    const [newCategory, setNewCategory] = useState({ name: '', icon: DEFAULT_CATEGORY_ICON, hue: null });

    // Context menu
    const [contextMenu, setContextMenu] = useState(null);

    // Refs
    const containerRef = useRef(null);

    // One-time cleanup: older versions created General, Work, Personal, Study,
    // Goal and Events automatically. Remove the ones that hold no tasks.
    useEffect(() => {
        if (loading || readStore('task_default_categories_pruned', false)) return;
        const used = new Set(tasks.map(t => t.category));
        setCategories(prev => prev.filter(c => !LEGACY_DEFAULT_CATEGORIES.includes(c.name) || used.has(c.name)));
        writeStore('task_default_categories_pruned', true);
    }, [loading, tasks]);

    // "Now" ticks every minute so nudges, due labels and the day rollover stay current.
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const id = setInterval(() => setNow(new Date()), 60000);
        return () => clearInterval(id);
    }, []);
    const today = dayKey(now);

    // Dismissed nudges reset every day.
    const [dismissedNudges, setDismissedNudges] = useState(() => {
        const saved = readStore('tasks_nudges_dismissed', null);
        return saved && saved.day === dayKey() ? saved.ids : [];
    });
    const [carryDismissedDay, setCarryDismissedDay] = useState(() => readStore('tasks_carryover_dismissed_day', null));
    const [doneOpen, setDoneOpen] = useState(() => readStore('tasks_done_today_open', true));
    const [highlightFocus, setHighlightFocus] = useState(false);

    useEffect(() => {
        writeStore('tasks_nudges_dismissed', { day: today, ids: dismissedNudges });
    }, [dismissedNudges, today]);

    // Save categories (synced). Writing the untouched empty default is not an edit, so it never beats the cloud.
    useEffect(() => {
        const next = JSON.stringify(categories);
        if (next !== (syncedStore.getRaw('task_categories_v2') ?? '[]')) syncedStore.setRaw('task_categories_v2', next);
    }, [categories]);
    useEffect(() => syncedStore.subscribe('task_categories_v2', ({ remote, raw }) => {
        const list = remote && parseCategories(raw);
        if (list) setCategories(list);
    }), []);

    // Categories the person deleted while tasks still used the name. The "add categories
    // from existing tasks" rule below must not bring them back.
    const [hiddenCategories, setHiddenCategories] = useState(() => syncedStore.get('task_categories_hidden_v1', []));
    useEffect(() => {
        const next = JSON.stringify(hiddenCategories);
        if (next !== (syncedStore.getRaw('task_categories_hidden_v1') ?? '[]')) syncedStore.setRaw('task_categories_hidden_v1', next);
    }, [hiddenCategories]);
    useEffect(() => syncedStore.subscribe('task_categories_hidden_v1', ({ remote }) => {
        if (remote) setHiddenCategories(syncedStore.get('task_categories_hidden_v1', []));
    }), []);

    // Save window positions
    useEffect(() => {
        sessionStorage.setItem('desktop_window_positions', JSON.stringify(windowPositions));
    }, [windowPositions]);

    // Save open windows to sessionStorage
    useEffect(() => {
        sessionStorage.setItem('desktop_open_windows', JSON.stringify(openWindows));
    }, [openWindows]);

    // Save minimized windows to sessionStorage
    useEffect(() => {
        sessionStorage.setItem('desktop_minimized_windows', JSON.stringify(minimizedWindows));
    }, [minimizedWindows]);

    // Save window sizes to sessionStorage
    useEffect(() => {
        sessionStorage.setItem('desktop_window_sizes', JSON.stringify(windowSizes));
    }, [windowSizes]);

    // ?focus=true (from the Dashboard) briefly highlights Today's Focus, which now leads the page.
    const [searchParams, setSearchParams] = useSearchParams();
    useEffect(() => {
        if (searchParams.get('focus') === 'true') {
            setTab('today');
            setHighlightFocus(true);
            const id = setTimeout(() => setHighlightFocus(false), 1600);
            return () => clearTimeout(id);
        }
    }, [searchParams]);

    // Add categories from existing tasks
    useEffect(() => {
        if (tasks.length > 0) {
            const usedCategories = [...new Set(tasks.map(t => t.category).filter(Boolean))];
            setCategories(prev => {
                const existingNames = prev.map(c => c.name);
                const newCategories = usedCategories
                    .filter(name => !existingNames.includes(name) && !hiddenCategories.includes(name))
                    .map(name => ({ name, icon: getDefaultIcon(name) }));
                return newCategories.length ? [...prev, ...newCategories] : prev;
            });
        }
    }, [tasks, hiddenCategories]);

    // Helper to get default icon for category name
    function getDefaultIcon(name) {
        return iconForName(name);
    }

    // ---------- Derived data ----------
    const categoriesByName = useMemo(
        () => Object.fromEntries(categories.map(c => [c.name, c])),
        [categories]
    );
    const focusProgress = useMemo(
        () => getFocusProgress({ tasks, completions, now }),
        [tasks, completions, now]
    );
    const nudges = useMemo(
        () => buildNudges({ focusTasks: focusProgress.open, now, dismissedIds: dismissedNudges }).slice(0, MAX_VISIBLE_NUDGES),
        [focusProgress.open, now, dismissedNudges]
    );
    const carryOverAll = useMemo(() => getCarryOverCandidates(tasks, now), [tasks, now]);
    const carryOver = carryDismissedDay === today ? [] : carryOverAll;
    const carryOverIds = useMemo(() => new Set(carryOverAll.map(t => t.id)), [carryOverAll]);
    const doneToday = useMemo(() => completionsOnDay(completions, now), [completions, now]);
    const stats = useMemo(() => computeProgress({ completions, tasks, now }), [completions, tasks, now]);
    const focusMinutesToday = timer?.getTodayMinutes ? timer.getTodayMinutes() : 0;

    // TASK-13: Inbox (no day yet), Planned later (a day ahead, by day), Due today but not picked.
    const split = useMemo(() => splitTasks(tasks, now, catFilter), [tasks, now, catFilter]);
    const allSplit = useMemo(() => splitTasks(tasks, now, ''), [tasks, now]);
    const hasUncategorised = tasks.some(t => !t.category && t.status !== 'completed');
    const tabCounts = { inbox: allSplit.inbox.length, today: focusProgress.open.length + allSplit.dueToday.length, planned: allSplit.plannedCount };

    // ---------- Window management ----------
    const openCategoryWindow = (category) => {
        if (minimizedWindows.includes(category.name)) {
            // Restore from minimized
            setMinimizedWindows(prev => prev.filter(n => n !== category.name));
            if (!openWindows.find(w => w.name === category.name)) {
                setOpenWindows(prev => [...prev, category]);
            }
        } else if (!openWindows.find(w => w.name === category.name)) {
            // Open new window
            const offset = openWindows.length * 30;
            setWindowPositions(prev => ({
                ...prev,
                [category.name]: prev[category.name] || { x: 150 + offset, y: 80 + offset }
            }));
            setWindowSizes(prev => ({
                ...prev,
                [category.name]: prev[category.name] || { width: 700, height: 500 }
            }));
            setOpenWindows(prev => [...prev, { ...category, zIndex: topZIndex + 1 }]);
            setTopZIndex(prev => prev + 1);
        }
        bringToFront(category.name);
    };

    const closeWindow = (name) => {
        setRestoreFrom(null); // kept while open so the grow animation is not re-run; cleared on close
        setOpenWindows(prev => prev.filter(w => w.name !== name));
    };

    const minimizeWindow = (name) => {
        setRestoreFrom(null);
        setOpenWindows(prev => prev.filter(w => w.name !== name));
        if (!minimizedWindows.includes(name)) {
            setMinimizedWindows(prev => [...prev, name]);
        }
    };

    const maximizeWindow = (name) => {
        setOpenWindows(prev => prev.map(w =>
            w.name === name ? { ...w, isMaximized: !w.isMaximized } : w
        ));
    };

    const bringToFront = (name) => {
        const newZ = topZIndex + 1;
        setTopZIndex(newZ);
        setOpenWindows(prev => prev.map(w =>
            w.name === name ? { ...w, zIndex: newZ } : w
        ));
    };

    // TASK-8: keep a window grabbable. The title bar stays below the app header (top of the scrolling page area,
    // measured, not hard-coded), at least 120 px stays visible sideways, and it never goes under the bottom edge.
    const sizesRef = useRef(windowSizes);
    sizesRef.current = windowSizes;
    const clampPosition = useCallback((name, pos, sizeOverride) => {
        if (!pos) return pos;
        let top = 0;
        // The page area under the header: the nearest scrolling ancestor, else the container itself.
        let el = containerRef.current;
        for (let n = el && el.parentElement; n && n !== document.body; n = n.parentElement) {
            const oy = getComputedStyle(n).overflowY;
            if (oy === 'auto' || oy === 'scroll') { el = n; break; }
        }
        const r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null;
        if (r) top = Math.max(0, r.top);
        const w = (sizeOverride || sizesRef.current[name] || { width: 700 }).width;
        const x = Math.min(Math.max(pos.x, 120 - w), window.innerWidth - 120);
        const y = Math.min(Math.max(pos.y, top), window.innerHeight - 48);
        return { x, y };
    }, []);

    const handlePositionChange = (name, position) => {
        setWindowPositions(prev => ({ ...prev, [name]: clampPosition(name, position) }));
    };

    const handleSizeChange = (name, size) => {
        setWindowSizes(prev => ({ ...prev, [name]: size }));
        setWindowPositions(prev => (prev[name] ? { ...prev, [name]: clampPosition(name, prev[name], size) } : prev));
    };

    // Repair on mount and when the app window is resized: an off-screen window comes back.
    useEffect(() => {
        const repair = () => setWindowPositions(prev => {
            let changed = false;
            const next = {};
            for (const [k, v] of Object.entries(prev)) {
                const c = clampPosition(k, v);
                if (c.x !== v.x || c.y !== v.y) changed = true;
                next[k] = c;
            }
            return changed ? next : prev;
        });
        repair();
        window.addEventListener('resize', repair);
        return () => window.removeEventListener('resize', repair);
    }, [clampPosition]);

    // Open Today's Focus as a board window
    const openFocusWindow = () => {
        const focusWindowName = "Today's Focus";
        if (minimizedWindows.includes(focusWindowName)) {
            setMinimizedWindows(prev => prev.filter(n => n !== focusWindowName));
            bringToFront(focusWindowName);
            return;
        }

        if (!openWindows.find(w => w.name === focusWindowName)) {
            setOpenWindows(prev => [...prev, {
                name: focusWindowName,
                icon: 'lucide:Target',
                type: 'focus', // Special identifier
                zIndex: Math.max(...prev.map(w => w.zIndex || 0), 0) + 1
            }]);
            setWindowPositions(prev => ({
                ...prev,
                [focusWindowName]: { x: 100, y: 100 }
            }));
        } else {
            bringToFront(focusWindowName);
        }
    };

    // ---------- Task actions ----------
    const openNewTaskModal = (categoryName, { toToday = false } = {}) => {
        // TASK-14: adding a task opens the inline composer at the top of the list (no pop-up).
        const valid = categories.some(c => c.name === categoryName);
        setComposer({
            key: Date.now(),
            category: valid ? categoryName : (catFilter && catFilter !== '__none' ? catFilter : ''),
            date: toToday || tab === 'today' ? 'today' : tab === 'planned' ? 'tomorrow' : 'none',
        });
    };

    // ?new=1 (from the command palette, NAV-2) opens the new-task form.
    useEffect(() => {
        if (searchParams.get('new') !== '1' || loading) return;
        setSearchParams({}, { replace: true });
        openNewTaskModal(undefined, { toToday: true });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [searchParams, loading]);

    const handleCreateTask = async (taskToCreate, { addToToday }) => {
        try {
            await addTask(taskToCreate);
            setIsNewTaskModalOpen(false);
            showToast(addToToday ? 'Task created and added to today' : 'Task created', 'success');
        } catch {
            showToast('Could not save the task. Restart the app if this keeps happening.', 'error');
        }
    };

    // TASK-9: one-line capture. Estimate stays "Not sure" unless the text says "for 1h". Undo removes the new task.
    const handleQuickCapture = async ({ title, due, estimate, toFocus }) => {
        const name = categories.some(c => c.name === captureCategory) ? captureCategory : ''; // '' = Inbox
        try {
            const created = await addTask({
                title,
                category: name,
                due_at: due ? due.toISOString() : null,
                estimated_minutes: estimate || 0,
                focus_date: toFocus ? dayKey() : null,
                is_today_focus: toFocus ? 1 : 0,
            });
            showToast(toFocus ? `Added to today: ${truncate(title, 32)}` : due ? `Planned: ${truncate(title, 32)}` : `Added to Inbox: ${truncate(title, 32)}`, 'success', {
                action: { label: 'Undo', onClick: () => deleteTask(created.id) },
            });
            return true;
        } catch {
            showToast('Could not save the task. Restart the app if this keeps happening.', 'error');
            return false;
        }
    };

    // TASK-14: add from the composer. Today means Today's tasks, a date means Planned later, neither means the Inbox.
    const handleComposerSubmit = async ({ title, category, priority, due_at, estimated_minutes, toToday }) => {
        try {
            const created = await addTask({
                title, category, priority, due_at, estimated_minutes,
                focus_date: toToday ? dayKey() : null,
                is_today_focus: toToday ? 1 : 0,
            });
            const where = toToday ? 'Added to today' : due_at ? 'Planned' : 'Added to Inbox';
            showToast(`${where}: ${truncate(title, 32)}`, 'success', { action: { label: 'Undo', onClick: () => deleteTask(created.id) } });
        } catch {
            showToast('Could not save the task. Restart the app if this keeps happening.', 'error');
        }
    };

    // Small and reversible: delete at once, offer Undo (UI-1, TASK-1).
    const handleDeleteTask = (id) => deleteTaskWithUndo(id);

    // TASK-12: ticking a row in Inbox or a category. Small and reversible: Undo in the toast.
    const handleCompleteRow = async (task) => {
        await updateTaskStatus(task.id, 'completed');
        showToast(`Done: ${truncate(task.title, 32)}`, 'success', { action: { label: 'Undo', onClick: () => updateTaskStatus(task.id, 'pending') } });
    };
    const handleAddToToday = async (task) => {
        await setTodayFocus([task.id], true);
        showToast(`Added to today: ${truncate(task.title, 32)}`, 'success', { action: { label: 'Undo', onClick: () => setTodayFocus([task.id], false) } });
    };
    // TASK-13: give a task a day. Today = Today's tasks; the others set the due day (reversible with Undo).
    const handlePlanTask = async (task, kind) => {
        if (kind === 'today') return handleAddToToday(task);
        const prev = { due_at: task.due_at || null, planned_start: task.planned_start || null, planned_minutes: task.planned_minutes || null, focus_date: task.focus_date || null };
        const patch = kind === 'none'
            ? { due_at: null, planned_start: null, planned_minutes: null }
            : { due_at: rescheduleDueDate(kind, task, now), planned_start: null, planned_minutes: null, focus_date: null };
        await updateTask(task.id, patch);
        showToast(kind === 'none' ? 'Back in your Inbox' : `Planned: ${truncate(task.title, 32)}`, 'success', { action: { label: 'Undo', onClick: () => updateTask(task.id, prev) } });
    };

    const handleCompleteFocusTask = async (task) => {
        await updateTaskStatus(task.id, 'completed');
        const remaining = focusProgress.open.length - 1;
        showToast(
            remaining > 0 ? `Done: ${truncate(task.title, 32)}. ${remaining} to go.` : 'That\'s everything you picked for today.',
            'success'
        );
    };

    // ▶ Focus: commit to the task (In progress) and open Focus Time.
    const handleStartFocus = useCallback(async (task) => {
        if (task.status === 'pending') {
            await updateTaskStatus(task.id, 'progress');
        }
        navigate('/focus', { state: { autoStart: true, taskId: task.id, taskTitle: task.title, timestamp: Date.now() } });
    }, [updateTaskStatus, navigate]);

    const handleRemoveFromFocus = async (task) => {
        await setTodayFocus([task.id], false);
        showToast(`Moved out of today. It's still in ${task.category || 'its category'}.`, 'info', {
            action: { label: 'Undo', onClick: () => setTodayFocus([task.id], true) },
        });
    };

    const handleCarryAdd = async () => {
        const ids = carryOverAll.map(t => t.id);
        await setTodayFocus(ids, true);
        showToast(ids.length === 1 ? 'Added it back to today' : `Added ${ids.length} tasks back to today`, 'success');
    };

    // "Not now": clear the old focus flag. The tasks stay in their categories, untouched.
    const handleCarryDismiss = async () => {
        setCarryDismissedDay(today);
        writeStore('tasks_carryover_dismissed_day', today);
        await setTodayFocus(carryOverAll.map(t => t.id), false);
    };

    const handleNudgeAction = (nudge) => {
        if (nudge.action === 'reschedule') {
            setIsRescheduleOpen(true);
            return;
        }
        const task = focusProgress.open.find(t => t.id === nudge.taskId);
        if (task) handleStartFocus(task);
    };

    const handleNudgeDismiss = (nudge) => {
        setDismissedNudges(prev => (prev.includes(nudge.id) ? prev : [...prev, nudge.id]));
    };

    const handleSetDue = async (task, iso) => {
        await updateTask(task.id, { due_at: iso });
        showToast(iso ? `New date set for ${truncate(task.title, 32)}` : 'Date removed', 'success');
    };

    // Moves the focus day and the due date (if any) to tomorrow, keeping the time of day.
    const handleMoveToTomorrow = async (task) => {
        if (task.due_at) await updateTask(task.id, { due_at: rescheduleDueDate('tomorrow', task, now) });
        if (task.focus_date) {
            await moveFocusToTomorrow([task.id], []);
            await refreshTasks();
        }
        showToast(`Moved to tomorrow: ${truncate(task.title, 32)}`, 'success');
    };

    const toggleDoneOpen = () => {
        setDoneOpen(prev => {
            writeStore('tasks_done_today_open', !prev);
            return !prev;
        });
    };

    // ---------- Category actions ----------
    const CATEGORY_LIMIT = 15;

    const handleCreateCategory = () => {
        if (!newCategory.name.trim()) return;

        // The limit is shown inline where "New category" is (atLimit); this is only a guard.
        if (categories.length >= CATEGORY_LIMIT) return;

        if (categories.some(c => c.name.toLowerCase() === newCategory.name.trim().toLowerCase())) {
            showToast('Category already exists', 'error');
            return;
        }

        const category = {
            name: newCategory.name.trim(),
            icon: newCategory.icon || DEFAULT_CATEGORY_ICON,
            ...(Number.isFinite(newCategory.hue) ? { hue: newCategory.hue } : {}),
        };

        setHiddenCategories(prev => prev.filter(n => n !== category.name));
        setCategories(prev => [...prev, category]);
        setNewCategory({ name: '', icon: DEFAULT_CATEGORY_ICON, hue: null });
        setIsNewCategoryModalOpen(false);
        showToast('Category created!', 'success');

        if (captureWaitingForCategory) {
            // TASK-9: the capture field was waiting for a category; select it, the text is still there.
            chooseCaptureCategory(category.name);
            setCaptureWaitingForCategory(false);
        } else if (isNewTaskModalOpen) {
            // Created from inside the task form: select it there.
            setTaskFormDefaults(prev => ({ ...prev, category: category.name }));
        } else if (pendingTaskAfterCategory) {
            // First category: continue straight to the task the user wanted to add.
            setTaskFormDefaults({ category: category.name, toToday: pendingTaskAfterCategory.toToday });
            setPendingTaskAfterCategory(null);
            setIsNewTaskModalOpen(true);
        }
    };

    const closeCategoryModal = () => {
        setIsNewCategoryModalOpen(false);
        setPendingTaskAfterCategory(null);
        setCaptureWaitingForCategory(false);
    };

    // "..." buttons pass { rect }, right-clicks pass a point (UI-2).
    const openMenu = (type, data, e) => {
        e.preventDefault();
        setContextMenu({ type, data, anchor: e.rect ? { rect: e.rect } : { x: e.clientX, y: e.clientY } });
    };
    const handleCategoryMenu = (e, category) => openMenu('category', category, e);
    const handlePlanMenu = (e, task) => {
        const r = e.currentTarget?.getBoundingClientRect?.();
        openMenu('plan', task, r ? { preventDefault: () => {}, rect: r, clientX: r.left, clientY: r.bottom + 4 } : e);
    };
    const handleTaskContextMenu = (e, task) => openMenu('task', task, e);

    const atLimit = categories.length >= CATEGORY_LIMIT;
    const openNewCategory = () => { if (!atLimit) setIsNewCategoryModalOpen(true); };

    // Removes the category from the list and closes its window. Its tasks are not touched.
    const removeCategory = (name) => {
        setHiddenCategories(prev => (prev.includes(name) ? prev : [...prev, name]));
        setCategories(prev => prev.filter(c => c.name !== name));
        closeWindow(name);
        setMinimizedWindows(prev => prev.filter(n => n !== name));
    };

    const handleDeleteCategory = async (category) => {
        setContextMenu(null);
        const { name } = category;
        const inside = getTasksForCategory(name);

        if (inside.length === 0) {
            // Empty: delete at once, Undo puts it back in the same place.
            const index = categories.findIndex(c => c.name === name);
            await deleteWithUndo({
                message: `Category "${name}" deleted.`,
                remove: () => removeCategory(name),
                restore: () => {
                    setHiddenCategories(prev => prev.filter(n => n !== name));
                    setCategories(prev => {
                        if (prev.some(c => c.name === name)) return prev;
                        const next = [...prev];
                        next.splice(Math.min(index, next.length), 0, category);
                        return next;
                    });
                },
            });
            return;
        }

        const others = categories.filter(c => c.name !== name);
        const n = inside.length;
        const ok = await confirm({
            title: `Delete “${name}”?`,
            body: `${n} ${n === 1 ? 'task is' : 'tasks are'} in it. ${n === 1 ? 'It keeps' : 'They keep'} the details, but won't be listed under a category.`,
            tone: 'danger',
            confirmLabel: 'Delete category',
            cancelLabel: 'Keep it',
            alternative: others.length ? {
                label: 'Move tasks and delete',
                choices: others.map(c => ({ value: c.name, label: c.name })),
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
    };

    // Get tasks for a category
    const getTasksForCategory = (categoryName) => {
        return tasks.filter(t => t.category === categoryName);
    };

    // ---------- Action menus (UI-2) ----------
    const taskMenuItems = (task) => {
        const done = task.status === 'completed';
        const inFocus = isInTodayFocus(task, now);
        const hasDate = Boolean(task.due_at || task.focus_date);
        return [
            { label: 'Start focus', icon: <Play size={15} />, onSelect: () => handleStartFocus(task), hidden: done },
            inFocus
                ? { label: 'Remove from today', icon: <PinOff size={15} />, onSelect: () => handleRemoveFromFocus(task) }
                : { label: "Add to Today's Focus", icon: <Pin size={15} />, onSelect: async () => { await setTodayFocus([task.id], true); showToast('Added to today', 'success'); }, hidden: done },
            done
                ? { label: 'Mark not done', icon: <Circle size={15} />, onSelect: () => updateTaskStatus(task.id, 'pending') }
                : { label: 'Mark complete', icon: <CheckCircle2 size={15} />, onSelect: () => updateTaskStatus(task.id, 'completed') },
            { label: 'Move to tomorrow', icon: <CalendarPlus size={15} />, hidden: done || !hasDate, onSelect: () => handleMoveToTomorrow(task) },
            { label: 'Reschedule…', icon: <CalendarClock size={15} />, hidden: done || !task.due_at, onSelect: () => { setRescheduleOne(task); setIsRescheduleOpen(true); } },
            'divider',
            { label: 'Delete task', icon: <Trash2 size={15} />, danger: true, onSelect: () => handleDeleteTask(task.id) },
        ];
    };

    const planMenuItems = (task) => [
        { label: 'Today', icon: <Pin size={15} />, onSelect: () => handlePlanTask(task, 'today'), hidden: isInTodayFocus(task, now) },
        { label: 'Tomorrow', icon: <CalendarPlus size={15} />, onSelect: () => handlePlanTask(task, 'tomorrow') },
        { label: 'Next week', icon: <CalendarClock size={15} />, onSelect: () => handlePlanTask(task, 'next-week') },
        { label: 'Pick a date…', icon: <CalendarDays size={15} />, onSelect: () => { setRescheduleOne(task); setIsRescheduleOpen(true); } },
        ...((task.due_at || task.planned_start) ? ['divider', { label: 'Remove the date (back to Inbox)', icon: <Inbox size={15} />, onSelect: () => handlePlanTask(task, 'none') }] : []),
    ];

    const categoryMenuItems = (category) => [
        { label: 'Open', icon: <FolderOpen size={15} />, onSelect: () => openCategoryWindow(category) },
        { label: 'Add task', icon: <Plus size={15} />, onSelect: () => openNewTaskModal(category.name) },
        'divider',
        { label: 'Delete category', icon: <Trash2 size={15} />, danger: true, onSelect: () => handleDeleteCategory(category) },
    ];

    const rowProps = { onOpen: (t) => setDetailId(t.id), onComplete: handleCompleteRow, onToday: handleAddToToday, onPlan: handlePlanMenu, onMore: handleTaskContextMenu };

    return (
        <div className="desktop-container" ref={containerRef}>
            {/* Desktop Background Grid Pattern */}
            <div className="desktop-background"></div>

            <div className={`tk-page tk-scroll ${isContentBlurred ? 'blurred' : ''}`}>
                <header className="tk-header">
                    <div>
                        <h1 className="tk-title tk-title-mark"><Wordmark size="lg" title="Shuuchuu Tasks" /></h1>
                        <p className="tk-date">{format(now, 'EEEE, d MMMM')}</p>
                    </div>
                    <ProgressPanel
                        stats={stats}
                        focusMinutesToday={focusMinutesToday}
                        dailyGoalHours={timer?.dailyGoalHours}
                        onReschedule={() => setIsRescheduleOpen(true)}
                    />
                </header>

                <div className="tk-navrow">
                    <TasksNav tab={tab} onChange={setTab} counts={tabCounts} />
                    <button
                        type="button" className="tk-sort" aria-haspopup="menu" aria-label={`Sort tasks: ${SORT_OPTIONS.find(o => o.id === sortBy)?.label}`}
                        onClick={(e) => setSortMenu({ rect: e.currentTarget.getBoundingClientRect() })}
                    >
                        <ArrowDownUp size={14} /> {SORT_OPTIONS.find(o => o.id === sortBy)?.label}
                    </button>
                </div>
                {sortMenu && (
                    <ActionMenu
                        anchor={{ rect: sortMenu.rect }} caption="Sort each list by" onClose={() => setSortMenu(null)}
                        items={SORT_OPTIONS.map(o => ({ label: o.label, checked: o.id === sortBy, onSelect: () => { setSortBy(o.id); localStorage.setItem('tasks_sort', o.id); } }))}
                    />
                )}

                {tab !== 'today' && categories.length > 0 && (
                    <CategoryFilter
                        counts={(() => {
                            const list = tab === 'inbox' ? allSplit.inbox : [...allSplit.overdue, ...allSplit.days.flatMap(d => d.tasks)];
                            const n = { all: list.length };
                            list.forEach(t => { const k = t.category || '__none'; n[k] = (n[k] || 0) + 1; });
                            return n;
                        })()}
                        categories={categories}
                        value={catFilter}
                        onChange={setCatFilter}
                        onNew={atLimit ? undefined : openNewCategory}
                        onManage={handleCategoryMenu}
                        onDelete={handleDeleteCategory}
                        hasUncategorised={hasUncategorised}
                    />
                )}

                <SortContext.Provider value={sortBy}>
                <div className="tk-top is-wide">
                    <div className="tk-main" role="tabpanel" id="tk-tabpanel" aria-labelledby={`tk-tab-${tab}`}>
                        {composer ? (
                            <TaskComposer
                                key={composer.key}
                                defaults={composer}
                                categories={categories}
                                onSubmit={handleComposerSubmit}
                                onClose={() => setComposer(null)}
                                onNewCategory={atLimit ? undefined : openNewCategory}
                            />
                        ) : (
                            <button type="button" className="tk-add-task" onClick={() => openNewTaskModal()}>
                                <span className="tk-add-task-plus"><Plus size={14} strokeWidth={3} /></span> Add task
                            </button>
                        )}
                        {tab === 'inbox' && (
                            <>
                                {split.inbox.length === 0 ? (
                                    <TabEmpty
                                        icon={Inbox}
                                        title={catFilter ? 'Nothing in the Inbox for this category' : 'Your Inbox is clear'}
                                        text="Capture anything above, right now. When you know when to do it, tap Plan to give it a day."
                                    />
                                ) : (
                                    <TaskGroup tasks={split.inbox} categoriesByName={categoriesByName} now={now} rowProps={rowProps} />
                                )}
                            </>
                        )}

                        {tab === 'today' && (
                            <>
                                <TodayList
                                    progress={focusProgress}
                                    nudges={nudges}
                                    carryOver={carryOver}
                                    categoriesByName={categoriesByName}
                                    doneToday={doneToday}
                                    now={now}
                                    highlight={highlightFocus}
                                    hasAnyTasks={tasks.some(t => t.status !== 'completed')}
                                    rowProps={rowProps}
                                    dueToday={allSplit.dueToday}
                                    onStartFocus={handleStartFocus}
                                    onCreateTask={() => openNewTaskModal(undefined, { toToday: true })}
                                    onCarryAdd={handleCarryAdd}
                                    onCarryDismiss={handleCarryDismiss}
                                    onNudgeAction={handleNudgeAction}
                                    onNudgeDismiss={handleNudgeDismiss}
                                    onReopen={(id) => updateTaskStatus(id, 'pending')}
                                />
                            </>
                        )}

                        {tab === 'planned' && (
                            <>
                                <TaskGroup
                                    title="Needs a new date" hint="Plans change. Pick a realistic day." tone="warn"
                                    tasks={split.overdue} categoriesByName={categoriesByName} now={now} rowProps={rowProps}
                                />
                                {split.days.map(day => (
                                    <TaskGroup key={day.key} title={day.label} tasks={day.tasks} categoriesByName={categoriesByName} now={now} rowProps={rowProps} />
                                ))}
                                {split.plannedCount === 0 && (
                                    <TabEmpty
                                        icon={CalendarDays}
                                        title="Nothing planned for later"
                                        text="Open your Inbox and tap Plan on a task to give it a day. It will show up here, in order."
                                        action={<button type="button" className="tk-btn tk-btn-soft" onClick={() => setTab('inbox')}>Go to Inbox</button>}
                                    />
                                )}
                            </>
                        )}

                        {atLimit && (
                            <p id="tk-limit-note" className="tk-limit-note" role="note">
                                You have {CATEGORY_LIMIT} categories, the most Shuuchuu keeps. Merge or delete one to add another.
                            </p>
                        )}
                    </div>

                </div>
                </SortContext.Provider>
            </div>

            {/* Open Windows */}
            {openWindows.map((window) => {
                const isFocusWindow = window.type === 'focus';
                const windowTasks = isFocusWindow
                    ? tasks.filter(t => isInTodayFocus(t, now))
                    : getTasksForCategory(window.name);

                return (
                    <TaskWindow
                        key={window.name}
                        id={window.name}
                        title={window.name}
                        icon={window.icon}
                        hue={window.hue}
                        tasks={windowTasks}
                        allowAddTask={!isFocusWindow}
                        showCategory={isFocusWindow}
                        isMinimized={false}
                        originFrom={restoreFrom?.name === window.name ? restoreFrom : null}
                        isMaximized={window.isMaximized || false}
                        position={windowPositions[window.name] || { x: 150, y: 80 }}
                        size={windowSizes[window.name] || { width: 700, height: 500 }}
                        zIndex={window.zIndex || 1}
                        onClose={closeWindow}
                        onMinimize={minimizeWindow}
                        onMaximize={maximizeWindow}
                        onFocus={() => bringToFront(window.name)}
                        onPositionChange={handlePositionChange}
                        onSizeChange={handleSizeChange}
                        onTaskToggle={toggleTaskStatus}
                        onTaskDelete={deleteTaskWithUndo}
                        onTaskStatusChange={updateTaskStatus}
                        onTaskPriorityChange={updateTaskPriority}
                        onAddTask={() => openNewTaskModal(window.name)}
                        onTaskContextMenu={handleTaskContextMenu}
                        isBlurred={isContentBlurred}
                        onToggleBlur={toggleContentBlur}
                    />
                );
            })}

            {/* Minimized Windows Dock */}
            <TaskDock
                blurred={isContentBlurred}
                items={minimizedWindows.map((name) => {
                    const category = categories.find(c => c.name === name);
                    const list = name === FOCUS_WINDOW_NAME ? tasks.filter(t => isInTodayFocus(t, now)) : getTasksForCategory(name);
                    const open = list
                        .filter(t => t.status !== 'completed')
                        .sort((a, b) => (Number(b.priority) || 0) - (Number(a.priority) || 0));
                    return { name, icon: category?.icon || (name === FOCUS_WINDOW_NAME ? 'lucide:Target' : DEFAULT_CATEGORY_ICON), hue: category?.hue, open };
                })}
                onRestore={(item, from) => {
                    setRestoreFrom({ name: item.name, ...from });
                    if (item.name === FOCUS_WINDOW_NAME) openFocusWindow();
                    else openCategoryWindow(categories.find(c => c.name === item.name) || { name: item.name, icon: item.icon, hue: item.hue });
                }}
                onClose={(name) => setMinimizedWindows(prev => prev.filter(n => n !== name))}
            />

            {/* Action menu (UI-2) */}
            {contextMenu && (
                <ActionMenu
                    anchor={contextMenu.anchor}
                    onClose={() => setContextMenu(null)}
                    label={contextMenu.type === 'category' ? `Actions for ${contextMenu.data.name}` : contextMenu.type === 'plan' ? `Plan ${contextMenu.data.title}` : `Actions for ${contextMenu.data.title}`}
                    caption={contextMenu.type === 'plan' ? 'Plan for' : contextMenu.anchor.rect ? undefined : truncate(contextMenu.type === 'category' ? contextMenu.data.name : contextMenu.data.title, 36)}
                    items={contextMenu.type === 'category' ? categoryMenuItems(contextMenu.data) : contextMenu.type === 'plan' ? planMenuItems(contextMenu.data) : taskMenuItems(contextMenu.data)}
                />
            )}

            {/* Needs a new date */}
            <RescheduleModal
                isOpen={isRescheduleOpen}
                onClose={() => { setIsRescheduleOpen(false); setRescheduleOne(null); }}
                tasks={rescheduleOne ? [rescheduleOne] : stats.needNewDate}
                categoriesByName={categoriesByName}
                now={now}
                onSetDue={async (task, iso) => {
                    await handleSetDue(task, iso);
                    if (rescheduleOne) { setIsRescheduleOpen(false); setRescheduleOne(null); }
                }}
            />

            {/* New Task */}
            <NewTaskModal
                isOpen={isNewTaskModalOpen}
                onClose={() => setIsNewTaskModalOpen(false)}
                categories={categories}
                initialCategory={taskFormDefaults.category}
                initialToToday={taskFormDefaults.toToday}
                onCreate={handleCreateTask}
                onNewCategory={atLimit ? undefined : openNewCategory}
            />

            {/* New Category Modal */}
            <Modal isOpen={isNewCategoryModalOpen} onClose={closeCategoryModal} title={categories.length === 0 ? 'Create your first category' : 'New category'}>
                {categories.length === 0 && (
                    <p className="tk-picker-intro tk-newcat-intro">
                        Group your tasks the way you think about your life. You can add more categories any time.
                    </p>
                )}
                <div className="tk-newcat-field">
                    <label className="tk-newcat-label" htmlFor="tk-newcat-name">Category name</label>
                    <input
                        id="tk-newcat-name"
                        type="text"
                        value={newCategory.name}
                        onChange={e => setNewCategory({ ...newCategory, name: e.target.value })}
                        placeholder="e.g. Shopping"
                        className="anime-input"
                        autoFocus
                    />
                </div>
                <div className="tk-newcat-field">
                    <span className="tk-newcat-label">Icon and colour</span>
                    <div className="ci-preview">
                        <CategoryIcon value={newCategory.icon} name={newCategory.name || 'New'} hue={newCategory.hue ?? undefined} size={40} />
                        <span className="ci-preview-name">{newCategory.name.trim() || 'Your category'}</span>
                    </div>
                    <CategoryIconPicker
                        value={newCategory.icon}
                        hue={newCategory.hue}
                        onChange={(icon) => setNewCategory(c => ({ ...c, icon }))}
                        onHueChange={(hue) => setNewCategory(c => ({ ...c, hue }))}
                    />
                </div>
                <div className="tk-newcat-foot">
                    <button type="button" className="tk-btn tk-btn-ghost" onClick={closeCategoryModal}>Cancel</button>
                    <button type="button" className="tk-btn tk-btn-primary" onClick={handleCreateCategory} disabled={!newCategory.name.trim()}>Add category</button>
                </div>
            </Modal>

            {detailId && <TaskDetail taskId={detailId} categories={categories} onClose={() => setDetailId(null)} />}

            <style>{`
                .desktop-container {
                    width: 100%;
                    height: 100%;
                    position: relative;
                    overflow: hidden;
                    background: var(--bg-gradient);
                    border-radius: 16px;
                    display: flex;
                    flex-direction: column;
                }

                .tk-scroll.blurred {
                    filter: blur(8px);
                    pointer-events: none;
                    transition: filter 0.3s ease;
                }

                .tk-scroll {
                    transition: filter 0.3s ease;
                }

                .desktop-background {
                    position: absolute;
                    top: 0;
                    left: 0;
                    right: 0;
                    bottom: 0;
                    background-image:
                        radial-gradient(circle at 20% 30%, rgba(var(--primary-rgb), 0.04) 0%, transparent 50%),
                        radial-gradient(circle at 80% 70%, rgba(var(--primary-rgb), 0.04) 0%, transparent 50%);
                    pointer-events: none;
                }

                .icon-selector {
                    display: flex;
                    gap: 10px;
                }

                .selected-icon-btn {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    padding: 12px 20px;
                    background: var(--input-bg);
                    border: 1px solid var(--border-color);
                    border-radius: 12px;
                    cursor: pointer;
                    transition: all 0.2s;
                    color: var(--text-color);
                }

                .selected-icon-btn:hover {
                    border-color: var(--primary-color);
                }

                .icon-preview {
                    font-size: 28px;
                }

                .change-text {
                    font-size: 14px;
                    opacity: 0.7;
                }

                .anime-input {
                    width: 100%;
                    padding: 12px 16px;
                    border-radius: 12px;
                    background: var(--input-bg);
                    border: 1px solid var(--border-color);
                    color: var(--text-color);
                    font-size: 0.95rem;
                    transition: all 0.3s ease;
                    font-family: inherit;
                    box-sizing: border-box;
                }

                .anime-input:focus {
                    outline: none;
                    border-color: var(--primary-color);
                    box-shadow: 0 0 0 4px rgba(var(--primary-rgb), 0.15);
                }

                .anime-input::placeholder {
                    color: var(--text-muted);
                }
            `}</style>
        </div>
    );
};

export default Tasks;
