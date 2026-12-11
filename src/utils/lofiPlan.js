/*
 * Lo-fi planner (FOCUS-10). Pure: no WebAudio, no React, no storage, no Math.random.
 * Turns a recipe (data/lofiTracks.js) into the notes of one bar. Everything random comes from
 * rng(hashSeed(recipe.seed, cycle, bar)), so the same bar always plans the same way (Node-checkable:
 * node scripts/check-lofi-plan.mjs). The engine (services/lofiEngine.js, WP2) only plays the plan.
 *
 * Form: bars 0-1 are an intro (first cycle of a build only: keys, vinyl). After that a 32-bar cycle:
 * A 8, A' 8, B 8, breakdown 4 (no drums), turnaround 4. `startCycle` shifts the seeds so every build differs.
 * Event: { step 0-15, offset (s from bar start, swing + humanising), inst, midi?, vel 0..1, dur (beats) }.
 * Extra optional field: glide:true on a bass note that slides in from the previous one.
 */

export const MAX_EVENTS_PER_BAR = 48;
export const INTRO_BARS = 2;
export const CYCLE_BARS = 32;
const HUMAN_SECS = 0.008;

/** Small fast seeded random generator (mulberry32). Returns a function giving [0, 1). */
export const rng = (seed) => {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
};

/** Mix integers into one 32-bit seed (FNV-1a style). */
export const hashSeed = (...ints) => {
    let h = 2166136261;
    for (const n of ints) {
        h ^= (n | 0) >>> 0;
        h = Math.imul(h, 16777619);
        h ^= h >>> 15;
    }
    return h >>> 0;
};

/* ---------- chords ---------- */

const LETTER_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const mod12 = (n) => ((n % 12) + 12) % 12;

const parseRoot = (s) => {
    const m = /^([A-G])([#b]?)/.exec(s);
    if (!m) return null;
    return { pc: mod12(LETTER_PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0)), len: m[0].length };
};

/** 'Dm9' -> { root: 2 (pitch class), intervals: [0,3,7,10,14], sus } ; throws on a symbol it cannot read. */
export const parseChord = (symbol) => {
    const r = parseRoot(String(symbol));
    if (!r) throw new Error(`Bad chord: ${symbol}`);
    const rest = String(symbol).slice(r.len);
    if (rest === 'm7b5') return { root: r.pc, intervals: [0, 3, 6, 10], sus: false };
    const m = /^(maj|m)?(7|9|11|13)?(sus)?(b9|b13)?$/.exec(rest);
    if (!m) throw new Error(`Bad chord: ${symbol}`);
    const [, q, n, sus, alt] = m;
    let iv;
    if (q === 'maj') iv = [0, 4, 7, 11];
    else if (q === 'm') iv = n ? [0, 3, 7, 10] : [0, 3, 7];
    else iv = n ? [0, 4, 7, 10] : [0, 4, 7];
    if (n === '9') iv.push(14);
    else if (n === '11') iv.push(14, 17);
    else if (n === '13') iv.push(14, 21);
    if (sus) iv = iv.filter((i) => i !== 3 && i !== 4).concat(5);
    if (alt === 'b9') iv = iv.filter((i) => i !== 14).concat(13);
    if (alt === 'b13') iv = iv.filter((i) => i !== 21).concat(20);
    return { root: r.pc, intervals: [...new Set(iv)].sort((a, b) => a - b), sus: !!sus };
};

const asChord = (c) => (typeof c === 'string' ? parseChord(c) : c);

/** Pitch classes of a chord (a Set). */
export const chordPcs = (chord) => {
    const c = asChord(chord);
    return new Set(c.intervals.map((i) => mod12(c.root + i)));
};

// Which tones a rootless voicing keeps, most important first: 3rd (or the sus 4th), 7th, extensions, 5th.
const tonePriority = (i, sus) => {
    if (i === 3 || i === 4 || (sus && i === 5)) return 0;
    if (i === 10 || i === 11) return 1;
    if (i > 12) return 2;
    return 3;
};

const VOICE_LO = 48;
const VOICE_HI = 74;

/**
 * Four notes (ascending MIDI 48-74), chord tones only, normally without the root (a plain 7th chord has too
 * few tones, so its root fills the fourth place). With `prev` it picks the voicing that moves least and keeps the
 * top voice within 7 semitones. Without `prev`, `variant` (0, 1, 2...) picks the 1st, 2nd... best inversion.
 */
export const voiceChord = (chord, prev = null, variant = 0) => {
    const c = asChord(chord);
    const tones = c.intervals
        .filter((i) => i !== 0)
        .map((i, idx) => ({ i, idx, p: tonePriority(i, c.sus) }))
        .sort((a, b) => a.p - b.p || a.idx - b.idx)
        .map((t) => t.i)
        .slice(0, 4);
    if (tones.length < 4) tones.push(0);
    const options = tones.map((t) => {
        const pc = mod12(c.root + t);
        const list = [];
        for (let m = VOICE_LO; m <= VOICE_HI; m++) if (mod12(m) === pc) list.push(m);
        return list;
    });
    const found = [];
    const walk = (k, acc) => {
        if (k === options.length) {
            const s = [...acc].sort((a, b) => a - b);
            if (s[3] - s[0] <= 15) found.push(s);
            return;
        }
        for (const m of options[k]) walk(k + 1, [...acc, m]);
    };
    walk(0, []);
    const havePrev = Array.isArray(prev) && prev.length === 4;
    const score = (s) => {
        const span = s[3] - s[0];
        if (havePrev) {
            let d = 0;
            for (let k = 0; k < 4; k++) d += Math.abs(s[k] - prev[k]);
            return d + (Math.abs(s[3] - prev[3]) > 7 ? 200 : 0) + span * 0.1;
        }
        const avg = (s[0] + s[1] + s[2] + s[3]) / 4;
        return Math.abs(avg - 61) + span * 0.3;
    };
    found.sort((a, b) => score(a) - score(b) || a.join() .localeCompare(b.join()));
    return found[havePrev ? 0 : Math.min(variant | 0, found.length - 1)];
};

/* ---------- keys and scales ---------- */

/** 'F' / 'A minor' / 'D dorian' -> { tonic, scale: Set of 7 pitch classes, pent: sorted pitch classes } */
export const keyScale = (key) => {
    const [name, mode = 'major'] = String(key).split(' ');
    const r = parseRoot(name);
    if (!r) throw new Error(`Bad key: ${key}`);
    const steps = mode === 'minor' ? [0, 2, 3, 5, 7, 8, 10] : mode === 'dorian' ? [0, 2, 3, 5, 7, 9, 10] : [0, 2, 4, 5, 7, 9, 11];
    const pent = mode === 'major' ? [0, 2, 4, 7, 9] : [0, 3, 5, 7, 10];
    return {
        tonic: r.pc,
        scale: new Set(steps.map((s) => mod12(r.pc + s))),
        pent: pent.map((s) => mod12(r.pc + s)),
    };
};

/* ---------- form ---------- */

const SECTION_NUM = { intro: 0, A: 1, "A'": 2, B: 3, breakdown: 4, turnaround: 5 };

/** The 32-bar cycle as sections. (`cycle` is passed through; the form itself is the same every cycle.) */
export const songForm = (cycle = 0) => {
    const spec = [['A', 8], ["A'", 8], ['B', 8], ['breakdown', 4], ['turnaround', 4]];
    let start = 0;
    return spec.map(([name, bars]) => {
        const s = { name, bars, start, cycle };
        start += bars;
        return s;
    });
};

const locate = (absBar, startCycle) => {
    if (absBar < INTRO_BARS) {
        return { section: 'intro', cycle: startCycle, seedBar: 100 + absBar, barInSection: absBar, sectionBars: INTRO_BARS };
    }
    const n = absBar - INTRO_BARS;
    const cycle = startCycle + Math.floor(n / CYCLE_BARS);
    const formBar = n % CYCLE_BARS;
    const sec = songForm(cycle).find((s) => formBar >= s.start && formBar < s.start + s.bars);
    return { section: sec.name, cycle, seedBar: formBar, barInSection: formBar - sec.start, sectionBars: sec.bars };
};

/* ---------- timing ---------- */

/**
 * Seconds from the start of the bar for a 16th step. Odd 16ths are pushed late by (swing - 0.5) * 2 sixteenths.
 * `rand` (a function giving [0, 1)) adds up to +-8 ms of human wobble; leave it out for exact times.
 */
export const stepTime = (step, bpm, swing, rand = null) => {
    const sixteenth = 60 / bpm / 4;
    const late = step % 2 === 1 ? (swing - 0.5) * 2 * sixteenth : 0;
    const wobble = rand ? (rand() * 2 - 1) * HUMAN_SECS : 0;
    return step * sixteenth + late + wobble;
};

/* ---------- planning ---------- */

const bassMidi = (pc) => 28 + mod12(pc - 4); // E1 (28) to D#2 (39)
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];

const sectionChords = (recipe, section) => {
    const [A, B] = recipe.progressions;
    return section === 'B' || section === 'breakdown' ? B || A : A;
};

/** One bar of music. Same arguments always give the same result. */
export function planBar(recipe, absBar, startCycle = 0) {
    const at = locate(absBar, startCycle);
    const { section, cycle, barInSection, sectionBars } = at;
    const secNum = SECTION_NUM[section];
    const r = rng(hashSeed(recipe.seed, cycle, at.seedBar));

    // chord for this bar
    const prog = sectionChords(recipe, section);
    const per = Math.max(1, Math.floor(sectionBars / prog.length));
    const idx = Math.min(prog.length - 1, Math.floor(barInSection / per));
    const chordStartBar = idx * per;
    const chordBars = idx === prog.length - 1 ? sectionBars - chordStartBar : per;
    const barsLeft = chordBars - (barInSection - chordStartBar);
    const startsChord = barInSection === chordStartBar;
    const chord = parseChord(prog[idx]);
    const nextChord = parseChord(prog[(idx + 1) % prog.length]);
    const pcs = chordPcs(chord);

    // voicing: chain from the first chord of the section (its inversion depends on the cycle)
    const variant = Math.floor(rng(hashSeed(recipe.seed, cycle, 900 + secNum))() * 3);
    let voicing = voiceChord(prog[0], null, variant);
    for (let k = 1; k <= idx; k++) voicing = voiceChord(prog[k], voicing);

    const events = [];
    const add = (step, inst, vel, dur, midi, extra) => {
        const e = { step, offset: stepTime(step, recipe.bpm, recipe.swing, r), inst, vel: clamp01(vel), dur };
        if (midi !== undefined) e.midi = midi;
        events.push(extra ? { ...e, ...extra } : e);
    };

    // keys
    const keyHit = (step, vel, dur) => voicing.forEach((m) => add(step, 'keys', vel + (r() - 0.5) * 0.1, dur, m));
    const sustained = section === 'intro' || section === 'breakdown' || recipe.comp === 'whole';
    if (sustained) {
        if (startsChord) keyHit(0, 0.5, barsLeft * 4);
    } else if (recipe.comp === 'push') {
        keyHit(0, 0.55, 3);
        if (r() < 0.8) keyHit(14, 0.4, 1.5);
    } else {
        keyHit(0, 0.5, 1.5);
        if (r() < 0.8) keyHit(6, 0.4, 0.75);
        if (r() < 0.7) keyHit(10, 0.45, 1);
    }

    // bass
    if (section !== 'intro' && section !== 'breakdown') {
        const root = bassMidi(chord.root);
        const fifth = root + 7 > 40 ? root - 5 : root + 7;
        if (recipe.bass === 'root') {
            add(0, 'bass', 0.7, 2.5, root);
            if (r() < 0.6) add(10, 'bass', 0.55, 1.5, root);
        } else if (recipe.bass === 'rootFifth') {
            add(0, 'bass', 0.7, 2, root);
            add(8, 'bass', 0.6, 1.5, fifth);
            if (r() < 0.3) add(14, 'bass', 0.5, 1, root);
        } else {
            add(0, 'bass', 0.7, 3, root);
            if (barsLeft === 1) add(12, 'bass', 0.55, 1, bassMidi(nextChord.root), { glide: true });
        }
    }

    // drums
    const drums = recipe.drums;
    const drumSection = section === 'A' || section === "A'" || section === 'B' || section === 'turnaround';
    if (drumSection) {
        const skip = drums.hatSkipProb + (section === 'B' ? 0.25 : 0);
        for (let s = 0; s < 16; s++) {
            if (drums.kick[s] === 'x') add(s, 'kick', 0.85 + (r() - 0.5) * 0.1, 0.5);
            if (drums.snare[s] === 'x') add(s, 'snare', 0.8 + (r() - 0.5) * 0.1, 0.5);
            if (drums.hat[s] === 'x' && r() >= skip) add(s, 'hat', (s % 4 === 0 ? 0.45 : 0.25) + r() * 0.08, 0.25);
        }
        const tries = section === "A'" ? 2 : 1;
        for (let k = 0; k < tries; k++) {
            if (r() < drums.ghostProb) add(pick(r, [3, 7, 11, 15]), 'snare', 0.18, 0.25);
        }
        if (drums.family !== 'sparse' && r() < drums.ghostProb) add(pick(r, [10, 15]), 'kick', 0.35, 0.25);
        const fillBar = section === 'turnaround'
            ? barInSection === sectionBars - 1
            : drums.fillEvery > 0 && (barInSection + 1) % drums.fillEvery === 0;
        if (fillBar) [12, 13, 14, 15].forEach((s, k) => add(s, 'fill', 0.3 + k * 0.1 + r() * 0.05, 0.25));
    }

    // lead: a 2-bar motif per section and cycle, repeated, with notes dropped here and there
    if (recipe.lead && (section === 'A' || section === "A'" || section === 'B' || section === 'breakdown')) {
        const { pent } = keyScale(recipe.key);
        const pool = [];
        for (let m = 72; m <= 86; m++) if (pent.includes(mod12(m))) pool.push(m);
        const mr = rng(hashSeed(recipe.seed, cycle, 300 + secNum));
        const dens = recipe.leadDensity * (section === 'A' ? 0.6 : section === 'breakdown' ? 1.2 : 1);
        const count = Math.max(1, Math.min(6, Math.round(dens * 8)));
        const slots = [0, 3, 6, 8, 10, 12, 14];
        const motif = [];
        let pi = Math.floor(mr() * pool.length);
        for (let k = 0; k < count; k++) {
            const bar = k < Math.ceil(count / 2) ? 0 : 1;
            const step = slots.splice(Math.floor(mr() * slots.length), 1)[0];
            pi = Math.max(0, Math.min(pool.length - 1, pi + pick(mr, [-2, -1, -1, 0, 1, 1, 2])));
            const want = mr() < 0.7;
            let use = pi;
            if (want && !pcs.has(mod12(pool[use]))) {
                for (const d of [1, -1, 2, -2]) {
                    const j = pi + d;
                    if (j >= 0 && j < pool.length && pcs.has(mod12(pool[j]))) { use = j; break; }
                }
            }
            motif.push({ bar, step, midi: pool[use], dur: pick(mr, [0.5, 1, 1.5]), vel: 0.35 + mr() * 0.2 });
        }
        for (const n of motif) {
            if (n.bar === barInSection % 2 && r() >= 0.2) add(n.step, 'lead', n.vel, n.dur, n.midi);
        }
    }

    // keep the bar under the cap by dropping the quietest notes
    while (events.length > MAX_EVENTS_PER_BAR) {
        let lo = 0;
        for (let k = 1; k < events.length; k++) if (events[k].vel < events[lo].vel) lo = k;
        events.splice(lo, 1);
    }
    events.sort((a, b) => a.offset - b.offset);
    return { section, cycle, chord: prog[idx], events };
}
