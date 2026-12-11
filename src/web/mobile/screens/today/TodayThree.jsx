// WEB-ONLY. "Today's three" for phones: same content and rules as DashboardParts.TodayThree, as swipe rows
// (swipe right = done, swipe left = not today, tap the check or the play button as well).
import React, { useState } from 'react';
import { Check, Play, Plus, X } from '../../../../components/icons';
import SwipeRow from '../../components/SwipeRow';
import { fmtTime } from '../../../../utils/calendarInsights';
import { fmtMins } from '../../../../utils/dashboardInsights';
import { haptic } from '../../lib/haptics';

export default function TodayThree({ progress, suggestions, onComplete, onFocus, onPick, onRemove, onOpenTasks, onOpenTask, pickerOpen, setPickerOpen }) {
    const { open, done, total } = progress;
    const [leaving, setLeaving] = useState(null);
    const complete = (t) => { haptic('tick'); setLeaving(t.id); setTimeout(() => { onComplete(t); setLeaving(null); }, 380); };
    const showPicker = pickerOpen || (open.length === 0 && done === 0);

    return (
        <div className="db-three">
            {total > 0 && (
                <div className="db-three-meter" aria-label={`${done} of ${total} done`}>
                    {Array.from({ length: total }).map((_, i) => <span key={i} className={i < done ? 'is-done' : ''} />)}
                    <em>{done === total ? 'All done. That\'s a good day.' : `${done} of ${total} done`}</em>
                </div>
            )}
            {open.length > 0 && (
                <div className="mx-td-rows">
                    {open.map((t) => (
                        <SwipeRow key={t.id} fullSwipeCommits="both"
                            leading={[{ id: 'done', label: 'Done', color: 'var(--mx-success)', icon: <Check size={22} strokeWidth={3} />, onCommit: () => complete(t) }]}
                            trailing={[{ id: 'not-today', label: 'Not today', color: 'var(--primary-color)', icon: <X size={20} />, remove: true, onCommit: () => onRemove(t) }]}
                            onTap={(e) => { if (!e?.target?.closest?.('button')) onOpenTask?.(t); }}>
                            <div className={`db-task mx-td-task ${leaving === t.id ? 'is-leaving' : ''}`}>
                                <button type="button" className="tk-check mx-td-check" onClick={(e) => { e.stopPropagation(); complete(t); }} aria-label={`Mark "${t.title}" done`}><Check size={13} strokeWidth={3} /></button>
                                <span className="db-task-text">
                                    <span className="db-task-title">{t.title}</span>
                                    {(t.estimated_minutes > 0 || t.due_at) && (
                                        <span className="db-task-meta">
                                            {t.estimated_minutes > 0 && <span>{fmtMins(t.estimated_minutes)}</span>}
                                            {t.due_at && <span>Due {fmtTime(new Date(t.due_at))}</span>}
                                        </span>
                                    )}
                                </span>
                                <button type="button" className="db-icon-btn" onClick={(e) => { e.stopPropagation(); onFocus(t); }} aria-label={`Start focus on "${t.title}"`}><Play size={14} /></button>
                            </div>
                        </SwipeRow>
                    ))}
                </div>
            )}

            {showPicker ? (
                <div className="db-pick">
                    <p className="db-pick-lead">{open.length === 0 && done === 0 ? 'Pick up to 3 things that would make today count.' : 'Add one more?'}</p>
                    {suggestions.length === 0 ? (
                        <p className="db-empty">No open tasks. <button type="button" className="db-link" onClick={onOpenTasks}>Add some in Tasks</button> or use quick capture below.</p>
                    ) : (
                        <ul className="db-list">
                            {suggestions.map((t) => (
                                <li key={t.id} className="db-suggest">
                                    <button type="button" className="db-suggest-btn" onClick={() => onPick(t)} disabled={open.length >= 5}>
                                        <Plus size={14} /><span>{t.title}</span>
                                        {t.due_at && <em>{new Date(t.due_at) < new Date() ? 'overdue' : `due ${new Date(t.due_at).toDateString() === new Date().toDateString() ? 'today' : new Date(t.due_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`}</em>}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                    {open.length > 0 && <button type="button" className="db-link" onClick={() => setPickerOpen(false)}>Done picking</button>}
                </div>
            ) : (
                open.length < 3 && suggestions.length > 0 && <button type="button" className="db-link" onClick={() => setPickerOpen(true)}><Plus size={13} /> Add to today</button>
            )}
        </div>
    );
}
