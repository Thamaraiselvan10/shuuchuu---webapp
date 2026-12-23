import React, { useEffect, useState } from 'react';
import Modal from '../Modal';
import DateTimePicker, { parseTimeInput } from '../DateTimePicker';
import { dayKey } from '../../utils/taskInsights';
import { timeStillAhead } from '../../utils/taskPlan';

/**
 * TASK-19: "Pick a date…" / "Pick a time…" from the Plan menu. A day, then a time or "No time".
 * onPlan(day "yyyy-MM-dd", minutes | null). No time = just the day.
 */
const PlanModal = ({ task, initialDay, initialMinutes = null, onClose, onPlan }) => {
    const [day, setDay] = useState('');
    const [time, setTime] = useState(''); // "HH:mm", '' = no time

    useEffect(() => {
        if (!task) return;
        setDay(initialDay || '');
        setTime(initialMinutes == null ? '' : `${String(Math.floor(initialMinutes / 60)).padStart(2, '0')}:${String(initialMinutes % 60).padStart(2, '0')}`);
    }, [task, initialDay, initialMinutes]);

    const today = dayKey();
    const minutes = time ? parseTimeInput(time, false) : null;
    const pastDay = day && day < today;
    const pastTime = day && minutes != null && day === today && !timeStillAhead(day, minutes);
    const problem = !day ? 'Pick a day first.' : pastDay ? 'That day has passed. Pick today or later.' : pastTime ? 'That time has passed today. Pick a later one, or No time.' : '';

    return (
        <Modal isOpen={Boolean(task)} onClose={onClose} title="Plan it" maxWidth="440px">
            {task && (
                <form
                    className="tk-plan"
                    onSubmit={(e) => { e.preventDefault(); if (!problem) onPlan(day, minutes); }}
                >
                    <p className="tk-plan-task">{task.title}</p>

                    <div className="tk-plan-field">
                        <span className="tk-plan-label">Day</span>
                        <DateTimePicker mode="date" value={day} onChange={setDay} ariaLabel="Day" placeholder="Pick a day" autoOpen={!initialDay} />
                    </div>

                    <div className="tk-plan-field">
                        <span className="tk-plan-label">Time</span>
                        <div className="tk-plan-time" role="group" aria-label="Time">
                            <button type="button" className={`dtp-chip is-quiet ${time ? '' : 'is-on'}`} aria-pressed={!time} onClick={() => setTime('')}>No time</button>
                            <DateTimePicker mode="time" value={time} onChange={setTime} ariaLabel="Time" placeholder="Set a time" autoOpen={Boolean(initialDay)} />
                        </div>
                        <span className="tk-plan-hint">{time ? 'It will also show on your Calendar.' : 'It shows on that day, with no set time.'}</span>
                    </div>

                    {problem && day && <p className="tk-plan-problem" role="status">{problem}</p>}

                    <div className="tk-plan-foot">
                        <button type="button" className="tk-btn tk-btn-ghost" onClick={onClose}>Cancel</button>
                        <button type="submit" className="tk-btn tk-btn-primary" disabled={Boolean(problem)}>Plan</button>
                    </div>
                </form>
            )}
        </Modal>
    );
};

export default PlanModal;
