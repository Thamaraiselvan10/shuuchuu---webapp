import React, { useEffect, useMemo, useRef, useState } from 'react';
import { format, isToday, addMinutes, startOfDay, differenceInMinutes } from 'date-fns';
import { Check, Repeat, Moon } from '../icons';
import ItemGlyph from './ItemGlyph';
import SproutIcon from '../SproutIcon';
import MorePopover from './MorePopover';
import { SNAP, atMinutes, dayKey, fmtDuration, fmtHour, fmtRange, fmtTime, hmToMinutes, layoutDay, minutesOfDay, snap } from '../../utils/calendarInsights';
import { Emoji } from '../icons/Emoji';

/*
 * Day / Week time grid.
 * - Click or drag on empty space: create (onCreateRange).
 * - Drag a block: move, also across days (onMoveItem). Bottom edge: resize (onResizeItem).
 * - Drop from the "To plan" panel (HTML drag and drop): onDropExternal.
 * Blocks snap to 15 minutes.
 */

const HOUR = 48;
const PX_PER_MIN = HOUR / 60;
const MIN_BLOCK_PX = 22;            // UI-4: even a 5-minute block stays readable
const MIN_BLOCK_MIN = 30;           // ...and counts as this long when blocks are laid side by side
const ALLDAY_SHOWN = 3;
const MIN_CARD_PX = 44;            // narrowest a card may get; past that a cluster ends in a "+N" card
const NARROW_PX = 72;              // below this a card shows the title only
const isWeekend = (d) => d.getDay() === 0 || d.getDay() === 6;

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
        <ItemGlyph item={item} />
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
    const [hover, setHover] = useState(null);       // { dayIdx, startMin }: the faint "+ 9:00" ghost on an empty slot
    const [colW, setColW] = useState(900);
    const [more, setMore] = useState(null);         // { rect, title, items }: the all-day "+N more" list
    // WEB-MOBILE: touch gesture state. A touch swipe must scroll (never create), a block moves only after a long press.
    const press = useRef(null);                      // WEB-MOBILE: pending long press { timer, x, y, item, dayIdx, pointerId }
    const touchDrag = useRef(false);                 // WEB-MOBILE: a long-press move is in progress (blocks native scroll)
    const lastPtr = useRef('mouse');                 // WEB-MOBILE: pointerType of the last pointerdown
    const skipClick = useRef(false);                 // WEB-MOBILE: swallow the click that ends a long-press move
    const ws = hmToMinutes(workStart);
    const we = hmToMinutes(workEnd);

    // Start scrolled to about an hour before now when today is on screen, else just before working hours.
    useEffect(() => {
        if (!scrollRef.current) return;
        const t = new Date();
        const showsToday = days.some(d => isToday(d));
        // Align to a full hour line so the first visible hour is not cut through an event's top edge.
        const target = showsToday ? Math.max(0, Math.floor((minutesOfDay(t) - 60) / 60) * 60) : Math.max(0, Math.floor((ws - 60) / 60) * 60);
        scrollRef.current.scrollTop = target * PX_PER_MIN;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [days.length, days[0]?.getTime()]);

    // WEB-MOBILE: while a long-press move or resize is live, stop the browser from scrolling under the finger.
    useEffect(() => {
        const el = colsRef.current;
        if (!el) return undefined;
        const block = (e) => { if (touchDrag.current && e.cancelable) e.preventDefault(); };
        el.addEventListener('touchmove', block, { passive: false });
        return () => el.removeEventListener('touchmove', block);
    }, []);

    // Width of one day column, so we know how many side-by-side cards fit.
    useEffect(() => {
        const el = colsRef.current;
        if (!el) return undefined;
        const measure = () => setColW(el.getBoundingClientRect().width / Math.max(1, days.length));
        measure();
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
        ro?.observe(el);
        return () => ro?.disconnect();
    }, [days.length]);

    const laidOut = useMemo(() => {
        const maxFit = Math.max(1, Math.floor((colW - 8) / MIN_CARD_PX));
        return days.map(d => {
            const items = layoutDay(timedByDay.get(dayKey(d)) || [], MIN_BLOCK_MIN);
            const clusters = new Map();
            items.forEach(it => { if (!clusters.has(it.cluster)) clusters.set(it.cluster, []); clusters.get(it.cluster).push(it); });
            const out = [];
            clusters.forEach(list => {
                if (list[0].cols <= maxFit) { out.push(...list); return; }
                // Too many for the width: keep the first maxFit-1 columns, the last slot is one "+N" card over the whole span.
                const keep = list.filter(it => it.col < maxFit - 1).map(it => ({ ...it, cols: maxFit }));
                const hidden = list.filter(it => it.col >= maxFit - 1);
                const start = new Date(Math.min(...hidden.map(it => it.start)));
                const end = new Date(Math.max(...hidden.map(it => (it.end - it.start < MIN_BLOCK_MIN * 60000 ? it.start.getTime() + MIN_BLOCK_MIN * 60000 : +it.end))));
                out.push(...keep, { id: `more-${d.getTime()}-${list[0].cluster}`, kind: 'more', title: `+${hidden.length}`, start, end, col: maxFit - 1, cols: maxFit, hidden, all: list });
            });
            return out;
        });
    }, [days, timedByDay, colW]);

    const pointToSlot = (clientX, clientY) => {
        const rect = colsRef.current.getBoundingClientRect();
        const colW = rect.width / days.length;
        const dayIdx = Math.min(days.length - 1, Math.max(0, Math.floor((clientX - rect.left) / colW)));
        const minute = Math.min(1440, Math.max(0, (clientY - rect.top) / PX_PER_MIN));
        return { dayIdx, minute };
    };

    /* ---------- Pointer: create / move / resize ---------- */

    const beginCreate = (e, dayIdx) => {
        lastPtr.current = e.pointerType; // WEB-MOBILE
        if (e.pointerType === 'touch') return; // WEB-MOBILE: touch never drag-creates; use New / Find a time
        if (e.button !== 0 || e.target !== e.currentTarget) return;
        const { minute } = pointToSlot(e.clientX, e.clientY);
        const m = Math.floor(minute / SNAP) * SNAP;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag({ mode: 'create', dayIdx, startMin: m, endMin: m + SNAP, anchor: m, moved: false });
    };

    const cancelPress = () => { if (press.current) { clearTimeout(press.current.timer); press.current = null; } }; // WEB-MOBILE

    const beginMove = (e, item, dayIdx) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        lastPtr.current = e.pointerType; // WEB-MOBILE
        skipClick.current = false; // WEB-MOBILE
        if (!item.movable) return;
        if (e.pointerType === 'touch') { // WEB-MOBILE: wait for a long press; a tap opens the popover through onClick, a swipe scrolls
            cancelPress();
            const el = e.currentTarget;
            const pt = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
            const timer = setTimeout(() => {
                press.current = null;
                if (!colsRef.current || !el.isConnected) return;
                const { minute: m0 } = pointToSlot(pt.x, pt.y);
                const s0 = minutesOfDay(item.start);
                const l0 = Math.max(SNAP, differenceInMinutes(item.end, item.start));
                try { colsRef.current.setPointerCapture(pt.pointerId); } catch { /* pointer already gone */ }
                touchDrag.current = true;
                skipClick.current = true;
                navigator.vibrate?.(12);
                setDrag({ mode: 'move', item, dayIdx, startMin: s0, endMin: s0 + l0, grabOffset: m0 - s0, moved: false, origin: { x: pt.x, y: pt.y }, rect: el.getBoundingClientRect() });
            }, 350);
            press.current = { timer, x: pt.x, y: pt.y };
            return;
        }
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
        lastPtr.current = e.pointerType; // WEB-MOBILE
        if (e.pointerType === 'touch') touchDrag.current = true; // WEB-MOBILE: a resize handle owns the gesture
        const startMin = minutesOfDay(item.start);
        colsRef.current.setPointerCapture(e.pointerId);
        setDrag({ mode: 'resize', item, dayIdx, startMin, endMin: startMin + differenceInMinutes(item.end, item.start), moved: false });
    };

    const onPointerMove = (e) => {
        if (!drag) {
            // WEB-MOBILE: touch has no hover ghost; moving before the long press fires means the person is scrolling
            if (e.pointerType === 'touch') {
                if (press.current && Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) > 8) cancelPress();
                return;
            }
            // Hover ghost only over empty space (not over a block or the rest strip).
            if (e.target.classList.contains('cl-tg-col') || e.target.classList.contains('cl-off')) {
                const { dayIdx, minute } = pointToSlot(e.clientX, e.clientY);
                const startMin = Math.min(1440 - SNAP, Math.floor(minute / 30) * 30);
                setHover(h => (h && h.dayIdx === dayIdx && h.startMin === startMin ? h : { dayIdx, startMin }));
            } else setHover(null);
            return;
        }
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
        cancelPress(); // WEB-MOBILE
        touchDrag.current = false; // WEB-MOBILE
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

    // WEB-MOBILE: on phones the week scrolls sideways; keep the date header and all-day strip in step with the body.
    const lastLeft = useRef(0);
    const onGridScroll = (e) => {
        const l = e.currentTarget.scrollLeft;
        if (l === lastLeft.current) return;
        lastLeft.current = l;
        e.currentTarget.parentElement.querySelectorAll('.cl-tg-head, .cl-tg-allday').forEach(el => { el.scrollLeft = l; });
    };

    const nowMin = minutesOfDay(now);
    const hours = Array.from({ length: 24 }, (_, h) => h);

    // Real all-day things only: events, goal targets and milestone dates. Due tasks and habits are not in this lane.
    const LANE_KINDS = ['event', 'target', 'milestone'];
    const laneItems = (d) => (allDayByDay.get(dayKey(d)) || []).filter((i) => LANE_KINDS.includes(i.kind));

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
                        <div key={k} className={`cl-tg-day ${isToday(d) ? 'is-today' : ''} ${isWeekend(d) ? 'is-weekend' : ''} ${rest ? 'is-rest' : ''}`}>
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
                                    title={load.over ? `Day load: ${fmtDuration(load.planned)} planned, only ${fmtDuration(load.available)} free in your working hours. Move something?` : `Day load: ${fmtDuration(load.planned)} planned of ${fmtDuration(load.available)} free in your working hours`}
                                    aria-label={`Day load: ${fmtDuration(load.planned)} planned of ${fmtDuration(load.available)} available`}
                                >
                                    <span className="cl-load-bar"><span style={{ width: `${Math.min(100, load.ratio * 100)}%` }} /></span>
                                    {fmtDuration(load.planned)}/{fmtDuration(load.available)}
                                </span>
                            )}
                            {(() => {
                                const habit = (allDayByDay.get(k) || []).find((i) => i.kind === 'habits');
                                return habit ? (
                                    <button type="button" className="cl-mhabit" onClick={(e) => onItemClick(habit, e.currentTarget.getBoundingClientRect())} title={habit.tooltip} aria-label={habit.tooltip}>
                                        <SproutIcon size={11} /> {habit.short}
                                    </button>
                                ) : null;
                            })()}
                            {(holiday || fresh) && <span className="cl-fresh" title={holiday || fresh}>{holiday ? <><Emoji e="🎉" /> {holiday}</> : <><Emoji e="✨" /> {fresh}</>}</span>}
                        </div>
                    );
                })}
            </div>
            {/* All-day lane: only when a day really has an all-day event or a goal date. No permanent empty row. */}
            {days.some((d) => laneItems(d).length > 0) && (
                <div className="cl-tg-allday">
                    <div className="cl-tg-gutter cl-tg-allday-label">all day</div>
                    {days.map(d => {
                        const list = laneItems(d);
                        const hidden = list.length > ALLDAY_SHOWN + 1 ? list.slice(ALLDAY_SHOWN) : [];
                        return (
                            <div key={dayKey(d)} className={`cl-tg-allday-cell ${isToday(d) ? 'is-today' : ''} ${isWeekend(d) ? 'is-weekend' : ''}`}>
                                {(hidden.length ? list.slice(0, ALLDAY_SHOWN) : list).map(it => <AllDayChip key={it.id} item={it} onClick={onItemClick} />)}
                                {hidden.length > 0 && (
                                    <button type="button" className="cl-chip cl-chip-more" onClick={(e) => setMore({ rect: e.currentTarget.getBoundingClientRect(), title: format(d, 'EEE, MMM d'), items: hidden })}>
                                        +{hidden.length} more
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Scrolling hours */}
            <div className="cl-tg-scroll" ref={scrollRef} onScroll={onGridScroll} /* WEB-MOBILE: sideways scroll sync */>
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
                        onPointerCancel={() => { cancelPress(); touchDrag.current = false; setDrag(null); }} /* WEB-MOBILE: also clear the long press */
                        onPointerLeave={() => setHover(null)}
                        onDragOver={onDragOver}
                        onDragLeave={() => setDropHint(null)}
                        onDrop={onDrop}
                    >
                        {days.map((d, dayIdx) => {
                            const k = dayKey(d);
                            const rests = restByDay.get(k) || [];
                            return (
                                <div key={k} className={`cl-tg-col ${isToday(d) ? 'is-today' : ''} ${isWeekend(d) ? 'is-weekend' : ''}`} onPointerDown={(e) => beginCreate(e, dayIdx)}>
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
                                    {laidOut[dayIdx].map(it => {
                                        if (it.kind === 'more') {
                                            const topM = minutesOfDay(it.start) * PX_PER_MIN;
                                            const names = it.hidden.map(h => `${fmtTime(h.start)} ${h.title}`).join('\n');
                                            return (
                                                <button
                                                    key={it.id}
                                                    type="button"
                                                    className="cl-block cl-k-more"
                                                    style={{
                                                        top: topM,
                                                        height: Math.max(MIN_BLOCK_PX, differenceInMinutes(it.end, it.start) * PX_PER_MIN - 2),
                                                        left: `calc(${(it.col / it.cols) * 100}% + 2px)`,
                                                        width: `calc(${100 / it.cols}% - 6px)`,
                                                    }}
                                                    onPointerDown={(e) => e.stopPropagation()}
                                                    onClick={(e) => setMore({ rect: e.currentTarget.getBoundingClientRect(), title: `${format(d, 'EEE, MMM d')} · ${fmtRange(it.start, it.end)}`, items: it.all.slice().sort((a, b2) => a.start - b2.start) })}
                                                    title={names}
                                                    aria-label={`${it.hidden.length} more events. Show the list.`}
                                                >
                                                    {it.title}
                                                </button>
                                            );
                                        }
                                        const narrow = colW / it.cols < NARROW_PX;
                                        const isDragging = drag && drag.item && drag.item.id === it.id;
                                        const top = minutesOfDay(it.start) * PX_PER_MIN;
                                        const mins = Math.max(SNAP, differenceInMinutes(it.end, it.start));
                                        const heightPx = Math.max(MIN_BLOCK_PX, mins * PX_PER_MIN - 2);
                                        const short = heightPx < 38;      // one line: the time moves to the tooltip
                                        const tiny = heightPx < 28;
                                        return (
                                            <div
                                                key={it.id}
                                                className={`cl-block cl-k-${it.kind} gl-c-${it.color || 'blue'} ${it.done ? 'is-done' : ''} ${short || narrow ? 'is-short' : ''} ${tiny ? 'is-tiny' : ''} ${narrow ? 'is-narrow' : ''} ${isDragging ? 'is-dragging' : ''} ${it.movable ? 'is-movable' : ''}`}
                                                style={{
                                                    top,
                                                    // True to time (a 15-minute block never covers the next one).
                                                    height: heightPx,
                                                    left: `calc(${(it.col / it.cols) * 100}% + 2px)`,
                                                    width: `calc(${100 / it.cols}% - 6px)`,
                                                }}
                                                onPointerDown={(e) => (it.movable ? beginMove(e, it, dayIdx) : e.stopPropagation())}
                                                onClick={(e) => { if (skipClick.current) { skipClick.current = false; return; } /* WEB-MOBILE */ if (!it.movable || lastPtr.current === 'touch') onItemClick(it, e.currentTarget.getBoundingClientRect()); }}
                                                role="button"
                                                tabIndex={0}
                                                onKeyDown={(e) => { if (e.key === 'Enter') onItemClick(it, e.currentTarget.getBoundingClientRect()); }}
                                                title={`${it.title} · ${fmtRange(it.start, it.end)}`}
                                            >
                                                <span className="cl-block-title">
                                                    {it.emoji && <span aria-hidden="true"><Emoji e={it.emoji} /></span>}
                                                    <span className="cl-block-name">{it.title}</span>
                                                    {it.recurring && <Repeat size={10} className="cl-block-rep" />}
                                                </span>
                                                {!short && !narrow && <span className="cl-block-time">{fmtRange(it.start, it.end)}{it.sub ? ` · ${it.sub}` : ''}</span>}
                                                {it.resizable && (
                                                    <span className="cl-block-resize" onPointerDown={(e) => beginResize(e, it, dayIdx)} aria-hidden="true" />
                                                )}
                                            </div>
                                        );
                                    })}
                                    {isToday(d) && <span className="cl-now" style={{ top: nowMin * PX_PER_MIN }} title={`Now, ${fmtTime(now)}`} />}
                                    {hover && !drag && hover.dayIdx === dayIdx && (
                                        <span className="cl-slot-ghost" style={{ top: hover.startMin * PX_PER_MIN, height: 30 * PX_PER_MIN - 2 }}>
                                            + {fmtTime(atMinutes(d, hover.startMin))}<span className="cl-slot-hint"> · Add task or event</span>
                                        </span>
                                    )}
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
            {more && <MorePopover rect={more.rect} title={more.title} items={more.items} onItemClick={onItemClick} onClose={() => setMore(null)} />}
        </div>
    );
};

export default TimeGrid;
