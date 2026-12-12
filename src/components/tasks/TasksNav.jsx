import React from 'react';
import { CalendarDays, Inbox, MoreHorizontal, Plus, Target, Trash2 } from '../icons';
import CategoryIcon from '../CategoryIcon';

/*
 * TASK-13: the three places of the Tasks page, as one clear tab bar, and the category filter chips.
 * Categories are small tags now (no cards): tap one to show only its tasks in Inbox and Planned later.
 */

export const TABS = [
    { id: 'inbox', label: 'Inbox', icon: Inbox, caption: 'Add now, plan later. Drop a task here, then give it a day.' },
    { id: 'today', label: 'Today', icon: Target, caption: 'What you will do today. Keep it to what you can finish.' },
    { id: 'planned', label: 'Planned later', icon: CalendarDays, caption: 'Tasks scheduled for the days ahead.' },
];

export const TasksNav = ({ tab, onChange, counts }) => {
    const onKey = (e) => {
        const i = TABS.findIndex(t => t.id === tab);
        if (e.key === 'ArrowRight') { e.preventDefault(); onChange(TABS[(i + 1) % TABS.length].id); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); onChange(TABS[(i + TABS.length - 1) % TABS.length].id); }
    };
    return (
        <div className="tk-tabs" role="tablist" aria-label="Task views" onKeyDown={onKey}>
            {TABS.map(({ id, label, icon: Icon }) => (
                <button
                    key={id} type="button" role="tab" id={`tk-tab-${id}`} aria-selected={tab === id} aria-controls="tk-tabpanel"
                    tabIndex={tab === id ? 0 : -1} className={`tk-tab ${tab === id ? 'is-on' : ''}`} onClick={() => onChange(id)}
                >
                    <Icon size={16} /> {label}
                    <span className="tk-tab-count">{counts[id] ?? 0}</span>
                </button>
            ))}
        </div>
    );
};

export const CategoryFilter = ({ categories, value, onChange, onNew, onManage, onDelete, hasUncategorised, counts = {} }) => (
    <div className="tk-filter" role="group" aria-label="Filter by category">
        <button type="button" className={`tk-fchip ${value === '' ? 'is-on' : ''}`} aria-pressed={value === ''} onClick={() => onChange('')}>All {counts.all > 0 && <span className="tk-fchip-n">{counts.all}</span>}</button>
        {categories.map(c => (
            <button key={c.name} type="button" className={`tk-fchip ${value === c.name ? 'is-on' : ''}`} aria-pressed={value === c.name} onClick={() => onChange(value === c.name ? '' : c.name)}
                onContextMenu={onManage ? (e) => { e.preventDefault(); onManage(e, c); } : undefined}>
                <CategoryIcon value={c.icon} category={c} size={14} /> {c.name}{counts[c.name] > 0 && <span className="tk-fchip-n">{counts[c.name]}</span>}
            </button>
        ))}
        {onNew && <button type="button" className="tk-fchip is-add" onClick={onNew} aria-label="New category" title="New category"><Plus size={14} /></button>}
        {value && value !== '__none' && onDelete && (
            <button type="button" className="tk-fchip is-add is-danger" aria-label={`Delete category ${value}`} title="Delete this category (its tasks are kept)"
                onClick={() => onDelete(categories.find(c => c.name === value))}>
                <Trash2 size={14} />
            </button>
        )}
        {value && value !== '__none' && onManage && (
            <button type="button" className="tk-fchip is-add" aria-label={`Manage ${value}`} title="Open board, add a task, or delete"
                onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onManage({ preventDefault: () => {}, rect: r, clientX: r.left, clientY: r.bottom + 4 }, categories.find(c => c.name === value)); }}>
                <MoreHorizontal size={15} />
            </button>
        )}
    </div>
);
