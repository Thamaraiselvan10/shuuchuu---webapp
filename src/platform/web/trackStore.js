// WEB-ONLY. The user's own MP3s (Settings > Focus sound) live in IndexedDB, not in localStorage.
//
// Desktop keeps each track in settings.playlist with a data: URL as `src`. A 5 MB MP3 is ~6.7 MB as a data URL, which does
// not fit in localStorage (about 5 MB for the whole origin). So on the web:
//   - the app keeps playable srcs in memory (data: right after an upload, blob: after a reload);
//   - what is written to localStorage has `src: 'idb:<id>'` and the bytes are in IndexedDB ('track:<id>');
//   - on load the blob is read back and given a blob: URL (hydrateTracks).
// SettingsContext calls settingsForStorage() and hydrateTracks() (see its `// WEB:` markers); nothing else knows about this.
import { idbGet, idbPut, idbDel, idbKeys } from './idbStore.js';

const PREFIX = 'track:';
const REF = 'idb:';
const stored = new Set(); // ids whose bytes are known to be in IndexedDB (or are being written)

const isUser = (t) => t && t.id && typeof t.src === 'string' && !String(t.id).startsWith('builtin:');

const dataUrlToBlob = async (dataUrl) => (await fetch(dataUrl)).blob();

const save = async (id, src) => {
    try {
        const blob = src.startsWith('data:') ? await dataUrlToBlob(src) : await (await fetch(src)).blob();
        await idbPut(PREFIX + id, blob);
    } catch (e) {
        stored.delete(id); // try again on the next settings change
        console.warn('A track could not be saved to this browser:', e);
    }
};

/** The settings object as it is written to localStorage: playlist srcs become `idb:<id>`; new uploads are stored in IndexedDB. */
export const settingsForStorage = (settings) => {
    const list = settings && settings.playlist;
    if (!Array.isArray(list) || !list.some(isUser)) return settings;
    const playlist = list.map((t) => {
        if (!isUser(t) || t.src.startsWith(REF)) return t;
        if (!stored.has(t.id)) { stored.add(t.id); if (t.src.startsWith('data:')) save(t.id, t.src); }
        return { ...t, src: REF + t.id };
    });
    return { ...settings, playlist };
};

/**
 * Give every stored track a playable blob: URL. Resolves the new playlist, or null when nothing changed.
 * A track whose bytes are gone (browser data cleared) is dropped. Bytes no playlist item points to are removed.
 */
export const hydrateTracks = async (playlist) => {
    const list = Array.isArray(playlist) ? playlist : [];
    let changed = false;
    const out = [];
    for (const t of list) {
        if (!isUser(t) || !t.src.startsWith(REF)) { out.push(t); continue; }
        changed = true;
        try {
            const blob = await idbGet(PREFIX + t.id);
            if (!blob) continue;
            stored.add(t.id);
            out.push({ ...t, src: URL.createObjectURL(blob) });
        } catch { /* unreadable: dropped like a missing one */ }
    }
    try {
        const keep = new Set(list.filter(isUser).map((t) => PREFIX + t.id));
        for (const k of await idbKeys(PREFIX)) if (!keep.has(k)) { stored.delete(k.slice(PREFIX.length)); await idbDel(k); }
    } catch { /* cleanup is best effort */ }
    return changed ? out : null;
};
