/*
 * Lo-fi focus beats (FOCUS-10). Pure data: the 8 recipes the planner (utils/lofiPlan.js) turns into
 * bars of notes. Nothing here touches audio; the engine (WP2) plays the plan.
 * Ids start with "builtin:lofi-". Compare ids by equality only: never startsWith('builtin:lofi'),
 * because the older "Lo-fi pad" is builtin:lofi (an ambient sound).
 * progressions: [A, B]. A is used for the A and A' sections, B for the B section and the breakdown.
 * Drum strings are 16 steps: 'x' = hit, '.' = rest. snareVoice tells the engine which sound to use.
 * trimDb (FOCUS-10 2/3) is calibrated so each track's RMS is Soft rain minus 1.5 dB. Measured with
 * `node scripts/measure-soundscapes.mjs` (12 s offline render from bar 2, RMS over 3-12 s through the music bus,
 * Soft rain = -22.96 dBFS, target -24.46):
 *   track      trimDb  RMS dBFS  peak (bus)  peak (before compressor)
 *   dew         -7.6    -24.28    0.254       0.177
 *   moss        -7.7    -24.36    0.210       0.192
 *   window      -7.0    -24.41    0.210       0.195
 *   lanterns    -8.0    -24.25    0.227       0.213
 *   orchard     -6.6    -24.31    0.243       0.211
 *   night       -6.9    -24.38    0.217       0.196
 *   desk        -8.2    -24.31    0.226       0.200
 *   lastlight   -6.5    -24.39    0.261       0.218
 * Re-run the script and re-trim whenever the engine's gain staging or a recipe changes.
 */
export const LOFI_TRACKS = [
    {
        id: 'builtin:lofi-dew', name: 'Morning dew', blurb: 'Bright keys, a gentle beat', group: 'lofi', type: 'builtin',
        seed: 1101, bpm: 76, swing: 0.56, key: 'F',
        progressions: [['Fmaj9', 'Em7', 'Dm9', 'Cmaj7'], ['Dm9', 'Em7', 'Fmaj9', 'Cmaj7']],
        drums: { family: 'boombap', snareVoice: 'rim', kick: 'x.....x...x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', ghostProb: 0.15, hatSkipProb: 0.15, fillEvery: 8 },
        keys: 'rhodes', comp: 'push', lead: 'kalimba', leadDensity: 0.3, bass: 'root',
        texture: { vinyl: 0.3, rain: 0, crickets: 0 },
        tone: { lowpass: 4200, lfoDepth: 350, wowCents: 7, drive: 1.3, reverb: 0.16 },
        trimDb: -7.6,
    },
    {
        id: 'builtin:lofi-moss', name: 'Moss and tea', blurb: 'Brushed drums and warm chords', group: 'lofi', type: 'builtin',
        seed: 2203, bpm: 72, swing: 0.58, key: 'D dorian',
        progressions: [['Dm9', 'G13', 'Cmaj9', 'Am7'], ['Am7', 'Dm9', 'Cmaj9', 'G13']],
        drums: { family: 'laidback', snareVoice: 'brush', kick: 'x......x..x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', ghostProb: 0.25, hatSkipProb: 0.2, fillEvery: 8 },
        keys: 'felt', comp: 'whole', lead: null, leadDensity: 0, bass: 'rootFifth',
        texture: { vinyl: 0.35, rain: 0, crickets: 0 },
        tone: { lowpass: 3800, lfoDepth: 300, wowCents: 8, drive: 1.4, reverb: 0.18 },
        trimDb: -7.7,
    },
    {
        id: 'builtin:lofi-window', name: 'Window seat', blurb: 'Rain on the glass, slow keys', group: 'lofi', type: 'builtin',
        seed: 3307, bpm: 70, swing: 0.57, key: 'Ab',
        progressions: [['Dbmaj9', 'Cm7', 'Bbm9', 'Eb13sus'], ['Bbm9', 'Eb13sus', 'Dbmaj9', 'Cm7']],
        drums: { family: 'laidback', snareVoice: 'snare', kick: 'x......x..x.....', snare: '....x.......x...', hat: 'x...x...x...x...', ghostProb: 0.1, hatSkipProb: 0.2, fillEvery: 8 },
        keys: 'rhodes', comp: 'whole', lead: null, leadDensity: 0, bass: 'root',
        texture: { vinyl: 0.25, rain: 0.5, crickets: 0 },
        tone: { lowpass: 3600, lfoDepth: 300, wowCents: 7, drive: 1.3, reverb: 0.22 },
        trimDb: -7.0,
    },
    {
        id: 'builtin:lofi-lanterns', name: 'Paper lanterns', blurb: 'A music box over a soft groove', group: 'lofi', type: 'builtin',
        seed: 4409, bpm: 82, swing: 0.55, key: 'A minor',
        progressions: [['Am9', 'Dm9', 'G13', 'Cmaj7'], ['Fmaj7', 'E7b9']],
        drums: { family: 'boombap', snareVoice: 'snare', kick: 'x.....x...x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', ghostProb: 0.2, hatSkipProb: 0.15, fillEvery: 8 },
        keys: 'rhodes', comp: 'push', lead: 'musicbox', leadDensity: 0.4, bass: 'rootFifth',
        texture: { vinyl: 0.3, rain: 0, crickets: 0 },
        tone: { lowpass: 4300, lfoDepth: 350, wowCents: 6, drive: 1.3, reverb: 0.17 },
        trimDb: -8.0,
    },
    {
        id: 'builtin:lofi-orchard', name: 'Slow orchard', blurb: 'Half-time, deep and unhurried', group: 'lofi', type: 'builtin',
        seed: 5501, bpm: 68, swing: 0.56, key: 'Eb',
        progressions: [['Ebmaj9', 'Gm7', 'Abmaj7', 'Bb7sus'], ['Abmaj7', 'Bb7sus', 'Ebmaj9', 'Gm7']],
        drums: { family: 'halftime', snareVoice: 'snare', kick: 'x.........x.....', snare: '........x.......', hat: 'x.x.x.x.x.x.x.x.', ghostProb: 0.12, hatSkipProb: 0.25, fillEvery: 8 },
        keys: 'felt', comp: 'whole', lead: null, leadDensity: 0, bass: 'glide',
        texture: { vinyl: 0.3, rain: 0, crickets: 0 },
        tone: { lowpass: 3500, lfoDepth: 300, wowCents: 9, drive: 1.5, reverb: 0.2 },
        trimDb: -6.6,
    },
    {
        id: 'builtin:lofi-night', name: 'Night garden', blurb: 'Dark and quiet, crickets far off', group: 'lofi', type: 'builtin',
        seed: 6607, bpm: 66, swing: 0.56, key: 'C# minor',
        progressions: [['C#m9', 'F#m9', 'Bmaj7', 'Emaj7'], ['F#m9', 'Emaj7', 'Bmaj7', 'C#m9']],
        drums: { family: 'halftime', snareVoice: 'brush', kick: 'x.........x.....', snare: '........x.......', hat: '..x...x...x...x.', ghostProb: 0.05, hatSkipProb: 0.3, fillEvery: 8 },
        keys: 'felt', comp: 'whole', lead: null, leadDensity: 0, bass: 'root',
        texture: { vinyl: 0.3, rain: 0, crickets: 0.5 },
        tone: { lowpass: 2600, lfoDepth: 250, wowCents: 10, drive: 1.4, reverb: 0.24 },
        trimDb: -6.9,
    },
    {
        id: 'builtin:lofi-desk', name: 'Sunlit desk', blurb: 'A little more lift for busy work', group: 'lofi', type: 'builtin',
        seed: 7703, bpm: 86, swing: 0.58, key: 'G',
        progressions: [['Gmaj9', 'Bm7', 'Em9', 'Cmaj9'], ['Am9', 'D9sus']],
        drums: { family: 'boombap', snareVoice: 'snare', kick: 'x.....x...x...x.', snare: '....x.......x...', hat: 'xxxxxxxxxxxxxxxx', ghostProb: 0.2, hatSkipProb: 0.2, fillEvery: 8 },
        keys: 'rhodes', comp: 'stabs', lead: 'pluck', leadDensity: 0.5, bass: 'rootFifth',
        texture: { vinyl: 0.25, rain: 0, crickets: 0 },
        tone: { lowpass: 4500, lfoDepth: 400, wowCents: 5, drive: 1.2, reverb: 0.13 },
        trimDb: -8.2,
    },
    {
        id: 'builtin:lofi-lastlight', name: 'Last light', blurb: 'Sparse and soft, for winding down', group: 'lofi', type: 'builtin',
        seed: 8809, bpm: 74, swing: 0.55, key: 'Bb',
        progressions: [['Gm9', 'Cm9', 'F13', 'Bbmaj9'], ['Cm9', 'F13', 'Bbmaj9', 'Gm9']],
        drums: { family: 'sparse', snareVoice: 'brush', kick: 'x.........x.....', snare: '........x.......', hat: '................', ghostProb: 0, hatSkipProb: 0, fillEvery: 8 },
        keys: 'felt', comp: 'whole', lead: null, leadDensity: 0, bass: 'root',
        texture: { vinyl: 0.35, rain: 0, crickets: 0 },
        tone: { lowpass: 3300, lfoDepth: 250, wowCents: 9, drive: 1.3, reverb: 0.25 },
        trimDb: -6.5,
    },
];

export const LOFI_BY_ID = Object.fromEntries(LOFI_TRACKS.map((t) => [t.id, t]));
