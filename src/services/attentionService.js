import { appMeta } from './appMetaService';
import { onSyncApplied } from '../platform';
import { pruneSnooze, tomorrowKey } from '../utils/attentionRules';

/*
 * TASK-6: "Not now" snoozes for the needs-a-new-date cue.
 * Stored in app_meta key `attention_snooze` ({ [key]: 'yyyy-MM-dd' }), so it travels with sync.
 * Key 'needdate' quiets the cue on the Tasks "need a new date" button.
 */

const KEY = 'attention_snooze';
let state = {};
let loaded = false;
let loading = null;
const listeners = new Set();

const emit = () => listeners.forEach((l) => l());

const load = () => {
    if (!loading) {
        loading = appMeta.get(KEY, {}).then((v) => {
            state = v && typeof v === 'object' ? v : {};
            loaded = true;
            emit();
        }).catch(() => { loaded = true; });
        onSyncApplied((tables) => {
            if (Array.isArray(tables) && (tables.includes('app_meta') || tables.includes('*'))) {
                appMeta.get(KEY, {}).then((v) => { state = v && typeof v === 'object' ? v : {}; emit(); }).catch(() => {});
            }
        });
    }
    return loading;
};

export const attentionStore = {
    subscribe: (cb) => { listeners.add(cb); load(); return () => listeners.delete(cb); },
    getSnapshot: () => state,
    isLoaded: () => loaded,
    /** Quiet the cue until tomorrow. */
    snooze: async (key) => {
        await load();
        state = { ...pruneSnooze(state), [key]: tomorrowKey() };
        emit();
        await appMeta.set(KEY, state);
    },
    /** Test and Undo helper. */
    clear: async (key) => {
        const { [key]: _gone, ...rest } = state;
        state = rest;
        emit();
        await appMeta.set(KEY, state);
    },
};
