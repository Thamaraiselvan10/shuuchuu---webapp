import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { sync, onSyncApplied, onSyncNeedsDecision } from '../platform';
import { useTasks } from '../context/TasksContext';
import { useGoals } from '../context/GoalsContext';
import { useHabits } from '../context/HabitsContext';
import { useRewards } from '../context/RewardsContext';
import { useAccount } from '../context/AccountContext';

/*
 * Cloud sync in the window (SYNC-1, step 4a-1). The engine runs in the main process; this hook only
 *  - reloads the shared contexts when the cloud changed local data (sync:applied), and returns a number that
 *    goes up each time so the layout can remount the open page (pages that load on mount reload too);
 *  - asks the first-sync question when this PC holds another account's data (sync:needsDecision).
 * Mount once, in the layout.
 */
export const useSyncBridge = () => {
    const [version, setVersion] = useState(0);
    const { askDecision } = useAccount();
    const { refreshTasks } = useTasks();
    const { refreshGoals } = useGoals();
    const { refreshHabits } = useHabits();
    const rewards = useRewards();

    // Latest functions without re-subscribing.
    const fns = useRef({});
    fns.current = { refreshTasks, refreshGoals, refreshHabits, refreshRewards: rewards.refresh };

    // Pages where the person is writing must never be remounted by a sync: a remount resets the open note and drops
    // them back to the list mid-sentence. These pages reload their own data on sync:applied instead (Notes does).
    const { pathname } = useLocation();
    const pathRef = useRef(pathname);
    pathRef.current = pathname;

    useEffect(() => onSyncApplied((tables) => {
        if (!Array.isArray(tables) || !tables.length) return;
        const f = fns.current;
        [f.refreshTasks, f.refreshGoals, f.refreshHabits]
            .forEach(fn => { try { Promise.resolve(fn && fn()).catch(() => {}); } catch { /* keep going */ } });
        try { Promise.resolve(f.refreshRewards && f.refreshRewards({ quiet: true })).catch(() => {}); } catch { /* keep going */ }
        if (pathRef.current.startsWith('/notes')) return;
        setVersion(v => v + 1);
    }), []);

    useEffect(() => {
        const off = onSyncNeedsDecision((info) => askDecision(info && info.email));
        sync.status().then((s) => { if (s && s.needsDecision) askDecision(s.email); });
        return off;
    }, [askDecision]);

    return version;
};
