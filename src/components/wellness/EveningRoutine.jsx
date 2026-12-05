import React, { useEffect, useState } from 'react';
import { Check, BookOpen, Wind } from 'lucide-react';
import Modal from '../Modal';

/*
 * Wind-down evening routine (WELL-4): close open loops, then calm down.
 * 1. Tomorrow's top 3 (go to Tasks as tomorrow's focus)  2. Evening review (Diary)  3. 4-7-8 breathing.
 */
const EveningRoutine = ({ isOpen, onClose, onPlan, onReview, onBreathe }) => {
    const [items, setItems] = useState(['', '', '']);
    const [planned, setPlanned] = useState(false);
    useEffect(() => { if (isOpen) { setItems(['', '', '']); setPlanned(false); } }, [isOpen]);
    const filled = items.map(s => s.trim()).filter(Boolean);

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Evening routine" maxWidth="520px">
            <div className="gl-form wl-evening">
                <p className="gl-lead">Three small steps to close the day, so your mind can rest.</p>

                <section className={`wl-ev-step ${planned ? 'is-done' : ''}`}>
                    <span className="wl-ev-num">{planned ? <Check size={14} strokeWidth={3} /> : 1}</span>
                    <div>
                        <strong>Tomorrow's top 3</strong>
                        <p className="gl-hint">Writing them down means you don't have to keep remembering them tonight.</p>
                        {planned ? (
                            <p className="gl-hint">Saved. They'll be in Today's Focus tomorrow morning.</p>
                        ) : (
                            <>
                                {items.map((v, i) => (
                                    <input key={i} className="gl-input" value={v} placeholder={i === 0 ? 'The most important thing tomorrow' : 'And…'}
                                        onChange={(e) => setItems(items.map((x, j) => (j === i ? e.target.value : x)))} maxLength={120} />
                                ))}
                                <button type="button" className="tk-btn tk-btn-soft" disabled={!filled.length} onClick={async () => { await onPlan(filled); setPlanned(true); }}>Save for tomorrow</button>
                            </>
                        )}
                    </div>
                </section>

                <section className="wl-ev-step">
                    <span className="wl-ev-num">2</span>
                    <div>
                        <strong>Evening review</strong>
                        <p className="gl-hint">What went well, what you learned, one thing for tomorrow.</p>
                        <button type="button" className="tk-btn tk-btn-ghost" onClick={onReview}><BookOpen size={14} /> Open in Diary</button>
                    </div>
                </section>

                <section className="wl-ev-step">
                    <span className="wl-ev-num">3</span>
                    <div>
                        <strong>4-7-8 breathing</strong>
                        <p className="gl-hint">Two minutes. A long exhale tells your body it's safe to slow down.</p>
                        <button type="button" className="tk-btn tk-btn-ghost" onClick={onBreathe}><Wind size={14} /> Breathe</button>
                    </div>
                </section>
            </div>
        </Modal>
    );
};

export default EveningRoutine;
