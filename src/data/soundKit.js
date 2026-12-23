/*
 * The Shuuchuu sound kit (UI-5, FOCUS-7). Pure data: nothing here touches WebAudio.
 * The engine is src/services/sound.js. Tweak a sound by editing its notes here.
 *
 * Voices (what one note sounds like): a few sine partials, each with its own level (g) and decay
 * share (d, times the note's `d`). Warm, soft, never harsh. `det` is a tiny detune in cents
 * (two sines slightly apart) for a little chorus warmth. Optional `type` (wave, default sine) and
 * `filter` ([from, to] Hz low-pass sweep) are read by the lo-fi engine only (FOCUS-10).
 *
 * Notes:  { n: 'C5', t: start seconds, d: decay seconds, v: level 0..1, voice, glide? }
 *         glide: the note starts from n / glide and slides up into n over 70 ms (a soft "lift").
 * Sweeps: { sweep: [fromHz, toHz], t, d, v, shape: 'pop' | 'rise' | 'thud' }  (a single sine glide)
 *
 * Sound:  cat (settings category), pri (priority, higher wins inside the 150 ms rate limit),
 *         len (seconds until silent, used for the no-stacking rule), wet (reverb amount), events.
 */

export const VOICES = {
    // Thumb piano: bright fundamental, a quick octave, a tiny metallic tine that dies fast.
    kalimba: { attack: 0.004, det: 5, partials: [{ r: 1, g: 1, d: 1 }, { r: 2, g: 0.26, d: 0.5 }, { r: 5.4, g: 0.07, d: 0.14 }] },
    // Wooden bar: the marimba 4th partial gives the woody "tok", softer and shorter.
    marimba: { attack: 0.003, det: 3, partials: [{ r: 1, g: 1, d: 1 }, { r: 4, g: 0.3, d: 0.3 }, { r: 10, g: 0.05, d: 0.1 }] },
    // Glass bell: long, gentle, for chimes and chords.
    bell: { attack: 0.006, det: 6, partials: [{ r: 1, g: 1, d: 1 }, { r: 2, g: 0.3, d: 0.6 }, { r: 3, g: 0.1, d: 0.35 }] },
    // Plain soft sine with a slow attack, for pads under chords and calm tones.
    soft: { attack: 0.03, det: 4, partials: [{ r: 1, g: 1, d: 1 }] },
    // FOCUS-10 lo-fi leads (only the lo-fi engine uses these two). Music box: a plain tine with two
    // quick, slightly out-of-tune overtones, like a comb being plucked.
    musicbox: { attack: 0.003, det: 4, partials: [{ r: 1, g: 1, d: 1 }, { r: 4, g: 0.22, d: 0.35 }, { r: 6.3, g: 0.08, d: 0.18 }] },
    // Soft pluck: `type` is the oscillator wave and `filter` the low-pass sweep [from Hz, to Hz] over the note.
    pluck: { attack: 0.004, det: 3, type: 'triangle', filter: [3000, 600], partials: [{ r: 1, g: 1, d: 1 }, { r: 2, g: 0.2, d: 0.5 }] },
};

const run = (notes, voice, gap, d, v = 1, t0 = 0) => notes.map((n, i) => ({ n, t: t0 + i * gap, d, v, voice }));

export const SOUNDS = {
    // ----- Focus: the timer -----
    timerStart: { cat: 'focus', pri: 1, len: 0.7, wet: 0.2, events: [
        { n: 'C5', t: 0, d: 0.32, v: 0.8, voice: 'kalimba' },
        { n: 'G5', t: 0.1, d: 0.42, v: 1, voice: 'kalimba' },
    ] },
    timerPause: { cat: 'focus', pri: 1, len: 0.2, wet: 0.1, events: [
        { n: 'C6', t: 0, d: 0.09, v: 0.85, voice: 'marimba' },
    ] },
    timerResume: { cat: 'focus', pri: 1, len: 0.5, wet: 0.15, events: [
        { n: 'G5', t: 0, d: 0.28, v: 0.65, voice: 'kalimba', glide: 1.06 },
    ] },
    // FOCUS-7: do, mi, sol climbing (ta-ta-ta) and then "da": a held bell C6 over a soft C major chord,
    // then a little sparkle of high notes falling like glitter. About 1.8 seconds.
    timerEnd: { cat: 'focus', pri: 3, len: 1.9, wet: 0.3, events: [
        { n: 'C5', t: 0, d: 0.45, v: 0.85, voice: 'kalimba' },
        { n: 'E5', t: 0.14, d: 0.45, v: 0.9, voice: 'kalimba' },
        { n: 'G5', t: 0.28, d: 0.5, v: 1, voice: 'kalimba' },
        { n: 'C6', t: 0.46, d: 1.2, v: 0.95, voice: 'bell' },
        { n: 'C5', t: 0.46, d: 1.25, v: 0.3, voice: 'soft' },
        { n: 'E5', t: 0.46, d: 1.25, v: 0.26, voice: 'soft' },
        { n: 'G5', t: 0.46, d: 1.25, v: 0.26, voice: 'soft' },
        { n: 'C7', t: 0.64, d: 0.4, v: 0.22, voice: 'kalimba' },
        { n: 'G6', t: 0.74, d: 0.4, v: 0.2, voice: 'kalimba' },
        { n: 'E7', t: 0.83, d: 0.4, v: 0.2, voice: 'kalimba' },
        { n: 'C7', t: 0.93, d: 0.4, v: 0.17, voice: 'kalimba' },
        { n: 'G7', t: 1.04, d: 0.45, v: 0.14, voice: 'kalimba' },
    ] },
    // A softer two-note call: D then G, a wooden "hey, ready when you are".
    breakEnd: { cat: 'focus', pri: 3, len: 1.1, wet: 0.25, events: [
        { n: 'D5', t: 0, d: 0.5, v: 0.6, voice: 'marimba' },
        { n: 'G5', t: 0.22, d: 0.7, v: 0.7, voice: 'kalimba' },
    ] },
    // Wellness breathing and step tones (replaces the old single 528 Hz beep).
    tone: { cat: 'focus', pri: 1, len: 0.9, wet: 0.3, events: [
        { n: 'C5', t: 0, d: 0.6, v: 0.5, voice: 'soft' },
    ] },

    // ----- Wins -----
    habitCheck: { cat: 'wins', pri: 1, len: 0.6, wet: 0.2, events: [
        { n: 'A5', t: 0, d: 0.42, v: 0.9, voice: 'kalimba' },
        { n: 'E6', t: 0.05, d: 0.3, v: 0.32, voice: 'kalimba' },
    ] },
    habitsAllDone: { cat: 'wins', pri: 2, len: 1.1, wet: 0.25, events: [
        ...run(['C5', 'E5', 'G5'], 'kalimba', 0.09, 0.3),
        { n: 'C6', t: 0.27, d: 0.7, v: 1, voice: 'bell' },
    ] },
    taskDone: { cat: 'wins', pri: 1, len: 0.3, wet: 0.1, events: [
        { sweep: [330, 780], t: 0, d: 0.13, v: 1, shape: 'pop' },
        { n: 'A6', t: 0.03, d: 0.14, v: 0.12, voice: 'marimba' },
    ] },
    focusAllDone: { cat: 'wins', pri: 2, len: 1.2, wet: 0.28, events: [
        ...run(['C5', 'E5', 'G5'], 'kalimba', 0.11, 0.35),
        { n: 'C5', t: 0.4, d: 0.75, v: 0.7, voice: 'bell' },
        { n: 'E5', t: 0.4, d: 0.75, v: 0.6, voice: 'bell' },
        { n: 'G5', t: 0.4, d: 0.75, v: 0.6, voice: 'bell' },
        { n: 'C6', t: 0.4, d: 0.8, v: 0.7, voice: 'bell' },
    ] },
    goalStep: { cat: 'wins', pri: 1, len: 0.7, wet: 0.2, events: [
        { n: 'G5', t: 0, d: 0.5, v: 0.85, voice: 'marimba' },
        { n: 'D6', t: 0.08, d: 0.35, v: 0.4, voice: 'kalimba' },
    ] },
    goalAchieved: { cat: 'wins', pri: 2, len: 1.2, wet: 0.3, events: [
        { n: 'C5', t: 0, d: 0.9, v: 0.7, voice: 'bell' },
        { n: 'G5', t: 0.06, d: 0.9, v: 0.65, voice: 'bell' },
        { n: 'E6', t: 0.12, d: 0.9, v: 0.7, voice: 'bell' },
        { n: 'C7', t: 0.3, d: 0.4, v: 0.18, voice: 'kalimba' },
        { n: 'G6', t: 0.4, d: 0.4, v: 0.16, voice: 'kalimba' },
    ] },
    coin: { cat: 'wins', pri: 1, len: 0.7, wet: 0.3, events: [
        ...run(['E6', 'G6', 'C7', 'E7'], 'bell', 0.06, 0.22, 0.4),
    ] },

    // MOM-8 reveal moments (Momentum page only). Soft and short: a crate opening, a card arriving, a ring filling, a spark catching.
    chestOpen: { cat: 'wins', pri: 2, len: 0.9, wet: 0.25, events: [
        { sweep: [140, 90], t: 0, d: 0.16, v: 0.5, shape: 'thud' },
        { n: 'G4', t: 0.12, d: 0.5, v: 0.5, voice: 'soft', glide: 1.1 },
        { n: 'D5', t: 0.2, d: 0.5, v: 0.4, voice: 'soft' },
    ] },
    cardReveal: { cat: 'wins', pri: 2, len: 1.3, wet: 0.3, events: [
        { n: 'E5', t: 0, d: 0.9, v: 0.65, voice: 'bell' },
        { n: 'B5', t: 0.07, d: 0.9, v: 0.6, voice: 'bell' },
        { n: 'G6', t: 0.2, d: 0.4, v: 0.2, voice: 'kalimba' },
        { n: 'E7', t: 0.3, d: 0.4, v: 0.15, voice: 'kalimba' },
    ] },
    xpFill: { cat: 'wins', pri: 1, len: 1.0, wet: 0.2, events: [
        ...run(['C5', 'E5', 'G5', 'C6'], 'kalimba', 0.16, 0.3, 0.55),
    ] },
    levelUp: { cat: 'wins', pri: 2, len: 1.6, wet: 0.3, events: [
        { n: 'C5', t: 0, d: 1.3, v: 0.7, voice: 'bell' },
        { n: 'G5', t: 0.05, d: 1.3, v: 0.6, voice: 'bell' },
        { n: 'C6', t: 0.1, d: 1.3, v: 0.7, voice: 'bell' },
    ] },
    streakIgnite: { cat: 'wins', pri: 1, len: 0.8, wet: 0.25, events: [
        { sweep: [260, 520], t: 0, d: 0.22, v: 0.35, shape: 'rise' },
        { n: 'A5', t: 0.14, d: 0.5, v: 0.6, voice: 'marimba' },
        { n: 'E6', t: 0.22, d: 0.4, v: 0.3, voice: 'kalimba' },
    ] },

    // Shuuchuu Garden tools (GAME-8, G-C). Soft and short, in the Wins category so they play by default; one cue per action, never per tile.
    gardenClear: { cat: 'wins', pri: 1, len: 0.3, wet: 0.1, events: [
        { sweep: [1100, 520], t: 0, d: 0.06, v: 0.22, shape: 'pop' },
        { sweep: [900, 440], t: 0.06, d: 0.06, v: 0.2, shape: 'pop' },
        { sweep: [1000, 480], t: 0.12, d: 0.07, v: 0.16, shape: 'pop' },
    ] },
    gardenTill: { cat: 'wins', pri: 1, len: 0.3, wet: 0.08, events: [
        { sweep: [210, 85], t: 0, d: 0.16, v: 0.7, shape: 'thud' },
        { n: 'A5', t: 0.02, d: 0.06, v: 0.08, voice: 'marimba' },
    ] },
    gardenCompost: { cat: 'wins', pri: 1, len: 0.3, wet: 0.08, events: [
        { sweep: [280, 150], t: 0, d: 0.09, v: 0.4, shape: 'thud' },
        { sweep: [250, 140], t: 0.08, d: 0.09, v: 0.34, shape: 'thud' },
    ] },
    gardenPlant: { cat: 'wins', pri: 1, len: 0.4, wet: 0.18, events: [
        { sweep: [300, 820], t: 0, d: 0.12, v: 0.6, shape: 'pop' },
        { n: 'C6', t: 0.05, d: 0.2, v: 0.4, voice: 'marimba' },
    ] },
    gardenWater: { cat: 'wins', pri: 1, len: 0.6, wet: 0.3, events: [
        { n: 'E6', t: 0, d: 0.12, v: 0.22, voice: 'kalimba' },
        { n: 'D6', t: 0.07, d: 0.12, v: 0.2, voice: 'kalimba' },
        { n: 'E6', t: 0.14, d: 0.12, v: 0.18, voice: 'kalimba' },
        { n: 'C6', t: 0.21, d: 0.16, v: 0.2, voice: 'kalimba' },
        { n: 'D6', t: 0.3, d: 0.2, v: 0.14, voice: 'kalimba' },
    ] },
    gardenRefill: { cat: 'wins', pri: 1, len: 0.9, wet: 0.3, events: [
        { sweep: [180, 520], t: 0, d: 0.34, v: 0.3, shape: 'rise' },
        ...run(['G5', 'B5', 'D6', 'G6'], 'kalimba', 0.1, 0.2, 0.22, 0.2),
    ] },
    gardenSun: { cat: 'wins', pri: 1, len: 1.0, wet: 0.3, events: [
        { n: 'C6', t: 0, d: 0.6, v: 0.5, voice: 'bell' },
        { n: 'E6', t: 0.08, d: 0.6, v: 0.45, voice: 'bell' },
        { n: 'G6', t: 0.16, d: 0.7, v: 0.45, voice: 'bell' },
    ] },
    gardenDissolve: { cat: 'wins', pri: 2, len: 1.5, wet: 0.35, events: [
        ...run(['E6', 'G6', 'B6', 'D7', 'G7'], 'bell', 0.14, 0.5, 0.2),
        { n: 'C5', t: 0, d: 1.2, v: 0.2, voice: 'soft' },
    ] },
    // GAME-8 G-D: the tank is poured into the shrine, and the garden levels up. Soft rise, then a few bells; never a fanfare.
    gardenPour: { cat: 'wins', pri: 2, len: 2.4, wet: 0.4, events: [
        { sweep: [160, 640], t: 0, d: 1.1, v: 0.3, shape: 'rise' },
        ...run(['E5', 'G5', 'B5', 'E6'], 'bell', 0.28, 0.7, 0.3).map(e => ({ ...e, t: e.t + 0.9 })),
    ] },
    gardenLevel: { cat: 'wins', pri: 2, len: 1.8, wet: 0.35, events: [
        { n: 'C5', t: 0, d: 1.4, v: 0.6, voice: 'bell' },
        { n: 'G5', t: 0.1, d: 1.4, v: 0.55, voice: 'bell' },
        { n: 'E6', t: 0.22, d: 1.4, v: 0.55, voice: 'bell' },
        { n: 'C7', t: 0.4, d: 0.6, v: 0.16, voice: 'kalimba' },
    ] },

    // ----- Notifications -----
    // FOCUS-18: hydration reminder. Three big, round water drops (low "bloop" glides) with a soft splash ring after each.
    waterDrops: { cat: 'focus', pri: 2, len: 1.6, wet: 0.45, events: [
        { sweep: [240, 640], t: 0, d: 0.2, v: 0.85, shape: 'pop' },
        { n: 'G5', t: 0.05, d: 0.35, v: 0.16, voice: 'kalimba' },
        { sweep: [200, 560], t: 0.46, d: 0.22, v: 0.8, shape: 'pop' },
        { n: 'E5', t: 0.51, d: 0.35, v: 0.14, voice: 'kalimba' },
        { sweep: [280, 760], t: 0.9, d: 0.24, v: 0.9, shape: 'pop' },
        { n: 'C6', t: 0.95, d: 0.5, v: 0.16, voice: 'kalimba' },
    ] },
    notify: { cat: 'notifications', pri: 2, len: 1.1, wet: 0.3, events: [
        { n: 'E5', t: 0, d: 0.7, v: 0.8, voice: 'bell' },
        { n: 'B5', t: 0.2, d: 0.8, v: 0.7, voice: 'bell' },
    ] },
    error: { cat: 'notifications', pri: 3, len: 0.5, wet: 0.05, events: [
        { sweep: [150, 72], t: 0, d: 0.3, v: 0.6, shape: 'thud' },
    ] },

    // ----- Interface (off by default) -----
    undo: { cat: 'ui', pri: 1, len: 0.25, wet: 0.1, events: [
        { sweep: [360, 740], t: 0, d: 0.11, v: 0.4, shape: 'rise' },
    ] },
    click: { cat: 'ui', pri: 1, len: 0.15, wet: 0.05, events: [
        { n: 'C6', t: 0, d: 0.07, v: 0.8, voice: 'marimba' },
    ] },
};

/** Settings categories: key, label, one line, and the sound used by "Play a sample". */
export const SOUND_CATEGORIES = [
    { key: 'focus', label: 'Focus and calm', desc: 'Timer start, pause and resume, the end of a session or a break, and breathing tones.', sample: 'timerEnd' },
    { key: 'wins', label: 'Wins', desc: 'Habit check-ins, finished tasks and goal steps, goals achieved, coins and the Shuuchuu Garden tools.', sample: 'habitsAllDone' },
    { key: 'notifications', label: 'Notifications', desc: 'A gentle chime with Habits, Today\'s focus and Goals reminders, and a soft thud on errors.', sample: 'notify' },
    { key: 'ui', label: 'Interface clicks', desc: 'Tiny sounds for switches and Undo.', sample: 'undo' },
];

export const DEFAULT_SOUND_CATEGORIES = { focus: true, wins: true, notifications: true, ui: false };

const SEMITONE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** 'C#5' -> Hz (A4 = 440). */
export const noteFreq = (name) => {
    const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
    if (!m) return 440;
    const midi = 12 * (Number(m[3]) + 1) + SEMITONE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
    return 440 * 2 ** ((midi - 69) / 12);
};
