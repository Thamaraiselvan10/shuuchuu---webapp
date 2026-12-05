import React, { useEffect, useRef, useState } from 'react';
import { Plus, CalendarDays, Flag, AlignLeft, Target } from 'lucide-react';
import { format } from 'date-fns';
import Modal from '../Modal';
import EstimatePicker, { resolveEstimate } from './EstimatePicker';
import { dayKey, defaultDueFor, toLocalInputValue, PRIORITY_LABEL } from '../../utils/taskInsights';
import CategoryIcon from '../CategoryIcon';

const DUE_OPTIONS = [
    { key: 'none', label: 'No date' },
    { key: 'today', label: 'Today' },
    { key: 'tomorrow', label: 'Tomorrow' },
    { key: 'next-week', label: 'Next week' },
    { key: 'pick', label: 'Pick…' },
];

/**
 * New task form. Designed to be fast: the title is the only thing you must type.
 * Everything else is one tap. The estimate question is always asked
 * ("Not sure" is a valid answer) because it powers the time-budget nudges.
 */
const NewTaskModal = ({ isOpen, onClose, categories, initialCategory, initialToToday, onCreate, onNewCategory }) => {
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [showDetails, setShowDetails] = useState(false);
    const [category, setCategory] = useState('');
    const [priority, setPriority] = useState(0);
    const [dueKind, setDueKind] = useState('none');
    const [dueValue, setDueValue] = useState('');
    const [estimateChoice, setEstimateChoice] = useState(null);
    const [customEstimate, setCustomEstimate] = useState('20');
    const [showEstimateHint, setShowEstimateHint] = useState(false);
    const [addToToday, setAddToToday] = useState(false);
    const [saving, setSaving] = useState(false);
    const titleRef = useRef(null);

    // Fresh form every time it opens.
    useEffect(() => {
        if (!isOpen) return;
        setTitle('');
        setDescription('');
        setShowDetails(false);
        setPriority(0);
        setDueKind('none');
        setDueValue('');
        setEstimateChoice(null);
        setCustomEstimate('20');
        setShowEstimateHint(false);
        setAddToToday(Boolean(initialToToday));
        setSaving(false);
    }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

    // Keep the chosen category valid (also picks a category created from inside this form).
    useEffect(() => {
        if (!isOpen) return;
        const names = categories.map((c) => c.name);
        if (initialCategory && names.includes(initialCategory)) setCategory(initialCategory);
        else if (!names.includes(category)) setCategory(names[0] || '');
    }, [isOpen, initialCategory, categories]); // eslint-disable-line react-hooks/exhaustive-deps

    const chooseDue = (key) => {
        setDueKind(key);
        if (key === 'none') setDueValue('');
        else if (key === 'pick') setDueValue('');
        else setDueValue(toLocalInputValue(defaultDueFor(key)));
    };

    const canSave = title.trim().length > 0 && category && !saving;

    const save = async () => {
        if (!canSave) {
            titleRef.current?.focus();
            return;
        }
        if (estimateChoice === null) {
            setShowEstimateHint(true);
            return;
        }
        setSaving(true);
        try {
            await onCreate({
                title: title.trim(),
                description: description.trim(),
                category,
                priority,
                due_at: dueValue ? new Date(dueValue).toISOString() : null,
                estimated_minutes: resolveEstimate(estimateChoice, customEstimate),
                focus_date: addToToday ? dayKey() : null,
                is_today_focus: addToToday ? 1 : 0,
            }, { addToToday });
        } finally {
            setSaving(false);
        }
    };

    const onKeyDown = (e) => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            save();
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="New task" maxWidth="580px">
            <div className="tk-form" onKeyDown={onKeyDown}>
                <input
                    ref={titleRef}
                    className="tk-form-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="What do you want to get done?"
                    aria-label="Task title"
                    autoFocus
                    maxLength={160}
                />

                {showDetails ? (
                    <textarea
                        className="tk-form-desc"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Notes, links, or the first small step…"
                        aria-label="Description"
                        rows={3}
                        autoFocus
                    />
                ) : (
                    <button type="button" className="tk-form-link" onClick={() => setShowDetails(true)}>
                        <AlignLeft size={14} /> Add details
                    </button>
                )}

                <div className="tk-field">
                    <div className="tk-field-label">Category</div>
                    <div className="tk-chips tk-chips-scroll" role="radiogroup" aria-label="Category">
                        {categories.map((c) => (
                            <button
                                key={c.name}
                                type="button"
                                role="radio"
                                aria-checked={category === c.name}
                                className={`tk-chip tk-chip-cat ${category === c.name ? 'is-selected' : ''}`}
                                onClick={() => setCategory(c.name)}
                            >
                                <CategoryIcon value={c.icon} category={c} size={20} /> {c.name}
                            </button>
                        ))}
                        {onNewCategory && (
                            <button type="button" className="tk-chip is-quiet" onClick={onNewCategory}>
                                <Plus size={13} /> New
                            </button>
                        )}
                    </div>
                </div>

                <div className="tk-field-row">
                    <div className="tk-field">
                        <div className="tk-field-label"><Flag size={13} /> Priority</div>
                        <div className="tk-segmented" role="radiogroup" aria-label="Priority">
                            {PRIORITY_LABEL.map((label, value) => (
                                <button
                                    key={label}
                                    type="button"
                                    role="radio"
                                    aria-checked={priority === value}
                                    className={`tk-seg p${value} ${priority === value ? 'is-selected' : ''}`}
                                    onClick={() => setPriority(value)}
                                >
                                    <span className="tk-seg-dot" aria-hidden="true" /> {label}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                <div className="tk-field">
                    <div className="tk-field-label"><CalendarDays size={13} /> Due</div>
                    <div className="tk-chips" role="radiogroup" aria-label="Due date">
                        {DUE_OPTIONS.map((o) => (
                            <button
                                key={o.key}
                                type="button"
                                role="radio"
                                aria-checked={dueKind === o.key}
                                className={`tk-chip ${dueKind === o.key ? 'is-selected' : ''} ${o.key === 'none' ? 'is-quiet' : ''}`}
                                onClick={() => chooseDue(o.key)}
                            >
                                {o.label}
                            </button>
                        ))}
                    </div>
                    {dueKind !== 'none' && (
                        <div className="tk-due-edit">
                            <input
                                type="datetime-local"
                                className="tk-input"
                                value={dueValue}
                                onChange={(e) => setDueValue(e.target.value)}
                                aria-label="Due date and time"
                                autoFocus={dueKind === 'pick'}
                            />
                            {dueValue && (
                                <span className="tk-due-preview">{format(new Date(dueValue), "EEEE, d MMM 'at' h:mm a")}</span>
                            )}
                        </div>
                    )}
                </div>

                <EstimatePicker
                    choice={estimateChoice}
                    customMinutes={customEstimate}
                    onChoose={(value) => { setEstimateChoice(value); setShowEstimateHint(false); }}
                    onCustomChange={setCustomEstimate}
                    showHint={showEstimateHint}
                />

                <label className="tk-switch-row">
                    <span className="tk-switch-text">
                        <Target size={15} />
                        <span>
                            <strong>Add to Today's Focus</strong>
                            <small>Only if you plan to do it today.</small>
                        </span>
                    </span>
                    <input type="checkbox" checked={addToToday} onChange={(e) => setAddToToday(e.target.checked)} />
                    <span className="tk-switch" aria-hidden="true" />
                </label>

                <div className="tk-form-foot">
                    <span className="tk-form-hint">Ctrl + Enter to save</span>
                    <button type="button" className="tk-btn tk-btn-ghost" onClick={onClose}>Cancel</button>
                    <button type="button" className="tk-btn tk-btn-primary" onClick={save} disabled={!canSave}>
                        {saving ? 'Saving…' : 'Create task'}
                    </button>
                </div>
            </div>
        </Modal>
    );
};

export default NewTaskModal;
