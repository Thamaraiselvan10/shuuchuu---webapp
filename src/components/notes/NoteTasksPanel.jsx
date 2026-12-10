import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Circle, Plus, X, Search, ArrowLeft, ListPlus } from 'lucide-react';
import DateTimePicker from '../DateTimePicker';
import EstimatePicker, { resolveEstimate } from '../tasks/EstimatePicker';
import CategoryChooser from '../tasks/CategoryChooser';
import { iconForName, DEFAULT_CATEGORY_ICON } from '../../data/categoryIcons';
import { syncedStore } from '../../services/syncedStore';

/*
 * NOTE-11: the "Tasks" panel of a note. Lists the tasks linked to it (note_links, target_type 'task'),
 * links an open task, or creates a task from the note and links it. Creating asks for a category (D-19)
 * and an estimate (D-18, "Not sure" is allowed).
 */
const CATEGORY_KEY = 'task_categories_v2';
const readCategories = (tasks) => {
    let list = [];
    try { const p = JSON.parse(syncedStore.getRaw(CATEGORY_KEY) || '[]'); if (Array.isArray(p)) list = p; } catch { /* use tasks */ }
    if (list.length === 0) list = [...new Set(tasks.map((t) => t.category).filter(Boolean))].map((name) => ({ name, icon: iconForName(name) }));
    return list;
};

const NoteTasksPanel = ({ note, tasks, selectionText, onClose, onLink, onUnlink, onCreate, onOpenTasks }) => {
    const [mode, setMode] = useState('main');
    const [q, setQ] = useState('');
    const rootRef = useRef(null);

    const [title, setTitle] = useState('');
    const [categories, setCategories] = useState(() => readCategories(tasks));
    const [category, setCategory] = useState('');
    const [newCat, setNewCat] = useState('');
    const [due, setDue] = useState('');
    const [estimate, setEstimate] = useState(null);
    const [custom, setCustom] = useState('20');
    const [hint, setHint] = useState(false);
    const [saving, setSaving] = useState(false);

    // Close on a click outside (not on mouse leave) and on Esc.
    useEffect(() => {
        const down = (e) => {
            if (rootRef.current?.contains(e.target) || e.target.closest?.('.dtp-pop, .dtp-backdrop, .am-menu')) return;
            onClose();
        };
        const key = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); onClose(); } };
        document.addEventListener('mousedown', down);
        document.addEventListener('keydown', key);
        return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
    }, [onClose]);

    const linkedIds = useMemo(() => new Set(note.links.filter((l) => l.target_type === 'task').map((l) => l.target_id)), [note.links]);
    const linked = note.links.filter((l) => l.target_type === 'task').map((l) => ({ link: l, task: tasks.find((t) => t.id === l.target_id) }));
    const results = tasks
        .filter((t) => t.status !== 'completed' && !linkedIds.has(t.id) && (!q.trim() || t.title.toLowerCase().includes(q.trim().toLowerCase())))
        .slice(0, 6);

    const startCreate = () => {
        const cats = readCategories(tasks);
        setCategories(cats);
        setCategory(cats[0]?.name || '');
        setTitle((selectionText || note.title || '').trim().slice(0, 160));
        setNewCat('');
        setDue('');
        setEstimate(null);
        setHint(false);
        setMode('create');
    };

    const addCategory = () => {
        const name = newCat.trim();
        if (!name) return;
        if (!categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
            const next = [...categories, { name, icon: iconForName(name) || DEFAULT_CATEGORY_ICON }];
            setCategories(next);
            syncedStore.setRaw(CATEGORY_KEY, JSON.stringify(next));
            setCategory(name);
        } else {
            setCategory(categories.find((c) => c.name.toLowerCase() === name.toLowerCase()).name);
        }
        setNewCat('');
    };

    const create = async () => {
        if (!title.trim() || !category || saving) return;
        if (estimate === null) { setHint(true); return; }
        setSaving(true);
        try {
            await onCreate({
                title: title.trim(),
                category,
                due_at: due ? new Date(due).toISOString() : null,
                estimated_minutes: resolveEstimate(estimate, custom),
                focus_date: null,
                is_today_focus: 0,
            });
            setMode('main');
        } finally { setSaving(false); }
    };

    return (
        <div className="nt-pop nt-tp" ref={rootRef} role="dialog" aria-label="Tasks linked to this note">
            {mode === 'main' ? (
                <div className="nt-tp-body">
                    <span className="nt-pop-sub">Linked tasks</span>
                    {linked.length === 0 && <p className="nt-tp-empty">No tasks linked yet. Link one you already have, or turn a line of this note into a task.</p>}
                    <ul className="nt-tp-list">
                        {linked.map(({ link, task }) => (
                            <li key={link.id} className={task?.status === 'completed' ? 'is-done' : ''}>
                                {task?.status === 'completed' ? <CheckCircle2 size={15} aria-label="Done" /> : <Circle size={15} aria-label="Not done" />}
                                <button type="button" className="nt-tp-title" onClick={onOpenTasks} title={task ? task.title : 'This task was removed'}>
                                    {task ? task.title : 'Task (removed)'}
                                </button>
                                <button type="button" className="nt-tp-x" onClick={() => onUnlink(link)} aria-label={`Unlink ${task?.title || 'task'}`} title="Unlink"><X size={13} /></button>
                            </li>
                        ))}
                    </ul>
                    <label className="nt-tp-search">
                        <Search size={14} aria-hidden="true" />
                        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Link a task: search open tasks" aria-label="Search open tasks to link" />
                    </label>
                    {results.length > 0 && (
                        <ul className="nt-tp-list is-results">
                            {results.map((t) => (
                                <li key={t.id}>
                                    <button type="button" className="nt-tp-pick" onClick={() => onLink(t.id)} title={`Link "${t.title}"`}>
                                        <Plus size={13} aria-hidden="true" /> <span>{t.title}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                    {results.length === 0 && q.trim() && <p className="nt-tp-empty">No open task matches.</p>}
                    <button type="button" className="nt-tp-create" onClick={startCreate}>
                        <ListPlus size={15} aria-hidden="true" /> Create a task from this note
                    </button>
                </div>
            ) : (
                <div className="nt-tp-body">
                    <button type="button" className="nt-tp-back" onClick={() => setMode('main')}><ArrowLeft size={14} /> Back</button>
                    <input className="gl-input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} aria-label="Task title"
                        placeholder="What is the task?" autoFocus onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); create(); } }} />
                    <div className="tk-field-label">Category</div>
                    <CategoryChooser categories={categories} value={category} onChange={setCategory} iconSize={18} />
                    <div className="nt-tp-newcat">
                        <input className="gl-input" value={newCat} onChange={(e) => setNewCat(e.target.value)} maxLength={30}
                            placeholder={categories.length ? 'Or a new category' : 'Name a category first'} aria-label="New category name"
                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCategory(); } }} />
                        <button type="button" className="tk-btn tk-btn-soft" onClick={addCategory} disabled={!newCat.trim()}>Add</button>
                    </div>
                    <div className="tk-field-label">Due</div>
                    <DateTimePicker value={due} onChange={setDue} placeholder="No due date" ariaLabel="Due date and time" />
                    <EstimatePicker choice={estimate} customMinutes={custom} onChoose={(v) => { setEstimate(v); setHint(false); }} onCustomChange={setCustom} showHint={hint} />
                    <div className="nt-tp-foot">
                        <button type="button" className="tk-btn tk-btn-ghost" onClick={() => setMode('main')}>Cancel</button>
                        <button type="button" className="tk-btn tk-btn-primary" onClick={create} disabled={!title.trim() || !category || saving}>
                            {saving ? 'Creating…' : 'Create and link'}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default NoteTasksPanel;
