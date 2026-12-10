// IndexedDB shared with the old web app: name 'shuuchuu_db', version 1, object store 'sqlitedb'.
// Keys in use: 'main' (database bytes), 'before-restore' (safety copy), 'diary-sync-key'.
// Nothing here touches indexedDB until a function is called (safe to import under Node).
const DB_NAME = 'shuuchuu_db';
const DB_VERSION = 1;
const STORE = 'sqlitedb';

let connection = null;

const open = () => {
    if (connection) return connection;
    connection = new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB is not available.')); return; }
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
            if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
        };
        req.onsuccess = () => {
            const idb = req.result;
            // Another tab/version asked to close, or the browser closed it: reopen next time.
            idb.onversionchange = () => { idb.close(); connection = null; };
            idb.onclose = () => { connection = null; };
            resolve(idb);
        };
        req.onerror = () => reject(req.error);
        req.onblocked = () => reject(new Error('IndexedDB open was blocked.'));
    }).catch((e) => { connection = null; throw e; });
    return connection;
};

const run = async (mode, fn) => {
    const idb = await open();
    return new Promise((resolve, reject) => {
        const tx = idb.transaction(STORE, mode);
        let result;
        const req = fn(tx.objectStore(STORE));
        req.onsuccess = () => { result = req.result; };
        req.onerror = () => reject(req.error);
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted.'));
    });
};

/** Value stored under `key`, or null. */
export const idbGet = async (key) => {
    const v = await run('readonly', (s) => s.get(key));
    return v === undefined ? null : v;
};

/** Store `value` (structured clone) under `key`; resolves once the transaction is durable. */
export const idbPut = async (key, value) => { await run('readwrite', (s) => s.put(value, key)); };

/** Remove `key`. */
export const idbDel = async (key) => { await run('readwrite', (s) => s.delete(key)); };

/** All keys that start with `prefix` (strings only). */
export const idbKeys = async (prefix = '') => {
    const keys = await run('readonly', (s) => s.getAllKeys());
    return (keys || []).filter((k) => typeof k === 'string' && k.startsWith(prefix));
};
