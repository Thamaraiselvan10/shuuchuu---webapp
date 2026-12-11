// WEB-ONLY. The body of one category (or Today's Focus as a board): status segments, cards or list, search, filters.
// Used by the pushed category screen on phones and by the right pane of the tablet two-pane view.
// MIRRORS src/components/TaskWindow.jsx @ 0f89363  (filter + sort pipeline, board = three status groups, auto-delete hint)
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Inbox, Plus, Search, SlidersHorizontal, Trash2, X } from '../../../../components/icons';
import { useSettings } from '../../../../context/SettingsContext';
import { filterTasks, formatMinutes, isInTodayFocus, SORT_OPTIONS, sortTasks, totalEstimate } from '../../../../utils/taskInsights';
import Segmented from '../../components/Segmented';
import EmptyHero from '../../components/EmptyHero';
import TaskRow from './TaskRow';
import { FOCUS_WINDOW_NAME, useContentBlur, useTaskPrefs } from './store';
import { activeFilterCount } from './FilterSheet';

const COLS = [['pending', 'To do'], ['progress', 'In progress'], ['completed', 'Done']];

/** Width of an element, for "board columns when there is room". */
function useWidth() {
    const ref = useRef(null);
    const [w, setW] = useState(0);
    useEffect(() => {
        const el = ref.current;
        if (!el) return undefined;
        const f = () => setW(el.clientWidth);
        f();
        const ro = new ResizeObserver(f);
        ro.observe(el);
        return () => ro.disconnect();
    }, []);
    return [ref, w];
}

export function useCategoryTasks(hub, name) {
    const isFocus = name === FOCUS_WINDOW_NAME;
    return useMemo(
        () => (isFocus ? hub.tasks.filter((t) => isInTodayFocus(t, hub.now)) : hub.tasks.filter((t) => t.category === name)),
        [hub.tasks, hub.now, isFocus, name],
    );
}

export default function CategoryBody({ hub, name, query, setQuery, searchOpen, onOpenTask, onOpenFilters, onAdd }) {
    const isFocus = name === FOCUS_WINDOW_NAME;
    const { settings } = useSettings();
    const [prefs, update] = useTaskPrefs(name);
    const [blurred, setBlur] = useContentBlur();
    const [wrapRef, width] = useWidth();
    const [seg, setSeg] = useState('pending');
    const all = useCategoryTasks(hub, name);
    const now = hub.now;

    const filters = { status: prefs.view === 'board' ? 'all' : prefs.status, priority: prefs.priority, due: prefs.due, query };
    const visible = useMemo(
        () => sortTasks(filterTasks(all, filters, now), prefs.sort, prefs.reversed),
        [all, filters.status, filters.priority, filters.due, filters.query, now, prefs.sort, prefs.reversed], // eslint-disable-line react-hooks/exhaustive-deps
    );
    const columns = {
        pending: visible.filter((t) => t.status === 'pending'),
        progress: visible.filter((t) => t.status === 'progress'),
        completed: visible.filter((t) => t.status === 'completed'),
    };
    const nFilters = activeFilterCount(prefs);
    const clearFilters = () => { update({ status: 'open', priority: 'any', due: 'any' }); setQuery?.(''); };
    const autoDelete = settings?.autoDeleteDoneTasks ?? true;
    const left = totalEstimate(visible.filter((t) => t.status !== 'completed'));
    const wide = prefs.view === 'board' && width >= 640;

    const row = (task, { dense = prefs.view === 'list', showStatus = prefs.view !== 'board' } = {}) => (
        <TaskRow key={task.id} task={task} hub={hub} now={now} category={hub.categoriesByName[task.category]}
            showCategory={isFocus} showStatus={showStatus} dense={dense} onOpen={onOpenTask} inToday={!isFocus && isInTodayFocus(task, now)} />
    );

    let body;
    if (all.length === 0) {
        body = (
            <EmptyHero icon={<Inbox size={26} />} title="Nothing here yet"
                body={isFocus ? 'Pick tasks from your lists for today.' : `Add the first task to ${name}.`}
                action={{ label: isFocus ? 'Choose today\'s tasks' : 'Add task', icon: <Plus size={18} />, onClick: isFocus ? () => hub.setPickerOpen(true) : onAdd }} />
        );
    } else if (visible.length === 0 && prefs.view !== 'board') {
        body = (
            <EmptyHero icon={<SlidersHorizontal size={24} />} title="No tasks match" body="Try a different filter or search."
                action={{ label: 'Clear filters', onClick: clearFilters }} />
        );
    } else if (wide) {
        body = (
            <div className="mx-tk-board">
                {COLS.map(([id, label]) => (
                    <section key={id} className={`mx-tk-col c-${id}`} aria-label={label}>
                        <header><span className="mx-tk-col-dot" /><h3>{label}</h3><span className="mx-tk-count">{columns[id].length}</span>
                            {totalEstimate(columns[id]) > 0 && <span className="mx-tk-col-time">{formatMinutes(totalEstimate(columns[id]))}</span>}</header>
                        <div className="mx-tk-list">{columns[id].length ? columns[id].map((t) => row(t, { dense: false, showStatus: false })) : <p className="mx-tk-col-empty">Nothing here</p>}</div>
                    </section>
                ))}
            </div>
        );
    } else if (prefs.view === 'board') {
        body = (
            <>
                <Segmented sticky aria-label="Status" value={seg} onChange={setSeg}
                    options={COLS.map(([id, label]) => ({ value: id, label, count: columns[id].length }))} />
                {seg === 'completed' && autoDelete && columns.completed.length > 0 && (
                    <p className="mx-tk-hint mx-tk-autodel"><Trash2 size={13} /> Done tasks are removed after {settings?.autoDeleteDoneTasksHours || 1} hour(s). They still count in your progress.</p>
                )}
                {columns[seg].length ? (
                    <div className="mx-tk-list" key={seg}>{columns[seg].map((t) => row(t, { dense: false, showStatus: false }))}</div>
                ) : (
                    <p className="mx-tk-col-empty is-big">{seg === 'pending' ? 'Nothing waiting. Nice.' : seg === 'progress' ? 'Nothing in progress right now.' : 'Nothing done yet.'}</p>
                )}
            </>
        );
    } else {
        body = <div className="mx-tk-list">{visible.map((t) => row(t))}</div>;
    }

    return (
        <div className={`mx-tk-body${blurred ? ' is-blurred' : ''}`} ref={wrapRef}>
            {(searchOpen || query) && (
                <label className="mx-tk-search">
                    <Search size={18} />
                    <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search tasks" aria-label="Search tasks" autoFocus={searchOpen} />
                    {query && <button type="button" className="mx-tk-x" onClick={() => setQuery('')} aria-label="Clear search"><X size={16} /></button>}
                </label>
            )}
            <div className="mx-tk-toolbar">
                <button type="button" className={`mx-chip${nFilters ? ' is-on' : ''}`} onClick={onOpenFilters}>
                    <SlidersHorizontal size={15} /> View and filter{nFilters > 0 && <span className="mx-chip-count">{nFilters}</span>}
                </button>
                <span className="mx-tk-sort">Sorted by {SORT_OPTIONS.find((o) => o.key === prefs.sort)?.label.toLowerCase()}{prefs.reversed ? ' (reversed)' : ''}</span>
            </div>
            {blurred && (
                <button type="button" className="mx-tk-blurnote" onClick={() => setBlur(false)}><Eye size={16} /> Task text is hidden. Tap to show.</button>
            )}
            <div className="mx-tk-blurwrap">{body}</div>
            {all.length > 0 && visible.length > 0 && (
                <p className="mx-tk-foot">
                    {visible.length} {visible.length === 1 ? 'task' : 'tasks'}{left > 0 ? ` · about ${formatMinutes(left)} of work left` : ''}
                </p>
            )}
        </div>
    );
}
