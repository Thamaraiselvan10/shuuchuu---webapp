// WEB-ONLY. Phone Calendar (WP-2): week strip + Day / 3 Day / Week / Agenda, month as a sheet, item sheet, layers, to-plan drawer,
// quick add, plan week, rest day, find a time. Logic lives in useCalendarModel (mirrors pages/Calendar.jsx).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { addDays, addMinutes, format, isSameDay, startOfDay } from 'date-fns';
import { CalendarCheck, CalendarClock, ChevronDown, Layers, Moon, Plus, Zap } from '../../../../components/icons';
import Screen from '../../components/Screen';
import Segmented from '../../components/Segmented';
import ChipRow, { Chip } from '../../components/ChipRow';
import { useActionSheet } from '../../components/ActionSheet';
import TimeGrid from '../../../../components/calendar/TimeGrid';
import AgendaList from '../../../../components/calendar/AgendaList';
import ItemModal from '../../../../components/calendar/ItemModal';
import WeekPlanner from '../../../../components/calendar/WeekPlanner';
import { readPref } from '../../../../services/syncedStore';
import { atMinutes, dayKey } from '../../../../utils/calendarInsights';
import { useCalendarModel } from './useCalendarModel';
import WeekStrip from './WeekStrip';
import ItemSheet from './ItemSheet';
import MonthSheet, { monthDays } from './MonthSheet';
import LayersSheet from './LayersSheet';
import UnscheduledSheet from './UnscheduledSheet';
import QuickAddSheet from './QuickAddSheet';
import '../../../../components/tasks/tasks.css';
import '../../../../components/goals/goals.css';
import '../../../../components/calendar/calendar.css';
import './calendar.css';

const PX_PER_MIN = 48 / 60; // TimeGrid: 48px per hour
const EMPTY = [];

const VIEW_OPTIONS = [
    { value: 'day', label: 'Day' },
    { value: '3day', label: '3 Day' },
    { value: 'week', label: 'Week' },
    { value: 'agenda', label: 'Agenda' },
];

export default function CalendarScreen() {
    const { choose } = useActionSheet();
    const [monthOpen, setMonthOpen] = useState(false);
    const [monthCursor, setMonthCursor] = useState(() => new Date());
    const extraDays = useMemo(() => (monthOpen ? monthDays(monthCursor) : EMPTY), [monthOpen, monthCursor]);
    const m = useCalendarModel({ extraDays });
    const { view, setView, anchor, setAnchor, now, days, model, layers } = m;

    const [modal, setModal] = useState(null);          // ItemModal initial
    const [sel, setSel] = useState(null);              // { item, focused }
    const [layersOpen, setLayersOpen] = useState(false);
    const [toPlanOpen, setToPlanOpen] = useState(false);
    const [quickOpen, setQuickOpen] = useState(false);
    const [plannerOpen, setPlannerOpen] = useState(false);
    const lastPointer = useRef('mouse');

    const rangeKeys = useMemo(() => new Set(days.map(dayKey)), [days]);

    const openCreate = (start, end, extra = {}) => setModal({ initial: { start, end, kind: readPref('calendar_create_kind', 'event'), ...extra } });
    const newHere = (day) => openCreate(addMinutes(startOfDay(day), 9 * 60), addMinutes(startOfDay(day), 10 * 60));
    const newNow = () => openCreate(addMinutes(startOfDay(anchor), Math.max(9 * 60, Math.ceil((now.getHours() * 60 + now.getMinutes()) / 30) * 30)), null);

    const openPlanner = async () => { await m.loadLookBack(); setPlannerOpen(true); };
    useEffect(() => {
        if (!m.planRequested) return;
        m.clearPlanRequest();
        openPlanner();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [m.planRequested]);

    // TimeGrid swallows the click that ends a touch long-press move with a flag only the next movable block clears; if the person next taps a
    // repeating event (not movable) that tap would be lost. Consume the flag with one synthetic click on a block (touch moves only).
    const onMoveItem = async (item, start) => {
        if (lastPointer.current === 'touch') requestAnimationFrame(() => document.querySelector('.mx-cal .cl-block')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
        await m.onMoveItem(item, start);
    };

    const onItemClick = async (item) => {
        setSel({ item, focused: null });
        if (item.kind === 'task') {
            const mins = await m.focusedMinutes(item.ref.id);
            setSel((s) => (s && s.item.id === item.id ? { ...s, focused: mins } : s));
        }
    };

    const onDayMenu = (day) => {
        const isRest = (model.restByDay.get(dayKey(day)) || []).some((r) => r.all_day);
        choose({
            title: format(day, 'EEEE, MMM d'),
            actions: [
                { label: 'New here', icon: <Plus size={20} />, onSelect: () => newHere(day) },
                { label: isRest ? 'Make it a normal day' : 'Mark as rest day', icon: <Moon size={20} />, onSelect: () => m.toggleRestDay(day) },
                { label: 'Open day', icon: <CalendarClock size={20} />, hidden: view === 'day', onSelect: () => m.openDay(day) },
            ],
        });
    };

    // Touch tap on empty grid space creates at that time (TimeGrid itself never creates from touch: a swipe must scroll).
    const onGridClick = (e) => {
        if (lastPointer.current === 'mouse') return;
        const t = e.target;
        if (!(t.classList?.contains('cl-tg-col') || t.classList?.contains('cl-off'))) return;
        const cols = t.closest('.cl-tg-cols');
        if (!cols) return;
        const r = cols.getBoundingClientRect();
        const idx = Math.min(days.length - 1, Math.max(0, Math.floor((e.clientX - r.left) / (r.width / days.length))));
        const minute = Math.min(1410, Math.max(0, (e.clientY - r.top) / PX_PER_MIN));
        const startMin = Math.floor(minute / 30) * 30;
        openCreate(atMinutes(days[idx], startMin), atMinutes(days[idx], Math.min(1440, startMin + 60)));
    };

    const title = format(anchor, 'MMMM yyyy');
    const away = !(view === 'week' ? days.some((d) => isSameDay(d, now)) : isSameDay(anchor, now));
    const toPlanCount = (layers.tasks ? m.lateTasks.length + m.openTasks.length : 0) + (layers.goals ? m.sideSteps.length : 0);

    const fabActions = [
        { label: 'Quick add', icon: <Zap size={20} />, onSelect: () => setQuickOpen(true) },
        { label: 'Rest day', icon: <Moon size={20} />, onSelect: () => m.toggleRestDay(anchor) },
        { label: 'Plan week', icon: <CalendarCheck size={20} />, onSelect: openPlanner },
        { label: 'Find a time', icon: <CalendarClock size={20} />, onSelect: () => setToPlanOpen(true) },
    ];
    const ui = {
        editEvent: (ev, occurrence) => setModal({ initial: { event: ev, occurrence } }),
        openUnscheduled: () => setToPlanOpen(true),
    };

    return (
        <Screen
            className="mx-cal-screen"
            title={(
                <button type="button" className="mx-cal-titlebtn" onClick={() => { setMonthCursor(anchor); setMonthOpen(true); }} aria-label={`${title}. Open month`}>
                    {title} <ChevronDown size={18} aria-hidden="true" />
                </button>
            )}
            large={false} back={false} search padded={false}
            trailing={away ? <button type="button" className="mx-cal-today" onClick={() => setAnchor(new Date())}>Today</button> : null}
            actions={[
                { id: 'layers', icon: <Layers size={22} />, label: 'Show on calendar', onClick: () => setLayersOpen(true) },
                { id: 'quick', icon: <Zap size={22} />, label: 'Quick add', onClick: () => setQuickOpen(true) },
                { id: 'plan', icon: <CalendarCheck size={22} />, label: 'Plan week', onClick: openPlanner },
            ]}
            fab={{ icon: <Plus size={26} />, label: 'New event or task', onClick: newNow, longPressActions: fabActions }}
        >
            <div className="cl-page mx-cal">
                <WeekStrip anchor={anchor} rangeKeys={rangeKeys} model={model} onPick={(d) => setAnchor(d)} onStep={(dir) => setAnchor((a) => addDays(a, 7 * dir))} />
                <div className="mx-cal-ctl">
                    <Segmented value={view} onChange={setView} options={VIEW_OPTIONS} aria-label="View" />
                </div>
                <ChipRow className="mx-cal-chips" aria-label="Calendar tools">
                    <Chip icon={<CalendarClock size={16} />} count={toPlanCount || undefined} onClick={() => setToPlanOpen(true)}>To plan</Chip>
                    <Chip icon={<Zap size={16} />} onClick={() => setQuickOpen(true)}>Quick add</Chip>
                    <Chip icon={<CalendarCheck size={16} />} onClick={openPlanner}>Plan week</Chip>
                </ChipRow>

                <div className="mx-cal-body" data-view={view} onPointerDownCapture={(e) => { lastPointer.current = e.pointerType; }} onClick={onGridClick}>
                    {view === 'agenda' ? (
                        <div className="mx-cal-agenda">
                            <AgendaList days={days} {...model} onItemClick={onItemClick} onPickDay={m.openDay} />
                        </div>
                    ) : (
                        <TimeGrid
                            days={days}
                            {...model}
                            workStart={m.cal.workStart}
                            workEnd={m.cal.workEnd}
                            now={now}
                            onCreateRange={(s, e) => openCreate(s, e)}
                            onMoveItem={onMoveItem}
                            onResizeItem={m.onResizeItem}
                            onDropExternal={() => {}}
                            onItemClick={onItemClick}
                            onDayHeaderClick={m.openDay}
                            onDayMenu={onDayMenu}
                        />
                    )}
                </div>
            </div>

            <ItemSheet sel={sel} onClose={() => setSel(null)} m={m} ui={ui} />
            <MonthSheet
                open={monthOpen} onClose={() => setMonthOpen(false)} cursor={monthCursor} setCursor={setMonthCursor}
                anchor={anchor} model={model} onPick={(d) => { setMonthOpen(false); m.openDay(d); }}
            />
            <LayersSheet open={layersOpen} onClose={() => setLayersOpen(false)} layers={layers} cal={m.cal} setLayer={m.setLayer} setWorkHours={m.setWorkHours} />
            <UnscheduledSheet open={toPlanOpen} onClose={() => setToPlanOpen(false)} m={m} onItem={onItemClick} onPlanWeek={openPlanner} />
            <QuickAddSheet open={quickOpen} onClose={() => setQuickOpen(false)} m={m} onNeedsDate={(c) => openCreate(c.start, c.end, { kind: c.kind, title: c.title })} />

            <ItemModal
                isOpen={Boolean(modal)}
                initial={modal?.initial}
                onClose={() => setModal(null)}
                onSave={(data) => m.saveItem(data, modal?.initial)}
                onDelete={() => m.deleteEvent(modal.initial.event, modal.initial.occurrence)}
            />
            <WeekPlanner
                isOpen={plannerOpen}
                onClose={() => setPlannerOpen(false)}
                lookBack={m.lookBack}
                candidates={m.plannerCandidates}
                placeAll={m.placeAll}
                onApply={m.applyPlacements}
            />
        </Screen>
    );
}
