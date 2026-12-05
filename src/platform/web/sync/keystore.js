/* Where the derived diary key is kept between runs (SYNC-1 Step 4a-2): one IndexedDB record ('diary-sync-key' in the
 * shared 'sqlitedb' store) holding { userId, key: CryptoKey (non-extractable), salt }. The passphrase itself is never
 * stored. Without IndexedDB the key lives in memory only, so the passphrase is asked again after a reload. */
import { idbGet, idbPut, idbDel } from '../idbStore.js';

const KEY = 'diary-sync-key';

/** load() is async here (IndexedDB); the caller awaits it once and passes the result to createDiary as `initial`.
 * save()/clear() stay synchronous for the diary: they update memory at once and write IndexedDB in the background. */
export const createIdbKeyStorage = () => {
    let v = null;
    return {
        async load() {
            try { v = (await idbGet(KEY)) || null; } catch (e) { console.warn('[sync] could not read the diary key:', e && e.message); }
            return v;
        },
        save(obj) {
            v = obj;
            Promise.resolve().then(() => idbPut(KEY, obj)).catch((e) => console.warn('[sync] could not save the diary key:', e && e.message));
        },
        clear() {
            v = null;
            Promise.resolve().then(() => idbDel(KEY)).catch(() => { /* already gone */ });
        },
    };
};

export const createMemoryStorage = (initial = null) => {
    let v = initial;
    return { load: () => v, save: (o) => { v = o; }, clear: () => { v = null; } };
};
