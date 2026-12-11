import React, { useEffect, useMemo, useRef, useState } from 'react';
import { addDays, format, parseISO, isValid, differenceInCalendarDays } from 'date-fns';
import { Sparkles, Users, User, X, Plus } from '../icons';
import Modal from '../Modal';
import DateTimePicker from '../DateTimePicker';
import { GOAL_COLORS, GOAL_EMOJIS, HORIZONS } from '../../utils/goalInsights';
import { useGrove } from '../../context/GroveContext';
import { Emoji } from '../icons/Emoji';

/*
 * New goal in three short steps (What -> Why & when -> First milestones).
 * Editing uses the same screens with free navigation and no milestone step.
 * Psychology: purpose first ("why"), a concrete horizon, and chunking into
 * milestones right away so the goal never sits as one big blob.
 */

const toInputDate = (iso) => {
    if (!iso) return '';
    const d = parseISO(iso);
    return isValid(d) ? format(d, 'yyyy-MM-dd') : '';
};

const STEPS_NEW = ['What', 'Why & when', 'Milestones'];
const STEPS_EDIT = ['What', 'Why & when'];

const GoalWizard = ({ isOpen, onClose, onSave, initialData = null, areas = [] }) => {
    const editing = Boolean(initialData);
    const grove = useGrove();
    // SOC-10: "With friends" only exists when Grove is on and set up; it needs the network to start (everything else works offline).
    const groveReady = grove.available && grove.enabled && Boolean(grove.me);
    const offline = grove.status.state === 'offline';
    const [withFriends, setWithFriends] = useState(false);
    const steps = editing ? STEPS_EDIT : STEPS_NEW;

    const [step, setStep] = useState(0);
    const [title, setTitle] = useState('');
    const [emoji, setEmoji] = useState('🎯');
    const [color, setColor] = useState('blue');
    const [area, setArea] = useState('');
    const [why, setWhy] = useState('');
    const [date, setDate] = useState('');
    const [horizon, setHorizon] = useState(null);
    const [milestones, setMilestones] = useState([]);
    const [msDraft, setMsDraft] = useState('');
    const [saving, setSaving] = useState(false);
    const titleRef = useRef(null);

    useEffect(() => {
        if (!isOpen) return;
        setStep(0);
        setSaving(false);
        setTitle(initialData?.title || '');
        setEmoji(initialData?.emoji || '🎯');
        setColor(initialData?.color || 'blue');
        setArea(initialData?.category || '');
        setWhy(initialData?.why || '');
        setDate(toInputDate(initialData?.deadline));
        setHorizon(null);
        setMilestones([]);
        setMsDraft('');
        setWithFriends(false);
    }, [isOpen, initialData]);

    useEffect(() => {
        if (isOpen && step === 0) setTimeout(() => titleRef.current?.focus(), 30);
    }, [isOpen, step]);

    const pickHorizon = (h) => {
        setHorizon(h.id);
        setDate(format(addDays(new Date(), h.days), 'yyyy-MM-dd'));
    };

    const datePreview = useMemo(() => {
        if (!date) return 'No target date. You can add one later.';
        const d = parseISO(date);
        if (!isValid(d)) return '';
        const days = differenceInCalendarDays(d, new Date());
        const rel = days < 0 ? 'in the past' : days < 60 ? `in ${Math.max(days, 0)} days` : `in about ${Math.round(days / 30.4)} months`;
        return `Target: ${format(d, 'EEEE, MMM d, yyyy')} (${rel})`;
    }, [date]);

    const addMilestone = () => {
        const t = msDraft.trim();
        if (!t) return;
        setMilestones(prev => [...prev, t]);
        setMsDraft('');
    };

    const canNext = title.trim().length > 0;
    const isLast = step === steps.length - 1;

    const save = async () => {
        if (!canNext || saving) return;
        setSaving(true);
        const pending = msDraft.trim() ? [...milestones, msDraft.trim()] : milestones;
        try {
            await onSave({
                title: title.trim(),
                emoji,
                color,
                category: area.trim(),
                why: why.trim(),
                deadline: date ? new Date(`${date}T12:00:00`).toISOString() : null,
            }, editing ? [] : pending, { withFriends: !editing && groveReady && !offline && withFriends });
            onClose();
        } finally {
            setSaving(false);
        }
    };

    const onKeyDown = (e) => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            save();
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={editing ? 'Edit goal' : 'New goal'} maxWidth="580px">
            <div className={`gl-wiz gl-c-${color}`} onKeyDown={onKeyDown}>
                <ol className="gl-wiz-steps">
                    {steps.map((s, i) => (
                        <li key={s}>
                            <button
                                type="button"
                                className={`gl-wiz-step ${i === step ? 'is-on' : ''} ${i < step ? 'is-done' : ''}`}
                                onClick={() => (editing || i < step || canNext) && setStep(i)}
                                disabled={!editing && i > step && !canNext}
                            >
                                <span className="gl-wiz-num">{i + 1}</span>{s}
                            </button>
                        </li>
                    ))}
                </ol>

                {step === 0 && (
                    <div className="gl-wiz-body">
                        <div className="gl-wiz-titlerow">
                            <span className="gl-wiz-emoji" aria-hidden="true"><Emoji e={emoji} /></span>
                            <input
                                ref={titleRef}
                                className="gl-wiz-title"
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey && canNext && !isLast) setStep(1); }}
                                placeholder="What do you want to achieve?"
                                maxLength={120}
                                aria-label="Goal title"
                            />
                        </div>
                        <p className="gl-hint">Make it something you'd be proud to finish. "Launch my portfolio site", "Run a 10K".</p>

                        <div className="gl-field">
                            <span className="gl-label">Icon</span>
                            <div className="gl-emoji-grid">
                                {GOAL_EMOJIS.map(e => (
                                    <button key={e} type="button" className={`gl-emoji ${emoji === e ? 'is-on' : ''}`} onClick={() => setEmoji(e)} aria-label="Choose icon"><Emoji e={e} /></button>
                                ))}
                            </div>
                        </div>

                        <div className="gl-field">
                            <span className="gl-label">Color</span>
                            <div className="gl-swatches">
                                {GOAL_COLORS.map(c => (
                                    <button key={c} type="button" className={`gl-swatch gl-c-${c} ${color === c ? 'is-on' : ''}`} onClick={() => setColor(c)} aria-label={`Color ${c}`} />
                                ))}
                            </div>
                        </div>

                        {groveReady && !editing && (
                            <div className="gl-field">
                                <span className="gl-label">Who's in it</span>
                                <div className="gl-seg" role="radiogroup" aria-label="Who's in it">
                                    <button type="button" role="radio" aria-checked={!withFriends} className={`gl-seg-btn ${!withFriends ? 'is-on' : ''}`} onClick={() => setWithFriends(false)}><User size={14} /> Just me</button>
                                    <button
                                        type="button" role="radio" aria-checked={withFriends} className={`gl-seg-btn ${withFriends ? 'is-on' : ''}`}
                                        disabled={offline} title={offline ? "You're offline. Sharing needs the network." : undefined}
                                        onClick={() => setWithFriends(true)}
                                    >
                                        <Users size={14} /> With friends
                                    </button>
                                </div>
                                {withFriends && <p className="gl-hint">After you create it, you pick the friends to invite. Milestones, steps, "why" and the logbook are visible to them. Your notes, tasks and uploaded cover stay on this PC.</p>}
                            </div>
                        )}

                        <div className="gl-field">
                            <span className="gl-label">Area <em>(optional)</em></span>
                            <div className="gl-area">
                                {areas.filter(Boolean).map(a => (
                                    <button key={a} type="button" className={`gl-chip ${area === a ? 'is-on' : ''}`} onClick={() => setArea(area === a ? '' : a)}>{a}</button>
                                ))}
                                <input className="gl-input gl-area-input" value={area} onChange={(e) => setArea(e.target.value)} placeholder="Career, Health, Side project…" maxLength={40} />
                            </div>
                        </div>
                    </div>
                )}

                {step === 1 && (
                    <div className="gl-wiz-body">
                        <div className="gl-field">
                            <label className="gl-label" htmlFor="gl-why">Why does this matter to you?</label>
                            <textarea
                                id="gl-why"
                                className="gl-input"
                                rows={3}
                                value={why}
                                onChange={(e) => setWhy(e.target.value)}
                                placeholder="So I can… / Because…"
                                maxLength={200}
                                autoFocus
                            />
                            <p className="gl-hint">Goals with a reason survive the boring middle. You'll see this line every time you open the goal.</p>
                        </div>

                        <div className="gl-field">
                            <span className="gl-label">When do you want it done?</span>
                            <div className="gl-area">
                                {HORIZONS.map(h => (
                                    <button key={h.id} type="button" className={`gl-chip ${horizon === h.id ? 'is-on' : ''}`} onClick={() => pickHorizon(h)}>{h.label}</button>
                                ))}
                                <button type="button" className={`gl-chip ${!date ? 'is-on' : ''}`} onClick={() => { setDate(''); setHorizon(null); }}>No date</button>
                                <DateTimePicker
                                    mode="date"
                                    className="gl-date"
                                    value={date}
                                    onChange={(v) => { setDate(v); setHorizon(null); }}
                                    ariaLabel="Pick a date"
                                    placeholder="Pick a date"
                                />
                            </div>
                            <p className="gl-hint">{datePreview}</p>
                        </div>
                    </div>
                )}

                {step === 2 && !editing && (
                    <div className="gl-wiz-body">
                        <p className="gl-lead">Break it into a few milestones. Big goals feel doable in chunks.</p>
                        <ol className="gl-ms-draft">
                            {milestones.map((m, i) => (
                                <li key={`${m}-${i}`}>
                                    <span className="gl-ms-num">{i + 1}</span>
                                    <span className="gl-ms-text">{m}</span>
                                    <button type="button" className="tk-icon-btn" aria-label={`Remove ${m}`} onClick={() => setMilestones(prev => prev.filter((_, j) => j !== i))}><X size={14} /></button>
                                </li>
                            ))}
                        </ol>
                        <div className="gl-ms-add">
                            <span className="gl-ms-num">{milestones.length + 1}</span>
                            <input
                                className="gl-input"
                                value={msDraft}
                                onChange={(e) => setMsDraft(e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); addMilestone(); } }}
                                placeholder={milestones.length === 0 ? 'First milestone, e.g. "Finish the design"' : 'Next milestone, press Enter'}
                                maxLength={100}
                                autoFocus
                            />
                            <button type="button" className="tk-icon-btn" onClick={addMilestone} aria-label="Add milestone"><Plus size={16} /></button>
                        </div>
                        <p className="gl-hint">{milestones.length >= 3 && milestones.length <= 6 ? 'Nice shape. 3 to 6 milestones is a good size.' : 'Optional. 3 to 6 milestones works well. You can add them later.'}</p>
                        <button type="button" className="tk-btn tk-btn-ghost gl-ai-btn" disabled title="The AI planner arrives with GOAL-1">
                            <Sparkles size={15} /> Plan with AI <span className="gl-soon">Soon</span>
                        </button>
                    </div>
                )}

                <div className="gl-wiz-foot">
                    {step > 0 && !editing ? (
                        <button type="button" className="tk-btn tk-btn-quiet" onClick={() => setStep(step - 1)}>Back</button>
                    ) : <span />}
                    <div className="gl-wiz-foot-right">
                        <span className="gl-kbd-hint">Ctrl + Enter saves</span>
                        {isLast || editing ? (
                            <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" disabled={!canNext || saving} onClick={save}>
                                {editing ? 'Save' : 'Create goal'}
                            </button>
                        ) : (
                            <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" disabled={!canNext} onClick={() => setStep(step + 1)}>
                                Next
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </Modal>
    );
};

export default GoalWizard;
