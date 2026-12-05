import React, { useEffect, useMemo, useRef, useState } from 'react';
import { format, isToday, addMinutes, startOfDay, differenceInMinutes } from 'date-fns';
import { Check, Repeat, Moon } from 'lucide-react';
import { SNAP, atMinutes, dayKey, fmtDuration, fmtHour, fmtRange, fmtTime, hmToMinutes, layoutDay, minutesOfDay, snap } from '../../utils/calendarInsights';

/*
 * Day / Week time grid.
 * - Click or drag on empty space: create (onCreateRange).
 * - Drag a block: move, also across days (onMoveItem). Bottom edge: resize (onResizeItem).
 * - Drop from the "To plan" panel (HTML drag and drop): onDropExternal.
 * Blocks snap to 15 minutes.
 */

const HOUR = 48;
const PX_PER_MIN = HOUR / 60;

const AllDayChip = ({ item, onClick }) => (
    <button
        type="button"
        className={`cl-chip cl-k-${item.kind} gl-c-${item.color || 'blue'} ${item.late ? 'is-late' : ''} ${item.done ? 'is-done' : ''}`}
        onClick={(e) => onClick(item, e.currentTarget.getBoundingClientRect())}
        title={item.tooltip || item.title}
        draggable={item.kind === 'due'}
        onDragStart={(e) => {
            if (item.kind !== 'due') return;
            e.dataTransfer.setData('application/x-shuuchuu', JSON.stringify({ type: 'task', id: item.ref.id }));
        }}
    >
        {item.emoji && <span aria-hidden="true">{item.emoji}</span>}
        <span className="cl-chip-text">{item.label || item.title}</span>
    </button>
);

const TimeGrid = ({
    days, timedByDay, allDayByDay, sessionsByDay, restByDay, loadByDay, holidaysByDay, freshByDay,
    workStart, workEnd, now,
    onCreateRange, onMoveItem, onResizeItem, onDropExternal, onItemClick, onDayHeaderClick, onDayMenu,
}) => {
    const scrollRef = useRef(null);
    const colsRef = useRef(null);
    const [drag, setDrag] = useState(null);       // { mode, item, dayIdx, startMin, endMin, grabOffset, moved }
    const [dropHint, setDropHint] = useState(null); // { dayIdx, startMin, minutes }
    const ws = hmToMinutes(workStart);
    const we = hmToMinutes(workEnd);

    // Start scrolled to just before working hours.
    useEffect(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = Math.max(0, (ws - 60) * PX_PER_MIN);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [days.length]);

    const laidOut = useMemo(() => days.map(d => layoutDay(timedByDay.get(dayKey(d)) || [])), [days, timedByDay]);

    const pointToSlot = (clientX, clientY) => {
        const rect = colsRef.current.getBoundingClientRect();
        const colW = rect.width / days.length;
        const dayIdx = Math.min(days.length - 1, Math.max(0, Math.floor((clientX - rect.left) / colW)));
        const minute = Math.min(1440, Math.max(0, (clientY - rect.top) / PX_PER_MIN));
        return { dayIdx, minute };
    };

    /* ---------- Pointer: create / move / resize ---------- */

    const beginCreate = (e, dayIdx) => {
        if (e.button !== 0 || e.target !== e.currentTarget) return;
        const { minute } = pointToSlot(e.clientX, e.clientY);
        const m = Math.floor(minute / SNAP) * SNAP;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag({ mode: 'create', dayIdx, startMin: m, endMin: m + SNAP, anchor: m, moved: false });
    };

    const beginMove = (e, item, dayIdx) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        if (!item.movable) return;
        const { minute } = pointToSlot(e.clientX, e.clientY);
        const startMin = minutesOfDay(item.start);
        const len = Math.max(SNAP, differenceInMinutes(item.end, item.start));
        const rect = e.currentTarget.getBoundingClientRect();
        colsRef.current.setPointerCapture(e.pointerId);
        setDrag({ mode: 'move', item, dayIdx, startMin, endMin: startMin + len, grabOffset: minute - startMin, moved: false, origin: { x: e.clientX, y: e.clientY }, rect });
    };

    const beginResize = (e, item, dayIdx) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        const startMin = minutesOfDay(item.start);
        colsRef.current.setPointerCapture(e.pointerId);
        setDrag({ mode: 'resize', item, dayIdx, startMin, endMin: startMin + differenceInMinutes(item.end, item.start), moved: false });
    };

    const onPointerMove = (e) => {
        if (!drag) return;
        const { dayIdx, minute } = pointToSlot(e.clientX, e.clientY);
        if (drag.mode === 'create') {
            const m = snap(minute);
            const startMin = Math.min(drag.anchor, m);
            const endMin = Math.max(drag.anchor + SNAP, m);
            setDrag(d => ({ ...d, startMin, endMin, moved: d.moved || Math.abs(m - d.anchor) >= SNAP }));
        } else if (drag.mode === 'move') {
            const len = drag.endMin - drag.startMin;
            const startMin = Math.min(1440 - len, Math.max(0, snap(minute - drag.grabOffset)));
            const moved = drag.moved || Math.hypot(e.clientX - drag.origin.x, e.clientY - drag.origin.y) > 4;
            setDrag(d => ({ ...d, dayIdx, startMin, endMin: startMin + len, moved }));
        } else if (drag.mode === 'resize') {
            const endMin = Math.max(drag.startMin + SNAP, Math.min(1440, snap(minute)));
            setDrag(d => ({ ...d, endMin, moved: true }));
        }
    };

    const onPointerUp = (e) => {
        if (!drag) return;
        const d = drag;
        setDrag(null);
        const day = days[d.dayIdx];
        if (d.mode === 'create') {
            const startMin = d.moved ? d.startMin : d.anchor;
            const endMin = d.moved ? d.endMin : d.anchor + 60;
            onCreateRange(atMinutes(day, startMin), atMinutes(day, Math.min(1440, endMin)));
        } else if (d.mode === 'move') {
            if (!d.moved) onItemClick(d.item, d.rect);
            else onMoveItem(d.item, atMinutes(day, d.startMin));
        } else if (d.mode === 'resize') {
            onResizeItem(d.item, d.endMin - d.startMin);
        }
    };

    /* ---------- External drop (from To plan) ---------- */

    const onDragOver = (e) => {
        if (!e.dataTransfer.types.includes('application/x-shuuchuu')) return;
        e.preventDefault();
        const { dayIdx, minute } = pointToSlot(e.clientX, e.clientY);
        const startMin = Math.min(1440 - SNAP, Math.floor(minute / SNAP) * SNAP);
        setDropHint({ dayIdx, startMin });
    };
    const onDrop = (e) => {
        const raw = e.dataTransfer.getData('application/x-shuuchuu');
        setDropHint(null);
        if (!raw) return;
        e.preventDefault();
        const { dayIdx, minute } = pointToSlot(e.clientX, e.clientY);
        onDropExternal(JSON.parse(raw), atMinutes(days[dayIdx], Math.floor(minute / SNAP) * SNAP));
    };

    const nowMin = minutesOfDay(now);
    const hours = Array.from({ length: 24 }, (_, h) => h);

    return (
        <div className="cl-tg" style={{ '--cl-days': days.length }}>
            {/* Header: dates, load, all-day lane */}
            <div className="cl-tg-head">
                <div className="cl-tg-gutter" />
                {days.map(d => {
                    const k = dayKey(d);
                    const load = loadByDay.get(k);
                    const rest = (restByDay.get(k) || []).find(r => r.all_day);
                    const holiday = holidaysByDay.get(k);
                    const fresh = freshByDay.get(k);
                    return (
                        <div key={k} className={`cl-tg-day ${isToday(d) ? 'is-today' : ''} ${rest ? 'is-rest' : ''}`}>
                            <button type="button" className="cl-tg-date" onClick={() => onDayHeaderClick(d)} title="Open this day">
                                <span className="cl-tg-dow">{format(d, 'EEE')}</span>
                                <span className="cl-tg-num">{format(d, 'd')}</span>
                            </button>
                            <button type="button" className="cl-tg-daymenu" onClick={(e) => onDayMenu(d, e.currentTarget.getBoundingClientRect())} aria-label={`Options for ${format(d, 'EEEE')}`}>⋯</button>
                            {rest ? (
                                <span className="cl-load cl-load-rest"><Moon size={11} /> Rest day</span>
                            ) : load && (
                                <span
                                    className={`cl-load ${load.over ? 'is-over' : ''}`}
                                    title={load.over ? `${fmtDuration(load.planned)} planned, ${fmtDuration(load.available)} free. Move something?` : `${fmtDuration(load.planned)} planned of ${fmtDuration(load.available)} free`}
                                >
                                    <span className="cl-load-bar"><span style={{ width: `${Math.min(100, load.ratio * 100)}%` }} /></span>
                                    {fmtDuration(load.planned)}/{fmtDuration(load.available)}
                                </span>
                            )}
                            {(holiday || fresh) && <span className="cl-fresh" title={holiday || fresh}>{holiday ? `🎉 ${holiday}` : `✨ ${fresh}`}</span>}
                        </div>
                    );
                })}
            </div>
            <div className="cl-tg-allday">
                <div className="cl-tg-gutter cl-tg-allday-label">all day</div>
                {days.map(d => (
                    <div key={dayKey(d)} className="cl-tg-allday-cell">
                        {(allDayByDay.get(dayKey(d)) || []).map(it => <AllDayChip key={it.id} item={it} onClick={onItemClick} />)}
                    </div>
                ))}
            </div>

            {/* Scrolling hours */}
            <div className="cl-tg-scroll" ref={scrollRef}>
                <div className="cl-tg-body" style={{ height: 24 * HOUR }}>
                    <div className="cl-tg-gutter cl-tg-hours">
                        {hours.map(h => (
                            <span key={h} style={{ top: h * HOUR }}>{h === 0 ? '' : fmtHour(atMinutes(new Date(), h * 60))}</span>
                        ))}
                    </div>
                    <div
                        className="cl-tg-cols"
                        ref={colsRef}
                        onPointerMove={onPointerMove}
                        onPointerUp={onPointerUp}
                        onPointerCancel={() => setDrag(null)}
                        onDragOver={onDragOver}
                        onDragLeave={() => setDropHint(null)}
                        onDrop={onDrop}
                    >
                        {days.map((d, dayIdx) => {
                            const k = dayKey(d);
                            const rests = restByDay.get(k) || [];
                            return (
                                <div key={k} className={`cl-tg-col ${isToday(d) ? 'is-today' : ''}`} onPointerDown={(e) => beginCreate(e, dayIdx)}>
                                    {/* off-hours shading */}
                                    <span className="cl-off" style={{ top: 0, height: ws * PX_PER_MIN }} />
                                    <span className="cl-off" style={{ top: we * PX_PER_MIN, height: (1440 - we) * PX_PER_MIN }} />
                                    {rests.map(r => (
                                        <button
                                            key={r.id}
                                            type="button"
                                            className="cl-rest"
                                            style={{ top: r.from * PX_PER_MIN, height: (r.to - r.from) * PX_PER_MIN }}
                                            onPointerDown={(e) => e.stopPropagation()}
                                            onClick={(e) => onItemClick({ id: `rest-${r.id}`, kind: 'rest', title: r.label || 'Rest', ref: r, start: atMinutes(d, r.from), end: atMinutes(d, r.to) }, e.currentTarget.getBoundingClientRect())}
                                        >
                                            <Moon size={12} /> {r.label || 'Rest'}
                                        </button>
                                    ))}
                                    {/* focus sessions: actual time, a thin bar on the right edge */}
                                    {(sessionsByDay.get(k) || []).map(s => (
                                        <span
                                            key={s.id}
                                            className="cl-session"
                                            style={{ top: minutesOfDay(s.start) * PX_PER_MIN, height: Math.max(14, s.minutes * PX_PER_MIN) }}
                                            title={`Focused ${fmtDuration(s.minutes)}${s.task_title ? ` on ${s.task_title}` : ''} · ${fmtTime(s.start)}`}
                                        />
                                    ))}
                                    {laidOut[dayIdx].map(it => {
                                        const isDragging = drag && drag.item && drag.item.id === it.id;
                                        const top = minutesOfDay(it.start) * PX_PER_MIN;
                                        const mins = Math.max(SNAP, differenceInMinutes(it.end, it.start));
                                        const short = mins < 45;
                                        const tiny = mins < 30;
                                        return (
                                            <div
                                                key={it.id}
                                                className={`cl-block cl-k-${it.kind} gl-c-${it.color || 'blue'} ${it.done ? 'is-done' : ''} ${short ? 'is-short' : ''} ${tiny ? 'is-tiny' : ''} ${isDragging ? 'is-dragging' : ''} ${it.movable ? 'is-movable' : ''}`}
                                                style={{
                                                    top,
                                                    // True to time (a 15-minute block never covers the next one).
                                                    height: Math.max(10, mins * PX_PER_MIN - 2),
                                                    left: `calc(${(it.col / it.cols) * 100}% + 2px)`,
                                                    width: `calc(${100 / it.cols}% - 10px)`,
                                                }}
                                                onPointerDown={(e) => (it.movable ? beginMove(e, it, dayIdx) : e.stopPropagation())}
                                                onClick={(e) => { if (!it.movable) onItemClick(it, e.currentTarget.getBoundingClientRect()); }}
                                                role="button"
                                                tabIndex={0}
                                                onKeyDown={(e) => { if (e.key === 'Enter') onItemClick(it, e.currentTarget.getBoundingClientRect()); }}
                                                title={`${it.title} · ${fmtRange(it.start, it.end)}`}
                                            >
                                                <span className="cl-block-title">
                                                    {it.done && <Check size={11} strokeWidth={3} />}
                                                    {it.emoji && <span aria-hidden="true">{it.emoji}</span>}
                                                    {it.title}
                                                    {it.recurring && <Repeat size={10} className="cl-block-rep" />}
                                                </span>
                                                {!short && <span className="cl-block-time">{fmtRange(it.start, it.end)}{it.sub ? ` · ${it.sub}` : ''}</span>}
                                                {it.resizable && (
                                                    <span className="cl-block-resize" onPointerDown={(e) => beginResize(e, it, dayIdx)} aria-hidden="true" />
                                                )}
                                            </div>
                                        );
                                    })}
                                    {isToday(d) && <span className="cl-now" style={{ top: nowMin * PX_PER_MIN }} />}
                                </div>
                            );
                        })}

                        {/* ghosts */}
                        {drag && (drag.mode !== 'move' || drag.moved) && (
                            <div
                                className={`cl-ghost ${drag.mode === 'create' ? 'is-create' : ''}`}
                                style={{
                                    top: drag.startMin * PX_PER_MIN,
                                    height: Math.max(SNAP, drag.endMin - drag.startMin) * PX_PER_MIN,
                                    left: `calc(${(drag.dayIdx / days.length) * 100}% + 2px)`,
                                    width: `calc(${100 / days.length}% - 6px)`,
                                }}
                            >
                                {drag.item?.title ? `${drag.item.title} · ` : ''}
                                {fmtRange(atMinutes(days[drag.dayIdx], drag.startMin), atMinutes(days[drag.dayIdx], drag.endMin))}
                            </div>
                        )}
                        {dropHint && (
                            <div
                                className="cl-ghost is-drop"
                                style={{
                                    top: dropHint.startMin * PX_PER_MIN,
                                    height: 30 * PX_PER_MIN,
                                    left: `calc(${(dropHint.dayIdx / days.length) * 100}% + 2px)`,
                                    width: `calc(${100 / days.length}% - 6px)`,
                                }}
                            >
                                Drop at {fmtTime(addMinutes(startOfDay(days[dropHint.dayIdx]), dropHint.startMin))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
            {days.some(d => (sessionsByDay.get(dayKey(d)) || []).length > 0) && (
                <div className="cl-tg-legend">
                    <span className="cl-session-key" aria-hidden="true" /> Green bars show the time you actually focused (sessions of 5 minutes or more)
                </div>
            )}
        </div>
    );
};

export default TimeGrid;
