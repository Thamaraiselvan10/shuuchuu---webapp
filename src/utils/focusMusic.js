/*
 * Focus music rules (FOCUS-9). Pure functions: no React, no WebAudio, no storage.
 * settings.currentTrack holds only { id, name, type } (never the file data); the user's own
 * MP3s live in settings.playlist with their src. Built-in ids start with "builtin:".
 */
import { BUILTIN_TRACKS } from '../data/soundscapes.js';

// FOCUS-14: the default is "Shuffle lo-fi beats": each session plays a different lo-fi beat, picked at random.
// It is a choice, not a sound: resolveTrack() turns it into one real beat, re-rolled by rollShuffle().
export const SHUFFLE_ID = 'builtin:shuffle-lofi';
export const SHUFFLE_TRACK = { id: SHUFFLE_ID, name: 'Shuffle lo-fi beats', blurb: 'A different beat each session', type: 'builtin', group: 'lofi' };
export const DEFAULT_TRACK_ID = SHUFFLE_ID;

let shufflePick = null;
const lofiPool = () => BUILTIN_TRACKS.filter((t) => t.group === 'lofi');
/** Pick the next random lo-fi beat (never the same one twice in a row). `rand` is injectable for checks. */
export const rollShuffle = (rand = Math.random) => {
    const pool = lofiPool();
    if (!pool.length) return null;
    const others = pool.length > 1 ? pool.filter((t) => t.id !== shufflePick?.id) : pool;
    shufflePick = others[Math.floor(rand() * others.length)] || pool[0];
    return shufflePick;
};
export const shuffledTrack = () => shufflePick || rollShuffle();

export const isBuiltinId = (id) => typeof id === 'string' && id.startsWith('builtin:');

/** What is stored in settings.currentTrack: never a src. */
export const trackRef = (t) => ({
    id: t.id,
    name: t.name,
    type: isBuiltinId(t.id) ? 'builtin' : 'file',
});

export const defaultTrackRef = () => trackRef(SHUFFLE_TRACK);

/** The user's own files (they have a src and are not built-in). */
export const userTracks = (playlist) =>
    (Array.isArray(playlist) ? playlist : []).filter((t) => t && t.id && t.src && !isBuiltinId(t.id));

export const allTracks = (playlist) => [...BUILTIN_TRACKS, ...userTracks(playlist)];

/** The playable track for a stored reference: a built-in, one of the user's files (with src), else the default. */
export const resolveTrack = (currentTrack, playlist) => {
    const id = currentTrack && currentTrack.id;
    if (id === SHUFFLE_ID) return shuffledTrack() || BUILTIN_TRACKS[0];
    const builtin = BUILTIN_TRACKS.find((b) => b.id === id);
    if (builtin) return builtin;
    const mine = userTracks(playlist).find((t) => t.id === id);
    if (mine) return mine;
    return shuffledTrack() || BUILTIN_TRACKS[0];
};

/**
 * Picker groups (FOCUS-10): Lo-fi beats, Ambient, Yours. Empty groups are left out.
 * `builtins` is a parameter only so the check script can try it with the lo-fi tracks.
 */
export const trackGroups = (playlist, builtins = BUILTIN_TRACKS) => {
    const groups = [
        { key: 'lofi', label: 'Lo-fi beats', tracks: [SHUFFLE_TRACK, ...builtins.filter((t) => t.group === 'lofi')] },
        { key: 'ambient', label: 'Ambient', tracks: builtins.filter((t) => t.group === 'ambient') },
        { key: 'yours', label: 'Yours', tracks: userTracks(playlist) },
    ];
    return groups.filter((g) => g.tracks.length > 0);
};

/** The next of the user's files after `id` (wraps round). null when there are none. */
export const nextUserTrack = (playlist, id) => {
    const mine = userTracks(playlist);
    if (!mine.length) return null;
    const i = mine.findIndex((t) => t.id === id);
    return mine[(i + 1) % mine.length];
};

// The two files that used to ship in public/music and are no longer offered.
const OLD_BUNDLED = /\/music\/(lofi|piano)\.mp3$/;

/** Old settings -> new: drop broken or retired playlist items, store a reference only. */
export const migrateMusic = ({ playlist, currentTrack }) => {
    const list = (Array.isArray(playlist) ? playlist : []).filter(
        (t) => t && t.id && t.src && !OLD_BUNDLED.test(String(t.src)),
    );
    if (currentTrack && currentTrack.id === SHUFFLE_ID) return { playlist: list, currentTrack: trackRef(SHUFFLE_TRACK) };
    return { playlist: list, currentTrack: trackRef(resolveTrack(currentTrack, list)) };
};
