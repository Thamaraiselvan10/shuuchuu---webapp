/*
 * Built-in focus sounds (FOCUS-9). Pure data: the recipes that make them are in
 * src/services/soundscapes.js, the player is in src/services/sound.js.
 * Ids start with "builtin:". The default is Soft rain (utils/focusMusic.js).
 */
export const BUILTIN_TRACKS = [
    { id: 'builtin:rain', name: 'Soft rain', blurb: 'Steady rain on a window', type: 'builtin' },
    { id: 'builtin:brown', name: 'Brown noise', blurb: 'Deep and even; hides chatter', type: 'builtin' },
    { id: 'builtin:drone', name: 'Warm drone', blurb: 'A slow, warm hum', type: 'builtin' },
    { id: 'builtin:lofi', name: 'Lo-fi pad', blurb: 'Soft chords and a little vinyl', type: 'builtin' },
];
