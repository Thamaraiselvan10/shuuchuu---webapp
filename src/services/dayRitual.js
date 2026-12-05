import { addDays } from 'date-fns';
import { taskService } from './taskService';
import { rewardService } from './rewardService';
import { dayKey } from '../utils/taskInsights';

/*
 * Shared "Close your day" actions, used by the Dashboard sheet and the evening Arrival
 * so the two never drift apart (RIT-2). Rewards still go only through rewardService (rule 5).
 */

export const CLOSED_KEY = 'dashboard_day_closed';

export const isDayClosed = (day = dayKey()) => {
    try { return localStorage.getItem(CLOSED_KEY) === day; } catch { return false; }
};

/** Keep `moveIds` for tomorrow and send `dropIds` back to the list. Caller refreshes tasks. */
export const moveFocusToTomorrow = async (moveIds, dropIds) => {
    if (moveIds.length) await taskService.setFocusDay(moveIds, dayKey(addDays(new Date(), 1)));
    if (dropIds.length) await taskService.setFocusDay(dropIds, null);
};

/** Mark today closed (counts toward the Clean Close badge, MOM-2). */
export const markDayClosed = (day = dayKey()) => {
    rewardService.markDayClosed(day);
    try { localStorage.setItem(CLOSED_KEY, day); } catch { /* storage unavailable */ }
    // The sidebar's Today dot listens for this (NAV-1).
    try { window.dispatchEvent(new Event('shuuchuu:day-closed')); } catch { /* no window */ }
};
