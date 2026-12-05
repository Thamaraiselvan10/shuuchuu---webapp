import { dbQuery, capabilities } from '../platform';
import { appMeta } from './appMetaService';
import { EMPTY_ONBOARDING, USAGE_TABLES } from '../utils/onboardingRules';

/*
 * Onboarding state (SET-4): app_meta.onboarding = { welcomed, tour, existing? }.
 * Local only. In a plain browser (no desktop bridge, so no database) it falls back to localStorage.
 * Changes are announced with CHANGED_EVENT so Arrival can re-check whether it may open.
 */

const KEY = 'onboarding';
export const CHANGED_EVENT = 'shuuchuu:onboarding-changed';

let cache; // undefined = not loaded yet

const readLocal = () => { try { return JSON.parse(localStorage.getItem(`meta_${KEY}`)); } catch { return null; } };
const writeLocal = (v) => { try { localStorage.setItem(`meta_${KEY}`, JSON.stringify(v)); } catch { /* storage unavailable */ } };

export const onboardingService = {
    /** The loaded state: undefined before load(), then null (never welcomed) or the object. */
    cached: () => cache,

    load: async () => {
        if (cache !== undefined) return cache;
        try {
            cache = (capabilities.localDatabase ? await appMeta.get(KEY, null) : readLocal()) || null;
        } catch (err) {
            console.error('Onboarding: could not read state', err);
            cache = null;
        }
        return cache;
    },

    /** Merge a patch into the stored state and tell listeners. */
    update: async (patch) => {
        const next = { ...EMPTY_ONBOARDING, ...(cache || {}), ...patch };
        cache = next;
        try {
            if (capabilities.localDatabase) await appMeta.set(KEY, next); else writeLocal(next);
        } catch (err) {
            console.error('Onboarding: could not save state', err);
        }
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(CHANGED_EVENT, { detail: next }));
        return next;
    },

    /** Row counts for the tables that mean "already used the app". Throws if the database cannot be read. */
    countUsage: async () => {
        if (!capabilities.localDatabase) return {};
        const counts = {};
        for (const table of USAGE_TABLES) {
            const rows = await dbQuery(`SELECT COUNT(*) AS c FROM ${table}`);
            counts[table] = Number(rows?.[0]?.c) || 0;
        }
        return counts;
    },
};
