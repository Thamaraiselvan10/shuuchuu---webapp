import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { rewardService } from '../services/rewardService';
import { levelFor } from '../utils/rewardRules';
import { useTasks } from './TasksContext';
import { useHabits } from './HabitsContext';
import { useTimerContext } from './TimerContext';
import { useSettings } from './SettingsContext';
import { useToast } from './ToastContext';
import { play as playSound } from '../services/sound';

/*
 * Momentum (MOM-1..3): keeps the reward ledger in step with what you do.
 * Syncs shortly after tasks, habits or focus sessions change, and every few minutes.
 * Brief: docs/phase-one/briefs/momentum.md
 */

const RewardsContext = createContext(null);
export const useRewards = () => useContext(RewardsContext) || { enabled: false, balance: 0, level: levelFor(0), refresh: () => {} };

const SOURCE_WORDS = { task: 'task', focus: 'focus session', habit: 'check-in', lucky: 'lucky find', restore: 'done again' };

export const RewardsProvider = ({ children }) => {
    const { completions, tasks } = useTasks();
    const { habits } = useHabits();
    const { focusHistory, isActive } = useTimerContext();
    const { settings } = useSettings();
    const { showToast } = useToast() || {};
    const enabled = settings.momentum?.enabled !== false;
    const toasts = settings.momentum?.toasts !== false;

    const [summary, setSummary] = useState({ balance: 0, xp: 0, earnedToday: 0, unseenBadges: 0, ready: false });
    const [version, setVersion] = useState(0); // bumps after each sync so pages can reload
    const timer = useRef(null);
    const first = useRef(true);

    const refresh = useCallback(async ({ quiet = false } = {}) => {
        if (!enabled) return null;
        try {
            const res = await rewardService.sync();
            const st = await rewardService.getState();
            setSummary({
                balance: st.balance, xp: st.xp, earnedToday: st.earnedToday, ready: true,
                unseenBadges: Object.values(st.badges).filter(b => !Number(b.seen)).length,
            });
            setVersion(v => v + 1);
            if (!quiet && toasts && showToast && res) {
                const earned = res.added.filter(r => ['task', 'focus', 'habit', 'lucky', 'restore'].includes(r.source));
                const coins = earned.reduce((s, r) => s + r.coins, 0);
                if (coins > 0) playSound('coin'); // UI-5: sound only; the coins were already paid by the engine
                if (earned.length === 1 && coins > 0) {
                    const r = earned[0];
                    showToast(`+${r.coins} coins for a ${SOURCE_WORDS[r.source] || 'win'}${r.source === 'lucky' ? '!' : ''}`, 'success');
                } else if (earned.length > 1 && coins > 0) {
                    showToast(`+${coins} coins`, 'success');
                } else if (earned.some(r => r.note?.includes('Daily limit'))) {
                    showToast('Daily coin limit reached. Your work still counts for XP and badges.', 'info');
                }
                res.badges.forEach(b => showToast(`Badge unlocked: ${b.name}`, 'success', { action: { label: 'See it', onClick: () => { window.location.hash = '#/momentum'; } } }));
                if (res.welcomeBack) showToast(`Welcome back! +${res.welcomeBack.coins} coins to restart.`, 'success');
                if (res.freezesUsed.length) showToast(`A streak freeze covered ${res.freezesUsed.length === 1 ? 'a missed day' : `${res.freezesUsed.length} missed days`}. Your streak is safe.`, 'info');
                if (res.freezesEarned.length) showToast('You earned a streak freeze for 7 days in a row.', 'success');
            }
            return res;
        } catch (err) {
            console.error('Momentum sync failed', err);
            return null;
        }
    }, [enabled, toasts, showToast]);

    // Debounced sync after activity changes. The first run is quiet (no toasts for old activity).
    const habitSig = habits.map(h => `${h.id}:${h.stats?.todayKind || ''}`).join(',');
    const taskSig = `${completions.length}:${tasks.filter(t => t.status === 'completed').length}`;
    const focusSig = `${(focusHistory || []).reduce((s, h) => s + (h.minutes || 0), 0)}:${isActive}`;
    useEffect(() => {
        if (!enabled) return undefined;
        clearTimeout(timer.current);
        const quiet = first.current;
        timer.current = setTimeout(() => { refresh({ quiet }); first.current = false; }, quiet ? 400 : 1200);
        return () => clearTimeout(timer.current);
    }, [enabled, refresh, habitSig, taskSig, focusSig]);

    useEffect(() => {
        if (!enabled) return undefined;
        const t = setInterval(() => refresh({ quiet: true }), 5 * 60 * 1000);
        return () => clearInterval(t);
    }, [enabled, refresh]);

    const value = {
        enabled,
        ...summary,
        level: levelFor(summary.xp),
        version,
        refresh,
    };
    return <RewardsContext.Provider value={value}>{children}</RewardsContext.Provider>;
};
