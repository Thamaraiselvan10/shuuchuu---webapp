import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
    addDays, addMonths, format, isSameDay, isSameMonth, isValid, startOfDay, startOfMonth, startOfWeek,
    getDay, setHours, setMinutes,
} from 'date-fns';
import { CalendarDays, ChevronLeft, ChevronRight, Clock } from './icons';
import { WEEK, PREFS, fmtTime } from '../utils/calendarInsights';
import { defaultDueFor } from '../utils/taskInsights';
import './dateTimePicker.css';

/*
 * TASK-10: the one date-and-time picker (replaces the native datetime-local input).
 * value / onChange use the same local string the native input used: "yyyy-MM-ddTHH:mm" or "" (no date).
 * "No time" is stored as 23:59 (end of that day), the same value the "Today" shortcut falls back to,
 * so the stored due_at format is unchanged.
 */
const VALUE_FORMAT = "yyyy-MM-dd'T'HH:mm";
const NO_TIME = 23 * 60 + 59;
const DEFAULT_MINUTES = 17 * 60;
const MARGIN = 8;

export const parseValue = (v) => {
    if (!v) return null;
    const d = new Date(v);
    return isValid(d) ? d : null;
};
const toValue = (d) => format(d, VALUE_FORMAT);
const minutesOf = (d) => d.getHours() * 60 + d.getMinutes();
const withMinutes = (day, m) => setMinutes(setHours(startOfDay(day), Math.floor(m / 60)), m % 60);
const lower = (s) => s.toLowerCase();

/** "9" "930" "9:30 pm" "21:30" "9pm" -> minutes after midnight, or null. */
export const parseTimeInput = (text, hour12 = PREFS.hour12) => {
    const m = String(text || '').trim().toLowerCase().replace(/\./g, '').match(/^(\d{1,2})(?::?(\d{2}))?\s*(am|pm|a|p)?$/);
    if (!m) return null;
    let h = Number(m[1]);
    const min = Number(m[2] || 0);
    const ap = m[3] ? m[3][0] : null;
    if (min > 59) return null;
    if (ap) {
        if (h < 1 || h > 12) return null;
        if (ap === 'p' && h < 12) h += 12;
        if (ap === 'a' && h === 12) h = 0;
    } else if (hour12 && h >= 1 && h <= 6) {
        h += 12; // "5" means 5 pm; "9" stays 9 am
    }
    if (h > 23) return null;
    return h * 60 + min;
};

const fmtMinutes = (m) => fmtTime(withMinutes(new Date(), m));

/** Words under the trigger and in the summary line: "Tue, Dec 9 · 10:00 am". */
export const describeDue = (d) => {
    if (!d) return '';
    const m = minutesOf(d);
    const time = m === NO_TIME ? 'end of day' : PREFS.hour12 ? lower(format(d, 'h:mm a')) : format(d, 'HH:mm');
    return `${format(d, 'EEE, MMM d')} · ${time}`;
};

const shortcuts = () => {
    const now = new Date();
    const dow = getDay(now);
    const sat = dow === 6 ? now : addDays(now, (6 - dow + 7) % 7);
    return [
        { key: 'today', label: 'Today', date: defaultDueFor('today', now) },
        { key: 'tomorrow', label: 'Tomorrow', date: defaultDueFor('tomorrow', now) },
        { key: 'weekend', label: 'This weekend', date: withMinutes(sat, 10 * 60) },
        { key: 'next-week', label: 'Next week', date: defaultDueFor('next-week', now) },
    ];
};

/*
 * mode (Calendar form): 'datetime' (default, stored "yyyy-MM-ddTHH:mm"), 'date' (stored "yyyy-MM-dd": month grid only)
 * or 'time' (stored "HH:mm": time chips and typed time only). Same popover, same placement, same keys.
 */
const toInternal = (mode, v) => (mode === 'date' ? (v ? `${v}T00:00` : '') : mode === 'time' ? (v ? `2000-01-01T${v}` : '') : v);
const fromInternal = (mode, s) => (mode === 'date' ? s.slice(0, 10) : mode === 'time' ? s.slice(11, 16) : s);
const describeFor = (mode, d) => (mode === 'date' ? format(d, 'EEE, MMM d, yyyy') : mode === 'time' ? fmtMinutes(minutesOf(d)) : describeDue(d));

const DateTimePicker = ({
    value, onChange: onChangeOut, ariaLabel = 'Due date and time', placeholder = 'Pick a date', autoOpen = false,
    className = '', title, mode = 'datetime', compact = false, clearLabel = 'No date',
}) => {
    const [showMonth, setShowMonth] = useState(false); // compact: the month grid hides behind "Pick a date"
    const uid = useId();
    const onChange = (v) => onChangeOut(v ? fromInternal(mode, v) : '');
    const selected = parseValue(toInternal(mode, value));
    const [open, setOpen] = useState(autoOpen);
    const [cursor, setCursor] = useState(() => selected || new Date());
    const [typed, setTyped] = useState('');
    const [pos, setPos] = useState(null);
    const [sheet, setSheet] = useState(false);
    const triggerRef = useRef(null);
    const popRef = useRef(null);
    const gridRef = useRef(null);

    const close = useCallback((restore = true) => {
        setOpen(false);
        if (restore) setTimeout(() => triggerRef.current?.focus(), 0);
    }, []);

    useEffect(() => {
        if (!open) return;
        setCursor(selected || new Date());
        setTyped('');
        setSheet(window.matchMedia('(max-width: 639px)').matches);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    useEffect(() => { if (!open) setPos(null); }, [open]);

    // Placement (TASK-10 follow-up): below, then above, then right, then left of the trigger; the first one that fits
    // fully inside the window wins and never covers the trigger. If none fits, centre it over the dialog on a light backdrop.
    useLayoutEffect(() => {
        if (!open || sheet) return undefined;
        const place = () => {
            const t = triggerRef.current;
            const p = popRef.current;
            if (!t || !p) return;
            const r = t.getBoundingClientRect();
            const w = p.offsetWidth;
            const h = p.offsetHeight;
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            const clampX = (x) => Math.min(Math.max(MARGIN, x), vw - w - MARGIN);
            const clampY = (y) => Math.min(Math.max(MARGIN, y), vh - h - MARGIN);
            const GAP = 6;
            const options = [
                { mode: 'below', top: r.bottom + GAP, left: clampX(r.left), ok: r.bottom + GAP + h <= vh - MARGIN },
                { mode: 'above', top: r.top - GAP - h, left: clampX(r.left), ok: r.top - GAP - h >= MARGIN },
                { mode: 'right', top: clampY(r.top), left: r.right + GAP, ok: r.right + GAP + w <= vw - MARGIN && h <= vh - 2 * MARGIN },
                { mode: 'left', top: clampY(r.top), left: r.left - GAP - w, ok: r.left - GAP - w >= MARGIN && h <= vh - 2 * MARGIN },
            ];
            const hit = options.find((o) => o.ok);
            if (hit) { setPos({ mode: hit.mode, top: hit.top, left: hit.left }); return; }
            const box = t.closest('[role="dialog"]')?.getBoundingClientRect();
            const cx = box ? box.left + box.width / 2 : vw / 2;
            const cy = box ? box.top + box.height / 2 : vh / 2;
            setPos({ mode: 'center', top: clampY(cy - h / 2), left: clampX(cx - w / 2) });
        };
        place();
        window.addEventListener('resize', place);
        return () => window.removeEventListener('resize', place);
    }, [open, sheet, cursor]);

    // Focus the cursor day when it opens.
    useEffect(() => {
        if (!open) return;
        const id = setTimeout(() => gridRef.current?.querySelector('[tabindex="0"]')?.focus(), 30);
        return () => clearTimeout(id);
    }, [open]);

    useEffect(() => {
        if (!open) return undefined;
        const onDown = (e) => {
            if (popRef.current?.contains(e.target) || triggerRef.current?.contains(e.target)) return;
            close(false);
        };
        document.addEventListener('mousedown', onDown);
        return () => document.removeEventListener('mousedown', onDown);
    }, [open, close]);

    const emit = (d) => onChange(d ? toValue(d) : '');
    const timeNow = selected ? minutesOf(selected) : DEFAULT_MINUTES;

    const pickDay = (day) => emit(withMinutes(day, timeNow));
    const pickMinutes = (m) => emit(withMinutes(selected || new Date(), m));
    const commitTyped = () => {
        if (!typed.trim()) return;
        const m = parseTimeInput(typed);
        if (m !== null) { pickMinutes(m); setTyped(''); }
    };

    const weeks = useMemo(() => {
        const first = startOfWeek(startOfMonth(cursor), WEEK);
        const days = [];
        for (let d = first; days.length < 42; d = addDays(d, 1)) days.push(d);
        return days;
    }, [cursor]);
    const weekdayLabels = weeks.slice(0, 7).map((d) => format(d, 'EEEEEE'));

    const chips = useMemo(() => {
        if (compact && mode === 'datetime') return [9 * 60, 12 * 60, 15 * 60, 18 * 60, 20 * 60]; // sensible day times, not "the next half hours from now"
        const now = new Date();
        const base = Math.round(minutesOf(mode === 'time' && selected ? selected : now) / 30) * 30;
        const out = [];
        for (let i = mode === 'time' ? -2 : -1; i <= (mode === 'time' ? 5 : 4); i += 1) {
            const m = base + i * 30;
            if (m >= 0 && m < 24 * 60) out.push(m);
        }
        return out;
    }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

    const moveCursor = (next) => {
        setCursor(next);
        setTimeout(() => gridRef.current?.querySelector('[tabindex="0"]')?.focus(), 0);
    };
    const onGridKey = (e) => {
        const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
        if (step) { e.preventDefault(); moveCursor(addDays(cursor, step)); }
        else if (e.key === 'PageUp') { e.preventDefault(); moveCursor(addMonths(cursor, -1)); }
        else if (e.key === 'PageDown') { e.preventDefault(); moveCursor(addMonths(cursor, 1)); }
        else if (e.key === 'Home') { e.preventDefault(); moveCursor(startOfWeek(cursor, WEEK)); }
        else if (e.key === 'End') { e.preventDefault(); moveCursor(addDays(startOfWeek(cursor, WEEK), 6)); }
    };

    // Keys stay inside the popover: Esc closes only it (not the dialog under it), Tab wraps.
    const onPopKey = (e) => {
        e.stopPropagation();
        if (e.key === 'Escape') { e.preventDefault(); close(); return; }
        if (e.key !== 'Tab') return;
        const list = Array.from(popRef.current.querySelectorAll('button:not([disabled]), input, [tabindex="0"]'))
            .filter((el) => el.offsetWidth > 0);
        const first = list[0];
        const last = list[list.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };

    const today = new Date();
    const summary = selected ? (mode === 'datetime' ? `Due ${describeDue(selected)}` : describeFor(mode, selected)) : (mode === 'datetime' ? 'No due date' : '');
    const noTimeOn = selected && minutesOf(selected) === NO_TIME;

    const popover = open && createPortal(
        <>
            {(sheet || pos?.mode === 'center') && <div className="dtp-backdrop" onMouseDown={() => close(false)} />}
            <div
                ref={popRef}
                className={`dtp-pop ${sheet ? 'is-sheet' : ''}`} data-placement={sheet ? 'sheet' : pos?.mode}
                style={sheet ? undefined : (pos ? { top: pos.top, left: pos.left } : { top: -9999, left: -9999 })}
                role="dialog"
                aria-label={ariaLabel}
                onKeyDown={onPopKey}
            >
                {mode !== 'time' && <div className="dtp-shortcuts">
                    {shortcuts().filter((s) => !(compact && s.key === 'today' && selected && isSameDay(selected, s.date))).map((s) => (
                        <button key={s.key} type="button" className={`dtp-chip ${selected && isSameDay(selected, s.date) && minutesOf(selected) === minutesOf(s.date) ? 'is-on' : ''}`}
                            onClick={() => { emit(s.date); setCursor(s.date); }}>{s.label}</button>
                    ))}
                    {mode === 'datetime' && <button type="button" className={`dtp-chip is-quiet ${selected ? '' : 'is-on'}`} onClick={() => { onChange(''); }}>{clearLabel}</button>}
                    {compact && <button type="button" className={`dtp-chip is-quiet ${showMonth ? 'is-on' : ''}`} aria-expanded={showMonth} onClick={() => setShowMonth((v) => !v)}>Pick a date</button>}
                </div>}

                {mode !== 'time' && (!compact || showMonth) && <div className="dtp-month">
                    <button type="button" className="dtp-nav" aria-label="Previous month" onClick={() => setCursor(addMonths(cursor, -1))}><ChevronLeft size={16} /></button>
                    <span className="dtp-month-name" aria-live="polite">{format(cursor, 'MMMM yyyy')}</span>
                    <button type="button" className="dtp-nav" aria-label="Next month" onClick={() => setCursor(addMonths(cursor, 1))}><ChevronRight size={16} /></button>
                </div>}
                {mode !== 'time' && (!compact || showMonth) && <div className="dtp-grid" role="grid" aria-label={format(cursor, 'MMMM yyyy')} ref={gridRef} onKeyDown={onGridKey}>
                    {weekdayLabels.map((w, i) => <span key={i} className="dtp-dow" aria-hidden="true">{w}</span>)}
                    {weeks.map((d) => {
                        const isSel = selected && isSameDay(d, selected);
                        const isCur = isSameDay(d, cursor);
                        const past = d < startOfDay(today);
                        return (
                            <button
                                key={d.toISOString()}
                                type="button"
                                role="gridcell"
                                tabIndex={isCur ? 0 : -1}
                                aria-selected={Boolean(isSel)}
                                aria-label={format(d, 'EEEE, d MMMM yyyy')}
                                className={`dtp-day ${isSel ? 'is-sel' : ''} ${isSameDay(d, today) ? 'is-today' : ''} ${past ? 'is-past' : ''} ${isSameMonth(d, cursor) ? '' : 'is-out'}`}
                                onClick={() => { setCursor(d); pickDay(d); }}
                            >{d.getDate()}</button>
                        );
                    })}
                </div>}

                {mode !== 'date' && <div className="dtp-time" role="group" aria-label="Time">
                    {mode === 'datetime' && <button type="button" className={`dtp-chip is-quiet ${noTimeOn ? 'is-on' : ''}`} onClick={() => pickMinutes(NO_TIME)}>No time</button>}
                    {chips.map((m) => (
                        <button key={m} type="button" className={`dtp-chip ${selected && !noTimeOn && timeNow === m ? 'is-on' : ''}`} onClick={() => pickMinutes(m)}>{fmtMinutes(m)}</button>
                    ))}
                    <input
                        className="dtp-typed"
                        value={typed}
                        onChange={(e) => setTyped(e.target.value)}
                        onBlur={commitTyped}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); commitTyped(); } }}
                        placeholder={PREFS.hour12 ? 'Type 9:30 pm' : 'Type 21:30'}
                        aria-label="Type a time"
                        id={`${uid}-time`}
                        inputMode="text"
                    />
                </div>}

                <div className="dtp-foot">
                    <span className="dtp-summary">{summary}</span>
                    {mode === 'datetime' && !compact && <button type="button" className="dtp-link" onClick={() => { onChange(''); close(); }}>Clear</button>}
                    <button type="button" className="dtp-done" onClick={() => { commitTyped(); close(); }}>Done</button>
                </div>
            </div>
        </>,
        document.body,
    );

    return (
        <>
            <button
                ref={triggerRef}
                type="button"
                className={`dtp-trigger ${selected ? 'has-value' : ''} ${className}`.trim()}
                aria-label={ariaLabel}
                aria-haspopup="dialog"
                aria-expanded={open}
                title={title}
                onClick={() => setOpen((o) => !o)}
                onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); } }}
            >
                {mode === 'time' ? <Clock size={15} aria-hidden="true" /> : <CalendarDays size={15} aria-hidden="true" />}
                <span>{selected ? describeFor(mode, selected) : placeholder}</span>
            </button>
            {popover}
        </>
    );
};

export default DateTimePicker;
