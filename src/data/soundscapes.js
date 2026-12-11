/*
 * Built-in focus sounds (FOCUS-9, FOCUS-10). Pure data: the recipes that make them are in
 * src/services/soundscapes.js (ambient) and src/services/lofiEngine.js (lo-fi beats), the player is in
 * src/services/sound.js. Ids start with "builtin:". The default is Soft rain (utils/focusMusic.js).
 * group: 'ambient' | 'lofi'. The eight lo-fi beats come from data/lofiTracks.js and are listed first.
 * Compare ids by equality only: never startsWith('builtin:lofi') ("Lo-fi pad" is builtin:lofi).
 * Explicit .js extensions so plain Node (scripts/check-*.mjs) can import this file.
 */
import { LOFI_TRACKS } from './lofiTracks.js';

const AMBIENT = [
    { id: 'builtin:rain', name: 'Soft rain', blurb: 'Steady rain on a window', type: 'builtin', group: 'ambient' },
    { id: 'builtin:brown', name: 'Brown noise', blurb: 'Deep and even; hides chatter', type: 'builtin', group: 'ambient' },
    { id: 'builtin:drone', name: 'Warm drone', blurb: 'A slow, warm hum', type: 'builtin', group: 'ambient' },
    { id: 'builtin:lofi', name: 'Lo-fi pad', blurb: 'Soft chords and a little vinyl', type: 'builtin', group: 'ambient' },
];

export const BUILTIN_TRACKS = [
    ...LOFI_TRACKS.map(({ id, name, blurb, type, group }) => ({ id, name, blurb, type, group })),
    ...AMBIENT,
];
