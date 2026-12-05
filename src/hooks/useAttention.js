import { useCallback, useSyncExternalStore } from 'react';
import { attentionStore } from '../services/attentionService';
import { isSnoozed } from '../utils/attentionRules';

/*
 * TASK-6: state of the "needs a new date" cue. `quiet` is true after "Not now" until tomorrow.
 * Snooze lives in app_meta key `attention_snooze` (attentionService).
 */
export const NEED_DATE_KEY = 'needdate';

export const useAttention = () => {
    const snoozeMap = useSyncExternalStore(attentionStore.subscribe, attentionStore.getSnapshot);
    const quiet = isSnoozed(snoozeMap, NEED_DATE_KEY);
    const snooze = useCallback(() => attentionStore.snooze(NEED_DATE_KEY), []);
    return { quiet, snooze };
};

export default useAttention;
