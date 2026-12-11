/*
 * Lo-fi beats engine (FOCUS-10): plays the plan from utils/lofiPlan.js with WebAudio.
 * UI-5: this file never creates an AudioContext or an Audio element. It only receives the `kit`
 * (ctx, bus, helpers) from services/soundscapes.js, which is its only importer, and adds one tick
 * to the kit's 2 s lookahead scheduler. Everything is made in code (offline first, 0 bytes).
 *
 * Signal flow:
 *   keys / bass / lead -> duck (sidechain feel on every kick) -+
 *   kick / snare / hats -> drum bus (low-pass 4.5 kHz, tanh) --+-> mix (trimDb) -> low-pass (slow LFO)
 *        -> tape (gentle tanh) -> high-pass 35 Hz -> bus, plus a reverb send from the high-pass.
 * Textures (vinyl, rain) join at `mix`; crickets join after the low-pass so the dark tracks keep them.
 *
 * Gain staging at velocity 1 (before trimDb and the music volume; typical velocities are 0.3 to 0.85):
 * keys 0.16, bass 0.23, kick 0.33, snare 0.14, hats 0.06, lead 0.12, vinyl hiss 0.012.
 * Every note has a short attack ramp and an exponential release (no clicks). One-shot notes are not
 * tracked (they free themselves, about 45 nodes a bar); only the LFOs and noise loops go in `addLong`.
 * Tape wobble: one shared `wowDepth` gain (cents) fed by a 0.45 Hz and a 0.07 Hz sine drives every
 * pitched oscillator's detune.
 */
import { VOICES } from '../data/soundKit';
import { planBar } from '../utils/lofiPlan';

const FLOOR = 0.0001;
const AHEAD_START = 0.1; // seconds before the first bar

const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
export const dbToGain = (db) => 10 ** (db / 20);

const curve = (fn) => {
    const n = 2048;
    const c = new Float32Array(n);
    for (let i = 0; i < n; i += 1) c[i] = fn((i / (n - 1)) * 2 - 1);
    return c;
};

/**
 * Attack ramp, exponential decay to `sustain` (a fraction of peak) over `decaySecs`, hold until `end`,
 * exponential release. Returns the time the note is silent. Never produces a step.
 */
const envelope = (param, t, end, peak, attack, decaySecs, sustain, release) => {
    const e = Math.max(end, t + attack + 0.03);
    const dEnd = Math.min(t + attack + decaySecs, e);
    const frac = (dEnd - t - attack) / decaySecs;
    const level = Math.max(FLOOR * 2, peak * sustain ** frac);
    param.setValueAtTime(FLOOR, t);
    param.linearRampToValueAtTime(peak, t + attack);
    param.exponentialRampToValueAtTime(level, dEnd);
    param.setValueAtTime(level, e);
    param.exponentialRampToValueAtTime(FLOOR, e + release);
    return e + release;
};

export const buildLofi = (kit, recipe, { startBar = 0, startCycle = 0 } = {}) => {
    const { ctx, bus, gain, filter, lfo, burst, reverbSend, between, addLong, addTick } = kit;
    const { tone, texture, drums } = recipe;
    const spb = 60 / recipe.bpm;
    const barSecs = 4 * spb;

    /* ---- master chain ---- */
    const mix = gain(dbToGain(recipe.trimDb || 0));
    const lp = filter('lowpass', tone.lowpass, 0.5);
    lfo(0.05, tone.lfoDepth, lp.frequency);
    const tape = ctx.createWaveShaper();
    tape.curve = curve((x) => Math.tanh(tone.drive * x) / tone.drive); // gentle: unity for small signals
    tape.oversample = '2x';
    const hp = filter('highpass', 35);
    mix.connect(lp); lp.connect(tape); tape.connect(hp); hp.connect(bus);
    hp.connect(reverbSend(2.2, tone.reverb));

    /* ---- buses ---- */
    const duck = gain(1); duck.connect(mix);
    const keysBus = gain(1);
    const pan = ctx.createStereoPanner();
    lfo(3.5, 0.25, pan.pan);
    if (recipe.keys === 'felt') {
        const soft = filter('lowpass', 1800);
        keysBus.connect(soft); soft.connect(pan);
    } else {
        keysBus.connect(pan);
    }
    pan.connect(duck);
    const bassBus = filter('lowpass', 380); bassBus.connect(duck);
    const leadBus = gain(1); leadBus.connect(duck);
    const drumBus = filter('lowpass', 4500, 0.5);
    const drumShaper = ctx.createWaveShaper();
    drumShaper.curve = curve((x) => Math.tanh(1.5 * x) / 1.5);
    drumShaper.oversample = '2x';
    drumBus.connect(drumShaper); drumShaper.connect(mix);

    /* ---- tape wobble ---- */
    const wowDepth = gain(tone.wowCents);
    const wow = ctx.createOscillator(); wow.type = 'sine'; wow.frequency.value = 0.45;
    const drift = ctx.createOscillator(); drift.type = 'sine'; drift.frequency.value = 0.07;
    const driftGain = gain(0.6);
    wow.connect(wowDepth); drift.connect(driftGain); driftGain.connect(wowDepth);
    wow.start(0); drift.start(0);
    addLong(wow); addLong(drift);
    const osc = (type, freq, t) => {
        const o = ctx.createOscillator();
        o.type = type; o.frequency.value = freq;
        wowDepth.connect(o.detune);
        // The shared wobble gain is long-lived: drop its link to this note when the note ends so nothing piles up over a long session.
        o.onended = () => { o.onended = null; try { wowDepth.disconnect(o.detune); } catch { /* already gone */ } };
        o.start(t);
        return o;
    };

    /* ---- textures ---- */
    if (texture.vinyl > 0) kit.vinyl(texture.vinyl * 2, mix);
    if (texture.rain > 0) kit.rain(texture.rain * 0.35, mix);
    if (texture.crickets > 0) {
        let nextChirp = ctx.currentTime + between(4, 9);
        addTick((upTo) => {
            while (nextChirp < upTo) {
                const p = between(-0.7, 0.7);
                for (let k = 0; k < 3; k += 1) {
                    burst(nextChirp + k * 0.09, { dur: 0.05, freq: 4600, q: 8, peak: 0.02 * texture.crickets, pan: p, dest: hp });
                }
                nextChirp += between(4, 9);
            }
        });
    }

    /* ---- instruments ---- */
    const keys = (t, midi, vel, durSecs) => {
        const f = mtof(midi);
        const peak = 0.16 * vel;
        const amp = ctx.createGain();
        amp.connect(keysBus);
        const done = envelope(amp.gain, t, t + durSecs, peak, recipe.keys === 'felt' ? 0.02 : 0.006,
            recipe.keys === 'felt' ? 1.2 : 1.8, recipe.keys === 'felt' ? 0.3 : 0.35, recipe.keys === 'felt' ? 0.4 : 0.4);
        const oscs = [];
        if (recipe.keys === 'felt') {
            const a = osc('sine', f, t);
            const b = osc('sine', f * 2, t);
            const bg = gain(0.25);
            a.connect(amp); b.connect(bg); bg.connect(amp);
            oscs.push(a, b);
        } else {
            const car = osc('sine', f, t);
            const mod = osc('sine', f, t);
            const modG = ctx.createGain();
            modG.gain.setValueAtTime(f * 1.6, t);
            modG.gain.exponentialRampToValueAtTime(f * 0.25, t + 0.7);
            mod.connect(modG); modG.connect(car.frequency);
            car.connect(amp);
            const tine = osc('sine', f * 4, t);
            const tg = ctx.createGain();
            tg.gain.setValueAtTime(0.04, t);
            tg.gain.exponentialRampToValueAtTime(FLOOR, t + 0.15);
            tine.connect(tg); tg.connect(amp);
            oscs.push(car, mod, tine);
        }
        oscs.forEach((o) => o.stop(done + 0.05));
    };

    const lead = (t, midi, vel, beats) => {
        const voice = VOICES[recipe.lead] || VOICES.kalimba;
        const f = mtof(midi);
        const d = Math.max(0.6, beats * spb * 1.4);
        let dest = leadBus;
        let lf = null;
        if (voice.filter) {
            lf = filter('lowpass', voice.filter[0], 0.7);
            lf.frequency.setValueAtTime(voice.filter[0], t);
            lf.frequency.exponentialRampToValueAtTime(voice.filter[1], t + voice.attack + d * 0.6);
            lf.connect(leadBus);
            dest = lf;
        }
        let last = t;
        voice.partials.forEach((p, i) => {
            const dec = Math.max(0.05, d * p.d);
            const doubled = i === 0;
            const g = ctx.createGain();
            const peak = 0.12 * vel * p.g * (doubled ? 0.6 : 1);
            g.gain.setValueAtTime(FLOOR, t);
            g.gain.linearRampToValueAtTime(peak, t + voice.attack);
            g.gain.exponentialRampToValueAtTime(FLOOR, t + voice.attack + dec);
            g.connect(dest);
            (doubled ? [-voice.det, voice.det] : [0]).forEach((cents) => {
                const o = osc(voice.type || 'sine', f * p.r, t);
                o.detune.value = cents; // the wobble adds on top
                o.connect(g);
                o.stop(t + voice.attack + dec + 0.05);
            });
            last = Math.max(last, t + voice.attack + dec);
        });
        return last;
    };

    let lastBassF = null;
    const bass = (t, midi, vel, durSecs, glide) => {
        const f = mtof(midi);
        const amp = ctx.createGain();
        amp.connect(bassBus);
        const done = envelope(amp.gain, t, t + durSecs * 0.9, 0.23 * vel, 0.008, 2, 0.7, 0.12);
        const a = osc('sine', f, t);
        const b = osc('triangle', f, t);
        const bg = gain(0.18);
        a.connect(amp); b.connect(bg); bg.connect(amp);
        if (glide && lastBassF) {
            [a, b].forEach((o) => {
                o.frequency.setValueAtTime(lastBassF, t);
                o.frequency.exponentialRampToValueAtTime(f, t + 0.12);
            });
        }
        lastBassF = f;
        a.stop(done + 0.05); b.stop(done + 0.05);
    };

    const kick = (t, vel) => {
        const peak = 0.33 * vel;
        const o = osc('sine', 115, t);
        o.frequency.setValueAtTime(115, t);
        o.frequency.exponentialRampToValueAtTime(46, t + 0.09);
        const g = ctx.createGain();
        g.gain.setValueAtTime(FLOOR, t);
        g.gain.linearRampToValueAtTime(peak, t + 0.002);
        g.gain.exponentialRampToValueAtTime(FLOOR, t + 0.38);
        o.connect(g); g.connect(drumBus);
        o.stop(t + 0.42);
        burst(t, { dur: 0.004, freq: 1200, q: 0.7, peak: peak * 0.25, type: 'lowpass', dest: drumBus });
        // sidechain feel: the harmony dips for a moment on every kick
        const dip = 1 - 0.28 * Math.min(1, vel / 0.85);
        duck.gain.setValueAtTime(1, t);
        duck.gain.linearRampToValueAtTime(dip, t + 0.01);
        duck.gain.setTargetAtTime(1, t + 0.02, 0.09);
    };

    const body = (t, freq, decay, peak) => {
        const o = osc('triangle', freq, t);
        const g = ctx.createGain();
        g.gain.setValueAtTime(FLOOR, t);
        g.gain.linearRampToValueAtTime(peak, t + 0.002);
        g.gain.exponentialRampToValueAtTime(FLOOR, t + decay);
        o.connect(g); g.connect(drumBus);
        o.stop(t + decay + 0.03);
    };

    const snare = (t, vel) => {
        const voice = drums.snareVoice || 'snare';
        const p = between(-0.15, 0.15);
        if (voice === 'rim') {
            burst(t, { dur: 0.05, freq: 1100, q: 1.2, peak: 0.12 * vel, pan: p, dest: drumBus });
            body(t, 420, 0.03, 0.08 * vel);
        } else if (voice === 'brush') {
            burst(t, { dur: 0.28, freq: 1800, q: 0.4, peak: 0.09 * vel, pan: p, dest: drumBus });
            body(t, 185, 0.06, 0.03 * vel);
        } else {
            burst(t, { dur: 0.16, freq: 1800, q: 0.8, peak: 0.14 * vel, pan: p, dest: drumBus });
            body(t, 185, 0.06, 0.1 * vel);
        }
    };

    const hat = (t, vel) => {
        burst(t, { dur: between(0.025, 0.045), freq: 7000, q: 0.7, peak: 0.06 * vel, type: 'highpass', pan: between(-0.3, 0.3), dest: drumBus });
    };

    const scheduleBar = (plan, t0) => {
        const floor = ctx.currentTime + 0.005; // never schedule in the past (an offline render starts at 0)
        let lastStep = -1; let strumIdx = 0; let strumSpan = 0.015;
        for (const ev of plan.events) {
            let t = t0 + ev.offset;
            const secs = ev.dur * spb;
            if (ev.inst === 'keys') {
                if (ev.step !== lastStep) { lastStep = ev.step; strumIdx = 0; strumSpan = between(0.01, 0.025); } else strumIdx += 1;
                t += (strumIdx * strumSpan) / 3;
            }
            t = Math.max(t, floor);
            switch (ev.inst) {
                case 'keys': keys(t, ev.midi, ev.vel, secs); break;
                case 'bass': bass(t, ev.midi, ev.vel, secs, ev.glide); break;
                case 'lead': lead(t, ev.midi, ev.vel, ev.dur); break;
                case 'kick': kick(t, ev.vel); break;
                case 'snare': case 'fill': snare(t, ev.vel); break;
                case 'hat': hat(t, ev.vel); break;
                default: break;
            }
        }
    };

    /* ---- the bar scheduler (one tick of the kit's lookahead) ---- */
    let nextBarTime = ctx.currentTime + AHEAD_START;
    let absBar = startBar;
    addTick((upTo) => {
        while (nextBarTime < upTo) {
            scheduleBar(planBar(recipe, absBar, startCycle), nextBarTime);
            nextBarTime += barSecs;
            absBar += 1;
        }
    });
};
