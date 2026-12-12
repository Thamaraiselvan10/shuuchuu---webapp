import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, Sprout, RefreshCcw, BookOpen, Minus, Plus } from '../icons';
import Modal from '../Modal';
import { useGoals } from '../../context/GoalsContext';
import { goalStatus } from '../../utils/goalInsights';
import { HABIT_COLORS, TIME_OF_DAY, WEEKDAYS, cueSentence, scheduleLabel } from '../../utils/habitInsights';
import { ANCHORS, LIBRARY, identitySuggestions, replacementIdeas } from '../../data/habitLibrary';
import { Emoji } from '../icons/Emoji';
import { useConfirm } from '../../context/ConfirmContext';

/*
 * Habit builder (HABIT-2 manual version, HABIT-3 offline path, HABIT-4).
 * Good habit:  Identity -> Habit (tiny version) -> Cue -> Schedule -> Review
 * Bad habit:   Urge -> Replacement -> Schedule -> Review   (only the good habit is saved, D-10)
 * Library:     pick a template, then personalise from the Cue step.
 */

const EMOJIS = ['📚', '🧘', '💧', '🏃', '🚶', '✍️', '🗣️', '🧹', '💰', '😴', '💪', '📞', '🎸', '🥗', '🌱', '🧠', '🎨', '🙏'];

const GOOD_STEPS = ['Identity', 'Habit', 'Cue', 'Schedule', 'Review'];
const BAD_STEPS = ['Urge', 'Replacement', 'Schedule', 'Review'];

const to12h = (hhmm) => {
    const [h, m] = hhmm.split(':').map(Number);
    if (Number.isNaN(h)) return hhmm;
    const ap = h >= 12 ? 'PM' : 'AM';
    return `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, '0')} ${ap}`;
};
const timeOfDayFor = (hhmm) => {
    const h = Number(hhmm.split(':')[0]);
    if (Number.isNaN(h)) return 'anytime';
    return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
};

const empty = {
    emoji: '🌱', color: 'teal', title: '', tiny: '', full: '', identity: '',
    cueType: 'after', cue: '', time: '07:00', place: '',
    scheduleType: 'daily', days: new Set([1, 2, 3, 4, 5]), target: 3, timeOfDay: 'anytime', goalId: '',
};

const fromHabit = (h) => ({
    emoji: h.emoji || '🌱',
    color: h.color || 'teal',
    title: h.title || '',
    tiny: h.tiny_version || '',
    full: h.full_version || '',
    identity: h.identity || '',
    cueType: h.cue_type || 'after',
    cue: h.cue_type === 'time' ? '' : (h.cue || ''),
    time: '07:00',
    place: h.place || '',
    scheduleType: h.schedule_type || 'daily',
    days: new Set(String(h.schedule_days || '1,2,3,4,5').split(',').filter(Boolean).map(Number)),
    target: Number(h.weekly_target) || 3,
    timeOfDay: h.time_of_day || 'anytime',
    goalId: h.goal_id || '',
    timeLabel: h.cue_type === 'time' ? h.cue : '',
});

/** SOC-8: an invite's look -> the form. Title, tiny version, schedule (and icon, color) come from the friend; cue, place and identity stay empty for this person. */
const fromInvite = (inv) => {
    const d = inv?.data || {};
    const type = ['daily', 'weekdays', 'weekly'].includes(d.scheduleType) ? d.scheduleType : 'daily';
    return {
        ...empty,
        emoji: d.emoji || '🌱', color: d.color || 'teal', title: inv?.title || '', tiny: d.tiny || inv?.title || '',
        scheduleType: type,
        days: type === 'weekdays' ? new Set(String(d.scheduleDays || '').split(',').filter(Boolean).map(Number)) : empty.days,
        target: Number(d.weeklyTarget) || 3,
    };
};

const DRAFT_KEY = 'habit_builder_draft';
const readDraft = () => { try { const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); return d && d.f && d.path ? d : null; } catch { return null; } };
const writeDraft = (d) => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch { /* no storage */ } };
const clearDraft = () => { try { localStorage.removeItem(DRAFT_KEY); } catch { /* no storage */ } };

const HabitBuilder = ({ isOpen, onClose, onSave, initialData = null, otherHabits = [], onOpenIntro, invite = null, onLinkExisting, onDeclineInvite }) => {
    const { goals } = useGoals();
    const editing = Boolean(initialData);
    const confirm = useConfirm();
    const [restored, setRestored] = useState(false);
    const [showAllLib, setShowAllLib] = useState(false);
    const [path, setPath] = useState(null);     // null (start) | good | bad
    const [step, setStep] = useState(0);
    const [f, setF] = useState(empty);
    const [urgeOther, setUrgeOther] = useState('');
    const [saving, setSaving] = useState(false);
    const [moreIdeas, setMoreIdeas] = useState(false);
    const [linkId, setLinkId] = useState('');
    const inviteRef = useRef(invite);
    inviteRef.current = invite;
    const inviteId = invite?.itemId || null;

    useEffect(() => {
        if (!isOpen) return;
        setSaving(false);
        setUrgeOther('');
        setMoreIdeas(false);
        setLinkId('');
        if (inviteRef.current && !initialData) {
            // Accepting an invite: the friend's title, tiny version and schedule are filled in; the person sets their own cue, place and identity.
            setF(fromInvite(inviteRef.current));
            setPath('good');
            setStep(2);
        } else if (initialData) {
            setF(fromHabit(initialData));
            setPath(initialData.cue_type === 'urge' ? 'bad' : 'good');
            setStep(0);
        } else {
            const d = readDraft();
            if (d) {
                // A saved draft comes back where the person left it.
                setF({ ...empty, ...d.f, days: new Set(d.f.days || []) });
                setPath(d.path);
                setStep(Math.min(d.step || 0, (d.path === 'bad' ? BAD_STEPS : GOOD_STEPS).length - 1));
                setRestored(true);
            } else {
                setF(empty);
                setPath(null);
                setStep(0);
            }
        }
        if (initialData || inviteRef.current) setRestored(false);
    }, [isOpen, initialData, inviteId]);

    const set = (patch) => setF(prev => ({ ...prev, ...patch }));
    const steps = path === 'bad' ? BAD_STEPS : GOOD_STEPS;
    const current = steps[step];

    const activeGoals = useMemo(() => goals.filter(g => goalStatus(g) === 'active'), [goals]);
    const anchors = useMemo(() => {
        const mine = otherHabits
            .filter(h => h.id !== initialData?.id && h.status === 'active')
            .map(h => (h.tiny_version || h.title || '').trim())
            .filter(Boolean)
            .map(t => t[0].toLowerCase() + t.slice(1));
        return [...new Set([...mine, ...ANCHORS])];
    }, [otherHabits, initialData]);

    // HABIT-7: the identity chips that fit the habit being built come first; the rest sit behind "More ideas".
    const idChips = useMemo(
        () => identitySuggestions(`${f.title} ${f.tiny} ${f.full}`),
        [f.title, f.tiny, f.full],
    );
    // A chosen idea that sits behind "More ideas" (a starter habit's identity) is shown, not hidden.
    useEffect(() => {
        if (current === 'Identity' && idChips.more.includes(f.identity)) setMoreIdeas(true);
    }, [current, idChips, f.identity]);

    const draftHabit = {
        title: f.title, tiny_version: f.tiny, cue_type: f.cueType,
        cue: f.cueType === 'time' ? (f.timeLabel || to12h(f.time)) : f.cue, place: f.place,
    };
    const sentence = cueSentence(draftHabit);
    const scheduleText = scheduleLabel({ schedule_type: f.scheduleType, schedule_days: [...f.days].join(','), weekly_target: f.target });

    const canGo = (() => {
        if (current === 'Habit') return f.title.trim() && f.tiny.trim();
        if (current === 'Urge') return f.cue.trim();
        if (current === 'Replacement') return f.title.trim();
        if (current === 'Cue') return f.cueType === 'time' || f.cue.trim();
        if (current === 'Schedule') return f.scheduleType !== 'weekdays' || f.days.size > 0;
        return true;
    })();
    // Why Next/Save is off, in plain words (shown beside the button).
    const why = (() => {
        if (current === 'Habit') return !f.title.trim() ? 'Name your habit to continue' : !f.tiny.trim() ? 'Add its two-minute version to continue' : '';
        if (current === 'Urge') return f.cue.trim() ? '' : 'Say what the urge is to continue';
        if (current === 'Replacement') return f.title.trim() ? '' : 'Name the habit you will do instead';
        if (current === 'Cue') return canGo ? '' : 'Pick when it happens to continue';
        if (current === 'Schedule') return canGo ? '' : 'Pick at least one day';
        return '';
    })();
    const canSave = f.title.trim() && (path === 'bad' ? f.cue.trim() : true);

    const pickLibrary = (t) => {
        setF({
            ...empty,
            emoji: t.emoji, color: t.color, title: t.title, tiny: t.tiny, full: t.full,
            identity: t.identity, cue: t.cue, timeOfDay: t.time,
        });
        setPath('good');
        setStep(2); // straight to Cue: make it yours
    };

    const save = async () => {
        if (!canSave || saving) return;
        setSaving(true);
        const isBad = path === 'bad';
        try {
            const res = await onSave({
                title: f.title.trim(),
                emoji: f.emoji,
                color: f.color,
                identity: f.identity.trim() || null,
                tiny_version: (f.tiny || f.title).trim(),
                full_version: f.full.trim() || null,
                cue_type: isBad ? 'urge' : f.cueType,
                cue: isBad ? f.cue.trim() : (f.cueType === 'time' ? (f.timeLabel || to12h(f.time)) : f.cue.trim()) || null,
                place: f.place.trim() || null,
                schedule_type: f.scheduleType,
                schedule_days: f.scheduleType === 'weekdays' ? [...f.days].sort().join(',') : null,
                weekly_target: f.scheduleType === 'weekly' ? f.target : null,
                time_of_day: f.timeOfDay,
                goal_id: f.goalId || null,
                is_replacement: isBad ? 1 : 0,
            });
            if (res !== false) { if (!editing && !invite) clearDraft(); onClose(); } // false = the caller says it did not work (an invite that could not be accepted): stay open
        } finally {
            setSaving(false);
        }
    };

    const next = () => {
        if (!canGo) return;
        if (step < steps.length - 1) setStep(step + 1);
        else save();
    };

    // Closing by accident (outside click, Esc) must not lose a half-built habit: offer to keep it as a draft.
    const touched = !editing && !invite && path !== null && [f.title, f.tiny, f.full, f.cue, f.place, f.identity].some(v => String(v || '').trim());
    const startFresh = () => { clearDraft(); setF(empty); setPath(null); setStep(0); setRestored(false); };
    const requestClose = async () => {
        if (!touched || saving) { onClose(); return; }
        let discard = false;
        const keep = await confirm({
            title: 'Save this habit as a draft?',
            body: 'You can pick up right where you stopped next time you tap New habit.',
            confirmLabel: 'Save draft',
            cancelLabel: 'Keep editing',
            alternative: { label: 'Discard', onSelect: () => { discard = true; } },
        });
        if (keep) { writeDraft({ f: { ...f, days: [...f.days] }, path, step }); onClose(); } else if (discard) { clearDraft(); onClose(); }
    };

    const title = editing ? 'Edit habit' : invite ? 'Join a habit buddy' : path === 'bad' ? 'Break a bad habit' : 'New habit';
    const linkable = otherHabits.filter(h => h.status === 'active' && !h.shared_habit_id);
    const joining = invite && !editing;
    const link = async () => {
        if (!linkId || saving) return;
        setSaving(true);
        try { if ((await onLinkExisting(linkId)) !== false) onClose(); } finally { setSaving(false); }
    };

    return (
        <Modal isOpen={isOpen} onClose={requestClose} title={title} maxWidth="600px">
            <div className={`gl-wiz hb-builder gl-c-${f.color}`} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && canSave) save(); }}>
                {restored && path && (
                    <p className="hb-draft-note" role="status">Draft restored. <button type="button" className="hb-link" onClick={startFresh}>Start fresh</button></p>
                )}
                {joining && (
                    <div className="hb-invite-banner" data-testid="invite-banner">
                        <span><strong>{invite.from?.name || 'A friend'}</strong> invited you to grow this together. Make it yours: set your own cue, place and identity. Friends see only your check-ins (done, did more, rest day).</span>
                        {linkable.length > 0 && onLinkExisting && (
                            <span className="gv-row">
                                <select className="gl-input" value={linkId} onChange={(e) => setLinkId(e.target.value)} aria-label="Link one of my habits">
                                    <option value="">Or link one of my habits…</option>
                                    {linkable.map(h => <option key={h.id} value={h.id}>{h.title}</option>)}
                                </select>
                                <button type="button" className="tk-btn tk-btn-soft" disabled={!linkId || saving} onClick={link}>Link and join</button>
                            </span>
                        )}
                        {onDeclineInvite && <span><button type="button" className="hb-link" onClick={onDeclineInvite}>Not now</button></span>}
                    </div>
                )}
                {path === null ? (
                    <div className="gl-wiz-body">
                        <p className="gl-lead">What would you like to do?</p>
                        <div className="hb-paths">
                            <button type="button" className="hb-path" onClick={() => { setPath('good'); setStep(0); }}>
                                <span className="hb-path-icon"><Sprout size={20} /></span>
                                <strong>Build a good habit</strong>
                                <span>Start tiny, tie it to something you already do.</span>
                            </button>
                            <button type="button" className="hb-path" onClick={() => { setPath('bad'); setStep(0); set({ cueType: 'urge', emoji: '🔁', color: 'violet' }); }}>
                                <span className="hb-path-icon"><RefreshCcw size={20} /></span>
                                <strong>Break a bad habit</strong>
                                <span>Swap it for a better one. We only track the good one.</span>
                            </button>
                            <button type="button" className="hb-path hb-path-ai" disabled title="The AI habit builder arrives with HABIT-2">
                                <span className="hb-path-icon"><Sparkles size={20} /></span>
                                <strong>Build with AI <span className="gl-soon">Soon</span></strong>
                                <span>Talk it through and get a plan.</span>
                            </button>
                        </div>
                        <div className="hb-lib-head">
                            <span className="tk-eyebrow">Or start from a proven habit</span>
                            {onOpenIntro && (
                                <button type="button" className="hb-link" onClick={onOpenIntro}><BookOpen size={13} /> How habits work</button>
                            )}
                        </div>
                        <div className="hb-lib">
                            {(showAllLib ? LIBRARY : LIBRARY.slice(0, 4)).map(t => (
                                <button key={t.title} type="button" className={`hb-lib-item gl-c-${t.color}`} onClick={() => pickLibrary(t)}>
                                    <span className="hb-lib-emoji"><Emoji e={t.emoji} /></span>
                                    <span className="hb-lib-text">
                                        <strong>{t.title}</strong>
                                        <em>{t.tiny}</em>
                                    </span>
                                </button>
                            ))}
                        </div>
                        {LIBRARY.length > 4 && (
                            <button type="button" className="hb-link hb-lib-more" onClick={() => setShowAllLib(v => !v)} aria-expanded={showAllLib}>
                                {showAllLib ? 'Show fewer' : `Show more (${LIBRARY.length - 4})`}
                            </button>
                        )}
                    </div>
                ) : (
                    <>
                        <ol className="gl-wiz-steps">
                            {steps.map((s, i) => (
                                <li key={s}>
                                    <button
                                        type="button"
                                        className={`gl-wiz-step ${i === step ? 'is-on' : ''} ${i < step ? 'is-done' : ''}`}
                                        onClick={() => (editing || i <= step) && setStep(i)}
                                        disabled={!editing && i > step}
                                    >
                                        <span className="gl-wiz-num">{i + 1}</span>{s}
                                    </button>
                                </li>
                            ))}
                        </ol>

                        {current === 'Identity' && (
                            <div className="gl-wiz-body">
                                <label className="gl-label" htmlFor="hb-identity">I'm becoming someone who…</label>
                                <input
                                    id="hb-identity"
                                    className="gl-wiz-title"
                                    value={f.identity}
                                    onChange={(e) => set({ identity: e.target.value })}
                                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) next(); }}
                                    placeholder="reads every day"
                                    maxLength={80}
                                    autoFocus
                                />
                                <div className="gl-area" role="group" aria-label="Identity ideas">
                                    {idChips.top.map(i => (
                                        <button key={i} type="button" className={`gl-chip ${f.identity === i ? 'is-on' : ''}`} onClick={() => set({ identity: i })}>{i}</button>
                                    ))}
                                    {moreIdeas && idChips.more.map(i => (
                                        <button key={i} type="button" className={`gl-chip ${f.identity === i ? 'is-on' : ''}`} onClick={() => set({ identity: i })}>{i}</button>
                                    ))}
                                    {idChips.more.length > 0 && (
                                        <button type="button" className="gl-chip hb-more-chip" aria-expanded={moreIdeas} onClick={() => setMoreIdeas(v => !v)}>
                                            {moreIdeas ? 'Fewer ideas' : 'More ideas'}
                                        </button>
                                    )}
                                </div>
                                <p className="gl-hint">Every check-in is a vote for the person you want to be. Optional, but it helps habits stick.</p>
                            </div>
                        )}

                        {current === 'Habit' && (
                            <div className="gl-wiz-body">
                                <div className="gl-wiz-titlerow">
                                    <span className="gl-wiz-emoji" aria-hidden="true"><Emoji e={f.emoji} /></span>
                                    <input
                                        className="gl-wiz-title"
                                        value={f.title}
                                        onChange={(e) => set({ title: e.target.value })}
                                        placeholder="Habit name, e.g. Read"
                                        maxLength={60}
                                        autoFocus
                                        aria-label="Habit name"
                                    />
                                </div>
                                <div className="gl-field">
                                    <label className="gl-label" htmlFor="hb-tiny">Two-minute version</label>
                                    <input id="hb-tiny" className="gl-input" value={f.tiny} onChange={(e) => set({ tiny: e.target.value })}
                                        onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) next(); }}
                                        placeholder="Read 1 page" maxLength={80} />
                                    <p className="gl-hint">So easy you can't say no. This is what a check-in counts. Showing up is the habit; the rest grows.</p>
                                </div>
                                <div className="gl-field">
                                    <label className="gl-label" htmlFor="hb-full">Full version <em>(optional)</em></label>
                                    <input id="hb-full" className="gl-input" value={f.full} onChange={(e) => set({ full: e.target.value })} placeholder="Read for 20 minutes" maxLength={80} />
                                </div>
                                <div className="gl-field">
                                    <span className="gl-label">Icon and color</span>
                                    <div className="gl-emoji-grid">
                                        {EMOJIS.map(e => (
                                            <button key={e} type="button" className={`gl-emoji ${f.emoji === e ? 'is-on' : ''}`} onClick={() => set({ emoji: e })} aria-label="Choose icon"><Emoji e={e} /></button>
                                        ))}
                                    </div>
                                    <div className="gl-swatches">
                                        {HABIT_COLORS.map(c => (
                                            <button key={c} type="button" className={`gl-swatch gl-c-${c} ${f.color === c ? 'is-on' : ''}`} onClick={() => set({ color: c })} aria-label={`Color ${c}`} />
                                        ))}
                                    </div>
                                </div>
                            </div>
                        )}

                        {current === 'Urge' && (
                            <div className="gl-wiz-body">
                                <label className="gl-label" htmlFor="hb-urge">When I feel the urge to…</label>
                                <input
                                    id="hb-urge"
                                    className="gl-wiz-title"
                                    value={f.cue}
                                    onChange={(e) => set({ cue: e.target.value })}
                                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) next(); }}
                                    placeholder="scroll my phone in bed"
                                    maxLength={80}
                                    autoFocus
                                />
                                <div className="gl-field">
                                    <label className="gl-label" htmlFor="hb-trigger">What usually sets it off? <em>(optional, just for you)</em></label>
                                    <input id="hb-trigger" className="gl-input" value={urgeOther} onChange={(e) => setUrgeOther(e.target.value)} placeholder="Boredom, stress, being tired…" maxLength={80} />
                                </div>
                                <p className="gl-hint">
                                    Habits are hard to delete, but easy to replace. The urge stays; what you do with it changes.
                                    Shuuchuu never tracks the bad habit, only the good one you swap in.
                                </p>
                            </div>
                        )}

                        {current === 'Replacement' && (
                            <div className="gl-wiz-body">
                                <p className="gl-lead">When the urge to <strong>{f.cue || '…'}</strong> hits, what will you do instead?</p>
                                <div className="gl-area">
                                    {replacementIdeas(`${f.cue} ${urgeOther}`).map(idea => (
                                        <button key={idea} type="button" className={`gl-chip ${f.title === idea ? 'is-on' : ''}`} onClick={() => set({ title: idea, tiny: idea })}>{idea}</button>
                                    ))}
                                </div>
                                <div className="gl-wiz-titlerow">
                                    <span className="gl-wiz-emoji" aria-hidden="true"><Emoji e={f.emoji} /></span>
                                    <input
                                        className="gl-wiz-title"
                                        value={f.title}
                                        onChange={(e) => set({ title: e.target.value, tiny: e.target.value })}
                                        onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) next(); }}
                                        placeholder="Or write your own"
                                        maxLength={60}
                                        aria-label="Replacement habit"
                                    />
                                </div>
                                <div className="gl-field">
                                    <label className="gl-label" htmlFor="hb-identity2">I'm becoming someone who… <em>(optional)</em></label>
                                    <input id="hb-identity2" className="gl-input" value={f.identity} onChange={(e) => set({ identity: e.target.value })} placeholder="handles stress well" maxLength={80} />
                                </div>
                                <p className="gl-hint">Pick something that takes under two minutes and fits where the urge usually happens.</p>
                            </div>
                        )}

                        {current === 'Cue' && (
                            <div className="gl-wiz-body">
                                <div className="gl-seg" role="radiogroup" aria-label="Cue type">
                                    <button type="button" role="radio" aria-checked={f.cueType === 'after'} className={`gl-seg-btn ${f.cueType === 'after' ? 'is-on' : ''}`} onClick={() => set({ cueType: 'after' })}>After something I already do</button>
                                    <button type="button" role="radio" aria-checked={f.cueType === 'time'} className={`gl-seg-btn ${f.cueType === 'time' ? 'is-on' : ''}`} onClick={() => set({ cueType: 'time', timeLabel: '' })}>At a set time</button>
                                </div>
                                {f.cueType === 'after' ? (
                                    <div className="gl-field">
                                        <label className="gl-label" htmlFor="hb-cue">After I…</label>
                                        <input id="hb-cue" className="gl-input" value={f.cue} onChange={(e) => set({ cue: e.target.value })} placeholder="pour my morning coffee" maxLength={80} autoFocus />
                                        <div className="gl-area">
                                            {anchors.slice(0, 14).map(a => (
                                                <button key={a} type="button" className={`gl-chip ${f.cue === a ? 'is-on' : ''}`} onClick={() => set({ cue: a })}>{a}</button>
                                            ))}
                                        </div>
                                        <p className="gl-hint">Habit stacking: an existing routine is the most reliable reminder there is.</p>
                                    </div>
                                ) : (
                                    <div className="gl-field">
                                        <label className="gl-label" htmlFor="hb-time">At…</label>
                                        <input id="hb-time" type="time" className="gl-input hb-time" value={f.time}
                                            onChange={(e) => set({ time: e.target.value, timeLabel: '', timeOfDay: timeOfDayFor(e.target.value) })} />
                                    </div>
                                )}
                                <div className="gl-field">
                                    <label className="gl-label" htmlFor="hb-place">Where? <em>(optional)</em></label>
                                    <input id="hb-place" className="gl-input" value={f.place} onChange={(e) => set({ place: e.target.value })} placeholder="at my desk" maxLength={60} />
                                </div>
                                {sentence && <blockquote className="hb-sentence">{sentence}</blockquote>}
                            </div>
                        )}

                        {current === 'Schedule' && (
                            <div className="gl-wiz-body">
                                <div className="gl-field">
                                    <span className="gl-label">How often?</span>
                                    <div className="gl-seg" role="radiogroup" aria-label="Schedule">
                                        {[['daily', 'Every day'], ['weekdays', 'Specific days'], ['weekly', 'Times a week']].map(([id, label]) => (
                                            <button key={id} type="button" role="radio" aria-checked={f.scheduleType === id} className={`gl-seg-btn ${f.scheduleType === id ? 'is-on' : ''}`} onClick={() => set({ scheduleType: id })}>{label}</button>
                                        ))}
                                    </div>
                                    {f.scheduleType === 'weekdays' && (
                                        <div className="hb-days">
                                            {[1, 2, 3, 4, 5, 6, 0].map(d => (
                                                <button key={d} type="button" aria-pressed={f.days.has(d)} className={`hb-day ${f.days.has(d) ? 'is-on' : ''}`}
                                                    onClick={() => { const n = new Set(f.days); if (n.has(d)) n.delete(d); else n.add(d); set({ days: n }); }}>
                                                    {WEEKDAYS[d]}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                    {f.scheduleType === 'weekly' && (
                                        <div className="hb-stepper">
                                            <button type="button" className="tk-icon-btn" onClick={() => set({ target: Math.max(1, f.target - 1) })} aria-label="Fewer"><Minus size={15} /></button>
                                            <strong>{f.target}</strong>
                                            <span>times a week, any days</span>
                                            <button type="button" className="tk-icon-btn" onClick={() => set({ target: Math.min(7, f.target + 1) })} aria-label="More"><Plus size={15} /></button>
                                        </div>
                                    )}
                                    <p className="gl-hint">
                                        {f.scheduleType === 'daily' ? 'Daily is easiest to automate. Rest days are still allowed.'
                                            : f.scheduleType === 'weekdays' ? 'Only these days count toward your streak.'
                                                : 'Any days you like. Your streak counts weeks that hit the target.'}
                                    </p>
                                </div>
                                <div className="gl-field">
                                    <span className="gl-label">Time of day</span>
                                    <div className="gl-area">
                                        {TIME_OF_DAY.map(t => (
                                            <button key={t.id} type="button" className={`gl-chip ${f.timeOfDay === t.id ? 'is-on' : ''}`} onClick={() => set({ timeOfDay: t.id })}><Emoji e={t.emoji} /> {t.label}</button>
                                        ))}
                                    </div>
                                </div>
                                {activeGoals.length > 0 && (
                                    <div className="gl-field">
                                        <label className="gl-label" htmlFor="hb-goal">Supports a goal? <em>(optional)</em></label>
                                        <select id="hb-goal" className="gl-input" value={f.goalId} onChange={(e) => set({ goalId: e.target.value })}>
                                            <option value="">No goal</option>
                                            {activeGoals.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}
                                        </select>
                                    </div>
                                )}
                            </div>
                        )}

                        {current === 'Review' && (
                            <div className="gl-wiz-body">
                                <div className={`hb-review gl-c-${f.color}`}>
                                    <span className="hb-review-emoji"><Emoji e={f.emoji} /></span>
                                    <div>
                                        <strong className="hb-review-title">{f.title || 'Your habit'}</strong>
                                        {f.identity && <span className="hb-review-identity">I'm becoming someone who {f.identity}.</span>}
                                    </div>
                                </div>
                                <blockquote className="hb-sentence">{sentence || `I will ${f.tiny || f.title}.`}</blockquote>
                                <dl className="hb-review-list">
                                    <div><dt>When</dt><dd>{scheduleText} · {TIME_OF_DAY.find(t => t.id === f.timeOfDay)?.label}</dd></div>
                                    {f.full && <div><dt>On good days</dt><dd>{f.full}</dd></div>}
                                    {f.goalId && <div><dt>Supports</dt><dd>{activeGoals.find(g => g.id === f.goalId)?.title}</dd></div>}
                                </dl>
                                <p className="gl-hint">Missing a day is normal. The rule is simple: never miss twice.</p>
                            </div>
                        )}

                        <div className="gl-wiz-foot">
                            {!editing ? (
                                <button type="button" className="tk-btn tk-btn-quiet" onClick={() => (step === 0 ? (joining ? onClose() : setPath(null)) : setStep(step - 1))}>Back</button>
                            ) : <span />}
                            <div className="gl-wiz-foot-right">
                                {!editing && !canGo && why && <span className="hb-why" role="status">{why}</span>}
                                {editing ? (
                                    <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" disabled={!canSave || saving} onClick={save}>Save</button>
                                ) : step < steps.length - 1 ? (
                                    <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" disabled={!canGo} onClick={next}>
                                        {current === 'Identity' && !f.identity.trim() ? 'Skip' : 'Next'}
                                    </button>
                                ) : (
                                    <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" disabled={!canSave || saving} onClick={save}>{joining ? 'Join this habit' : 'Start this habit'}</button>
                                )}
                            </div>
                        </div>
                    </>
                )}
            </div>
        </Modal>
    );
};

export default HabitBuilder;
