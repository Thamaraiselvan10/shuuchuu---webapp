// MIRRORS src/pages/HabitDetails.jsx @ 0102ed4
// Habit detail logic for phones and tablets: same contexts and services as the desktop page. Presentation: HabitDetail.jsx.
import { useEffect, useMemo } from 'react';
import { useHabits } from '../../../../context/HabitsContext';
import { useGoals } from '../../../../context/GoalsContext';
import { useToast } from '../../../../context/ToastContext';
import { useConfirm } from '../../../../context/ConfirmContext';
import { cueSentence, hardestWeekday, heatmap, usualTime } from '../../../../utils/habitInsights';

export function useHabitDetail(id, { onMissing, onDeleted } = {}) {
    const { showToast } = useToast();
    const confirm = useConfirm();
    const { goals } = useGoals();
    const {
        allHabits, loading, updateHabit, deleteHabit, setHabitLog,
        pauseHabit, resumeHabit, archiveHabit, unarchiveHabit,
    } = useHabits();
    const habit = allHabits.find(h => h.id === id) || null;

    useEffect(() => { if (id && !loading && !habit) onMissing?.(); }, [id, loading, habit, onMissing]);

    const cells = useMemo(() => (habit ? heatmap(habit, 52) : []), [habit]);

    const derived = habit ? {
        hard: hardestWeekday(habit),
        usual: usualTime(habit),
        planned: habit.time_of_day && habit.time_of_day !== 'anytime' ? habit.time_of_day : null,
        goal: habit.goal_id ? goals.find(g => g.id === habit.goal_id) : null,
        moreCount: habit.logs.filter(l => l.kind === 'more').length,
        sentence: cueSentence(habit),
    } : {};

    // Sets one day's log: 'done' | 'more' | 'skip' | null (clear).
    const setDay = async (date, kind) => { await setHabitLog(habit.id, date, kind); };

    const askDelete = async () => {
        const days = habit.logs.length;
        const ok = await confirm({
            title: `Delete “${habit.title}”?`,
            body: `Removes the habit and ${days} ${days === 1 ? 'day' : 'days'} of history. This can't be undone.`,
            tone: 'danger',
            confirmLabel: 'Delete habit',
            cancelLabel: 'Keep it',
            alternative: habit.status !== 'archived' ? { label: 'Archive instead', onSelect: () => archiveHabit(habit.id) } : null,
        });
        if (!ok) return;
        await deleteHabit(habit.id);
        showToast('Habit deleted.', 'success');
        onDeleted?.();
    };

    const save = async (data) => { await updateHabit(habit.id, data); showToast('Habit updated', 'success'); };

    return { habit, allHabits, loading, cells, ...derived, setDay, askDelete, save, pauseHabit, resumeHabit, archiveHabit, unarchiveHabit };
}
