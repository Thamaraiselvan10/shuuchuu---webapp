// MIRRORS src/pages/Habits.jsx @ 0102ed4
// Habits home logic for phones and tablets: same contexts, services and storage keys (habits_intro_seen,
// habits_ideas_collapsed, habits_cards_hidden, habits_open_lists) as the desktop page. Presentation: HabitsBody.jsx.
import { useEffect, useMemo, useState } from 'react';
import { startOfWeek, format, getDay, addDays } from 'date-fns';
import { useHabits } from '../../../../context/HabitsContext';
import { useToast } from '../../../../context/ToastContext';
import { useCelebration } from '../../../../context/CelebrationContext';
import { TIME_OF_DAY, dayKey, milestoneFor, scheduleOf, strugglingHabits } from '../../../../utils/habitInsights';
import { readPref, writePref } from '../../../../services/syncedStore';
import { play as playSound } from '../../../../services/sound';
import { haptic } from '../../lib/haptics';

const read = readPref;
const write = (key, value) => writePref(key, value, key === 'habits_cards_hidden' ? {} : undefined);

// HABIT-8: "Next: Thu" for a habit that is not due today.
export const nextDueLabel = (h) => {
    const s = scheduleOf(h);
    if (s.type === 'weekly') return null;
    for (let i = 1; i <= 7; i++) {
        const d = addDays(new Date(), i);
        if (s.days.has(getDay(d))) return `Next: ${format(d, 'EEE')}`;
    }
    return null;
};

export const currentPeriod = () => {
    const h = new Date().getHours();
    return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
};

export const freshStartLine = () => {
    const now = new Date();
    if (now.getDate() === 1) return `A new month. ${format(now, 'MMMM')} is a fresh start.`;
    if (getDay(now) === 1) return 'Monday: a fresh start for the week.';
    return 'Small steps, on the right days.';
};

export function useHabitsData() {
    const { showToast } = useToast();
    const { triggerCelebration } = useCelebration();
    const {
        habits, allHabits, loading, createHabit, updateHabit, setHabitLog,
        pauseHabit, resumeHabit, unarchiveHabit, archiveHabit,
    } = useHabits();

    const [builder, setBuilder] = useState({ open: false, data: null });
    const [introOpen, setIntroOpen] = useState(false);
    const [introStart, setIntroStart] = useState(0);
    const [ideasPref, setIdeasPref] = useState(() => read('habits_ideas_collapsed', null));
    const [justChecked, setJustChecked] = useState(null);
    const [openLists, setOpenLists] = useState(() => read('habits_open_lists', { notToday: false, paused: false, archived: false }));
    const [hidden, setHidden] = useState(() => read('habits_cards_hidden', {}));

    const today = dayKey();
    const weekKey = dayKey(startOfWeek(new Date(), { weekStartsOn: 1 }));

    useEffect(() => write('habits_open_lists', openLists), [openLists]);
    useEffect(() => write('habits_cards_hidden', hidden), [hidden]);
    useEffect(() => { if (ideasPref !== null) write('habits_ideas_collapsed', ideasPref); }, [ideasPref]);

    const openIntro = (start = 0) => { setIntroStart(start); setIntroOpen(true); };
    const closeIntro = () => {
        write('habits_intro_seen', true);
        setIntroOpen(false);
    };
    // First visit: intro slides (HABIT-1).
    useEffect(() => {
        if (!loading && !read('habits_intro_seen', false)) openIntro(0);
    }, [loading]);

    const due = useMemo(() => habits.filter(h => h.stats.dueToday || h.stats.todayKind), [habits]);
    const notToday = useMemo(() => habits.filter(h => !h.stats.dueToday && !h.stats.todayKind), [habits]);
    const paused = useMemo(() => allHabits.filter(h => h.status === 'paused'), [allHabits]);
    const archived = useMemo(() => allHabits.filter(h => h.status === 'archived'), [allHabits]);

    const countable = due.filter(h => h.stats.todayKind !== 'skip');
    const doneCount = countable.filter(h => h.completedToday).length;

    const groups = useMemo(() => TIME_OF_DAY.map(t => ({
        ...t,
        items: due.filter(h => (h.time_of_day || 'anytime') === t.id),
    })).filter(g => g.items.length), [due]);

    const broken = habits.filter(h => h.stats.broken && !h.completedToday);
    const struggling = strugglingHabits(habits);
    const showReview = [0, 1].includes(getDay(new Date())) && hidden.review !== weekKey && habits.length > 0;
    const showWelcome = broken.length > 0 && hidden.welcome !== today;

    const flash = (id) => {
        setJustChecked(id);
        setTimeout(() => setJustChecked(c => (c === id ? null : c)), 700);
    };

    /* ---------- Actions ---------- */
    const check = async (h, kind = 'done') => {
        const before = h.stats;
        await setHabitLog(h.id, new Date(), kind);
        haptic('tick');
        flash(h.id);

        const weekCompletes = before.unit === 'week' && before.week.done + 1 === before.week.target;
        const newStreak = before.unit === 'day' ? before.streak + 1 : before.streak + (weekCompletes ? 1 : 0);
        const milestone = (before.unit === 'day' || weekCompletes) ? milestoneFor(newStreak, before.unit) : null;
        const othersLeft = countable.filter(x => x.id !== h.id && !x.completedToday).length;
        // UI-5: the celebration plays its own sound (milestone chord, or the four-note run for a full day).
        if (!milestone && !(othersLeft === 0 && countable.length > 1)) playSound('habitCheck');

        if (milestone) {
            triggerCelebration('habit_milestone', `${h.title}: ${milestone}`);
        } else if (othersLeft === 0 && countable.length > 1) {
            triggerCelebration('habits');
        } else if (kind === 'more') {
            showToast(h.full_version ? `Did more: ${h.full_version} 💪` : 'Did more today 💪', 'success');
        } else {
            showToast(h.identity ? `+1 vote for someone who ${h.identity}` : 'Done. Tiny counts.', 'success');
        }
    };

    const more = async (h) => {
        if (!h.completedToday) return check(h, 'more');
        await setHabitLog(h.id, new Date(), 'more');
        playSound('habitCheck');
        flash(h.id);
        showToast(h.full_version ? `Did more: ${h.full_version} 💪` : 'Did more today 💪', 'success');
        return undefined;
    };

    const less = async (h) => { await setHabitLog(h.id, new Date(), 'done'); };

    const clear = async (h) => {
        const prev = h.stats.todayKind;
        await setHabitLog(h.id, new Date(), null);
        showToast(`Cleared today for ${h.title}`, 'info', { action: { label: 'Undo', onClick: () => setHabitLog(h.id, new Date(), prev) } });
    };

    const skip = async (h) => {
        const prev = h.stats.todayKind;
        await setHabitLog(h.id, new Date(), 'skip');
        showToast('Rest day. Your streak is safe.', 'info', { action: { label: 'Undo', onClick: () => setHabitLog(h.id, new Date(), prev) } });
    };

    const pause = async (h) => {
        await pauseHabit(h.id);
        showToast(`${h.title} paused. Its history is kept.`, 'info', { action: { label: 'Undo', onClick: () => resumeHabit({ ...h, paused_at: null }) } });
    };

    const saveHabit = async (data) => {
        if (builder.data) {
            await updateHabit(builder.data.id, data);
            showToast('Habit updated', 'success');
        } else {
            await createHabit(data);
            showToast(`${data.title} starts today. Two minutes is enough.`, 'success');
        }
    };

    const toggleList = (key) => setOpenLists(prev => ({ ...prev, [key]: !prev[key] }));

    return {
        habits, allHabits, loading, builder, setBuilder, introOpen, introStart, openIntro, closeIntro,
        ideasCollapsed: ideasPref ?? habits.length >= 3, toggleIdeas: () => setIdeasPref(!(ideasPref ?? habits.length >= 3)),
        justChecked, openLists, toggleList, hidden, setHidden, today, weekKey,
        due, notToday, paused, archived, countable, doneCount, groups, broken, struggling, showReview, showWelcome,
        check, more, less, clear, skip, pause, saveHabit, resumeHabit, unarchiveHabit, archiveHabit,
    };
}
