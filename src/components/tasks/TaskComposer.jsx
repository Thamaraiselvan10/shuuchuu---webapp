import React, { useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import { CalendarDays, CornerDownLeft, Flag, Hourglass, Inbox, Plus } from '../icons';
import ActionMenu from '../ActionMenu';
import CategoryIcon from '../CategoryIcon';
import DateTimePicker from '../DateTimePicker';
import { parseCapture } from './QuickCapture';
import { formatMinutes, rescheduleDueDate, toLocalInputValue } from '../../utils/taskInsights';

/*
 * TASK-14: the one way to add a task. A small card opens right in the list: a task name, then quiet buttons for
 * Date, Priority, Time and Category, then Cancel and Add. Enter adds and keeps the card open for the next task;
 * Esc closes it. Typing a date ("call mum tomorrow 6pm", "fri", "for 1h") fills the buttons for you.
 * Date "Today" puts the task in Today's tasks; no date means it waits in the Inbox.
 */

const PRIORITIES = [
    { value: 2, label: 'High', color: 'var(--danger)' },
    { value: 1, label: 'Medium', color: '#e0a23a' },
    { value: 0, label: 'Low', color: '#43b86b' },
];
const ESTIMATES = [0, 15, 30, 45, 60, 120];

const TaskComposer = ({ defaults, categories, onSubmit, onClose, onNewCategory }) => {
    const [title, setTitle] = useState('');
    const [dateKind, setDateKind] = useState(defaults.date || 'none'); // today | tomorrow | week | pick | none
    const [pickValue, setPickValue] = useState('');
    const [priority, setPriority] = useState(0);
    const [estimate, setEstimate] = useState(null); // null = from the text, or "Not sure"
    const [category, setCategory] = useState(defaults.category || '');
    const [menu, setMenu] = useState(null);
    const [saving, setSaving] = useState(false);
    const inputRef = useRef(null);
    const refs = { date: useRef(null), priority: useRef(null), time: useRef(null), category: useRef(null) };

    useEffect(() => { inputRef.current?.focus(); }, []);

    const parsed = parseCapture(title);
    const now = new Date();
    let due = null;
    let toToday = false;
    if (dateKind === 'today') toToday = true;
    else if (dateKind === 'tomorrow') due = new Date(rescheduleDueDate('tomorrow', {}, now));
    else if (dateKind === 'week') due = new Date(rescheduleDueDate('next-week', {}, now));
    else if (dateKind === 'pick') due = pickValue ? new Date(pickValue) : null;
    else if (parsed.due) due = parsed.due; // typed in the text
    const minutes = estimate === null ? (parsed.estimate || 0) : estimate;
    const cat = categories.find((c) => c.name === category) || null;

    const dateLabel = toToday ? 'Today' : due ? format(due, 'EEE d MMM, h:mm a').replace(':00', '') : 'Date';
    const prio = PRIORITIES.find((p) => p.value === priority);

    const submit = async () => {
        const text = title.trim();
        if (!text || saving) return;
        setSaving(true);
        try {
            await onSubmit({
                title: parsed.title || text,
                category,
                priority,
                due_at: due ? due.toISOString() : null,
                estimated_minutes: minutes,
                toToday,
            });
            setTitle('');
            setPriority(0);
            setEstimate(null);
            if (dateKind === 'pick') { setDateKind(defaults.date || 'none'); setPickValue(''); }
        } finally {
            setSaving(false);
            inputRef.current?.focus();
        }
    };

    const open = (name) => setMenu({ name, rect: refs[name].current.getBoundingClientRect() });

    const items = {
        date: [
            { label: 'Today', icon: <CalendarDays size={15} />, checked: dateKind === 'today', onSelect: () => setDateKind('today') },
            { label: 'Tomorrow', icon: <CalendarDays size={15} />, checked: dateKind === 'tomorrow', onSelect: () => setDateKind('tomorrow') },
            { label: 'Next week', icon: <CalendarDays size={15} />, checked: dateKind === 'week', onSelect: () => setDateKind('week') },
            { label: 'Pick a date…', icon: <CalendarDays size={15} />, checked: dateKind === 'pick', onSelect: () => { setPickValue(toLocalInputValue(new Date(rescheduleDueDate('tomorrow', {}, now)))); setDateKind('pick'); } },
            'divider',
            { label: 'No date (Inbox)', icon: <Inbox size={15} />, checked: dateKind === 'none' && !parsed.due, onSelect: () => setDateKind('none') },
        ],
        priority: PRIORITIES.map((p) => ({ label: p.label, icon: <Flag size={15} color={p.color} />, checked: priority === p.value, onSelect: () => setPriority(p.value) })),
        time: ESTIMATES.map((m) => ({ label: m === 0 ? 'Not sure' : formatMinutes(m), icon: <Hourglass size={15} />, checked: minutes === m, onSelect: () => setEstimate(m) })),
        category: [
            { label: 'No category', icon: <Inbox size={15} />, checked: !cat, onSelect: () => setCategory('') },
            ...(categories.length ? ['divider'] : []),
            ...categories.map((c) => ({ label: c.name, icon: <CategoryIcon value={c.icon} category={c} size={16} />, checked: c.name === category, onSelect: () => setCategory(c.name) })),
            ...(onNewCategory ? ['divider', { label: 'New category…', icon: <Plus size={15} />, onSelect: onNewCategory }] : []),
        ],
    };

    return (
        <form className="tk-comp" onSubmit={(e) => { e.preventDefault(); submit(); }} aria-label="Add a task">
            <input
                ref={inputRef}
                className="tk-comp-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
                }}
                placeholder="Task name. Try “call mum tomorrow 6pm”"
                aria-label="Task name"
                maxLength={200}
            />
            <div className="tk-comp-row">
                <button ref={refs.date} type="button" className={`tk-comp-chip ${toToday || due ? 'is-set' : ''}`} onClick={() => open('date')} aria-haspopup="menu">
                    <CalendarDays size={14} /> {dateLabel}
                </button>
                <button ref={refs.priority} type="button" className={`tk-comp-chip ${priority > 0 ? 'is-set' : ''}`} onClick={() => open('priority')} aria-haspopup="menu" style={priority > 0 ? { '--chip': prio.color } : undefined}>
                    <Flag size={14} /> {priority > 0 ? prio.label : 'Priority'}
                </button>
                <button ref={refs.time} type="button" className={`tk-comp-chip ${minutes > 0 ? 'is-set' : ''}`} onClick={() => open('time')} aria-haspopup="menu">
                    <Hourglass size={14} /> {minutes > 0 ? formatMinutes(minutes) : 'Time'}
                </button>
                <button ref={refs.category} type="button" className={`tk-comp-chip ${cat ? 'is-set' : ''}`} onClick={() => open('category')} aria-haspopup="menu">
                    {cat ? <CategoryIcon value={cat.icon} category={cat} size={14} /> : <Inbox size={14} />} {cat ? cat.name : 'No category'}
                </button>
                <span className="tk-comp-spacer" />
                <button type="button" className="tk-btn tk-btn-ghost" onClick={onClose}>Cancel</button>
                <button type="submit" className="tk-comp-add" disabled={!title.trim() || saving} aria-label="Add task (Enter)" title="Add task (Enter)">
                    <CornerDownLeft size={15} strokeWidth={2.6} /> Enter
                </button>
            </div>
            {dateKind === 'pick' && (
                <div className="tk-comp-pick">
                    <DateTimePicker autoOpen value={pickValue} onChange={setPickValue} ariaLabel="Due date and time" />
                </div>
            )}
            {menu && <ActionMenu items={items[menu.name]} anchor={{ rect: menu.rect }} onClose={() => setMenu(null)} caption={{ date: 'Date', priority: 'Priority', time: 'How long will it take?', category: 'Category' }[menu.name]} />}
        </form>
    );
};

export default TaskComposer;
