/*
 * Built-in focus soundscapes (FOCUS-9, FOCUS-10): pure WebAudio graph builders.
 * Nothing here creates an AudioContext and nothing is fetched (offline first). services/sound.js
 * owns the context and the music bus and is the only importer:
 * buildSoundscape(ctx, id, out, { makeImpulse, renderSecs, startBar }).
 *
 * The helpers every recipe shares are one "kit" (ctx, bus, gain, filter, lfo, loopSource, burst,
 * reverbSend, between, addLong, addTick, vinyl, rain, dest). The four ambient recipes below use it,
 * and the eight lo-fi beats (data/lofiTracks.js) are played by services/lofiEngine.js, which only
 * ever receives this kit (UI-5: it never creates an AudioContext). stop() and the scheduler live here.
 *
 * Gain staging: every recipe aims for about -18 dBFS before the music volume (Soft rain is the
 * reference); each lo-fi track has its own trimDb so its RMS is Soft rain minus 1.5 dB, peak <= 0.35.
 * Slow movement, no bright, narrow or buzzy parts (everything is low-passed). The noise loops are 8 s
 * of seeded noise with a 40 ms cross-faded seam, so the loop point is silent. Timed layers (rain
 * drops, chords, vinyl crackle, lo-fi bars) are scheduled 2 s ahead by one 250 ms timer, which stop()
 * clears. One-shot notes are never tracked (they free themselves); only long-running nodes go in `longs`.
 * renderSecs (tests, OfflineAudioContext): the ticks run once up to that time and no timer is made.
 * startBar (render only, default 2): the lo-fi bar to start from; 2 skips the sparse intro.
 */
import { noteFreq } from '../data/soundKit';
import { LOFI_BY_ID } from '../data/lofiTracks';
import { buildLofi } from './lofiEngine';

const NOISE_SECS = 8;
const SEAM_SECS = 0.04;
const AHEAD = 2;
const TICK_MS = 250;

/* ---------- Noise ---------- */

const cache = new WeakMap(); // ctx -> { color: AudioBuffer }

const makeNoiseBuffer = (ctx, color) => {
    const rate = ctx.sampleRate;
    const n = Math.floor(rate * NOISE_SECS);
    const seam = Math.floor(rate * SEAM_SECS);
    const buf = ctx.createBuffer(2, n, rate);
    for (let ch = 0; ch < 2; ch += 1) {
        let seed = (color === 'pink' ? 7919 : color === 'brown' ? 104729 : 15485863) + ch * 977;
        const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
        const raw = new Float32Array(n + seam); // seam extra samples = the continuation past the loop end
        let b0 = 0; let b1 = 0; let b2 = 0; let b3 = 0; let b4 = 0; let b5 = 0; let b6 = 0; let y = 0;
        for (let i = 0; i < raw.length; i += 1) {
            const w = rnd();
            if (color === 'pink') {
                b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
                b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856;
                b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
                raw[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362; b6 = w * 0.115926;
            } else if (color === 'brown') {
                y = (y + 0.02 * w) / 1.02;
                raw[i] = y * 3.5;
            } else {
                raw[i] = w;
            }
        }
        let sum = 0;
        for (let i = 0; i < n; i += 1) sum += raw[i] * raw[i];
        const k = 0.2 / Math.max(1e-6, Math.sqrt(sum / n)); // same loudness for every colour (rms 0.2)
        const data = buf.getChannelData(ch);
        for (let i = 0; i < n; i += 1) data[i] = raw[i] * k;
        // The first `seam` samples blend into the continuation of the end, so end -> start is continuous.
        for (let i = 0; i < seam; i += 1) {
            const t = (i / seam) * Math.PI * 0.5;
            data[i] = (raw[i] * Math.sin(t) + raw[n + i] * Math.cos(t)) * k;
        }
    }
    return buf;
};

export const noiseBuffer = (ctx, color) => {
    let byColor = cache.get(ctx);
    if (!byColor) { byColor = {}; cache.set(ctx, byColor); }
    if (!byColor[color]) byColor[color] = makeNoiseBuffer(ctx, color);
    return byColor[color];
};

/* ---------- Recipes ---------- */

/** Garden beds by time of day (GAME-8 G-E): shares of wind, stream, birds and crickets. */
const GARDEN_MIX = {
    day: { wind: 1, stream: 0.8, birds: 1, crickets: 0 },
    dusk: { wind: 1, stream: 0.8, birds: 0.4, crickets: 0.35 },
    night: { wind: 0.7, stream: 0.8, birds: 0, crickets: 1 },
};


export const buildSoundscape = (ctx, id, out, { makeImpulse, renderSecs = 0, startBar = 2 } = {}) => {
    const bus = ctx.createGain();
    bus.connect(out);
    const longs = [];   // sources to stop
    const timers = [];
    const ticks = [];   // scheduling callbacks, called with the time to fill up to
    let stopped = false;

    const addLong = (n) => { longs.push(n); return n; };
    const addTick = (fn) => { ticks.push(fn); };
    const loopSource = (color) => {
        const buf = noiseBuffer(ctx, color);
        const s = ctx.createBufferSource();
        s.buffer = buf; s.loop = true;
        s.start(0, Math.random() * (buf.duration - 0.5));
        longs.push(s);
        return s;
    };
    const filter = (type, freq, q = 0.707) => {
        const f = ctx.createBiquadFilter();
        f.type = type; f.frequency.value = freq; f.Q.value = q;
        return f;
    };
    const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    /** A slow sine that nudges `param` by +-depth. */
    const lfo = (freq, depth, param) => {
        const o = ctx.createOscillator();
        o.type = 'sine'; o.frequency.value = freq;
        const g = gain(depth);
        o.connect(g); g.connect(param);
        o.start(0);
        longs.push(o);
        return o;
    };
    /** A send into a reverb that returns to `dest` (default: the bus). Connect sources to the returned gain. */
    const reverbSend = (secs, amount, dest = bus) => {
        const send = gain(amount);
        if (typeof makeImpulse === 'function') {
            const conv = ctx.createConvolver();
            conv.buffer = makeImpulse(ctx, secs);
            send.connect(conv); conv.connect(dest);
        }
        return send;
    };
    /** One short burst of the white-noise buffer through a filter (a drop, a vinyl tick, a hat). `dest` defaults to the bus. */
    const burst = (t, { dur, freq, q, peak, pan, type = 'bandpass', dest = bus }) => {
        const buf = noiseBuffer(ctx, 'white');
        const s = ctx.createBufferSource();
        s.buffer = buf;
        const f = filter(type, freq, q);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(peak, t + Math.min(0.002, dur / 2));
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        s.connect(f); f.connect(g);
        if (pan && ctx.createStereoPanner) {
            const p = ctx.createStereoPanner(); p.pan.value = pan;
            g.connect(p); p.connect(dest);
        } else {
            g.connect(dest);
        }
        s.start(t, Math.random() * (buf.duration - 0.2), dur + 0.02);
    };
    const between = (a, b) => a + Math.random() * (b - a);

    /** Vinyl: a faint band of hiss and a few soft ticks a second. amount 1 is the Lo-fi pad's level. */
    const vinyl = (amount = 1, dest = bus) => {
        const hiss = loopSource('pink');
        const hb = filter('bandpass', 3000, 0.7); const hg = gain(0.012 * amount);
        hiss.connect(hb); hb.connect(hg); hg.connect(dest);
        let tickAt = ctx.currentTime + 0.5;
        addTick((upTo) => {
            while (tickAt < upTo) {
                burst(tickAt, { dur: 0.006, freq: 2500, q: 0.8, peak: between(0.02, 0.05) * amount, pan: between(-0.4, 0.4), type: 'highpass', dest });
                tickAt += between(0.15, 0.6);
            }
        });
    };
    /** Rain body: pink wash, brown rumble and drops. level 1 is Soft rain. */
    const rain = (level = 1, dest = bus) => {
        const wash = loopSource('pink');
        const hp = filter('highpass', 400); const lp = filter('lowpass', 6500);
        const rg = gain(0.3 * level);
        wash.connect(hp); hp.connect(lp); lp.connect(rg); rg.connect(dest);
        lfo(0.05, 0.06 * level, rg.gain);
        const rumble = loopSource('brown');
        const rl = filter('lowpass', 300); const rb = gain(0.22 * level);
        rumble.connect(rl); rl.connect(rb); rb.connect(dest);
        let next = ctx.currentTime + 0.05;
        addTick((upTo) => {
            while (next < upTo) {
                burst(next, { dur: between(0.01, 0.025), freq: between(2000, 5000), q: 6, peak: between(0.015, 0.05) * level, pan: between(-0.7, 0.7), dest });
                next += between(0.07, 0.2);
            }
        });
    };

    const kit = { ctx, bus, gain, filter, lfo, loopSource, burst, reverbSend, between, addLong, addTick, vinyl, rain, renderSecs };

    if (LOFI_BY_ID[id]) {
        // never startsWith('builtin:lofi'): that would also catch the ambient "Lo-fi pad" (builtin:lofi)
        buildLofi(kit, LOFI_BY_ID[id], { startBar: renderSecs > 0 ? startBar : 0, startCycle: renderSecs > 0 ? 0 : Math.floor(Math.random() * 64) });
    } else if (id === 'builtin:rain') {
        rain(1);
    } else if (id === 'builtin:brown') {
        const src = loopSource('brown');
        const lp = filter('lowpass', 500); const g = gain(0.45);
        src.connect(lp); lp.connect(g); g.connect(bus);
        lfo(0.03, 60, lp.frequency);
    } else if (id === 'builtin:drone') {
        const lp = filter('lowpass', 700);
        lfo(0.04, 200, lp.frequency);
        const sum = gain(1);
        sum.connect(lp);
        lp.connect(bus);
        lp.connect(reverbSend(2.5, 0.25));
        const voices = [[73.42, 0.05], [110, 0.07], [146.83, 0.09], [220, 0.11]]; // D2 A2 D3 A3, with a gain-LFO rate each
        voices.forEach(([f, rate]) => {
            const base = 0.03;
            const vg = gain(base);
            lfo(rate, base * 0.5, vg.gain);
            vg.connect(sum);
            [-4, 4].forEach((cents) => {
                const a = ctx.createOscillator(); a.type = 'sine'; a.frequency.value = f; a.detune.value = cents;
                const b = ctx.createOscillator(); b.type = 'triangle'; b.frequency.value = f; b.detune.value = cents;
                const bg = gain(0.2);
                a.connect(vg); b.connect(bg); bg.connect(vg);
                a.start(0); b.start(0);
                longs.push(a, b);
            });
        });
    } else if (id.startsWith('garden:')) {
        // Shuuchuu Garden ambience (GAME-8 G-E): wind in the trees and the stream always, birds by day, crickets at night (a few of each at dusk).
        // Same levels as data/gardenRelax ambientMix, quiet on purpose (about -26 dBFS before the garden volume).
        const mix = GARDEN_MIX[id.slice(7)] || GARDEN_MIX.day;
        const wind = loopSource('pink');
        const wlp = filter('lowpass', 900); const wg = gain(0.14 * mix.wind);
        wind.connect(wlp); wlp.connect(wg); wg.connect(bus);
        lfo(0.06, 0.07 * mix.wind, wg.gain); lfo(0.04, 380, wlp.frequency);
        const flow = loopSource('pink');
        const fhp = filter('highpass', 700); const flp = filter('lowpass', 3400); const fg = gain(0.05 * mix.stream);
        flow.connect(fhp); fhp.connect(flp); flp.connect(fg); fg.connect(bus);
        lfo(0.23, 0.012 * mix.stream, fg.gain);
        let brook = ctx.currentTime + 0.1;
        addTick((upTo) => {
            while (brook < upTo) {
                burst(brook, { dur: between(0.03, 0.08), freq: between(500, 1500), q: 5, peak: between(0.012, 0.03) * mix.stream, pan: between(0.2, 0.7) });
                brook += between(0.09, 0.28);
            }
        });
        const verb = reverbSend(1.8, 0.35);
        const tone = (t, f0, f1, dur, peak, pan = 0) => {
            const o = ctx.createOscillator(); o.type = 'sine';
            o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            o.connect(g);
            if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(bus); p.connect(verb); } else { g.connect(bus); g.connect(verb); }
            o.start(t); o.stop(t + dur + 0.03);
        };
        if (mix.birds > 0) {
            let next = ctx.currentTime + between(0.5, 2);
            addTick((upTo) => {
                while (next < upTo) {
                    const base = between(2400, 4200); const pan = between(-0.8, 0.8); const n = 2 + Math.floor(Math.random() * 3);
                    for (let i = 0; i < n; i += 1) tone(next + i * 0.13, base * between(0.95, 1.1), base * between(1.1, 1.4), between(0.07, 0.12), 0.03 * mix.birds, pan);
                    next += between(3, 8) / Math.max(0.3, mix.birds);
                }
            });
        }
        if (mix.crickets > 0) {
            [4300, 4650].forEach((hz, k) => {
                let next = ctx.currentTime + between(0.2, 1.2) + k * 0.4;
                const pan = k ? 0.5 : -0.5;
                addTick((upTo) => {
                    while (next < upTo) {
                        for (let i = 0; i < 3; i += 1) tone(next + i * 0.055, hz, hz * 0.99, 0.03, 0.011 * mix.crickets, pan);
                        next += between(0.9, 1.5);
                    }
                });
            });
        }
    } else if (id === 'builtin:lofi') {
        const pad = filter('lowpass', 1100);
        const padGain = gain(1);
        pad.connect(padGain); padGain.connect(bus);
        pad.connect(reverbSend(2.2, 0.2));
        const wow = ctx.createOscillator(); wow.type = 'sine'; wow.frequency.value = 0.3;
        const wowDepth = gain(6); // cents
        wow.connect(wowDepth); wow.start(0); longs.push(wow);
        const CHORDS = [
            ['F3', 'A3', 'C4', 'E4', 'G4'],   // Fmaj9
            ['E3', 'G3', 'B3', 'D4'],         // Em7
            ['D3', 'F3', 'A3', 'C4', 'E4'],   // Dm9
            ['C3', 'E3', 'G3', 'B3'],         // Cmaj7
        ];
        const CHORD_SECS = 6; const ATTACK = 1.2; const RELEASE = 1.5; const PEAK = 0.035;
        const note = (name, t, strum) => {
            const f = noteFreq(name);
            const t0 = t + strum;
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.linearRampToValueAtTime(PEAK, t0 + ATTACK);
            g.gain.setValueAtTime(PEAK, t + CHORD_SECS);
            g.gain.linearRampToValueAtTime(0.0001, t + CHORD_SECS + RELEASE);
            g.connect(pad);
            [['triangle', f, 1], ['sine', f / 2, 0.8]].forEach(([type, hz, lv]) => {
                const o = ctx.createOscillator();
                o.type = type; o.frequency.value = hz;
                wowDepth.connect(o.detune);
                const og = gain(lv);
                o.connect(og); og.connect(g);
                o.start(t0); o.stop(t + CHORD_SECS + RELEASE + 0.1);
            });
        };
        let chordAt = ctx.currentTime + 0.05; let ci = 0;
        ticks.push((upTo) => {
            while (chordAt < upTo) {
                CHORDS[ci % CHORDS.length].forEach((n) => note(n, chordAt, Math.random() * 0.08));
                ci += 1; chordAt += CHORD_SECS;
            }
        });
        vinyl(1);
    }

    if (renderSecs > 0) {
        ticks.forEach((t) => t(renderSecs));
    } else if (ticks.length) {
        const run = () => { if (!stopped) ticks.forEach((t) => t(ctx.currentTime + AHEAD)); };
        run();
        timers.push(setInterval(run, TICK_MS));
    }

    return {
        /** How many long-running nodes are held (for the long-render check: it must not grow with the song). */
        longCount: () => longs.length,
        /** Stop at audio time `at` (default now). Everything scheduled ahead is muted by the bus. */
        stop(at) {
            if (stopped) return;
            stopped = true;
            const when = Math.max(ctx.currentTime, at ?? 0);
            timers.forEach((t) => clearInterval(t));
            try {
                bus.gain.cancelScheduledValues(when);
                bus.gain.setTargetAtTime(0, when, 0.015);
            } catch { /* closed */ }
            longs.forEach((n) => { try { n.stop(when + 0.1); } catch { /* already stopped */ } });
            if (!renderSecs) setTimeout(() => { try { bus.disconnect(); } catch { /* gone */ } }, (when - ctx.currentTime) * 1000 + 600);
        },
    };
};
