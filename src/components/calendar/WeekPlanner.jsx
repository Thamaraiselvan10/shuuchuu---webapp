import React, { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Check } from '../icons';
import Modal from '../Modal';
import { fmtDuration, fmtRange } from '../../utils/calendarInsights';
import { Emoji } from '../icons/Emoji';

const MAX_ROCKS = 3;

/*
 * Weekly planning ritual (big rocks first):
 * 1. Look back  2. Pick up to 3 big rocks  3. Place them in free time (Find a time), then apply.
 */
const WeekPlanner = ({ isOpen, onClose, lookBack, candidates, placeAll, onApply }) => {
    const [step, setStep] = useState(0);
    const [picked, setPicked] = useState([]);
    const [placements, setPlacements] = useState([]);

    useEffect(() => {
        if (!isOpen) return;
        setStep(0);
        setPicked([]);
        setPlacements([]);
    }, [isOpen]);

    const toggle = (c) => setPicked(prev => (
        prev.some(p => p.key === c.key) ? prev.filter(p => p.key !== c.key)
            : prev.length >= MAX_ROCKS ? prev : [...prev, c]
    ));

    const goPlace = () => {
        setPlacements(placeAll(picked));
        setStep(2);
    };

    const placedCount = useMemo(() => placements.filter(p => p.slot).length, [placements]);

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Plan your week" maxWidth="560px">
            <div className="gl-wiz cl-planner">
                <ol className="gl-wiz-steps">
                    {['Look back', 'Big rocks', 'Place them'].map((s, i) => (
                        <li key={s}><span className={`gl-wiz-step ${i === step ? 'is-on' : ''} ${i < step ? 'is-done' : ''}`}><span className="gl-wiz-num">{i + 1}</span>{s}</span></li>
                    ))}
                </ol>

                {step === 0 && (
                    <div className="gl-wiz-body">
                        <p className="gl-lead">Last week, you:</p>
                        <div className="cl-lookback">
                            <div><strong>{lookBack.tasksDone}</strong><span>tasks done</span></div>
                            <div><strong>{fmtDuration(lookBack.focusMinutes || 0)}</strong><span>focused</span></div>
                            <div><strong>{lookBack.stepsDone}</strong><span>goal steps</span></div>
                        </div>
                        <p className="gl-hint">
                            {lookBack.tasksDone + lookBack.stepsDone === 0
                                ? 'A quiet week. That happens. This one is a fresh start.'
                                : 'That counts. Now give this week\'s important things a time before the small stuff fills it.'}
                        </p>
                    </div>
                )}

                {step === 1 && (
                    <div className="gl-wiz-body">
                        <p className="gl-lead">What are the <strong>up to 3</strong> things that would make this week a good one?</p>
                        {candidates.length === 0 ? (
                            <p className="gl-hint">No open goal steps or tasks to plan. Add some in Goals or Tasks, then come back.</p>
                        ) : (
                            <ul className="cl-rocks">
                                {candidates.map(c => {
                                    const on = picked.some(p => p.key === c.key);
                                    return (
                                        <li key={c.key}>
                                            <button type="button" className={`cl-rock gl-c-${c.color || 'blue'} ${on ? 'is-on' : ''}`} onClick={() => toggle(c)}
                                                disabled={!on && picked.length >= MAX_ROCKS} aria-pressed={on}>
                                                <span className="cl-rock-check">{on && <Check size={12} strokeWidth={3} />}</span>
                                                <span className="cl-rock-text">
                                                    <strong>{c.emoji ? <><Emoji e={c.emoji} />{' '}</> : null}{c.title}</strong>
                                                    <em>{c.meta}{c.minutes ? ` · ${fmtDuration(c.minutes)}` : ''}</em>
                                                </span>
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                        <p className="gl-hint">{picked.length}/{MAX_ROCKS} picked. Fewer is fine.</p>
                    </div>
                )}

                {step === 2 && (
                    <div className="gl-wiz-body">
                        <p className="gl-lead">Here's where they fit in your free time:</p>
                        <ul className="cl-place">
                            {placements.map(p => (
                                <li key={p.rock.key} className={`gl-c-${p.rock.color || 'blue'}`}>
                                    <strong>{p.rock.emoji ? <><Emoji e={p.rock.emoji} />{' '}</> : null}{p.rock.title}</strong>
                                    <span>{p.slot ? `${format(p.slot.start, 'EEEE, MMM d')} · ${fmtRange(p.slot.start, p.slot.end)}` : 'No free slot in the next two weeks. Plan it by hand.'}</span>
                                </li>
                            ))}
                        </ul>
                        <p className="gl-hint">You can drag any of them somewhere else afterwards.</p>
                    </div>
                )}

                <div className="gl-wiz-foot">
                    {step > 0 ? <button type="button" className="tk-btn tk-btn-quiet" onClick={() => setStep(step - 1)}>Back</button> : <span />}
                    <div className="gl-wiz-foot-right">
                        {step === 0 && <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" onClick={() => setStep(1)}>Next</button>}
                        {step === 1 && <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" disabled={picked.length === 0} onClick={goPlace}>Find times</button>}
                        {step === 2 && (
                            <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" disabled={placedCount === 0}
                                onClick={async () => { await onApply(placements.filter(p => p.slot)); onClose(); }}>
                                Put them on my calendar
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </Modal>
    );
};

export default WeekPlanner;
