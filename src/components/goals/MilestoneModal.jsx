import React, { useEffect, useState } from 'react';
import { format, parseISO, isValid } from 'date-fns';
import Modal from '../Modal';
import { useToast } from '../../context/ToastContext';
import DateTimePicker from '../DateTimePicker';

const toInput = (iso) => {
    if (!iso) return '';
    const d = parseISO(iso);
    return isValid(d) ? format(d, 'yyyy-MM-dd') : '';
};
const toIso = (value) => (value ? new Date(`${value}T12:00:00`).toISOString() : null);

/** Add or edit a milestone (a goal_phases row). Replaces the old PhaseModal. */
const MilestoneModal = ({ isOpen, onClose, onSave, initialData = null }) => {
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [start, setStart] = useState('');
    const [due, setDue] = useState('');
    const { showToast } = useToast() || {};
    const titleRef = React.useRef(null);

    useEffect(() => {
        if (!isOpen) return;
        setTitle(initialData?.title || '');
        setDescription(initialData?.description || '');
        setStart(toInput(initialData?.start_date));
        setDue(toInput(initialData?.deadline));
    }, [isOpen, initialData]);

    const save = () => {
        if (!title.trim()) return;
        onSave({ title: title.trim(), description: description.trim(), start_date: toIso(start), deadline: toIso(due) });
        onClose();
    };
    // Enter on a NEW milestone saves it and leaves a fresh box open, so a whole road can be typed in one go.
    const saveAndNext = () => {
        const t = title.trim();
        if (!t) return;
        onSave({ title: t, description: description.trim(), start_date: toIso(start), deadline: toIso(due) });
        showToast?.(`Added "${t}". Type the next one, or press Esc when done.`, 'success');
        setTitle(''); setDescription(''); setStart(''); setDue('');
        setTimeout(() => titleRef.current?.focus(), 0);
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={initialData ? 'Edit milestone' : 'New milestone'} maxWidth="480px">
            <div className="gl-form" onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) save(); }}>
                <input
                    ref={titleRef}
                    className="gl-wiz-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); if (initialData) save(); else saveAndNext(); } }}
                    placeholder="e.g. Finish the design"
                    maxLength={100}
                    autoFocus
                    aria-label="Milestone title"
                />
                <p className="gl-hint">A milestone is a checkpoint you can see: "Prototype works", "First 5K run".{!initialData && ' Press Enter to add it and type the next one.'}</p>
                <div className="gl-field">
                    <label className="gl-label" htmlFor="gl-ms-desc">What does "done" look like? <em>(optional)</em></label>
                    <textarea id="gl-ms-desc" className="gl-input" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} />
                </div>
                <div className="gl-form-row">
                    <div className="gl-field">
                        <span className="gl-label">Start <em>(optional)</em></span>
                        <DateTimePicker mode="date" className="gl-date" value={start} onChange={setStart} ariaLabel="Start date" placeholder="No start date" />
                    </div>
                    <div className="gl-field">
                        <span className="gl-label">Due <em>(optional)</em></span>
                        <DateTimePicker mode="date" className="gl-date" value={due} onChange={setDue} ariaLabel="Due date" placeholder="No due date" />
                    </div>
                </div>
                <div className="gl-confirm-actions">
                    <button type="button" className="tk-btn tk-btn-ghost" onClick={onClose}>Cancel</button>
                    <button type="button" className="tk-btn tk-btn-primary" disabled={!title.trim()} onClick={save}>
                        {initialData ? 'Save' : 'Add milestone'}
                    </button>
                </div>
            </div>
        </Modal>
    );
};

export default MilestoneModal;
