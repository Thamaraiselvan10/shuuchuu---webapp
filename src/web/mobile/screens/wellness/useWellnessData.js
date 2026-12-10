// MIRRORS src/pages/Wellness.jsx @ 0102ed4
// WEB-ONLY. Wellness state + handlers for the phone screens. Same services (wellnessService, diaryService, diaryVault) and the same
// synced keys (wellness_checkin, wellness_tried) as the desktop page. No new keys.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import { useSettings } from '../../../../context/SettingsContext';
import { useTasks } from '../../../../context/TasksContext';
import { useHabits } from '../../../../context/HabitsContext';
import { useToast } from '../../../../context/ToastContext';
import { articles } from '../../../../data/articles';
import { extrasFor } from '../../../../data/articleExtras';
import { PRACTICES, suggestFor } from '../../../../data/practices';
import { moodOf } from '../../../../data/diaryData';
import { wellnessService } from '../../../../services/wellnessService';
import { diaryService } from '../../../../services/diaryService';
import { isUnlocked } from '../../../../services/diaryVault';
import { windDownState } from '../../../../utils/wellnessRules';
import { readPref, writePref } from '../../../../services/syncedStore';
import { useFrame } from '../../hooks/useStack';
import { useMobileNav } from '../../hooks/useMobileNav';

export const ENERGY = [{ id: 'low', label: 'Low', emoji: '🪫' }, { id: 'ok', label: 'Okay', emoji: '🔋' }, { id: 'high', label: 'High', emoji: '⚡' }];
export const STRESS = [{ id: 'calm', label: 'Calm', emoji: '🌤️' }, { id: 'tense', label: 'Tense', emoji: '🌥️' }, { id: 'over', label: 'Overwhelmed', emoji: '⛈️' }];
const read = readPref;
const write = (k, v) => writePref(k, v, k === 'wellness_checkin' ? null : k === 'wellness_tried' ? [] : undefined);
export const dayKey = (d = new Date()) => format(d, 'yyyy-MM-dd');

export const greeting = () => {
    const h = new Date().getHours();
    return h < 5 ? 'Still up?' : h < 12 ? 'Good morning.' : h < 17 ? 'Good afternoon.' : 'Good evening.';
};

export function useWellnessData() {
    const nav = useMobileNav();
    const frame = useFrame();
    const { settings, updateSettings } = useSettings();
    const { tasks, addTask, updateTask } = useTasks();
    const { createHabit } = useHabits();
    const { showToast } = useToast();
    const cfg = settings.wellness;

    const [checkin, setCheckin] = useState(() => {
        const saved = read('wellness_checkin', null);
        return saved?.day === dayKey() ? saved : { day: dayKey(), energy: null, stress: null };
    });
    const [today, setToday] = useState({ breaks: 0, practices: 0, focusMinutes: 0, by: {} });
    const [diaryMood, setDiaryMood] = useState(null);
    const [diaryLocked, setDiaryLocked] = useState(true);
    const [player, setPlayer] = useState(null);
    const [routineOpen, setRoutineOpen] = useState(false);
    const routineReturn = useRef(false); // WELL-5: breathing started from the routine returns to it
    const [states, setStates] = useState({});
    const [shelf, setShelf] = useState('all');
    const [cat, setCat] = useState('All');
    const [q, setQ] = useState('');
    const [tried, setTried] = useState(() => read('wellness_tried', []));
    const [, tick] = useState(0);
    const [ready, setReady] = useState(false);
    const alive = useRef(true);

    const load = useCallback(async () => {
        const [t, s, vault, entries] = await Promise.all([wellnessService.today(), wellnessService.articleStates(), diaryService.getVault(), diaryService.getAll()]);
        if (!alive.current) return;
        setToday(t);
        setStates(s);
        setDiaryLocked(Boolean(vault));
        const moods = entries.filter((e) => e.entry_date === dayKey() && e.mood_score).map((e) => e.mood_score);
        setDiaryMood(moods.length ? moodOf(moods.reduce((a, b) => a + b, 0) / moods.length) : null);
        setReady(true);
    }, []);
    useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
    useEffect(() => { load(); }, [load]);
    useEffect(() => { if (frame.isTop) load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [frame.isTop]);
    useEffect(() => write('wellness_checkin', checkin), [checkin]);
    useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 30000); return () => clearInterval(t); }, []);

    const wind = windDownState(cfg.windDown);
    const suggestion = checkin.energy && checkin.stress ? suggestFor(checkin.energy, checkin.stress) : null;
    // Never write plain text into a protected diary: only when there's no lock, or it's unlocked right now.
    const canSaveGratitude = !diaryLocked || isUnlocked();

    const setBreaks = (patch) => updateSettings({ wellness: { ...cfg, breaks: { ...cfg.breaks, ...patch } } });
    const setWind = (patch) => updateSettings({ wellness: { ...cfg, windDown: { ...cfg.windDown, ...patch } } });

    /* ---------- Practices ---------- */

    const finishPractice = async (p, seconds, extra) => {
        await wellnessService.log(p.id, seconds);
        window.dispatchEvent(new Event('shuuchuu:break-taken'));
        if (p.type === 'gratitude' && extra?.line && extra.saveToDiary) {
            try {
                const vault = await diaryService.getVault();
                if (!vault || isUnlocked()) {
                    await diaryService.save({ entry_type: 'gratitude', entry_date: dayKey(), content: `<p>${extra.line.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>`, title: 'One good thing' }, { vault: Boolean(vault) });
                    showToast('Saved to your Diary', 'success');
                }
            } catch { /* diary locked meanwhile */ }
        }
        setPlayer(null);
        await load();
        if (routineReturn.current) { routineReturn.current = false; setRoutineOpen(true); }
    };
    const closePlayer = () => { setPlayer(null); if (routineReturn.current) { routineReturn.current = false; setRoutineOpen(true); } };
    const breatheFromRoutine = () => { routineReturn.current = true; setRoutineOpen(false); setPlayer(PRACTICES['478']); };

    /* ---------- Library ---------- */

    const categories = useMemo(() => ['All', ...new Set(articles.map((a) => a.category))], []);
    const list = useMemo(() => {
        const ql = q.trim().toLowerCase();
        return articles.filter((a) => {
            const st = states[a.id];
            if (shelf === 'continue' && !(st?.progress > 0.05 && !st?.read_at)) return false;
            if (shelf === 'saved' && !st?.bookmarked) return false;
            if (shelf === 'read' && !st?.read_at) return false;
            if (cat !== 'All' && a.category !== cat) return false;
            return !ql || a.title.toLowerCase().includes(ql) || a.summary.toLowerCase().includes(ql);
        });
    }, [states, shelf, cat, q]);
    const continueCount = articles.filter((a) => states[a.id]?.progress > 0.05 && !states[a.id]?.read_at).length;
    const savedCount = articles.filter((a) => states[a.id]?.bookmarked).length;

    const bookmark = async (a) => {
        const next = await wellnessService.setArticleState(a.id, { bookmarked: states[a.id]?.bookmarked ? 0 : 1 });
        setStates((s) => ({ ...s, [a.id]: next }));
    };
    const statesRef = useRef(states);
    statesRef.current = states;
    const progressTimer = useRef(null);
    const saveProgress = useCallback((id, p) => {
        clearTimeout(progressTimer.current);
        progressTimer.current = setTimeout(async () => {
            const cur = statesRef.current[id] || {};
            const patch = { progress: Math.max(p, cur.progress || 0) };
            if (p >= 0.9 && !cur.read_at) patch.read_at = new Date().toISOString();
            const next = await wellnessService.setArticleState(id, patch);
            if (alive.current) setStates((s) => ({ ...s, [id]: next }));
        }, 600);
    }, []);
    useEffect(() => () => clearTimeout(progressTimer.current), []);

    const tryAction = async (a, action) => {
        const x = extrasFor(a.id);
        if (action.kind === 'habit') {
            await createHabit({ title: action.title, tiny_version: action.tiny || action.title, cue_type: 'after', cue: action.cue || null, schedule_type: 'daily', time_of_day: 'anytime', emoji: x.emoji, color: 'teal' });
            showToast(`New habit: ${action.title}`, 'success', { action: { label: 'Open', onClick: () => nav.push('/habits') } });
        } else {
            await addTask({ title: action.title, category: 'Inbox', priority: 1, estimated_minutes: 15, focus_date: dayKey(), description: `From the article "${a.title}".` });
            showToast('Added to Today\'s Focus', 'success', { action: { label: 'Open', onClick: () => nav.push('/tasks') } });
        }
        const next = [...new Set([...tried, a.id])];
        setTried(next);
        write('wellness_tried', next);
    };

    return {
        ready, cfg, settings, checkin, setCheckin, today, diaryMood, wind, suggestion, canSaveGratitude, player, setPlayer, routineOpen, setRoutineOpen,
        states, shelf, setShelf, cat, setCat, q, setQ, tried, categories, list, continueCount, savedCount, setBreaks, setWind,
        finishPractice, bookmark, saveProgress, tryAction, load, tasks, addTask, updateTask, closePlayer, breatheFromRoutine,
    };
}
