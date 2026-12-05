import React, { useState } from 'react';
import { format } from 'date-fns';
import { CheckCircle2 } from 'lucide-react';
import Modal from '../Modal';
import { rescheduleDueDate } from '../../utils/taskInsights';
import CategoryIcon from '../CategoryIcon';

/**
 * "Needs a new date": one-tap reschedule for overdue tasks.
 * Calm framing on purpose: a missed date is a planning signal, not a failure.
 */
const RescheduleModal = ({ isOpen, onClose, tasks, categoriesByName, now, onSetDue }) => {
    const [pickingId, setPickingId] = useState(null);
    const [pickValue, setPickValue] = useState('');

    const apply = async (task, iso) => {
        await onSetDue(task, iso);
        setPickingId(null);
        setPickValue('');
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Give these a new date" maxWidth="600px">
            <div className="tk-resched">
                <p className="tk-picker-intro">
                    Plans change. Pick a realistic new date. You can also remove the date if it no longer matters.
                </p>

                {tasks.length === 0 ? (
                    <div className="tk-ontrack tk-resched-done">
                        <CheckCircle2 size={18} /> All deadlines are on track now.
                    </div>
                ) : (
                    <ul className="tk-resched-list">
                        {tasks.map((task) => {
                            const cat = categoriesByName[task.category];
                            return (
                                <li key={task.id} className="tk-resched-item">
                                    <div className="tk-resched-info">
                                        <div className="tk-row-title">{task.title}</div>
                                        <div className="tk-row-meta">
                                            {cat && <span className="tk-meta"><CategoryIcon value={cat.icon} category={cat} size={18} /> {cat.name}</span>}
                                            <span className="tk-meta tk-due-past">Was due {format(new Date(task.due_at), 'MMM d, h:mm a')}</span>
                                        </div>
                                    </div>
                                    {pickingId === task.id ? (
                                        <div className="tk-resched-actions">
                                            <input
                                                type="datetime-local"
                                                className="anime-input tk-resched-input"
                                                value={pickValue}
                                                onChange={(e) => setPickValue(e.target.value)}
                                                aria-label="New due date"
                                                autoFocus
                                            />
                                            <button type="button" className="tk-btn tk-btn-primary" disabled={!pickValue} onClick={() => apply(task, new Date(pickValue).toISOString())}>Set</button>
                                            <button type="button" className="tk-btn tk-btn-ghost" onClick={() => setPickingId(null)}>Cancel</button>
                                        </div>
                                    ) : (
                                        <div className="tk-resched-actions">
                                            <button type="button" className="tk-btn tk-btn-soft" onClick={() => apply(task, rescheduleDueDate('today', task, now))}>Today</button>
                                            <button type="button" className="tk-btn tk-btn-soft" onClick={() => apply(task, rescheduleDueDate('tomorrow', task, now))}>Tomorrow</button>
                                            <button type="button" className="tk-btn tk-btn-soft" onClick={() => apply(task, rescheduleDueDate('next-week', task, now))}>Next week</button>
                                            <button type="button" className="tk-btn tk-btn-ghost" onClick={() => { setPickingId(task.id); setPickValue(''); }}>Pick…</button>
                                            <button type="button" className="tk-btn tk-btn-ghost tk-btn-quiet" onClick={() => apply(task, null)} title="Remove the due date">No date</button>
                                        </div>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
        </Modal>
    );
};

export default RescheduleModal;
