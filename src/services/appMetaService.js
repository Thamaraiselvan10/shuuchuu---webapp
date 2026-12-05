import { dbQuery } from '../platform';

/*
 * Small key-value store for app-level notes that are not rewards (app_meta table, in backups).
 * Used by the Extensions page (EXT-1) for "I'd use this" toggles and suggestions.
 * Local only: no network.
 */

const parse = (v, fallback) => {
    try { return v == null ? fallback : JSON.parse(v); } catch { return fallback; }
};

export const appMeta = {
    get: async (key, fallback = null) => {
        const rows = await dbQuery('SELECT value FROM app_meta WHERE key = ?', [key]);
        return rows?.[0] ? parse(rows[0].value, fallback) : fallback;
    },
    set: (key, value) => dbQuery('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [key, JSON.stringify(value)]),
};

const INTEREST_KEY = 'ext_interest';
const SUGGESTIONS_KEY = 'ext_suggestions';

export const extensionService = {
    /** { [extensionId]: true } */
    getInterest: async () => (await appMeta.get(INTEREST_KEY, {})) || {},
    setInterest: (map) => appMeta.set(INTEREST_KEY, map),
    /** [{ text, at }] newest first */
    getSuggestions: async () => {
        const list = await appMeta.get(SUGGESTIONS_KEY, []);
        return Array.isArray(list) ? list : [];
    },
    setSuggestions: (list) => appMeta.set(SUGGESTIONS_KEY, list),
};
