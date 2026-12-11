// Quick check for src/utils/lofiPlan.js and src/data/lofiTracks.js (FOCUS-10). Run: node scripts/check-lofi-plan.mjs
import assert from 'node:assert/strict';
import { LOFI_TRACKS } from '../src/data/lofiTracks.js';
import { BUILTIN_TRACKS } from '../src/data/soundscapes.js';
import { trackGroups } from '../src/utils/focusMusic.js';
import {
    rng, hashSeed, parseChord, chordPcs, voiceChord, keyScale, songForm, planBar, stepTime, MAX_EVENTS_PER_BAR,
} from '../src/utils/lofiPlan.js';

const mod12 = (n) => ((n % 12) + 12) % 12;
const hash = (o) => hashSeed(...[...JSON.stringify(o)].map((c) => c.charCodeAt(0)));

// catalog
assert.equal(LOFI_TRACKS.length, 8);
const ids = LOFI_TRACKS.map((t) => t.id);
assert.equal(new Set(ids).size, 8);
for (const id of ids) assert.ok(id.startsWith('builtin:lofi-') && id.length > 'builtin:lofi-'.length, id);
const AMBIENT_TRACKS = BUILTIN_TRACKS.filter((b) => b.group === 'ambient');
assert.equal(AMBIENT_TRACKS.length, 4);
assert.deepEqual(BUILTIN_TRACKS.slice(0, 8).map((b) => b.id), ids); // lo-fi first (WP2)
assert.equal(new Set(BUILTIN_TRACKS.map((b) => b.id)).size, BUILTIN_TRACKS.length);
for (const b of AMBIENT_TRACKS) assert.ok(!ids.includes(b.id), `clash: ${b.id}`);
assert.equal(new Set(LOFI_TRACKS.map((t) => t.seed)).size, 8);
for (const b of BUILTIN_TRACKS.slice(0, 8)) assert.equal(b.group, 'lofi');

// rng and seeds
assert.equal(hashSeed(1, 2, 3), hashSeed(1, 2, 3));
assert.notEqual(hashSeed(1, 2, 3), hashSeed(1, 2, 4));
{
    const a = rng(5), b = rng(5);
    for (let i = 0; i < 20; i++) { const v = a(); assert.equal(v, b()); assert.ok(v >= 0 && v < 1); }
}

// chord parsing
assert.deepEqual(parseChord('Dm9'), { root: 2, intervals: [0, 3, 7, 10, 14], sus: false });
assert.deepEqual(parseChord('Cmaj7').intervals, [0, 4, 7, 11]);
assert.deepEqual(parseChord('G13').intervals, [0, 4, 7, 10, 14, 21]);
assert.deepEqual(parseChord('E7b9').intervals, [0, 4, 7, 10, 13]);
assert.deepEqual(parseChord('Bb7sus').intervals, [0, 5, 7, 10]);
assert.equal(parseChord('Bb7sus').root, 10);
assert.equal(parseChord('C#m9').root, 1);
assert.deepEqual(parseChord('Bm7b5').intervals, [0, 3, 6, 10]);
assert.deepEqual(parseChord('Am11').intervals, [0, 3, 7, 10, 14, 17]);
assert.deepEqual(parseChord('C7b13').intervals, [0, 4, 7, 10, 20]);
assert.throws(() => parseChord('H7'));
assert.throws(() => parseChord('Cxyz'));

const sixteenth = (t) => 60 / t.bpm / 4;

for (const t of LOFI_TRACKS) {
    // recipe shape
    assert.ok(t.bpm >= 60 && t.bpm <= 90, `${t.id} bpm`);
    assert.ok(t.swing >= 0.5 && t.swing <= 0.62, `${t.id} swing`);
    assert.equal(t.group, 'lofi');
    assert.ok(t.trimDb <= 0 && t.trimDb >= -15, `${t.id} trimDb is calibrated (WP2)`);
    assert.equal(t.drums.kick.length, 16);
    assert.equal(t.drums.snare.length, 16);
    assert.equal(t.drums.hat.length, 16);
    assert.ok(t.drums.fillEvery > 0);
    const { scale } = keyScale(t.key);
    assert.equal(scale.size, 7);

    // chords parse and voice well
    for (const prog of t.progressions) {
        let prev = null;
        for (const sym of [...prog, ...prog]) {
            const c = parseChord(sym);
            const v = voiceChord(c, prev);
            assert.equal(v.length, 4, `${t.id} ${sym}`);
            const pcs = chordPcs(c);
            for (let k = 0; k < 4; k++) {
                assert.ok(v[k] >= 48 && v[k] <= 74, `${t.id} ${sym} range ${v}`);
                assert.ok(pcs.has(mod12(v[k])), `${t.id} ${sym} chord tone ${v[k]}`);
                if (k) assert.ok(v[k] > v[k - 1], `${t.id} ${sym} ascending`);
            }
            if (prev) assert.ok(Math.abs(v[3] - prev[3]) <= 7, `${t.id} ${sym} top voice jump ${prev} -> ${v}`);
            prev = v;
        }
        // first-chord variants are all valid too
        for (let variant = 0; variant < 3; variant++) {
            const v = voiceChord(prog[0], null, variant);
            const pcs = chordPcs(prog[0]);
            assert.ok(v.every((m) => m >= 48 && m <= 74 && pcs.has(mod12(m))));
        }
    }

    // determinism
    assert.deepEqual(planBar(t, 7, 3), planBar(t, 7, 3));

    // every bar of 4 cycles (plus intro)
    const { scale: keyPcs } = keyScale(t.key);
    for (let bar = 0; bar < 2 + 32 * 4; bar++) {
        const plan = planBar(t, bar, 0);
        assert.ok(plan.events.length <= MAX_EVENTS_PER_BAR, `${t.id} bar ${bar} has ${plan.events.length}`);
        assert.ok(plan.events.length > 0, `${t.id} bar ${bar} is empty`);
        const chordTones = chordPcs(plan.chord);
        const bassSet = new Set();
        for (const e of plan.events) {
            assert.ok(Number.isInteger(e.step) && e.step >= 0 && e.step <= 15, 'step');
            assert.ok(e.vel >= 0 && e.vel <= 1, 'vel');
            assert.ok(e.dur > 0, 'dur');
            assert.ok(['kick', 'snare', 'hat', 'bass', 'keys', 'lead', 'fill'].includes(e.inst), e.inst);
            if (e.inst === 'lead') {
                assert.ok(keyPcs.has(mod12(e.midi)), `${t.id} lead ${e.midi} not in ${t.key}`);
                assert.ok(t.lead, 'lead without a lead voice');
            }
            if (e.inst === 'keys') {
                assert.ok(e.midi >= 48 && e.midi <= 74 && chordTones.has(mod12(e.midi)), `${t.id} keys ${e.midi} vs ${plan.chord}`);
            }
            if (e.inst === 'bass') bassSet.add(e.midi);
            if (e.step % 2 === 1) {
                const want = (t.swing - 0.5) * 2 * sixteenth(t);
                const got = e.offset - e.step * sixteenth(t);
                assert.ok(Math.abs(got - want) <= 0.0081, `${t.id} swing ${got} vs ${want}`);
            } else {
                assert.ok(Math.abs(e.offset - e.step * sixteenth(t)) <= 0.0081, 'even step offset');
            }
        }
        if (plan.section === 'intro' || plan.section === 'breakdown') {
            for (const e of plan.events) assert.ok(!['kick', 'snare', 'hat', 'fill'].includes(e.inst), `${t.id} ${plan.section} bar ${bar} has ${e.inst}`);
        }
        if (plan.section === 'intro') assert.ok(plan.events.every((e) => e.inst === 'keys'));
        if (plan.section === 'A') assert.ok(plan.events.some((e) => e.inst === 'kick'));
    }

    // sections land where the form says
    assert.equal(planBar(t, 0, 0).section, 'intro');
    assert.equal(planBar(t, 2, 0).section, 'A');
    assert.equal(planBar(t, 2 + 24, 0).section, 'breakdown');
    assert.equal(planBar(t, 2 + 28, 0).section, 'turnaround');
    assert.equal(planBar(t, 2 + 32, 0).section, 'A');

    // cycles 0-3: four distinct 32-bar hashes (startCycle shifts the cycle number)
    const cycleHashes = [0, 1, 2, 3].map((c) => {
        const bars = [];
        for (let b = 2; b < 2 + 32; b++) bars.push(planBar(t, b, c));
        return hash(bars);
    });
    assert.equal(new Set(cycleHashes).size, 4, `${t.id} cycles repeat`);
    // the same cycle reached by a long run matches
    assert.deepEqual(planBar(t, 2 + 32 * 2 + 5, 0), planBar(t, 2 + 5, 2));
}

// the form is 32 bars, in order
{
    const form = songForm(0);
    assert.deepEqual(form.map((s) => s.name), ['A', "A'", 'B', 'breakdown', 'turnaround']);
    assert.equal(form.reduce((n, s) => n + s.bars, 0), 32);
}

// two tracks differ over bars 0-7
for (let i = 0; i < LOFI_TRACKS.length; i++) {
    for (let j = i + 1; j < LOFI_TRACKS.length; j++) {
        const h = (t) => hash(Array.from({ length: 8 }, (_, b) => planBar(t, b, 0)));
        assert.notEqual(h(LOFI_TRACKS[i]), h(LOFI_TRACKS[j]), `${LOFI_TRACKS[i].id} == ${LOFI_TRACKS[j].id}`);
    }
}

// stepTime
assert.equal(stepTime(0, 60, 0.6), 0);
assert.ok(Math.abs(stepTime(1, 120, 0.6) - (0.125 + 0.2 * 0.125)) < 1e-12);
assert.ok(Math.abs(stepTime(4, 120, 0.6) - 0.5) < 1e-12);

// trackGroups: empty groups dropped, lo-fi first
assert.deepEqual(trackGroups([], AMBIENT_TRACKS).map((g) => g.key), ['ambient']);
{
    const mine = [{ id: 'user:1', name: 'Mine', src: 'data:audio/mp3;base64,AA', type: 'file' }];
    const g = trackGroups(mine, BUILTIN_TRACKS);
    assert.deepEqual(g.map((x) => x.key), ['lofi', 'ambient', 'yours']);
    assert.equal(g[0].label, 'Lo-fi beats');
    assert.equal(g[0].tracks.length, 8);
    assert.equal(g[1].tracks.length, 4);
    assert.equal(g[2].tracks.length, 1);
    assert.deepEqual(trackGroups([], BUILTIN_TRACKS).map((x) => x.key), ['lofi', 'ambient']);
}

console.log('lofiPlan: all checks passed');
