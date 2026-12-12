import React, { useEffect, useMemo, useState } from 'react';
import { Search, Hourglass, Clock, Target, Check, Flag } from '../icons';
import Modal from '../Modal';
import { describeDue, formatMinutes, isCompleted, isInTodayFocus, sortFocusTasks } from '../../utils/taskInsights';

/**
 * Pick the one task this focus session is for.
 * Today's Focus comes first (the user already committed to those), then everything else.
 */
const FocusTaskPicker = ({ isOpen, onClose, tasks, selectedId, onPick }) => {
    const [query, setQuery] = useState('');
    const now = new Date();

    useEffect(() => { if (isOpen) setQuery(''); }, [isOpen]);

    const { today, others } = useMemo(() => {
        const q = query.trim().toLowerCase();
        const open = tasks.filter((t) => !isCompleted(t))
            .filter((t) => !q || `${t.title} ${t.description || ''} ${t.category || ''}`.toLowerCase().includes(q));
        return {
            today: sortFocusTasks(open.filter((t) => isInTodayFocus(t))),
            others: sortFocusTasks(open.filter((t) => !isInTodayFocus(t))),
        };
    }, [tasks, query]);

    const Row = ({ task }) => {
        const due = describeDue(task, now);
        const est = Number(task.estimated_minutes) || 0;
        const selected = task.id === selectedId;
        return (
            <button type="button" className={`fx-pick p${Number(task.priority) || 0} ${selected ? 'is-selected' : ''}`} onClick={() => onPick(task)}>
                <span className="fx-pick-radio" aria-hidden="true">{selected && <Check size={12} strokeWidth={3} />}</span>
                <span className="fx-pick-main">
                    <span className="fx-pick-title">{task.title}</span>
                    <span className="fx-pick-meta">
                        <span className={`fx-pri p${Number(task.priority) || 0}`}><Flag size={11} strokeWidth={2.5} /> {['Low', 'Medium', 'High'][Number(task.priority) || 0] || 'Low'}</span>
                        {task.category && <span>{task.category}</span>}
                        {est > 0 && <span><Hourglass size={11} /> {formatMinutes(est)}</span>}
                        {due && <span className={`due-${due.tone}`}><Clock size={11} /> {due.text}</span>}
                    </span>
                </span>
            </button>
        );
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="What will you focus on?" maxWidth="560px">
            <div className="fx-picker">
                <label className="tk-search">
                    <Search size={15} />
                    <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search your tasks" aria-label="Search your tasks" autoFocus />
                </label>

                <div className="fx-picker-list">
                    {today.length > 0 && (
                        <>
                            <div className="fx-picker-head"><Target size={13} /> Today's Focus</div>
                            {today.map((t) => <Row key={t.id} task={t} />)}
                        </>
                    )}
                    {others.length > 0 && (
                        <>
                            <div className="fx-picker-head">Other tasks</div>
                            {others.map((t) => <Row key={t.id} task={t} />)}
                        </>
                    )}
                    {today.length === 0 && others.length === 0 && (
                        <p className="fx-picker-empty">{query ? `No tasks match “${query}”.` : 'No open tasks yet. Add some on the Tasks page.'}</p>
                    )}
                </div>

                <p className="fx-picker-note">The timer starts from the task's estimate. You can still change it on the dial.</p>
            </div>
        </Modal>
    );
};

export default FocusTaskPicker;
