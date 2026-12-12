import React, { useEffect, useState } from 'react';
import { format, addMinutes, differenceInMinutes } from 'date-fns';
import { CalendarDays, CheckSquare, ChevronDown, Moon, Trash2 } from '../icons';
import ActionMenu from '../ActionMenu';
import DateTimePicker from '../DateTimePicker';
import Modal from '../Modal';
import { EVENT_COLORS, REPEATS, toDate } from '../../utils/calendarInsights';

/*
 * Create (from a grid range, quick add or the + button) or edit an event.
 * Kinds: Event (with repeat, place, color), Task (a planned block in Tasks), Rest.
 */

const toDateInput = (d) => (d ? format(d, 'yyyy-MM-dd') : '');
const toTimeInput = (d) => (d ? format(d, 'HH:mm') : '');
const combine = (dateStr, timeStr) => new Date(`${dateStr}T${timeStr || '00:00'}:00`);

const KINDS = [
    { id: 'event', label: 'Event', icon: CalendarDays },
    { id: 'task', label: 'Task', icon: CheckSquare },
    { id: 'rest', label: 'Rest', icon: Moon },
];

const ItemModal = ({ isOpen, onClose, initial, onSave, onDelete }) => {
    const editing = Boolean(initial?.event);
    const [kind, setKind] = useState('event');
    const [title, setTitle] = useState('');
    const [allDay, setAllDay] = useState(false);
    const [date, setDate] = useState('');
    const [start, setStart] = useState('09:00');
    const [end, setEnd] = useState('10:00');
    const [place, setPlace] = useState('');
    const [color, setColor] = useState('violet');
    const [repeat, setRepeat] = useState('');
    const [repeatMenu, setRepeatMenu] = useState(null);
    const [notes, setNotes] = useState('');

    useEffect(() => {
        if (!isOpen) return;
        const ev = initial?.event;
        const s = ev ? toDate(ev.start_at) : initial?.start || new Date();
        const e = ev ? (toDate(ev.end_at) || addMinutes(s, 60)) : initial?.end || addMinutes(s, 60);
        setKind(initial?.kind || 'event');
        setTitle(ev?.title || initial?.title || '');
        setAllDay(Boolean(ev ? ev.all_day : initial?.allDay));
        setDate(toDateInput(s));
        setStart(toTimeInput(s));
        setEnd(toTimeInput(e));
        setPlace(ev?.place || '');
        setColor(ev?.color || 'violet');
        setRepeat(ev?.repeat || initial?.repeat || '');
        setNotes(ev?.notes || '');
    }, [isOpen, initial]);

    // Start/end: keep the length. If a new start lands at or after the end, or the end is picked before the start,
    // the end moves forward by the same duration.
    const mins = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + m; };
    const hhmm = (m) => { const x = ((m % 1440) + 1440) % 1440; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };
    const length = Math.max(15, mins(end) - mins(start) > 0 ? mins(end) - mins(start) : 30);
    const onStart = (v) => {
        if (!v) return;
        setStart(v);
        if (mins(v) >= mins(end)) setEnd(hhmm(Math.min(mins(v) + length, 23 * 60 + 59)));
    };
    const onEnd = (v) => {
        if (!v) return;
        setEnd(mins(v) <= mins(start) ? hhmm(Math.min(mins(start) + length, 23 * 60 + 59)) : v);
    };

    const s = combine(date, allDay ? '00:00' : start);
    let e = combine(date, allDay ? '23:59' : end);
    if (!allDay && e <= s) e = addMinutes(s, 30);
    const valid = (kind === 'rest' || title.trim()) && date;

    const save = () => {
        if (!valid) return;
        onSave({
            kind,
            title: title.trim() || (kind === 'rest' ? 'Rest' : ''),
            start: s,
            end: e,
            allDay,
            minutes: differenceInMinutes(e, s),
            place: place.trim(),
            color,
            repeat,
            notes: notes.trim(),
        });
        onClose();
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={editing ? 'Edit event' : 'New'} maxWidth="520px">
            <div className={`gl-form cl-form gl-c-${kind === 'event' ? color : kind === 'rest' ? 'slate' : 'blue'}`}
                onKeyDown={(ev) => { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) save(); }}>
                {!editing && (
                    <div className="gl-seg" role="radiogroup" aria-label="Type">
                        {KINDS.map(k => (
                            <button key={k.id} type="button" role="radio" aria-checked={kind === k.id}
                                className={`gl-seg-btn ${kind === k.id ? 'is-on' : ''}`} onClick={() => setKind(k.id)}>
                                <k.icon size={14} /> {k.label}
                            </button>
                        ))}
                    </div>
                )}

                <input
                    className="gl-wiz-title cl-title-box"
                    value={title}
                    onChange={(ev) => setTitle(ev.target.value)}
                    onKeyDown={(ev) => { if (ev.key === 'Enter' && !ev.ctrlKey) save(); }}
                    placeholder={kind === 'task' ? 'What will you work on?' : kind === 'rest' ? 'Rest (optional label)' : 'Event title'}
                    maxLength={120}
                    autoFocus
                    aria-label="Title"
                />
                <p className="gl-hint">
                    {kind === 'task' ? 'Creates a task in Tasks (Inbox) with this time planned. Its length is your estimate.'
                        : kind === 'rest' ? 'Protected time. Find a time never puts anything here.'
                            : 'Events are things that happen at a time: meetings, classes, birthdays.'}
                </p>

                <div className="cl-form-when">
                    <DateTimePicker mode="date" value={date} onChange={(v) => v && setDate(v)} ariaLabel="Date" placeholder="Pick a date" />
                    {!allDay && (
                        <>
                            <DateTimePicker mode="time" value={start} onChange={onStart} ariaLabel="Start time" placeholder="Start" />
                            <span className="cl-form-to">to</span>
                            <DateTimePicker mode="time" value={end} onChange={onEnd} ariaLabel="End time" placeholder="End" />
                        </>
                    )}
                    {kind !== 'task' && (
                        <label className="cl-check">
                            <input type="checkbox" checked={allDay} onChange={(ev) => setAllDay(ev.target.checked)} /> All day
                        </label>
                    )}
                </div>

                {kind === 'event' && (
                    <>
                        <div className="gl-form-row">
                            <div className="gl-field">
                                <label className="gl-label" htmlFor="cl-repeat">Repeat</label>
                                <button
                                    id="cl-repeat" type="button" className="gl-input cl-select-btn" aria-haspopup="menu" aria-expanded={Boolean(repeatMenu)}
                                    onClick={(ev) => setRepeatMenu({ rect: ev.currentTarget.getBoundingClientRect() })}
                                >
                                    <span>{(REPEATS.find(r => r.id === repeat) || REPEATS[0]).label}</span> <ChevronDown size={14} aria-hidden="true" />
                                </button>
                                {repeatMenu && (
                                    <ActionMenu
                                        anchor={{ rect: repeatMenu.rect }} onClose={() => setRepeatMenu(null)} caption="Repeat"
                                        items={REPEATS.map(r => ({ label: r.label, checked: r.id === repeat, onSelect: () => setRepeat(r.id) }))}
                                    />
                                )}
                            </div>
                            <div className="gl-field">
                                <label className="gl-label" htmlFor="cl-place">Location <em>(optional)</em></label>
                                <input id="cl-place" className="gl-input" placeholder="Room, address or meeting link" value={place} onChange={(ev) => setPlace(ev.target.value)} maxLength={80} />
                            </div>
                        </div>
                        <div className="gl-field">
                            <span className="gl-label">Color</span>
                            <div className="gl-swatches">
                                {EVENT_COLORS.map(c => (
                                    <button key={c} type="button" className={`gl-swatch gl-c-${c} ${color === c ? 'is-on' : ''}`} onClick={() => setColor(c)} aria-label={`Color ${c}`} />
                                ))}
                            </div>
                        </div>
                        <div className="gl-field">
                            <label className="gl-label" htmlFor="cl-notes">Notes <em>(optional)</em></label>
                            <textarea id="cl-notes" className="gl-input" rows={2} value={notes} onChange={(ev) => setNotes(ev.target.value)} maxLength={500} />
                        </div>
                    </>
                )}

                <div className="gl-confirm-actions cl-form-actions">
                    {editing && (
                        <span className="cl-form-del">
                            <button type="button" className="tk-btn tk-btn-ghost cl-danger-text" onClick={() => { onDelete(); onClose(); }}>
                                <Trash2 size={14} /> {initial.event.repeat ? 'Delete…' : 'Delete'}
                            </button>
                        </span>
                    )}
                    <button type="button" className="tk-btn tk-btn-ghost" onClick={onClose}>Cancel</button>
                    <button type="button" className="tk-btn tk-btn-primary" disabled={!valid} onClick={save}>{editing ? 'Save' : 'Add'}</button>
                </div>
            </div>
        </Modal>
    );
};

export default ItemModal;
