// WEB-ONLY. "To plan": the desktop side panel as a drawer. Drag-and-drop becomes two touch actions per row:
// Find a time (first free slot) and Pick a time (a date + time you choose). Also next up, nearest goal target, week-plan prompt.
import React, { useState } from 'react';
import { addMinutes, format, setHours, setMinutes, startOfDay } from 'date-fns';
import { CalendarCheck, Clock, Target, Wand2, X } from '../../../../components/icons';
import { Sheet } from '../../components/Sheet';
import { describeDue } from '../../../../utils/taskInsights';
import { dayKey, fmtDuration, fmtRange, taskMinutes, toDate } from '../../../../utils/calendarInsights';

const nextHalfHour = (now) => {
    const m = Math.ceil((now.getHours() * 60 + now.getMinutes() + 1) / 30) * 30;
    return Math.min(m, 23 * 60);
};
const hm = (mins) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

function PlanRow({ payload, title, meta, color, now, onFind, onPick, busy }) {
    const [open, setOpen] = useState(false);
    const [date, setDate] = useState(dayKey(now));
    const [time, setTime] = useState(hm(nextHalfHour(now)));
    const apply = () => {
        const [h, mi] = time.split(':').map(Number);
        const d = new Date(`${date}T00:00:00`);
        onPick(payload, setMinutes(setHours(startOfDay(d), h), mi));
        setOpen(false);
    };
    return (
        <li className={`mx-cal-plan gl-c-${color || 'blue'}`}>
            <div className="mx-cal-plan-main">
                <span className="mx-cal-plan-dot" aria-hidden="true" />
                <span className="mx-cal-plan-text"><strong>{title}</strong><em>{meta}</em></span>
            </div>
            <div className="mx-cal-plan-btns">
                <button type="button" className="mx-cal-pill" onClick={() => onFind(payload)} disabled={busy}><Wand2 size={15} /> Find a time</button>
                <button type="button" className="mx-cal-pill is-quiet" onClick={() => setOpen((o) => !o)} aria-expanded={open}><Clock size={15} /> Pick a time</button>
            </div>
            {open && (
                <div className="mx-cal-plan-pick">
                    <input type="date" className="gl-input" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
                    <input type="time" className="gl-input" step={900} value={time} onChange={(e) => setTime(e.target.value)} aria-label="Time" />
                    <button type="button" className="mx-btn mx-btn-primary" onClick={apply} disabled={!date || !time}>Schedule</button>
                </div>
            )}
        </li>
    );
}

export default function UnscheduledSheet({ open, onClose, m, onItem, onPlanWeek }) {
    const { now, lateTasks, openTasks, sideSteps, nextUp, nearestGoal, layers, showPlanPrompt, dismissPlanPrompt } = m;
    const find = async (payload) => { await m.findTime(payload); onClose(); };
    const pick = async (payload, start) => { await m.scheduleAt(payload, start); onClose(); };
    const late = layers.tasks ? lateTasks : [];
    const tasks = layers.tasks ? openTasks : [];
    const steps = layers.goals ? sideSteps : [];
    const nothing = !late.length && !tasks.length && !steps.length;
    return (
        <Sheet open={open} onClose={onClose} title="To plan" detents={['medium', 'large']}>
            <div className="mx-cal-side">
                {showPlanPrompt && (
                    <div className="mx-cal-prompt">
                        <CalendarCheck size={20} aria-hidden="true" />
                        <div><strong>Plan your week</strong><span>Put the big rocks in first.</span></div>
                        <button type="button" className="mx-btn mx-btn-primary" onClick={() => { onClose(); setTimeout(onPlanWeek, 160); }}>Plan</button>
                        <button type="button" className="mx-iconbtn" aria-label="Not now" onClick={dismissPlanPrompt}><X size={18} /></button>
                    </div>
                )}

                {nextUp.length > 0 && (
                    <section>
                        <h3 className="mx-cal-sub">Next up</h3>
                        <ul className="mx-cal-nextlist">
                            {nextUp.map((it) => (
                                <li key={it.id}>
                                    <button type="button" className={`mx-cal-next gl-c-${it.color || 'blue'}`} onClick={() => { onClose(); setTimeout(() => onItem(it), 160); }}>
                                        <span className="mx-cal-next-time">{format(it.start, 'EEE')} {fmtRange(it.start, it.end).split(' – ')[0]}</span>
                                        <span className="mx-cal-next-title">{it.title}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}

                {nearestGoal && (
                    <p className="mx-cal-goalline"><Target size={16} aria-hidden="true" /> <span><strong>{nearestGoal.title}</strong> · target {format(toDate(nearestGoal.deadline), 'EEE, MMM d')}</span></p>
                )}

                {late.length > 0 && (
                    <section>
                        <h3 className="mx-cal-sub">Needs a new date</h3>
                        <ul className="mx-cal-planlist">
                            {late.map((t) => <PlanRow key={t.id} payload={{ type: 'task', id: t.id }} title={t.title} color="amber" now={now} meta={`${describeDue(t, now)?.text || 'Overdue'} · ${fmtDuration(taskMinutes(t))}`} onFind={find} onPick={pick} />)}
                        </ul>
                    </section>
                )}
                {tasks.length > 0 && (
                    <section>
                        <h3 className="mx-cal-sub">Tasks to plan</h3>
                        <ul className="mx-cal-planlist">
                            {tasks.map((t) => <PlanRow key={t.id} payload={{ type: 'task', id: t.id }} title={t.title} color="blue" now={now} meta={`${t.category || 'Inbox'} · ${fmtDuration(taskMinutes(t))}${describeDue(t, now) ? ` · ${describeDue(t, now).text}` : ''}`} onFind={find} onPick={pick} />)}
                        </ul>
                    </section>
                )}
                {steps.length > 0 && (
                    <section>
                        <h3 className="mx-cal-sub">Goal steps</h3>
                        <ul className="mx-cal-planlist">
                            {steps.map((s) => <PlanRow key={s.id} payload={{ type: 'step', id: s.id }} title={`${s.goal_emoji ? `${s.goal_emoji} ` : ''}${s.title}`} color={s.goal_color || 'violet'} now={now} meta={`${s.goal_title} · ${fmtDuration(s.estimate_minutes || 30)}`} onFind={find} onPick={pick} />)}
                        </ul>
                    </section>
                )}
                {nothing && <p className="mx-cal-empty">Everything open is already on your calendar.</p>}
            </div>
        </Sheet>
    );
}
