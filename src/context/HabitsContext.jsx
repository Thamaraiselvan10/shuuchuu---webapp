import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { habitService } from '../services/habitService';
import { social, socialAvailable, onSocialChanged } from '../platform';
import { habitStats } from '../utils/habitInsights';

const HabitsContext = createContext();

export const useHabits = () => useContext(HabitsContext);

/*
 * Habits state. `habits` = active habits (what other sections count),
 * `allHabits` includes paused and archived. Each habit carries `stats`
 * (streak, strength, due today, ...) plus the older fields other pages
 * read: `streak`, `maxStreak`, `completedToday`.
 */
export const HabitsProvider = ({ children }) => {
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [day, setDay] = useState(() => new Date().toDateString());

    const refreshHabits = useCallback(async () => {
        try {
            setRows(await habitService.getAll());
            setError(null);
        } catch (err) {
            console.error('Failed to load habits', err);
            setError(err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { refreshHabits(); }, [refreshHabits]);

    // SOC-8: the main process unlinks a habit when its buddy group ends or I leave; reload so the screen follows.
    useEffect(() => onSocialChanged((p) => { if ((p?.parts || []).includes('habits')) refreshHabits(); }), [refreshHabits]);

    // Recompute "today" after midnight.
    useEffect(() => {
        const t = setInterval(() => {
            const d = new Date().toDateString();
            setDay(prev => (prev === d ? prev : d));
        }, 60 * 1000);
        return () => clearInterval(t);
    }, []);

    const allHabits = useMemo(() => rows.map(h => {
        const stats = habitStats(h);
        return {
            ...h,
            stats,
            streak: stats.streak,
            maxStreak: stats.best,
            completedToday: stats.todayKind === 'done' || stats.todayKind === 'more',
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }), [rows, day]);

    const habits = useMemo(() => allHabits.filter(h => h.status === 'active'), [allHabits]);

    // SOC-8: a check-in on a buddy habit is published soon after (the main process diffs my logs; nothing else leaves this PC).
    const rowsRef = useRef(rows);
    rowsRef.current = rows;
    const nudgeTimer = useRef(null);
    const nudgeBuddies = () => {
        if (!socialAvailable() || !rowsRef.current.some(h => h.shared_habit_id)) return;
        clearTimeout(nudgeTimer.current);
        nudgeTimer.current = setTimeout(() => { social.refresh(); }, 1500);
    };
    useEffect(() => () => clearTimeout(nudgeTimer.current), []);

    const run = async (fn) => {
        try {
            await fn();
        } finally {
            await refreshHabits();
        }
    };
    const runLog = async (fn) => { await run(fn); nudgeBuddies(); };

    const createHabit = async (data) => {
        let id;
        await run(async () => { id = await habitService.create(data); });
        return id;
    };
    const updateHabit = (id, updates) => run(() => habitService.update(id, updates));
    const deleteHabit = (id) => run(() => habitService.delete(id));
    const setHabitLog = (id, date, kind) => runLog(() => habitService.setLog(id, date, kind));
    const toggleHabitLog = (id, date = new Date()) => runLog(() => habitService.toggleLog(id, date));
    const pauseHabit = (id) => run(() => habitService.pause(id));
    const resumeHabit = (habit) => runLog(() => habitService.resume(habit));
    const archiveHabit = (id) => run(() => habitService.update(id, { status: 'archived' }));
    const unarchiveHabit = (id) => run(() => habitService.update(id, { status: 'active', paused_at: null }));

    return (
        <HabitsContext.Provider value={{
            habits, allHabits, loading, error, refreshHabits,
            createHabit, updateHabit, deleteHabit,
            setHabitLog, toggleHabitLog,
            pauseHabit, resumeHabit, archiveHabit, unarchiveHabit,
        }}>
            {children}
        </HabitsContext.Provider>
    );
};
