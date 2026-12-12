import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Inbox, Plus, Search } from '../icons';
import CategoryIcon from '../CategoryIcon';

const FILTER_FROM = 8;

/**
 * TASK-11: the one category picker for New task and "Create a task from this note".
 * A wrapping grid (never a sideways scroll) capped at about three rows, a filter once
 * there are many categories, and a roving radiogroup (arrow keys move and select).
 */
const CategoryChooser = ({ categories, value, onChange, onNew, iconSize = 20, allowInbox = false }) => {
    const [q, setQ] = useState('');
    const gridRef = useRef(null);
    const showFilter = categories.length > FILTER_FROM;

    const shown = useMemo(() => {
        const t = q.trim().toLowerCase();
        return t ? categories.filter((c) => c.name.toLowerCase().includes(t)) : categories;
    }, [categories, q]);

    // Bring the selected chip into view (inside the grid only, never the page).
    useEffect(() => {
        const grid = gridRef.current;
        const el = grid?.querySelector('[aria-checked="true"]');
        if (!grid || !el) return;
        const g = grid.getBoundingClientRect();
        const r = el.getBoundingClientRect();
        if (r.top < g.top) grid.scrollTop -= g.top - r.top;
        else if (r.bottom > g.bottom) grid.scrollTop += r.bottom - g.bottom;
    }, [value, shown.length]);

    const onKeyDown = (e) => {
        const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'];
        if (!keys.includes(e.key) || (shown.length === 0 && !allowInbox)) return;
        e.preventDefault();
        const names = [...(allowInbox && !q.trim() ? [''] : []), ...shown.map((c) => c.name)];
        const i = names.indexOf(value);
        const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
        onChange(names[(i + step + names.length) % names.length]);
        requestAnimationFrame(() => {
            gridRef.current?.querySelector('[aria-checked="true"]')?.focus();
        });
    };

    const hasValueShown = shown.some((c) => c.name === value);

    return (
        <div className="tk-catpick">
            {showFilter && (
                <label className="tk-cat-find">
                    <Search size={14} aria-hidden="true" />
                    <input
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder="Find a category"
                        aria-label="Find a category"
                        maxLength={30}
                    />
                </label>
            )}
            <div ref={gridRef} className="tk-cat-grid" role="radiogroup" aria-label="Category" onKeyDown={onKeyDown}>
                {allowInbox && !q.trim() && (
                    <button
                        type="button" role="radio" aria-checked={value === ''} tabIndex={value === '' ? 0 : -1}
                        className={`tk-chip tk-chip-cat tk-cat-cell ${value === '' ? 'is-selected' : ''}`}
                        onClick={() => onChange('')} title="No category (optional)"
                    >
                        <Inbox size={iconSize - 2} /> <span className="tk-cat-name">No category</span>
                    </button>
                )}
                {shown.map((c, i) => (
                    <button
                        key={c.name}
                        type="button"
                        role="radio"
                        aria-checked={value === c.name}
                        tabIndex={value === c.name || (!hasValueShown && i === 0) ? 0 : -1}
                        className={`tk-chip tk-chip-cat tk-cat-cell ${value === c.name ? 'is-selected' : ''}`}
                        onClick={() => onChange(c.name)}
                        title={c.name}
                    >
                        <CategoryIcon value={c.icon} category={c} size={iconSize} />
                        <span className="tk-cat-name">{c.name}</span>
                    </button>
                ))}
                {onNew && (
                    <button type="button" className="tk-chip is-quiet tk-cat-cell" onClick={onNew}>
                        <Plus size={13} /> <span className="tk-cat-name">New</span>
                    </button>
                )}
                {shown.length === 0 && <span className="tk-cat-none">No category matches.</span>}
            </div>
        </div>
    );
};

export default CategoryChooser;
