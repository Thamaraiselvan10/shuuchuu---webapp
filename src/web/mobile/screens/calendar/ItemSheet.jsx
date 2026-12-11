// WEB-ONLY. The phone replacement for ItemPopover: one sheet per tapped calendar item with the same details and actions
// (task: Focus / Done / Reopen / Unplan / Open Tasks; event: Edit / Take notes / Delete; due + step: Find a time, Open goal; ...).
import React, { useRef } from 'react';
import { format } from 'date-fns';
import { Check, Clock, ExternalLink, FileText, Pencil, Play, RotateCcw, Trash2, Wand2, CalendarX } from '../../../../components/icons';
import SproutIcon from '../../../../components/SproutIcon';
import { Sheet } from '../../components/Sheet';
import { REPEATS, fmtDuration, fmtRange, taskMinutes } from '../../../../utils/calendarInsights';
import { Emoji } from '../../../../components/icons/Emoji';

/** Same content as Calendar.jsx popoverProps(); `m` is the useCalendarModel() result, `ui` the screen's own openers. */
export function describeItem(sel, m, ui) {
    const it = sel.item;
    const when = it.allDay ? format(it.start, 'EEEE, MMM d') : `${format(it.start, 'EEE, MMM d')} · ${fmtRange(it.start, it.end)}`;
    const nav = m.navigate;
    switch (it.kind) {
        case 'task': {
            const t = it.ref;
            const planned = taskMinutes(t);
            return {
                title: t.title, color: 'blue',
                lines: [when, t.category && `In Tasks: ${t.category}`, t.due_at && `Due ${format(new Date(t.due_at), 'EEE MMM d')}`,
                    sel.focused != null && (sel.focused > 0 ? `Focused ${fmtDuration(sel.focused)} of ${fmtDuration(planned)} planned` : `Planned ${fmtDuration(planned)}. No focus time yet.`)],
                actions: [
                    { label: 'Focus', icon: <Play size={18} />, primary: true, onClick: () => m.startFocus(t), hidden: t.status === 'completed' },
                    { label: 'Done', icon: <Check size={18} />, onClick: () => m.updateTaskStatus(t.id, 'completed'), hidden: t.status === 'completed' },
                    { label: 'Reopen', icon: <RotateCcw size={18} />, onClick: () => m.updateTaskStatus(t.id, 'pending'), hidden: t.status !== 'completed' },
                    { label: 'Unplan', icon: <CalendarX size={18} />, onClick: () => m.updateTask(t.id, { planned_start: null, planned_minutes: null }) },
                    { label: 'Open Tasks', icon: <ExternalLink size={18} />, onClick: () => nav('/tasks') },
                ],
            };
        }
        case 'event': {
            const ev = it.ref;
            return {
                title: ev.title, color: ev.color || 'violet',
                lines: [when, ev.place && `Place: ${ev.place}`, ev.repeat && `Repeats: ${REPEATS.find((r) => r.id === ev.repeat)?.label.toLowerCase()}`, ev.notes],
                actions: [
                    { label: 'Edit', icon: <Pencil size={18} />, primary: true, onClick: () => ui.editEvent(ev, it.start) },
                    { label: 'Take notes', icon: <FileText size={18} />, onClick: () => m.takeNotes(ev, it.start) },
                    { label: ev.repeat ? 'Delete…' : 'Delete', icon: <Trash2 size={18} />, danger: true, onClick: () => m.deleteEvent(ev, it.start) },
                ],
            };
        }
        case 'due': {
            const t = it.ref;
            return {
                title: t.title, color: it.late ? 'amber' : 'coral',
                lines: [it.late ? `Was due ${format(it.start, 'EEE MMM d')}. Needs a new date.` : `Due ${format(it.start, 'EEEE, MMM d')}`, 'Let Find a time pick a slot, or choose one from To plan.'],
                actions: [
                    { label: 'Find a time', icon: <Wand2 size={18} />, primary: true, onClick: () => m.findTime({ type: 'task', id: t.id }) },
                    { label: 'Pick a time…', icon: <Clock size={18} />, onClick: () => ui.openUnscheduled() },
                    { label: 'Open Tasks', icon: <ExternalLink size={18} />, onClick: () => nav('/tasks') },
                ],
            };
        }
        case 'milestone':
        case 'target':
            return {
                title: it.kind === 'target' ? `Target: ${it.ref.goal.title}` : it.title, color: it.color, emoji: it.emoji,
                lines: [format(it.start, 'EEEE, MMM d'), it.kind === 'milestone' && `Milestone of ${it.ref.goal.title}${it.done ? ' · reached ✓' : ''}`],
                actions: [{ label: 'Open goal', icon: <ExternalLink size={18} />, primary: true, onClick: () => nav(`/goals/${it.ref.goal.id}`) }],
            };
        case 'step':
            return {
                title: it.title, color: it.color, emoji: it.emoji,
                lines: [`Due ${format(it.start, 'EEEE, MMM d')}`, `Step of ${it.ref.goal_title}`],
                actions: [
                    { label: 'Find a time', icon: <Wand2 size={18} />, primary: true, onClick: () => m.findTime({ type: 'step', id: it.ref.id }), hidden: !m.openSteps.some((s) => s.id === it.ref.id) },
                    { label: 'Open goal', icon: <ExternalLink size={18} />, onClick: () => nav(`/goals/${it.ref.goal_id}`) },
                ],
            };
        case 'habits':
            return {
                title: `Habits · ${format(it.start, 'EEE MMM d')}`, color: 'teal', glyph: 'sprout',
                lines: it.ref.dots.map((d) => `${d.done ? '✓' : '○'} ${d.title}`),
                actions: [{ label: 'Open Habits', icon: <ExternalLink size={18} />, primary: true, onClick: () => nav('/habits') }],
            };
        case 'rest':
            return {
                title: it.title, color: 'slate', emoji: '🌙',
                lines: [it.ref.all_day ? `${format(it.start, 'EEEE')} is a rest day.` : fmtRange(it.start, it.end), 'Find a time never plans anything here.'],
                actions: [{ label: 'Remove rest', icon: <Trash2 size={18} />, onClick: () => m.removeRest([it.ref.id], it.ref.all_day ? `${format(it.start, 'EEEE')} is a normal day again.` : 'Rest block removed.') }],
            };
        default:
            return { title: it.title, lines: [when], actions: [] };
    }
}

export default function ItemSheet({ sel, onClose, m, ui }) {
    const last = useRef(null);
    if (sel) last.current = sel;
    const shown = sel || last.current; // keeps the content while the sheet slides out
    const d = shown ? describeItem(shown, m, ui) : null;
    const run = (a) => { onClose(); setTimeout(() => a.onClick(), 140); };
    return (
        <Sheet open={Boolean(sel)} onClose={onClose} title="" detents={['auto']} className="mx-cal-itemsheet" hideHeader label={d?.title}>
            {d && (
                <div className={`mx-cal-item gl-c-${d.color || 'blue'}`}>
                    <div className="mx-cal-item-head">
                        <span className="mx-cal-item-swatch" aria-hidden="true" />
                        <h2 className="mx-cal-item-title">
                            {d.glyph === 'sprout' && <SproutIcon size={18} progress={1} />} {d.emoji ? <><Emoji e={d.emoji} />{' '}</> : null}{d.title}
                        </h2>
                    </div>
                    <div className="mx-cal-item-lines">
                        {d.lines.filter(Boolean).map((l, i) => <p key={i}>{l}</p>)}
                    </div>
                    {d.actions.filter((a) => !a.hidden).length > 0 && (
                        <div className="mx-cal-item-actions">
                            {d.actions.filter((a) => !a.hidden).map((a) => (
                                <button key={a.label} type="button" className={`mx-cal-act${a.primary ? ' is-primary' : ''}${a.danger ? ' is-danger' : ''}`} onClick={() => run(a)}>
                                    {a.icon}<span>{a.label}</span>
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </Sheet>
    );
}
