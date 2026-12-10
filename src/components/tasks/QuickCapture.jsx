import React, { useRef, useState } from 'react';
import { Inbox, ChevronDown } from 'lucide-react';
import { setHours, setMinutes } from 'date-fns';
import ActionMenu from '../ActionMenu';
import CategoryIcon from '../CategoryIcon';
import { parseQuickAdd, describeParsed } from '../../utils/calendarInsights';

/*
 * TASK-9: one-line capture at the top of Tasks. Enter adds a task, Shift+Enter adds it to Today's focus.
 * The text goes through the Calendar quick-add parser ("tomorrow 10am", "fri", "for 1h").
 * The estimate stays "Not sure" (0) unless the text says "for 1h" (D-18). A task needs a category (D-19).
 */
export const parseCapture = (text, now = new Date()) => {
    const p = parseQuickAdd(text, now);
    let due = null;
    if (p.start) due = p.start;
    else if (p.date) due = setMinutes(setHours(p.date, 17), 0); // a day with no time: 5 pm, like "Tomorrow" in the task form
    return { title: p.title || String(text).trim(), due, estimate: p.duration || 0, parsed: p };
};

const QuickCapture = ({ categories, category, onCategoryChange, onSubmit, onNewCategory }) => {
    const [text, setText] = useState('');
    const [menu, setMenu] = useState(null);
    const inputRef = useRef(null);
    const chipRef = useRef(null);

    const current = categories.find((c) => c.name === category) || null;
    const parsed = text.trim() ? parseQuickAdd(text) : null;
    const hint = parsed && parsed.date ? describeParsed(parsed).replace(/ · all day$/, '') : '';

    const submit = async (toFocus) => {
        if (!text.trim()) return;
        const ok = await onSubmit({ ...parseCapture(text), toFocus });
        if (ok) setText('');
        inputRef.current?.focus();
    };

    const items = [
        ...categories.map((c) => ({
            label: c.name,
            icon: <CategoryIcon value={c.icon} category={c} size={16} />,
            checked: c.name === category,
            onSelect: () => onCategoryChange(c.name),
        })),
        ...(onNewCategory ? ['divider', { label: 'New category…', onSelect: onNewCategory }] : []),
    ];

    return (
        <div className="tk-capture">
            <Inbox size={15} aria-hidden="true" />
            <input
                ref={inputRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); submit(e.shiftKey); }
                }}
                placeholder="Quick add a task… try “call mum tomorrow 6pm” and press Enter"
                aria-label="Quick add a task"
                maxLength={200}
            />
            {hint && <span className="tk-capture-hint" title="Due date found in your text">{hint}</span>}
            <button
                ref={chipRef}
                type="button"
                className="tk-capture-cat"
                aria-haspopup="menu"
                title="Category for the new task"
                onClick={() => setMenu({ rect: chipRef.current.getBoundingClientRect() })}
            >
                {current ? <><CategoryIcon value={current.icon} category={current} size={16} /> {current.name}</> : 'Choose category'}
                <ChevronDown size={13} aria-hidden="true" />
            </button>
            {menu && <ActionMenu items={items} anchor={menu} onClose={() => setMenu(null)} caption="Add to category" />}
            <span className="tk-capture-keys">Enter add · Shift+Enter add to today</span>
        </div>
    );
};

export default QuickCapture;
