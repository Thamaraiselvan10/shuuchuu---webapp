import React, { useCallback, useEffect, useState } from 'react';
import { Check, BookOpen, Wind, Pencil, Moon } from 'lucide-react';
import Modal from '../Modal';
import { useToast } from '../../context/ToastContext';
import { eveningRoutine } from '../../services/eveningRoutine';
import { markDayClosed } from '../../services/dayRitual';
import { dayKey } from '../../utils/taskInsights';
import { draftFrom, stepsDone } from '../../utils/eveningRoutine';

/*
 * Wind-down evening routine (WELL-4, WELL-5): close open loops, then calm down.
 * 1. Tomorrow's top 3 (saved once, edited in place)  2. Evening review (Diary)  3. 4-7-8 breathing.
 * Progress is remembered for the day, so leaving for the Diary and coming back picks up where you were.
 * Finishing counts as Close your day (XP and badges only, never coins).
 */
const EveningRoutine = ({ isOpen, onClose, tasks, addTask, updateTask, breathedToday, onReview, onBreathe }) => {
    const { showToast } = useToast();
    const [rs, setRs] = useState(() => eveningRoutine.load());
    const [reviewedNow, setReviewedNow] = useState(false);
    const [editing, setEditing] = useState(false);
    const [items, setItems] = useState(['', '', '']);
    const [busy, setBusy] = useState(false);

    // Load today's progress each time the sheet opens, and follow changes from another device.
    useEffect(() => {
        if (!isOpen) return undefined;
        const fresh = eveningRoutine.load();
        setRs(fresh);
        setEditing(false);
        setItems(draftFrom(fresh.titles));
        let alive = true;
        eveningRoutine.reviewedToday().then(v => { if (alive) setReviewedNow(v); }).catch(() => {});
        const off = eveningRoutine.subscribe(() => setRs(eveningRoutine.load()));
        return () => { alive = false; off(); };
    }, [isOpen]);

    const reviewed = rs.reviewed || reviewedNow;
    const breathed = rs.breathed || Boolean(breathedToday);
    const planned = rs.taskIds.length > 0;
    const showForm = !planned || editing;
    const filled = items.map(s => s.trim()).filter(Boolean);

    // Remember ticks that were derived from the Diary and the wellness log.
    useEffect(() => {
        if (!isOpen || rs.day !== dayKey()) return;
        if (reviewed !== rs.reviewed || breathed !== rs.breathed) {
            const next = { ...rs, reviewed, breathed };
            eveningRoutine.save(next);
            setRs(next);
        }
    }, [isOpen, reviewed, breathed, rs]);

    const savePlan = useCallback(async () => {
        if (!filled.length || busy) return;
        setBusy(true);
        try {
            const next = await eveningRoutine.plan(rs, filled, { tasks, addTask, updateTask });
            setRs(next);
            setEditing(false);
            showToast(planned ? 'Tomorrow\'s list updated' : `${filled.length} thing${filled.length === 1 ? '' : 's'} saved for tomorrow`, 'success');
        } catch {
            showToast('Could not save your list. Try again.', 'error');
        } finally { setBusy(false); }
    }, [filled, busy, rs, tasks, addTask, updateTask, planned, showToast]);

    const finish = () => {
        const next = { ...rs, reviewed, breathed, doneAt: new Date().toISOString() };
        eveningRoutine.save(next);
        setRs(next);
        markDayClosed(dayKey());
        showToast('Day closed. Rest well.', 'success');
    };

    const done = stepsDone(rs, { reviewed, breathed });

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Evening routine" maxWidth="520px">
            <div className="gl-form wl-evening">
                {rs.doneAt ? (
                    <div className="wl-ev-summary" data-testid="evening-summary">
                        <Moon size={16} />
                        <div>
                            <strong>Day closed.</strong>
                            {planned ? <span> Tomorrow: {rs.titles.join(' · ')}</span> : <span> Rest well.</span>}
                        </div>
                    </div>
                ) : (
                    <p className="gl-lead">Three small steps to close the day, so your mind can rest. <span className="wl-ev-count">{done} of 3 done</span></p>
                )}

                <section className={`wl-ev-step ${planned ? 'is-done' : ''}`}>
                    <span className="wl-ev-num">{planned ? <Check size={14} strokeWidth={3} /> : 1}</span>
                    <div>
                        <strong>Tomorrow's top 3</strong>
                        {showForm ? (
                            <>
                                <p className="gl-hint">Writing them down means you don't have to keep remembering them tonight.</p>
                                {items.map((v, i) => (
                                    <input key={i} className="gl-input" value={v} placeholder={i === 0 ? 'The most important thing tomorrow' : 'And…'}
                                        aria-label={`Top ${i + 1} for tomorrow`}
                                        onChange={(e) => setItems(items.map((x, j) => (j === i ? e.target.value : x)))} maxLength={120} />
                                ))}
                                <div className="wl-ev-row">
                                    <button type="button" className="tk-btn tk-btn-soft" disabled={!filled.length || busy} onClick={savePlan}>{planned ? 'Update the list' : 'Save for tomorrow'}</button>
                                    {planned && <button type="button" className="tk-btn tk-btn-ghost" onClick={() => { setEditing(false); setItems(draftFrom(rs.titles)); }}>Cancel</button>}
                                </div>
                            </>
                        ) : (
                            <>
                                <ol className="wl-ev-list" data-testid="evening-saved">
                                    {rs.titles.map((t, i) => <li key={rs.taskIds[i] || i}>{t}</li>)}
                                </ol>
                                <p className="gl-hint">Saved in Tasks as tomorrow's focus. You'll see them in Today's Focus tomorrow morning.</p>
                                <button type="button" className="tk-btn tk-btn-ghost" onClick={() => { setItems(draftFrom(rs.titles)); setEditing(true); }}><Pencil size={14} /> Edit</button>
                            </>
                        )}
                    </div>
                </section>

                <section className={`wl-ev-step ${reviewed ? 'is-done' : ''}`}>
                    <span className="wl-ev-num">{reviewed ? <Check size={14} strokeWidth={3} /> : 2}</span>
                    <div>
                        <strong>Evening review</strong>
                        <p className="gl-hint">{reviewed ? 'Written for tonight. You can add more any time.' : 'What went well, what you learned, one thing for tomorrow.'}</p>
                        <button type="button" className="tk-btn tk-btn-ghost" onClick={onReview}><BookOpen size={14} /> {reviewed ? 'Open tonight\'s entry' : 'Open in Diary'}</button>
                    </div>
                </section>

                <section className={`wl-ev-step ${breathed ? 'is-done' : ''}`}>
                    <span className="wl-ev-num">{breathed ? <Check size={14} strokeWidth={3} /> : 3}</span>
                    <div>
                        <strong>4-7-8 breathing</strong>
                        <p className="gl-hint">Two minutes. A long exhale tells your body it's safe to slow down.</p>
                        <button type="button" className="tk-btn tk-btn-ghost" onClick={onBreathe}><Wind size={14} /> {breathed ? 'Breathe again' : 'Breathe'}</button>
                    </div>
                </section>

                {!rs.doneAt && (
                    <div className="wl-ev-row">
                        <button type="button" className="tk-btn tk-btn-primary" disabled={done === 0 || editing} onClick={finish}><Moon size={14} /> Finish for tonight</button>
                    </div>
                )}
            </div>
        </Modal>
    );
};

export default EveningRoutine;
