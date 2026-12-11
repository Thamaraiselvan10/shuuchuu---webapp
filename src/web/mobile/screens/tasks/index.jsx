// WEB-ONLY. Tasks for phones (and the tablet two-pane view). Replaces the desktop floating windows:
//   /tasks              Today | Categories (segmented)       FAB: New task
//   /tasks?cat=Work     one category (or "Today's Focus" as a board), status segments, filters, search
// The data logic lives in useTaskHub.jsx (mirror of src/pages/Tasks.jsx), the row/sheet pieces in this folder.
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { Eye, EyeOff, FolderOpen, Plus, Search, SlidersHorizontal, Trash2, ListChecks } from '../../../../components/icons';
import Screen from '../../components/Screen';
import Segmented from '../../components/Segmented';
import { ListRow, ListSection } from '../../components/ListRow';
import CategoryIcon from '../../../../components/CategoryIcon';
import { useDraft } from '../../hooks/useDraft';
import { useMobileNav } from '../../hooks/useMobileNav';
import { useActionSheet } from '../../components/ActionSheet';
import { isInTodayFocus } from '../../../../utils/taskInsights';
import '../../../../components/tasks/tasks.css';
import './tasks.css';
import { useTaskHub, useFocusPane } from './useTaskHub';
import TaskDialogs from './TaskDialogs';
import TodayPane from './TodayPane';
import CategoriesPane from './CategoriesPane';
import CategoryBody from './CategoryBody';
import { FOCUS_WINDOW_NAME, useContentBlur, useTaskPrefs } from './store';
import { activeFilterCount } from './FilterSheet';

const catUrl = (name) => `/tasks?cat=${encodeURIComponent(name)}`;

/** ?new=1 (from the command palette) opens the new-task form once. */
function useNewParam(hub) {
    const [sp] = useSearchParams();
    const done = useRef(false);
    useEffect(() => {
        if (sp.get('new') !== '1' || hub.loading || done.current) return;
        done.current = true; // the URL keeps ?new=1 (changing it would close the form's own history entry); open only once
        hub.openNewTask(undefined, { toToday: true });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sp, hub.loading]);
}

/* ------------------------------------------------------------------ root: Today | Categories */

function TasksHome() {
    const nav = useMobileNav();
    const [sp] = useSearchParams();
    const hub = useTaskHub();
    const pane = useFocusPane(hub);
    const [tab, setTab] = useDraft('tasks-pane', sp.get('tab') === 'categories' ? 'categories' : 'today');
    const [blurred, setBlur] = useContentBlur();
    const [highlight, setHighlight] = useState(false);

    // ?focus=true (from the Today screen) shows Today's Focus and briefly highlights it.
    useEffect(() => {
        if (sp.get('focus') !== 'true') return undefined;
        setTab('today');
        setHighlight(true);
        const id = setTimeout(() => setHighlight(false), 1600);
        return () => clearTimeout(id);
    }, [sp, setTab]);
    useNewParam(hub);

    const open = (c) => nav.push(catUrl(c.name));
    const empty = hub.tasks.length === 0 && hub.categories.length === 0;

    return (
        <Screen title="Tasks" subtitle={format(hub.now, 'EEEE, d MMMM')} large
            actions={[{ id: 'blur', icon: blurred ? <EyeOff size={22} /> : <Eye size={22} />, label: blurred ? 'Show task text' : 'Hide task text', onClick: () => setBlur(!blurred) }]}
            fab={{ icon: <Plus size={26} />, label: 'New task', extended: empty, onClick: () => hub.openNewTask(undefined, { toToday: tab === 'today' }) }}>
            <div className="mx-tk-page">
                <Segmented sticky aria-label="Tasks view" value={tab} onChange={setTab}
                    options={[{ value: 'today', label: 'Today' }, { value: 'categories', label: 'Categories', count: hub.categories.length || undefined }]} />
                {tab === 'today' ? (
                    <div className={highlight ? 'is-highlighted' : ''}>
                        <TodayPane hub={hub} pane={pane} onOpenTask={hub.openTask} onOpenBoard={() => nav.push(catUrl(FOCUS_WINDOW_NAME))} />
                    </div>
                ) : (
                    <CategoriesPane hub={hub} statsFor={pane.categoryStatsFor} onOpen={open} />
                )}
            </div>
            <TaskDialogs hub={hub} />
        </Screen>
    );
}

/* ------------------------------------------------------------------ pushed: one category */

function CategoryScreen({ name }) {
    const nav = useMobileNav();
    const hub = useTaskHub();
    const isFocus = name === FOCUS_WINDOW_NAME;
    const category = hub.categoriesByName[name];
    const [prefs] = useTaskPrefs(name);
    const [query, setQuery] = useState('');
    const [searchOpen, setSearchOpen] = useState(false);
    const [blurred, setBlur] = useContentBlur();
    const nFilters = activeFilterCount(prefs);
    const inCat = hub.tasks.filter((t) => (isFocus ? isInTodayFocus(t, hub.now) : t.category === name));
    const openCount = inCat.filter((t) => t.status !== 'completed').length;
    const inProgress = inCat.filter((t) => t.status === 'progress').length;
    const add = () => (isFocus ? hub.openNewTask(undefined, { toToday: true }) : hub.openNewTask(name));
    const filters = () => hub.openFilters(name, () => setQuery(''));

    const actions = [
        { id: 'search', icon: <Search size={22} />, label: 'Search tasks', onClick: () => setSearchOpen((v) => !v) },
        { id: 'filter', icon: <SlidersHorizontal size={22} />, label: 'View and filter', onClick: filters, badge: nFilters || undefined },
        ...(isFocus ? [{ id: 'pick', icon: <ListChecks size={22} />, label: "Choose today's tasks", onClick: () => hub.setPickerOpen(true) }] : []),
        { id: 'blur', icon: blurred ? <Eye size={22} /> : <EyeOff size={22} />, label: blurred ? 'Show task text' : 'Hide task text', onClick: () => setBlur(!blurred) },
        ...(!isFocus && category ? [{ id: 'del', icon: <Trash2 size={22} />, label: 'Delete category', onClick: async () => { if (await hub.deleteCategory(category)) nav.pop('/tasks'); } }] : []),
    ];

    return (
        <Screen title={name} back actions={actions}
            fab={{ icon: <Plus size={26} />, label: 'Add task', onClick: add }}>
            <div className="mx-tk-page">
                <div className="mx-tk-cathead">
                    {category && <CategoryIcon value={category.icon} category={category} size={44} />}
                    <div>
                        <strong>{openCount} open</strong>
                        <span>{isFocus ? 'Everything you picked for today' : inProgress ? `${inProgress} in progress` : 'Your list for this category'}</span>
                    </div>
                </div>
                <CategoryBody hub={hub} name={name} query={query} setQuery={setQuery} searchOpen={searchOpen}
                    onOpenTask={hub.openTask} onOpenFilters={filters} onAdd={add} />
            </div>
            <TaskDialogs hub={hub} />
        </Screen>
    );
}

export default function TasksScreen() {
    const [sp] = useSearchParams();
    const cat = sp.get('cat');
    return cat ? <CategoryScreen name={cat} key={cat} /> : <TasksHome />;
}

/* ------------------------------------------------------------------ tablet: master / detail */

export function Tablet() {
    const [sp] = useSearchParams();
    const navigate = useNavigate();
    const hub = useTaskHub();
    const pane = useFocusPane(hub);
    const { choose } = useActionSheet();
    const sel = sp.get('cat') || '';
    const [query, setQuery] = useState('');
    const [searchOpen, setSearchOpen] = useState(false);
    const [blurred, setBlur] = useContentBlur();
    const [prefs] = useTaskPrefs(sel || FOCUS_WINDOW_NAME);
    const select = (name) => { setQuery(''); setSearchOpen(false); navigate(name ? catUrl(name) : '/tasks', { replace: true }); };
    useNewParam(hub);
    const isFocus = sel === FOCUS_WINDOW_NAME;
    const category = hub.categoriesByName[sel];
    const focusOpen = hub.tasks.filter((t) => isInTodayFocus(t, hub.now) && t.status !== 'completed').length;
    const filters = () => hub.openFilters(sel, () => setQuery(''));
    const nFilters = sel ? activeFilterCount(prefs) : 0;

    return (
        <div className="mx-tk-tablet">
            <aside className="mx-tk-master" aria-label="Task lists">
                <div className="mx-tk-master-head">
                    <div><h1>Tasks</h1><p>{format(hub.now, 'EEEE, d MMMM')}</p></div>
                    <button type="button" className="mx-btn mx-btn-primary" onClick={() => hub.openNewTask(isFocus || !sel ? undefined : sel, { toToday: !sel || isFocus })}><Plus size={18} /> New task</button>
                </div>
                <div className="mx-tk-master-scroll">
                    <ListSection>
                        <ListRow icon={<ListChecks size={18} />} title="Today's focus" meta={focusOpen || ''} selected={!sel} onClick={() => select('')} />
                    </ListSection>
                    <ListSection title="Categories" action={<button type="button" className="mx-link" onClick={hub.openNewCategory} disabled={hub.atLimit}>New category</button>}>
                        {hub.categories.length === 0 && <ListRow title="No categories yet" subtitle="Create one to start adding tasks." onClick={hub.openNewCategory} />}
                        {hub.categories.map((c) => {
                            const st = pane.categoryStatsFor(c.name);
                            return (
                                <ListRow key={c.name} as="div" role="button" tabIndex={0} leading={<CategoryIcon value={c.icon} category={c} size={34} />} title={c.name}
                                    subtitle={st.needDate ? `${st.needDate} need a date` : st.inProgress ? `${st.inProgress} in progress` : undefined}
                                    meta={st.open || ''} selected={sel === c.name} onClick={() => select(c.name)}
                                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(c.name); } }}
                                    trailing={(
                                        <button type="button" className="mx-tk-more" aria-label={`More options for ${c.name}`}
                                            onClick={(e) => { e.stopPropagation(); choose({ title: c.name, actions: hub.categoryActions(c, { open: () => select(c.name) }) }); }}>
                                            <FolderOpen size={18} />
                                        </button>
                                    )} />
                            );
                        })}
                    </ListSection>
                </div>
            </aside>
            <section className="mx-tk-detail" aria-label={sel || "Today's focus"}>
                <header className="mx-tk-detail-head">
                    {category && <CategoryIcon value={category.icon} category={category} size={36} />}
                    <h2>{sel ? (isFocus ? "Today's focus board" : sel) : "Today's focus"}</h2>
                    <div className="mx-tk-detail-tools">
                        {sel && <button type="button" className="mx-tk-iconbtn" onClick={() => setSearchOpen((v) => !v)} aria-label="Search tasks"><Search size={20} /></button>}
                        {sel && <button type="button" className="mx-tk-iconbtn" onClick={filters} aria-label="View and filter"><SlidersHorizontal size={20} />{nFilters > 0 && <i className="mx-tk-badge">{nFilters}</i>}</button>}
                        <button type="button" className="mx-tk-iconbtn" onClick={() => setBlur(!blurred)} aria-label={blurred ? 'Show task text' : 'Hide task text'}>{blurred ? <Eye size={20} /> : <EyeOff size={20} />}</button>
                        {sel && !isFocus && category && <button type="button" className="mx-tk-iconbtn is-danger" aria-label="Delete category" onClick={async () => { if (await hub.deleteCategory(category)) select(''); }}><Trash2 size={20} /></button>}
                    </div>
                </header>
                <div className="mx-tk-detail-scroll">
                    {sel ? (
                        <CategoryBody hub={hub} name={sel} query={query} setQuery={setQuery} searchOpen={searchOpen}
                            onOpenTask={hub.openTask} onOpenFilters={filters} onAdd={() => hub.openNewTask(sel)} />
                    ) : (
                        <TodayPane hub={hub} pane={pane} onOpenTask={hub.openTask} onOpenBoard={() => select(FOCUS_WINDOW_NAME)} />
                    )}
                </div>
            </section>
            <TaskDialogs hub={hub} />
        </div>
    );
}
