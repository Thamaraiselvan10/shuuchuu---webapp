import React, { useMemo, useState, useEffect } from 'react';
import { Search, Check, Hourglass, Clock, Layers, Plus } from '../icons';
import Modal from '../Modal';
import CategoryIcon from '../CategoryIcon';
import { useSettings } from '../../context/SettingsContext';
import {
    describeDue, formatMinutes, isCompleted, isInTodayFocus, pickerLoadMessage, sortFocusTasks,
} from '../../utils/taskInsights';

/**
 * Today's Focus picker (TASK-1): every category's open tasks in one list with
 * checkboxes, so the user deliberately chooses only what they will do today.
 * Gentle load nudge (TASK-2) appears in the footer; it never blocks.
 */
const FocusPicker = ({ isOpen, onClose, tasks, categories, carryOverIds, openFocusCount, now, onConfirm, onCreateTask }) => {
    const [query, setQuery] = useState('');
    const [selected, setSelected] = useState([]);
    const { settings } = useSettings();

    useEffect(() => {
        if (isOpen) {
            setQuery('');
            setSelected([]);
        }
    }, [isOpen]);

    const available = useMemo(
        () => tasks.filter((t) => !isCompleted(t) && !isInTodayFocus(t, now)),
        [tasks, now]
    );

    const groups = useMemo(() => {
        const q = query.trim().toLowerCase();
        const matches = q
            ? available.filter((t) => `${t.title} ${t.description || ''}`.toLowerCase().includes(q))
            : available;
        const known = categories.map((c) => c.name);
        const extra = [...new Set(matches.map((t) => t.category).filter((n) => n && !known.includes(n)))];
        const order = [...categories, ...extra.map((name) => ({ name, icon: 'lucide:Folder' }))];
        return order
            .map((cat) => ({ cat, items: sortFocusTasks(matches.filter((t) => (t.category || 'General') === cat.name)) }))
            .filter((g) => g.items.length > 0);
    }, [available, categories, query]);

    const selectedTasks = available.filter((t) => selected.includes(t.id));
    const selectedMinutes = selectedTasks.reduce((s, t) => s + (Number(t.estimated_minutes) || 0), 0);
    const loadMessage = pickerLoadMessage({ openFocusCount, selectedTasks, now, dayEnd: settings.calendar?.workEnd, dayStart: settings.calendar?.workStart });

    const toggle = (id) => setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Choose today's tasks" maxWidth="640px">
            <div className="tk-picker">
                <p className="tk-picker-intro">
                    {openFocusCount > 0
                        ? `You have ${openFocusCount} ${openFocusCount === 1 ? 'task' : 'tasks'} for today. Pick only what you can really finish.`
                        : 'Pick only what you can really finish today. Three to five is a good day.'}
                </p>

                <label className="tk-search">
                    <Search size={15} />
                    <input
                        type="search"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Search your tasks"
                        aria-label="Search your tasks"
                        autoFocus
                    />
                </label>

                <div className="tk-picker-list">
                    {groups.length === 0 && (
                        <div className="tk-picker-empty">
                            {available.length === 0 ? (
                                <>
                                    <p>Every open task is already in today's focus.</p>
                                    <button type="button" className="tk-btn tk-btn-soft" onClick={onCreateTask}>
                                        <Plus size={14} /> New task
                                    </button>
                                </>
                            ) : (
                                <p>No tasks match “{query}”.</p>
                            )}
                        </div>
                    )}

                    {groups.map(({ cat, items }) => (
                        <div key={cat.name} className="tk-picker-group">
                            <div className="tk-picker-group-head">
                                <CategoryIcon value={cat.icon} category={cat} size={20} /> {cat.name}
                                <span className="tk-picker-group-count">{items.length}</span>
                            </div>
                            {items.map((t) => {
                                const checked = selected.includes(t.id);
                                const due = describeDue(t, now);
                                const est = Number(t.estimated_minutes) || 0;
                                return (
                                    <label key={t.id} className={`tk-pick p${Number(t.priority) || 0} ${checked ? 'is-checked' : ''}`}>
                                        <input type="checkbox" checked={checked} onChange={() => toggle(t.id)} />
                                        <span className="tk-pick-box" aria-hidden="true"><Check size={12} strokeWidth={3} /></span>
                                        <span className="tk-pick-title">{t.title}</span>
                                        {carryOverIds.has(t.id) && <span className="tk-meta tk-meta-carry">From your last list</span>}
                                        {est > 0 && <span className="tk-meta"><Hourglass size={12} /> {formatMinutes(est)}</span>}
                                        {due && <span className={`tk-meta tk-due-${due.tone}`}><Clock size={12} /> {due.text}</span>}
                                    </label>
                                );
                            })}
                        </div>
                    ))}
                </div>

                <div className="tk-picker-foot">
                    <div className="tk-picker-summary">
                        <strong>{selected.length}</strong> selected
                        {selectedMinutes > 0 && <span> · about {formatMinutes(selectedMinutes)}</span>}
                    </div>
                    {loadMessage && (
                        <div className="tk-picker-nudge" role="status">
                            <Layers size={14} /> {loadMessage}
                        </div>
                    )}
                    <div className="tk-picker-buttons">
                        <button type="button" className="tk-btn tk-btn-ghost" onClick={onClose}>Cancel</button>
                        <button
                            type="button"
                            className="tk-btn tk-btn-primary"
                            disabled={selected.length === 0}
                            onClick={() => onConfirm(selected)}
                        >
                            Add to today{selected.length > 0 ? ` (${selected.length})` : ''}
                        </button>
                    </div>
                </div>
            </div>
        </Modal>
    );
};

export default FocusPicker;
