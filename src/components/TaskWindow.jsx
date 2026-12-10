import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
    DndContext, DragOverlay, MouseSensor, TouchSensor, pointerWithin, rectIntersection, useSensor, useSensors, useDroppable, useDraggable,
} from '@dnd-kit/core';
import { createPortal } from 'react-dom';
import {
    Kanban, LayoutGrid, List, Search, SlidersHorizontal, ArrowUp, ArrowDown, Plus, Check, Clock,
    Hourglass, Trash2, Eye, EyeOff, MoreHorizontal, X, Inbox,
} from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import {
    sortTasks, filterTasks, totalEstimate, describeDue, formatMinutes, SORT_OPTIONS, PRIORITY_LABEL,
} from '../utils/taskInsights';
import './tasks/taskWindow.css';
import CategoryIcon from './CategoryIcon';
import TaskNoteBadge from './tasks/TaskNoteBadge';

/* ---------- Preferences (per window, per viewer) ---------- */

const PREFS_KEY = 'task_window_prefs_v2';
const DEFAULT_PREFS = { view: 'board', sort: 'smart', reversed: false, status: 'open', priority: 'any', due: 'any' };

const loadPrefs = (id) => {
    try {
        const all = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
        return { ...DEFAULT_PREFS, ...(all[id] || {}) };
    } catch {
        return { ...DEFAULT_PREFS };
    }
};
const savePrefs = (id, prefs) => {
    try {
        const all = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
        all[id] = prefs;
        localStorage.setItem(PREFS_KEY, JSON.stringify(all));
    } catch {
        // storage unavailable: preferences just won't persist
    }
};

const VIEWS = [
    { key: 'board', label: 'Board', Icon: Kanban },
    { key: 'cards', label: 'Cards', Icon: LayoutGrid },
    { key: 'list', label: 'List', Icon: List },
];

const STATUS_META = {
    pending: { label: 'To do', next: 'In progress' },
    progress: { label: 'In progress', next: 'Done' },
    completed: { label: 'Done', next: 'To do' },
};

const FILTER_GROUPS = [
    {
        key: 'status', label: 'Status', views: ['cards', 'list'],
        options: [['open', 'Open'], ['all', 'All'], ['pending', 'To do'], ['progress', 'In progress'], ['completed', 'Done']],
    },
    {
        key: 'priority', label: 'Priority',
        options: [['any', 'Any'], [2, 'High'], [1, 'Medium'], [0, 'Low']],
    },
    {
        key: 'due', label: 'Due',
        options: [['any', 'Any'], ['overdue', 'Overdue'], ['today', 'Today'], ['week', 'Next 7 days'], ['none', 'No date']],
    },
];

/* ---------- Small shared pieces ---------- */

const openMenuFromButton = (e, task, onContextMenu) => {
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    onContextMenu?.({ preventDefault: () => {}, rect: r, clientX: r.left, clientY: r.bottom + 4 }, task);
};

const CheckButton = ({ task, onStatusChange, size = 20 }) => {
    const done = task.status === 'completed';
    return (
        <button
            type="button"
            className={`tw-check ${done ? 'is-done' : ''}`}
            style={{ width: size, height: size }}
            onClick={(e) => { e.stopPropagation(); onStatusChange?.(task.id, done ? 'pending' : 'completed'); }}
            onPointerDown={(e) => e.stopPropagation()}
            aria-label={done ? `Reopen "${task.title}"` : `Mark "${task.title}" done`}
            title={done ? 'Reopen' : 'Mark done'}
        >
            <Check size={Math.round(size * 0.6)} strokeWidth={3} />
        </button>
    );
};

const StatusPill = ({ task, onToggle }) => {
    const meta = STATUS_META[task.status] || STATUS_META.pending;
    return (
        <button
            type="button"
            className={`tw-status s-${task.status}`}
            onClick={(e) => { e.stopPropagation(); onToggle?.(task.id, task.status); }}
            onPointerDown={(e) => e.stopPropagation()}
            title={`Move to ${meta.next}`}
        >
            <span className="tw-status-dot" aria-hidden="true" /> {meta.label}
        </button>
    );
};

const PriorityChip = ({ task, onPriorityChange, compact = false }) => {
    const p = Number(task.priority) || 0;
    // TASK-5 follow-up: the press bubbles to the card, so 4 px of movement starts a drag (the card's PointerSensor);
    // a plain click still changes the priority. A press that moved (a drag) never counts as a click.
    const down = useRef(null);
    return (
        <button
            type="button"
            className={`tw-prio p${p} ${compact ? 'is-compact' : ''}`}
            onClick={(e) => {
                e.stopPropagation();
                const d = down.current;
                if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) return;
                onPriorityChange?.(task.id, (p + 1) % 3);
            }}
            onPointerDown={(e) => { down.current = { x: e.clientX, y: e.clientY }; }}
            title="Change priority"
        >
            <span className="tw-prio-dot" aria-hidden="true" /> {PRIORITY_LABEL[p]}
        </button>
    );
};

const MetaChips = ({ task, now, showCategory }) => {
    const due = describeDue(task, now);
    const est = Number(task.estimated_minutes) || 0;
    return (
        <>
            {showCategory && task.category && <span className="tw-meta">{task.category}</span>}
            {est > 0 && <span className="tw-meta"><Hourglass size={11} /> {formatMinutes(est)}</span>}
            <TaskNoteBadge taskId={task.id} className="tw-meta tk-note-badge" />
            {due && task.status !== 'completed' && (
                <span className={`tw-meta due-${due.tone}`}><Clock size={11} /> {due.text}</span>
            )}
        </>
    );
};

/* ---------- Board (kanban) ---------- */

const BoardCardBody = ({ task, now, showCategory, onStatusChange, onPriorityChange, onContextMenu }) => (
    <>
        <div className="tw-bcard-top">
            <CheckButton task={task} onStatusChange={onStatusChange} size={18} />
            <div className="tw-bcard-title">{task.title}</div>
            <button
                type="button"
                className="tw-icon-btn tw-more"
                onClick={(e) => openMenuFromButton(e, task, onContextMenu)}
                onPointerDown={(e) => e.stopPropagation()}
                aria-label="More options"
            >
                <MoreHorizontal size={15} />
            </button>
        </div>
        {task.description && <p className="tw-desc tw-desc-1">{task.description}</p>}
        <div className="tw-meta-row">
            <PriorityChip task={task} onPriorityChange={onPriorityChange} compact />
            <MetaChips task={task} now={now} showCategory={showCategory} />
        </div>
    </>
);

const BoardCard = (props) => {
    const { task, onContextMenu } = props;
    const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: task.id });
    return (
        <div
            ref={setNodeRef}
            className={`tw-bcard p${Number(task.priority) || 0} ${isDragging ? 'is-ghost' : ''} ${task.status === 'completed' ? 'is-done' : ''}`}
            onContextMenu={(e) => onContextMenu?.(e, task)}
            {...listeners}
            {...attributes}
        >
            <BoardCardBody {...props} />
        </div>
    );
};

/* TASK-5: the column under the pointer wins; rect overlap is only the fallback. */
const boardCollision = (args) => {
    const hits = pointerWithin(args);
    return hits.length ? hits : rectIntersection(args);
};

const BoardColumn = ({ id, title, tasks, children, footer }) => {
    const { setNodeRef, isOver } = useDroppable({ id });
    const minutes = totalEstimate(tasks);
    return (
        <section className={`tw-col c-${id} ${isOver ? 'is-over' : ''}`} ref={setNodeRef} aria-label={title}>
            <header className="tw-col-head">
                <span className="tw-col-dot" aria-hidden="true" />
                <span className="tw-col-title">{title}</span>
                <span className="tw-count">{tasks.length}</span>
                {minutes > 0 && <span className="tw-col-time">{formatMinutes(minutes)}</span>}
                {footer}
            </header>
            <div className="tw-col-body">
                {children}
                {tasks.length === 0 && <div className="tw-col-empty">Drop tasks here</div>}
            </div>
        </section>
    );
};

/* ---------- Cards ---------- */

const TaskCardItem = ({ task, now, showCategory, onToggle, onStatusChange, onPriorityChange, onContextMenu }) => (
    <article
        className={`tw-card p${Number(task.priority) || 0} ${task.status === 'completed' ? 'is-done' : ''}`}
        onContextMenu={(e) => onContextMenu?.(e, task)}
    >
        <div className="tw-card-top">
            <StatusPill task={task} onToggle={onToggle} />
            <button type="button" className="tw-icon-btn tw-more" onClick={(e) => openMenuFromButton(e, task, onContextMenu)} aria-label="More options">
                <MoreHorizontal size={15} />
            </button>
        </div>
        <h4 className="tw-card-title">{task.title}</h4>
        {task.description ? <p className="tw-desc tw-desc-2">{task.description}</p> : <div className="tw-card-spacer" />}
        <div className="tw-meta-row">
            <MetaChips task={task} now={now} showCategory={showCategory} />
        </div>
        <footer className="tw-card-foot">
            <PriorityChip task={task} onPriorityChange={onPriorityChange} />
            <CheckButton task={task} onStatusChange={onStatusChange} size={24} />
        </footer>
    </article>
);

/* ---------- List ---------- */

const SortHeader = ({ label, sortKey, prefs, onSort, className = '' }) => {
    const active = prefs.sort === sortKey;
    return (
        <button type="button" className={`tw-th tw-th-btn ${className} ${active ? 'is-active' : ''}`} onClick={() => onSort(sortKey)}>
            {label}
            {active && (prefs.reversed ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
        </button>
    );
};

const ListView = ({ tasks, now, showCategory, prefs, onSort, onToggle, onStatusChange, onPriorityChange, onContextMenu }) => (
    <div className="tw-list" role="table" aria-label="Tasks">
        <div className="tw-list-head" role="row">
            <span className="tw-th tw-col-check" />
            <SortHeader label="Task" sortKey="smart" prefs={prefs} onSort={onSort} className="tw-col-task" />
            <span className="tw-th tw-col-status">Status</span>
            <SortHeader label="Priority" sortKey="priority" prefs={prefs} onSort={onSort} className="tw-col-prio" />
            <SortHeader label="Duration" sortKey="duration" prefs={prefs} onSort={onSort} className="tw-col-dur" />
            <SortHeader label="Due" sortKey="due" prefs={prefs} onSort={onSort} className="tw-col-due" />
            <span className="tw-th tw-col-more" />
        </div>
        {tasks.map((task) => {
            const due = describeDue(task, now);
            const est = Number(task.estimated_minutes) || 0;
            return (
                <div
                    key={task.id}
                    role="row"
                    className={`tw-list-row p${Number(task.priority) || 0} ${task.status === 'completed' ? 'is-done' : ''} `}
                    onContextMenu={(e) => onContextMenu?.(e, task)}
                >
                    <span className="tw-col-check"><CheckButton task={task} onStatusChange={onStatusChange} /></span>
                    <span className="tw-col-task">
                        <span className="tw-list-title">{task.title} <TaskNoteBadge taskId={task.id} className="tw-meta tk-note-badge" /></span>
                        {(task.description || (showCategory && task.category)) && (
                            <span className="tw-list-sub">
                                {showCategory && task.category ? `${task.category}${task.description ? ' · ' : ''}` : ''}
                                {task.description}
                            </span>
                        )}
                    </span>
                    <span className="tw-col-status"><StatusPill task={task} onToggle={onToggle} /></span>
                    <span className="tw-col-prio"><PriorityChip task={task} onPriorityChange={onPriorityChange} /></span>
                    <span className="tw-col-dur tw-muted">{est > 0 ? formatMinutes(est) : '—'}</span>
                    <span className={`tw-col-due ${due && task.status !== 'completed' ? `due-text-${due.tone}` : 'tw-muted'}`}>
                        {due && task.status !== 'completed' ? due.text.replace(/^Due /, '') : '—'}
                    </span>
                    <span className="tw-col-more">
                        <button type="button" className="tw-icon-btn tw-more" onClick={(e) => openMenuFromButton(e, task, onContextMenu)} aria-label="More options">
                            <MoreHorizontal size={15} />
                        </button>
                    </span>
                </div>
            );
        })}
    </div>
);

/* ---------- Window ---------- */

const TaskWindow = ({
    id,
    title,
    icon = 'lucide:Folder',
    hue,
    tasks = [],
    isMinimized,
    originFrom = null,
    isMaximized,
    position = { x: 100, y: 100 },
    size = { width: 760, height: 520 },
    zIndex = 1,
    onClose,
    onMinimize,
    onMaximize,
    onFocus,
    onPositionChange,
    onSizeChange,
    onTaskToggle,
    onTaskStatusChange,
    onTaskPriorityChange,
    onAddTask,
    onTaskContextMenu,
    isBlurred,
    onToggleBlur,
    allowAddTask = true,
    showCategory = false,
}) => {
    const [prefs, setPrefs] = useState(() => loadPrefs(id));
    const [query, setQuery] = useState('');
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [activeId, setActiveId] = useState(null);
    const [isDragging, setIsDragging] = useState(false);
    const [isResizing, setIsResizing] = useState(false);
    const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
    const [now, setNow] = useState(() => new Date());
    const windowRef = useRef(null);
    const filtersRef = useRef(null);
    const { settings } = useSettings();

    useEffect(() => savePrefs(id, prefs), [id, prefs]);
    useEffect(() => {
        const t = setInterval(() => setNow(new Date()), 60000);
        return () => clearInterval(t);
    }, []);

    // Close the filter panel on outside click.
    useEffect(() => {
        if (!filtersOpen) return;
        const close = (e) => {
            if (filtersRef.current && !filtersRef.current.contains(e.target)) setFiltersOpen(false);
        };
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, [filtersOpen]);

    const update = (patch) => setPrefs((p) => ({ ...p, ...patch }));

    // Clicking the active column again flips the direction (list headers).
    const sortBy = (key) => setPrefs((p) => (p.sort === key ? { ...p, reversed: !p.reversed } : { ...p, sort: key, reversed: false }));

    // WEB-MOBILE: mouse keeps the instant 4px drag; touch needs a 300ms long-press so a swipe scrolls the board
    const sensors = useSensors(
        useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 300, tolerance: 8 } }),
    );

    /* Window drag and resize */
    const handleMouseDown = (e) => {
        if (e.target.closest('.tw-controls, .tw-body, .tw-toolbar, button, input, select')) return;
        setIsDragging(true);
        setDragOffset({ x: e.clientX - position.x, y: e.clientY - position.y });
        onFocus?.();
    };

    useEffect(() => {
        if (!isDragging && !isResizing) return undefined;
        const move = (e) => {
            if (isDragging && !isMaximized) {
                onPositionChange?.(id, { x: Math.max(0, e.clientX - dragOffset.x), y: Math.max(0, e.clientY - dragOffset.y) });
            }
            if (isResizing && !isMaximized) {
                const rect = windowRef.current?.getBoundingClientRect();
                if (rect) {
                    onSizeChange?.(id, { width: Math.max(520, e.clientX - rect.left), height: Math.max(400, e.clientY - rect.top) });
                }
            }
        };
        const up = () => { setIsDragging(false); setIsResizing(false); };
        window.addEventListener('mousemove', move);
        window.addEventListener('mouseup', up);
        return () => {
            window.removeEventListener('mousemove', move);
            window.removeEventListener('mouseup', up);
        };
    }, [isDragging, isResizing, dragOffset, isMaximized]); // eslint-disable-line react-hooks/exhaustive-deps

    const handleResizeStart = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsResizing(true);
        onFocus?.();
    };

    /* Data */
    const filters = { status: prefs.view === 'board' ? 'all' : prefs.status, priority: prefs.priority, due: prefs.due, query };
    const visible = useMemo(
        () => sortTasks(filterTasks(tasks, filters, now), prefs.sort, prefs.reversed),
        [tasks, filters.status, filters.priority, filters.due, filters.query, now, prefs.sort, prefs.reversed] // eslint-disable-line react-hooks/exhaustive-deps
    );
    const columns = {
        pending: visible.filter((t) => t.status === 'pending'),
        progress: visible.filter((t) => t.status === 'progress'),
        completed: visible.filter((t) => t.status === 'completed'),
    };
    const openCount = tasks.filter((t) => t.status !== 'completed').length;
    const activeFilterCount =
        (prefs.view !== 'board' && prefs.status !== 'open' ? 1 : 0) +
        (prefs.priority !== 'any' ? 1 : 0) +
        (prefs.due !== 'any' ? 1 : 0);
    const clearFilters = () => {
        update({ status: 'open', priority: 'any', due: 'any' });
        setQuery('');
    };
    const activeTask = activeId ? tasks.find((t) => t.id === activeId) : null;

    const handleDragEnd = ({ active, over }) => {
        setActiveId(null);
        if (!over) return;
        const target = over.id;
        if (['pending', 'progress', 'completed'].includes(target)) {
            const task = tasks.find((t) => t.id === active.id);
            if (task && task.status !== target) onTaskStatusChange?.(active.id, target);
        }
    };

    if (isMinimized) return null;

    const windowStyle = isMaximized
        ? { top: 80, left: 20, width: 'calc(100vw - 40px)', height: 'calc(100vh - 160px)', zIndex: 110 + zIndex }
        : { top: position.y, left: position.x, width: size.width, height: size.height, zIndex: 110 + zIndex }; // TASK-8: above the app header (z 100), below the sidebar (200)
    if (originFrom) {
        // TASK-7: grow out of the dock chip the window was restored from.
        const left = isMaximized ? 20 : position.x;
        const top = isMaximized ? 80 : position.y;
        windowStyle.transformOrigin = `${originFrom.x - left}px ${originFrom.y - top}px`;
    }

    const shared = {
        now,
        showCategory,
        onToggle: onTaskToggle,
        onStatusChange: onTaskStatusChange,
        onPriorityChange: onTaskPriorityChange,
        onContextMenu: onTaskContextMenu,
    };

    const autoDelete = settings?.autoDeleteDoneTasks ?? true;

    return (
        <div
            ref={windowRef}
            className={`tw ${isMaximized ? 'is-max' : ''} ${isDragging ? 'is-dragging' : ''} ${originFrom ? 'is-restoring' : ''}`}
            style={windowStyle}
            onMouseDown={() => onFocus?.()}
            role="dialog"
            aria-label={`${title} tasks`}
        >
            {/* Title bar */}
            <div className="tw-head" onMouseDown={handleMouseDown}>
                <div className="tw-controls">
                    <button type="button" className="tw-dot close" onClick={() => onClose?.(id)} aria-label="Close" title="Close" />
                    <button type="button" className="tw-dot min" onClick={() => onMinimize?.(id)} aria-label="Minimize" title="Minimize" />
                    <button type="button" className="tw-dot max" onClick={() => onMaximize?.(id)} aria-label={isMaximized ? 'Restore' : 'Maximize'} title={isMaximized ? 'Restore' : 'Maximize'} />
                </div>
                <div className="tw-title">
                    <CategoryIcon className="tw-title-icon" value={icon} name={title} hue={hue} size={30} />
                    <span className="tw-title-text">{title}</span>
                    <span className="tw-count">{openCount} open</span>
                </div>
                <button
                    type="button"
                    className={`tw-icon-btn ${isBlurred ? 'is-on' : ''}`}
                    onClick={onToggleBlur}
                    title={isBlurred ? 'Show the page behind' : 'Blur the page behind'}
                    aria-pressed={Boolean(isBlurred)}
                >
                    {isBlurred ? <Eye size={16} /> : <EyeOff size={16} />}
                </button>
                {allowAddTask && (
                    <button type="button" className="tw-add" onClick={() => onAddTask?.(title)}>
                        <Plus size={15} /> Add task
                    </button>
                )}
            </div>

            {/* Toolbar */}
            <div className="tw-toolbar">
                <div className="tw-views" role="tablist" aria-label="View">
                    {VIEWS.map(({ key, label, Icon }) => (
                        <button
                            key={key}
                            type="button"
                            role="tab"
                            aria-selected={prefs.view === key}
                            className={`tw-view ${prefs.view === key ? 'is-active' : ''}`}
                            onClick={() => update({ view: key })}
                        >
                            <Icon size={14} /> <span>{label}</span>
                        </button>
                    ))}
                </div>

                <label className="tw-search">
                    <Search size={14} />
                    <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label="Search tasks" />
                    {query && (
                        <button type="button" className="tw-icon-btn tw-search-clear" onClick={() => setQuery('')} aria-label="Clear search">
                            <X size={13} />
                        </button>
                    )}
                </label>

                <div className="tw-toolbar-right">
                    <div className="tw-filter-wrap" ref={filtersRef}>
                        <button
                            type="button"
                            className={`tw-tool-btn ${filtersOpen || activeFilterCount ? 'is-on' : ''}`}
                            onClick={() => setFiltersOpen((o) => !o)}
                            aria-expanded={filtersOpen}
                        >
                            <SlidersHorizontal size={14} /> Filter
                            {activeFilterCount > 0 && <span className="tw-badge">{activeFilterCount}</span>}
                        </button>
                        {filtersOpen && (
                            <div className="tw-filters" role="dialog" aria-label="Filters">
                                {FILTER_GROUPS.filter((g) => !g.views || g.views.includes(prefs.view)).map((g) => (
                                    <div key={g.key} className="tw-filter-group">
                                        <div className="tw-filter-label">{g.label}</div>
                                        <div className="tw-filter-chips">
                                            {g.options.map(([value, label]) => (
                                                <button
                                                    key={String(value)}
                                                    type="button"
                                                    className={`tw-fchip ${prefs[g.key] === value ? 'is-active' : ''}`}
                                                    onClick={() => update({ [g.key]: value })}
                                                >
                                                    {label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                                <div className="tw-filter-foot">
                                    <button type="button" className="tw-link" onClick={clearFilters}>Clear all</button>
                                    <button type="button" className="tw-tool-btn is-on" onClick={() => setFiltersOpen(false)}>Done</button>
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="tw-sort">
                        <select
                            value={prefs.sort}
                            onChange={(e) => update({ sort: e.target.value, reversed: false })}
                            aria-label="Sort by"
                            title={SORT_OPTIONS.find((o) => o.key === prefs.sort)?.hint}
                        >
                            {SORT_OPTIONS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
                        </select>
                        <button
                            type="button"
                            className="tw-icon-btn tw-sort-dir"
                            onClick={() => update({ reversed: !prefs.reversed })}
                            title={prefs.reversed ? 'Reversed order' : 'Normal order'}
                            aria-label="Reverse sort order"
                            aria-pressed={prefs.reversed}
                        >
                            {prefs.reversed ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
                        </button>
                    </div>
                </div>
            </div>

            {/* Body */}
            <div className={`tw-body view-${prefs.view}`}>
                {tasks.length === 0 ? (
                    <div className="tw-empty">
                        <span className="tw-empty-icon"><Inbox size={22} /></span>
                        <h3>Nothing here yet</h3>
                        <p>Add the first task to {title}.</p>
                        {allowAddTask && (
                            <button type="button" className="tw-add" onClick={() => onAddTask?.(title)}>
                                <Plus size={15} /> Add task
                            </button>
                        )}
                    </div>
                ) : visible.length === 0 && prefs.view !== 'board' ? (
                    <div className="tw-empty">
                        <span className="tw-empty-icon"><SlidersHorizontal size={20} /></span>
                        <h3>No tasks match</h3>
                        <p>Try a different filter or search.</p>
                        <button type="button" className="tw-tool-btn is-on" onClick={clearFilters}>Clear filters</button>
                    </div>
                ) : (
                    <>
                        {prefs.view === 'board' && (
                            <DndContext
                                sensors={sensors}
                                collisionDetection={boardCollision}
                                onDragStart={({ active }) => setActiveId(active.id)}
                                onDragCancel={() => setActiveId(null)}
                                onDragEnd={handleDragEnd}
                            >
                                <div className="tw-board">
                                    {[['pending', 'To do'], ['progress', 'In progress'], ['completed', 'Done']].map(([colId, colTitle]) => (
                                        <BoardColumn
                                            key={colId}
                                            id={colId}
                                            title={colTitle}
                                            tasks={columns[colId]}
                                            footer={colId === 'completed' && autoDelete ? (
                                                <span className="tw-col-hint" title={`Done tasks are removed after ${settings?.autoDeleteDoneTasksHours || 1} hour(s). They still count in your progress.`}>
                                                    <Trash2 size={12} />
                                                </span>
                                            ) : null}
                                        >
                                            {columns[colId].map((task) => (
                                                <BoardCard key={task.id} task={task} {...shared} />
                                            ))}
                                        </BoardColumn>
                                    ))}
                                </div>
                                {createPortal(
                                    <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }} zIndex={10000}>
                                        {activeTask ? (
                                            <div className={`tw-bcard is-overlay p${Number(activeTask.priority) || 0}`}>
                                                <BoardCardBody task={activeTask} {...shared} />
                                            </div>
                                        ) : null}
                                    </DragOverlay>,
                                    document.body,
                                )}
                            </DndContext>
                        )}

                        {prefs.view === 'cards' && (
                            <div className="tw-cards">
                                {visible.map((task) => <TaskCardItem key={task.id} task={task} {...shared} />)}
                            </div>
                        )}

                        {prefs.view === 'list' && (
                            <ListView tasks={visible} prefs={prefs} onSort={sortBy} {...shared} />
                        )}
                    </>
                )}
            </div>

            {/* Summary */}
            {tasks.length > 0 && (
                <div className="tw-foot">
                    <span>
                        {visible.length} {visible.length === 1 ? 'task' : 'tasks'}
                        {totalEstimate(visible.filter((t) => t.status !== 'completed')) > 0 &&
                            ` · about ${formatMinutes(totalEstimate(visible.filter((t) => t.status !== 'completed')))} of work left`}
                    </span>
                    <span className="tw-muted">
                        Sorted by {SORT_OPTIONS.find((o) => o.key === prefs.sort)?.label.toLowerCase()}
                        {prefs.reversed ? ' (reversed)' : ''}
                    </span>
                </div>
            )}

            {!isMaximized && <div className="tw-resize" onMouseDown={handleResizeStart} aria-hidden="true" />}
        </div>
    );
};

export default TaskWindow;
