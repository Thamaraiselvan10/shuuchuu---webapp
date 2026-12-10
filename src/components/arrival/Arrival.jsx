import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';
import { useProfile } from '../../context/ProfileContext';
import { useTasks } from '../../context/TasksContext';
import { useTimerContext } from '../../context/TimerContext';
import { useToast } from '../../context/ToastContext';
import { diaryService } from '../../services/diaryService';
import { isUnlocked } from '../../services/diaryVault';
import { isDayClosed, markDayClosed, moveFocusToTomorrow } from '../../services/dayRitual';
import { isCaptureWindow, isDevBuild, isMiniTimerWindow } from '../../platform';
import { dayPhase, focusSuggestions } from '../../utils/dashboardInsights';
import { completionsOnDay, dayKey, getFocusProgress } from '../../utils/taskInsights';
import { isQuietNow } from '../../utils/quietHours';
import { chooseMode, shouldShowToday, shouldWelcomeBack, tipOfDay } from '../../utils/arrivalRules';
import { setArrivalOpen } from '../../hooks/useArrivalOpen';
import { isOnboardingOpen } from '../../hooks/useOnboardingOpen';
import { onboardingService, CHANGED_EVENT as ONBOARDING_CHANGED } from '../../services/onboardingService';
import { holdArrival } from '../../utils/onboardingRules';
import { syncedStore } from '../../services/syncedStore';
import { ROUTINE_KEY, pickedLastNight } from '../../utils/eveningRoutine';
import { PREVIEW_EVENT } from './arrivalEvents';
import { BeginCard, BreathBeat, CloseCard, FreshCard, IdentityBeat, PlanCard, TipBeat } from './ArrivalBeats';
import '../tasks/tasks.css';
import './arrival.css';

/*
 * Arrival (RIT-1, RIT-2): one calm moment, at most once a day, the first time the window is
 * actually shown. Replaces the three startup popups. Brief: docs/phase-one/briefs/arrival.md
 */

const LAST_DAY_KEY = 'arrival_last_day';       // last day Arrival was shown
const LAST_ACTIVE_KEY = 'arrival_last_active'; // last day the app was in use (for "fresh start")
const LAST_SEEN_KEY = 'arrival_last_seen';     // ms timestamp, for "Welcome back"

const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, String(v)); } catch { /* storage unavailable */ } };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const PICK_MAX = 3;

const Arrival = () => {
    const navigate = useNavigate();
    const { settings } = useSettings();
    const { profile } = useProfile();
    const { tasks, completions, loading, setTodayFocus, refreshTasks } = useTasks();
    const { isActive, mode: timerMode, focusHistory } = useTimerContext();
    const toast = useToast();

    const [view, setView] = useState(null);        // { mode, preview, stage, sub, phase }
    const [chip, setChip] = useState(false);
    const [picked, setPicked] = useState([]);
    const [startId, setStartId] = useState(null);
    const [keep, setKeep] = useState(() => new Set());
    const [wentWell, setWentWell] = useState('');
    const [diary, setDiary] = useState({ status: 'unknown', vault: false });
    const [busy, setBusy] = useState(false);
    const cardRef = useRef(null);

    const special = isCaptureWindow() || isMiniTimerWindow();
    const startup = settings.startup || {};

    // Latest values for the long-lived listeners below.
    const live = useRef({});
    live.current = { settings, loading, isActive, timerMode, focusHistory, completions, tasks, view };

    /* ---------- Data for the cards (live) ---------- */

    const focus = useMemo(() => getFocusProgress({ tasks, completions, now: new Date() }), [tasks, completions]);
    const suggestions = useMemo(() => focusSuggestions(tasks, new Date(), 5), [tasks]);
    const doneToday = useMemo(() => completionsOnDay(completions, new Date()), [completions]);

    /* ---------- When to show ---------- */

    const touchActive = () => write(LAST_ACTIVE_KEY, dayKey());

    const latestActiveDay = () => {
        const { focusHistory: fh, completions: cs } = live.current;
        const days = [read(LAST_ACTIVE_KEY)];
        (fh || []).forEach(h => { if ((h.minutes || 0) > 0 && h.date) days.push(String(h.date).slice(0, 10)); });
        (cs || []).forEach(c => { if (c.completed_at) days.push(dayKey(new Date(c.completed_at))); });
        return days.filter(Boolean).sort().pop() || null;
    };

    const open = useCallback((force = false) => {
        const L = live.current;
        if (special || L.loading || L.view) return;
        const t = new Date();
        // Day one belongs to the Welcome and the Tour (SET-4): Arrival starts the next day.
        if (!force && (isOnboardingOpen() || holdArrival({ meta: onboardingService.cached(), today: dayKey(t), dev: isDevBuild() }))) return;
        const visible = document.visibilityState === 'visible';
        const st = L.settings.startup || {};
        const running = L.isActive || L.timerMode === 'running';
        const quiet = isQuietNow(L.settings.notifications?.quiet, t);
        // Not a real moment yet (login in the background, a focus session, quiet hours): try again later.
        if (!force && (!visible || running || quiet)) return;

        const show = shouldShowToday({
            setting: st.arrival || 'daily', now: t, lastShownDay: read(LAST_DAY_KEY), visible, special,
            timerActive: running, quiet, dev: isDevBuild(), force,
        });
        if (!show) { if (!force) touchActive(); return; }

        const phase = dayPhase({ now: t, workEnd: L.settings.calendar?.workEnd, windDown: L.settings.wellness?.windDown });
        const prog = getFocusProgress({ tasks: L.tasks, completions: L.completions, now: t });
        const mode = chooseMode({
            now: t, phase, lastActiveDay: latestActiveDay(), openCount: prog.open.length, doneCount: prog.done,
            eveningClose: force ? true : st.eveningClose !== false, closedToday: force ? false : isDayClosed(dayKey(t)),
        });

        if (!force) { write(LAST_DAY_KEY, dayKey(t)); touchActive(); }
        if (!mode) return; // nothing to say (for example the evening close is off); the day still counts

        setPicked([]);
        setStartId(null);
        setWentWell('');
        setKeep(new Set(prog.open.map(x => x.id)));
        setView({ mode, preview: force, phase, sub: null, lastNight: mode === 'begin' ? pickedLastNight(syncedStore.get(ROUTINE_KEY, null), dayKey(t)) : [], stage: st.breath !== false ? 'breath' : 'card' });
    }, [special]);

    const checkWelcome = useCallback(() => {
        const L = live.current;
        const t = new Date();
        const lastSeen = Number(read(LAST_SEEN_KEY)) || null;
        if (shouldWelcomeBack({ now: t, lastSeenMs: lastSeen, lastShownDay: read(LAST_DAY_KEY), arrivalOpen: Boolean(L.view), timerActive: L.isActive || L.timerMode === 'running' })) setChip(true);
        write(LAST_SEEN_KEY, t.getTime());
    }, []);

    // First chance once tasks have loaded, and again whenever the window is shown or focused.
    useEffect(() => {
        if (special || loading) return undefined;
        open(false);
        checkWelcome();
        // The onboarding state loads on its own; try again once it is known or has changed (SET-4).
        onboardingService.load().then(() => open(false));
        const onOnboarding = () => open(false);
        window.addEventListener(ONBOARDING_CHANGED, onOnboarding);
        const onShown = () => {
            if (document.visibilityState !== 'visible') { write(LAST_SEEN_KEY, Date.now()); return; }
            open(false);
            checkWelcome();
        };
        document.addEventListener('visibilitychange', onShown);
        window.addEventListener('focus', onShown);
        const beat = setInterval(() => { if (document.visibilityState === 'visible') write(LAST_SEEN_KEY, Date.now()); }, 60 * 1000);
        return () => {
            window.removeEventListener(ONBOARDING_CHANGED, onOnboarding);
            document.removeEventListener('visibilitychange', onShown);
            window.removeEventListener('focus', onShown);
            clearInterval(beat);
        };
    }, [special, loading, open, checkWelcome]);

    // Settings > Preview Arrival (works in dev too; changes nothing).
    useEffect(() => {
        if (special) return undefined;
        const onPreview = () => { setChip(false); live.current.view = null; open(true); };
        window.addEventListener(PREVIEW_EVENT, onPreview);
        return () => window.removeEventListener(PREVIEW_EVENT, onPreview);
    }, [special, open]);

    // Tell Session End when Arrival is on screen, so it waits instead of stacking (FOCUS-4).
    useEffect(() => {
        setArrivalOpen(Boolean(view));
        return () => setArrivalOpen(false);
    }, [view]);

    // The welcome-back chip fades away by itself.
    useEffect(() => {
        if (!chip) return undefined;
        const t = setTimeout(() => setChip(false), 14000);
        return () => clearTimeout(t);
    }, [chip]);

    // The evening line needs to know if the Diary can take it (never around the vault).
    useEffect(() => {
        if (view?.mode !== 'close') return;
        let alive = true;
        diaryService.getVault().then((v) => {
            if (!alive) return;
            setDiary({ vault: Boolean(v), status: !v || isUnlocked() ? 'open' : 'locked' });
        }).catch(() => alive && setDiary({ vault: false, status: 'locked' }));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [view?.mode]);

    useEffect(() => { if (view?.stage === 'card') cardRef.current?.focus(); }, [view?.stage]);

    /* ---------- Actions ---------- */

    const finish = useCallback(() => setView(null), []);
    const say = (msg, type = 'success') => toast?.showToast?.(msg, type);

    const startFocus = (task) => {
        finish();
        navigate('/focus', { state: task ? { autoStart: true, taskId: task.id, taskTitle: task.title, timestamp: Date.now() } : { autoStart: true, timestamp: Date.now() } });
    };

    const togglePick = (id, max) => setPicked((p) => {
        if (p.includes(id)) return p.filter(x => x !== id);
        if (max === 1) return [id];
        return p.length >= max ? p : [...p, id];
    });

    const confirmPlan = async () => {
        if (!picked.length || busy) return;
        setBusy(true);
        try {
            if (view.preview) say('This was a preview. Nothing was changed.', 'info');
            else { await setTodayFocus(picked, true); say("Today's list is ready."); }
            finish();
        } catch (err) {
            console.error('Arrival: could not set today\'s focus', err);
            say('Could not save your list. Try again from Tasks.', 'error');
        } finally { setBusy(false); }
    };

    const closeDay = async (thenDiary = false) => {
        if (busy) return;
        setBusy(true);
        try {
            if (view.preview) {
                say('This was a preview. Nothing was changed.', 'info');
            } else {
                const moveIds = [...keep];
                await moveFocusToTomorrow(moveIds, focus.open.filter(t => !keep.has(t.id)).map(t => t.id));
                await refreshTasks();
                const line = wentWell.trim();
                // Same rule as the Diary itself: with a PIN lock the text is only written while unlocked, encrypted.
                if (line && diary.status === 'open') {
                    await diaryService.save({
                        entry_date: dayKey(), entry_type: 'evening',
                        content: `<h3>What went well</h3><p>${esc(line)}</p><h3>What I learned</h3><p></p><h3>One thing for tomorrow</h3><p></p>`,
                    }, { vault: diary.vault });
                }
                markDayClosed(dayKey());
                say('Day closed. Rest well.');
            }
            finish();
            if (thenDiary) navigate('/diary?new=evening');
        } catch (err) {
            console.error('Arrival: could not close the day', err);
            say('Something went wrong closing the day. Try again from the Dashboard.', 'error');
        } finally { setBusy(false); }
    };

    /* ---------- Keyboard: Enter = primary, Esc = skip, 1 to 5 = choose ---------- */

    useEffect(() => {
        if (!view) return undefined;
        const onKey = (e) => {
            if (e.metaKey || e.ctrlKey || e.altKey) return;
            if (e.key === 'Escape') { e.preventDefault(); finish(); return; }
            if (view.stage === 'breath') { e.preventDefault(); setView(v => (v ? { ...v, stage: 'card' } : v)); return; }
            const el = document.activeElement;
            const typing = el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && el.type !== 'checkbox'));
            if (e.key === 'Enter') {
                const primary = cardRef.current?.querySelector('[data-primary]');
                if (!primary || primary === el) return; // the button handles Enter itself
                if (el && (el.tagName === 'BUTTON' || el.tagName === 'A') && !el.classList.contains('ar-pick')) return;
                e.preventDefault();
                if (!primary.disabled) primary.click();
                return;
            }
            if (typing || !/^[1-5]$/.test(e.key)) return;
            const i = Number(e.key) - 1;
            if (view.mode === 'begin') {
                const t = focus.open[i];
                if (t && i < 3) setStartId(t.id);
            } else if (view.mode === 'plan' || (view.mode === 'fresh' && view.sub === 'pick')) {
                const t = suggestions[i];
                if (t) togglePick(t.id, view.mode === 'fresh' ? 1 : PICK_MAX);
            }
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [view, focus, suggestions, finish]);

    /* ---------- Render ---------- */

    const chipTask = focus.open[0] || null;
    const welcome = chip && !view && (
        <div className="ar-chip" role="status">
            <strong>Welcome back</strong>
            <button type="button" onClick={() => { setChip(false); chipTask ? startFocus(chipTask) : navigate('/'); }}>
                {chipTask ? `Back to “${chipTask.title}”` : 'Open Today'}
            </button>
            <button type="button" className="ar-chip-x" onClick={() => setChip(false)} aria-label="Dismiss"><X size={13} /></button>
        </div>
    );

    if (!view) return welcome || null;

    const reduced = prefersReducedMotion();
    const phase = view.phase;
    const isFreshPick = view.mode === 'fresh' && view.sub === 'pick';

    let body;
    if (view.mode === 'fresh' && !isFreshPick) {
        body = <FreshCard onPick={() => setView(v => ({ ...v, sub: 'pick' }))} />;
    } else if (view.mode === 'plan' || isFreshPick) {
        const max = view.mode === 'fresh' ? 1 : PICK_MAX;
        body = <PlanCard suggestions={suggestions} picked={picked} max={max} busy={busy} onToggle={(id) => togglePick(id, max)} onConfirm={confirmPlan} onAdd={() => { finish(); navigate('/tasks'); }} />;
    } else if (view.mode === 'begin') {
        body = <BeginCard open={focus.open} lastNight={view.lastNight} startId={startId} onSelect={setStartId} onToday={() => { finish(); navigate('/'); }}
            onStart={() => startFocus(focus.open.find(t => t.id === startId) || focus.open[0])} />;
    } else {
        body = <CloseCard done={doneToday} open={focus.open} keep={keep} wentWell={wentWell} onWentWell={setWentWell} diary={diary.status === 'unknown' ? 'wait' : diary.status} busy={busy}
            onKeep={(id) => setKeep(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; })}
            onClose={() => closeDay(false)} onDiary={() => closeDay(true)} />;
    }

    const line = startup.identity !== false ? (profile.bio || profile.mission || '').trim() : null;

    return (
        <div className={`ar-back is-${phase}`} role="dialog" aria-modal="true" aria-label="Start of your day">
            <button type="button" className="ar-skip" onClick={finish}><X size={13} /> Skip <kbd>Esc</kbd></button>
            {view.stage === 'breath' ? (
                <BreathBeat reduced={reduced} onDone={() => setView(v => (v ? { ...v, stage: 'card' } : v))} />
            ) : (
                <div className="ar-card" ref={cardRef} tabIndex={-1} style={{ outline: 'none' }}>
                    <IdentityBeat phase={phase} bio={line} onWrite={() => { finish(); navigate('/profile'); }} />
                    {body}
                    <TipBeat tip={tipOfDay()} />
                </div>
            )}
        </div>
    );
};

export default Arrival;
