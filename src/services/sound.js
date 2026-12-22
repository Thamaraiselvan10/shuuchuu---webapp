/*
 * App sounds (UI-5, FOCUS-7). One place for every sound: play('timerEnd').
 * Made in code with WebAudio, so nothing is bundled and nothing is fetched (offline first).
 * The notes live in data/soundKit.js. This file is the engine and the rules.
 *
 * Rules (checked in play): Settings > Sound on and volume above zero; the sound's category is on
 * (Interface clicks are off by default); not in quiet hours; during a focus session only Focus
 * sounds play; at most one sound per 150 ms (a higher-priority sound may still go); the same sound
 * never stacks on itself. "Play a sample" ({ sample: true }) skips the category, quiet-hours and
 * focus-session checks but still obeys the master switch and volume.
 *
 * Safety: every sound goes through a compressor and a master gain, notes have 3 to 30 ms attacks
 * and exponential decays (no clicks), and a short reverb is made from a generated impulse.
 * Only the main window plays sounds. The mini timer window sends commands to it, so the
 * timer-end sound plays exactly once.
 *
 * Focus music (FOCUS-9) lives here too: musicPlay / musicPause / musicStop / musicSetVolume and
 * onMusicState. Built-in soundscapes (recipes in services/soundscapes.js) run on this file's one
 * AudioContext through their own music bus (gain + compressor), so the UI volume and the UI
 * compressor never pump the music. The user's MP3s play through one lazy Audio element, faded with
 * element.volume (never routed through WebAudio). Music has its own switch (Settings > Focus >
 * Focus music), so it ignores Settings > Sound, quiet hours and the focus-session rule. The idle
 * timer in play() never suspends the context while music is playing or paused.
 * The lo-fi beats (FOCUS-10, services/lofiEngine.js) are built by soundscapes.js on this same context;
 * renderSoundscapeBuffer(id, secs) renders any built-in offline (no speakers) for loudness checks.
 */
import { SOUNDS, VOICES, DEFAULT_SOUND_CATEGORIES, noteFreq } from '../data/soundKit';
import { buildSoundscape } from './soundscapes';
import { isQuietNow } from '../utils/quietHours';

const MASTER = 0.9;       // headroom: volume 1 is still safe
const RATE_LIMIT_MS = 150;
const FLOOR = 0.0001;

let current = null;       // settings pushed by SettingsContext
export const configureSound = (settings) => { current = settings || null; };

const settingsNow = () => {
    if (current) return current;
    try { return JSON.parse(localStorage.getItem('app-settings') || '{}'); } catch { return {}; }
};

/* ---------- Graph ---------- */

const makeImpulse = (ctx, secs = 1.1) => {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * secs);
    const buf = ctx.createBuffer(2, len, rate);
    let seed = 20240607;
    const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
    for (let ch = 0; ch < 2; ch += 1) {
        const data = buf.getChannelData(ch);
        let y = 0;
        for (let i = 0; i < len; i += 1) {
            y += (rnd() - y) * 0.4; // one-pole smoothing darkens the tail: a warm room, not a hiss
            data[i] = y * Math.exp((-i / rate) * 5.5) * Math.min(1, i / (rate * 0.008));
        }
    }
    return buf;
};

const makeBus = (ctx, volume) => {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 14; comp.ratio.value = 6; comp.attack.value = 0.002; comp.release.value = 0.25;
    const master = ctx.createGain();
    master.gain.value = volume * MASTER;
    comp.connect(master); master.connect(ctx.destination);
    const dry = ctx.createGain(); dry.connect(comp);
    const conv = ctx.createConvolver(); conv.buffer = makeImpulse(ctx);
    const wetIn = ctx.createGain(); wetIn.connect(conv); conv.connect(comp);
    return { dry, wetIn, master };
};

/* ---------- Voices ---------- */

const pluck = (ctx, bus, send, ev, t0) => {
    const voice = VOICES[ev.voice] || VOICES.kalimba;
    const f = noteFreq(ev.n);
    const t = t0 + ev.t;
    voice.partials.forEach((p, i) => {
        const dec = Math.max(0.05, ev.d * p.d);
        const doubled = i === 0;
        const peak = 0.34 * ev.v * p.g * (doubled ? 0.6 : 1);
        const g = ctx.createGain();
        g.gain.setValueAtTime(FLOOR, t);
        g.gain.linearRampToValueAtTime(peak, t + voice.attack);
        g.gain.exponentialRampToValueAtTime(FLOOR, t + voice.attack + dec);
        g.connect(bus.dry); g.connect(send);
        (doubled ? [-voice.det, voice.det] : [0]).forEach((cents) => {
            const o = ctx.createOscillator();
            o.type = 'sine';
            o.detune.value = cents;
            if (ev.glide && i === 0) {
                o.frequency.setValueAtTime(f / ev.glide, t);
                o.frequency.exponentialRampToValueAtTime(f * p.r, t + 0.07);
            } else {
                o.frequency.value = f * p.r;
            }
            o.connect(g);
            o.start(t);
            o.stop(t + voice.attack + dec + 0.05);
        });
    });
};

const SWEEP_TIME = { pop: 0.07, rise: 0.11, thud: 0.25 };

const sweep = (ctx, bus, send, ev, t0) => {
    const t = t0 + ev.t;
    const [from, to] = ev.sweep;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + (SWEEP_TIME[ev.shape] || 0.08));
    const peak = 0.5 * ev.v;
    g.gain.setValueAtTime(FLOOR, t);
    if (ev.shape === 'rise') {
        // the reverse blip: swells up, then stops quickly
        g.gain.linearRampToValueAtTime(peak, t + ev.d);
        g.gain.linearRampToValueAtTime(FLOOR, t + ev.d + 0.025);
    } else {
        g.gain.linearRampToValueAtTime(peak, t + (ev.shape === 'thud' ? 0.008 : 0.004));
        g.gain.exponentialRampToValueAtTime(FLOOR, t + ev.d);
    }
    o.connect(g); g.connect(bus.dry); g.connect(send);
    o.start(t);
    o.stop(t + ev.d + 0.06);
};

const schedule = (ctx, bus, def, t0) => {
    const send = ctx.createGain();
    send.gain.value = def.wet;
    send.connect(bus.wetIn);
    def.events.forEach((ev) => (ev.sweep ? sweep(ctx, bus, send, ev, t0) : pluck(ctx, bus, send, ev, t0)));
};

/* ---------- Playing ---------- */

let ctx = null;
let bus = null;
let idleTimer = null;
let busyUntil = 0;
let lastAt = 0;
let lastPri = 0;
let protectUntil = 0;
const playingUntil = {};

const ensure = () => {
    if (ctx && ctx.state !== 'closed') return true;
    const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!Ctx) return false;
    ctx = new Ctx({ latencyHint: 'interactive' });
    bus = makeBus(ctx, 0.5);
    return true;
};

/** Why a sound would stay silent right now (or null). Exported for the smoke test. */
export const silenceReason = (name, opts = {}) => {
    const def = SOUNDS[name];
    if (!def) return 'unknown';
    const s = settingsNow();
    if (s.soundEnabled === false) return 'off';
    if (!(Number(s.soundVolume ?? 0.5) > 0)) return 'volume';
    if (opts.sample) return null;
    const cats = { ...DEFAULT_SOUND_CATEGORIES, ...(s.soundCategories || {}) };
    if (cats[def.cat] !== true) return 'category';
    if (isQuietNow(s.notifications?.quiet)) return 'quiet';
    if (def.cat !== 'focus') {
        try {
            const inSession = ['running', 'paused'].includes(localStorage.getItem('focus_mode'))
                && (localStorage.getItem('focus_session_type') || 'focus') === 'focus';
            if (inSession) return 'session';
        } catch { /* no storage */ }
    }
    return null;
};

/** Play one named sound. Returns true when it was started. Never throws. */
export const play = (name, opts = {}) => {
    try {
        if (silenceReason(name, opts)) return false;
        const def = SOUNDS[name];
        const now = Date.now();
        if ((playingUntil[name] || 0) > now) return false;                       // never stack the same sound
        if (now - lastAt < RATE_LIMIT_MS && def.pri <= lastPri) return false;    // one sound per 150 ms
        if (now < protectUntil && def.pri < 3) return false;                      // never talk over a timer end or an error
        if (!ensure()) return false;
        const volume = Math.min(1, Math.max(0, Number(settingsNow().soundVolume ?? 0.5)));
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        bus.master.gain.setTargetAtTime(volume * MASTER, ctx.currentTime, 0.01);
        schedule(ctx, bus, def, ctx.currentTime + 0.03);
        lastAt = now; lastPri = def.pri;
        playingUntil[name] = now + def.len * 1000;
        if (def.pri >= 3) protectUntil = now + def.len * 1000;
        busyUntil = Math.max(busyUntil, now + (def.len + 0.5) * 1000);
        clearTimeout(idleTimer);
        idleTimer = setTimeout(() => {
            // never suspend while focus music is playing or paused (FOCUS-9): resuming would cut it
            if (ctx && Date.now() >= busyUntil && ctx.state === 'running' && mus.state !== 'playing' && mus.state !== 'paused' && !amb.cur) ctx.suspend().catch(() => {});
        }, def.len * 1000 + 1600);
        return true;
    } catch {
        return false;
    }
};

/* ---------- Focus music (FOCUS-9) ---------- */

const MUSIC_MASTER = 0.8;
const FADE = { in: 1.6, pause: 0.6, stop: 1.2, swap: 0.8 };

// One track at a time. kind 'builtin' = a soundscape on the music bus, kind 'file' = the user's MP3 on one Audio element.
let mus = {
    state: 'stopped', trackId: null, kind: null, scape: null, el: null, elSrc: null,
    volume: 0.5, loop: true, onEnded: null, gen: 0, fadeTimer: null,
};
let musBus = null; // { ctx, gain }: its own gain and compressor, apart from the UI bus
const subs = new Set();

export const musicState = () => ({ state: mus.state, trackId: mus.trackId });
const emit = () => subs.forEach((cb) => { try { cb(musicState()); } catch { /* a listener must not break playback */ } });
/** Listen to music state ({ state: 'stopped'|'playing'|'paused'|'error', trackId }). Returns the unsubscribe function. */
export const onMusicState = (cb) => { subs.add(cb); try { cb(musicState()); } catch { /* ignore */ } return () => subs.delete(cb); };

const clamp01 = (v) => Math.min(1, Math.max(0, Number(v) || 0));
const level = () => Math.max(FLOOR, mus.volume * MUSIC_MASTER);
const setState = (state) => { if (mus.state !== state) { mus.state = state; emit(); } };

const musicEnsure = () => {
    if (!ensure()) return false;
    if (!musBus || musBus.ctx !== ctx) {
        const gain = ctx.createGain();
        gain.gain.value = FLOOR;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -6; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.3;
        gain.connect(comp); comp.connect(ctx.destination);
        musBus = { ctx, gain };
    }
    return true;
};

const rampBus = (to, secs) => {
    const p = musBus.gain.gain;
    const t = ctx.currentTime;
    p.cancelScheduledValues(t);
    p.setValueAtTime(Math.max(FLOOR, p.value), t);
    p.linearRampToValueAtTime(Math.max(FLOOR, to), t + secs);
};

const rampEl = (to, secs, done) => {
    clearInterval(mus.fadeTimer); mus.fadeTimer = null;
    const el = mus.el;
    if (!el) return;
    const from = el.volume;
    const t0 = performance.now();
    if (!(secs > 0)) { el.volume = Math.min(1, Math.max(0, to)); if (done) done(); return; }
    mus.fadeTimer = setInterval(() => {
        const k = Math.min(1, (performance.now() - t0) / (secs * 1000));
        const e = 1 - (1 - k) * (1 - k); // ease out
        try { el.volume = Math.min(1, Math.max(0, from + (to - from) * e)); } catch { /* ignore */ }
        if (k >= 1) { clearInterval(mus.fadeTimer); mus.fadeTimer = null; if (done) done(); }
    }, 40);
};

/** Fade the built-in out and let it go. */
const releaseBuiltin = (secs) => {
    const scape = mus.scape;
    mus.scape = null;
    if (!scape) return;
    try {
        if (musBus && ctx && secs > 0) { rampBus(FLOOR, secs); scape.stop(ctx.currentTime + secs); } else scape.stop();
    } catch { /* ignore */ }
};

const suspendWhenIdle = (afterMs) => {
    setTimeout(() => {
        if (ctx && mus.state === 'stopped' && !amb.cur && Date.now() >= busyUntil && ctx.state === 'running') ctx.suspend().catch(() => {});
    }, afterMs);
};

const startBuiltin = (track) => {
    if (!musicEnsure()) return false;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (!mus.scape) {
        musBus.gain.gain.cancelScheduledValues(ctx.currentTime);
        musBus.gain.gain.setValueAtTime(FLOOR, ctx.currentTime);
        mus.scape = buildSoundscape(ctx, track.id, musBus.gain, { makeImpulse });
    }
    rampBus(level(), FADE.in);
    return true;
};

const startFile = (track, resume, gen) => {
    if (!mus.el) {
        mus.el = new Audio();
        mus.el.preload = 'auto';
        mus.el.onended = () => { if (mus.kind === 'file' && mus.state === 'playing' && typeof mus.onEnded === 'function') mus.onEnded(); };
        mus.el.onerror = () => { if (mus.kind === 'file' && (mus.state === 'playing' || mus.state === 'paused')) setState('error'); };
    }
    const el = mus.el;
    clearInterval(mus.fadeTimer); mus.fadeTimer = null;
    if (mus.elSrc !== track.src) { el.src = track.src; mus.elSrc = track.src; resume = false; }
    if (!resume) { try { el.currentTime = 0; } catch { /* not loaded yet */ } el.volume = 0; }
    el.loop = mus.loop;
    const p = el.play();
    const ok = () => { if (mus.gen === gen) rampEl(level(), FADE.in); };
    const bad = () => { if (mus.gen === gen) setState('error'); };
    if (p && typeof p.then === 'function') p.then(ok, bad); else ok();
};

const begin = (track, gen, resume) => {
    mus.trackId = track.id;
    mus.kind = track.src ? 'file' : 'builtin';
    if (mus.kind === 'file') startFile(track, resume, gen);
    else if (!startBuiltin(track)) { setState('error'); return; }
    setState('playing');
};

/**
 * Start (or resume, or switch to) a focus track. `track` is { id, name, src? }: built-in ids have no src.
 * Music ignores Settings > Sound, quiet hours and the focus-session rule: it has its own switch (isMusicEnabled).
 * Never throws; returns false when nothing could be started.
 */
export const musicPlay = (track, { volume = 0.5, loop = true, onEnded = null } = {}) => {
    try {
        if (!track || !track.id) return false;
        mus.volume = clamp01(volume); mus.loop = !!loop; mus.onEnded = onEnded;
        if (mus.el) mus.el.loop = mus.loop;
        const same = mus.trackId === track.id && mus.state !== 'stopped' && mus.state !== 'error';
        if (same && mus.state === 'playing') { musicSetVolume(volume); return true; }
        const gen = (mus.gen += 1);
        if (same && mus.state === 'paused') { begin(track, gen, true); return true; }
        const wasLive = mus.state === 'playing' || mus.state === 'paused';
        if (!wasLive) {
            clearInterval(mus.fadeTimer); mus.fadeTimer = null;
            if (mus.scape) releaseBuiltin(0);
            begin(track, gen, false);
            return true;
        }
        // another track while one is live: fade the old one out, then start the new one
        const quick = mus.state === 'paused' || (mus.kind === 'file' && mus.el && mus.el.ended);
        const secs = quick ? 0 : FADE.swap;
        const old = mus.kind;
        if (old === 'builtin') releaseBuiltin(secs);
        else if (mus.el) { rampEl(0, secs, () => { try { mus.el.pause(); } catch { /* ignore */ } }); }
        mus.trackId = track.id; // the picker already shows the new one
        setState('playing');
        const go = () => { if (mus.gen === gen) begin(track, gen, false); };
        if (secs > 0) setTimeout(go, secs * 1000 + 30);
        else { if (old === 'file' && mus.el) { try { mus.el.pause(); } catch { /* ignore */ } } go(); }
        return true;
    } catch {
        setState('error');
        return false;
    }
};

/** Fade out and keep the place (an MP3 keeps its position). Resume with musicPlay on the same track. */
export const musicPause = () => {
    try {
        if (mus.state !== 'playing') return;
        const gen = (mus.gen += 1);
        setState('paused');
        if (mus.kind === 'builtin') {
            if (musBus && ctx) rampBus(FLOOR, FADE.pause);
            setTimeout(() => { if (mus.gen === gen && mus.state === 'paused') releaseBuiltin(0); }, FADE.pause * 1000 + 50);
        } else if (mus.el) {
            const el = mus.el;
            rampEl(0, FADE.pause, () => { if (mus.gen === gen) { try { el.pause(); } catch { /* ignore */ } } });
        }
    } catch { /* never throw */ }
};

/** Fade out and stop (1.2 s), or stop at once with { immediate: true }. */
export const musicStop = ({ immediate = false } = {}) => {
    try {
        mus.gen += 1;
        const wasLive = mus.state !== 'stopped';
        const kind = mus.kind;
        const secs = immediate ? 0 : FADE.stop;
        if (kind === 'builtin' || mus.scape) releaseBuiltin(secs);
        if (mus.el && (kind === 'file' || mus.state === 'error')) {
            const el = mus.el;
            const end = () => { try { el.pause(); el.currentTime = 0; } catch { /* ignore */ } };
            if (secs > 0 && mus.state === 'playing') rampEl(0, secs, end); else { clearInterval(mus.fadeTimer); mus.fadeTimer = null; end(); }
        }
        mus.trackId = null; mus.kind = null;
        if (wasLive) setState('stopped');
        if (kind === 'builtin' || mus.scape === null) suspendWhenIdle(secs * 1000 + 700);
    } catch { /* never throw */ }
};

/** Live volume change (0 to 1). */
export const musicSetVolume = (v) => {
    try {
        mus.volume = clamp01(v);
        if (mus.state !== 'playing') return;
        if (mus.kind === 'builtin' && musBus && ctx) {
            const p = musBus.gain.gain;
            const t = ctx.currentTime;
            const now = Math.max(FLOOR, p.value);
            p.cancelScheduledValues(t);
            p.setValueAtTime(now, t);
            p.setTargetAtTime(level(), t, 0.08);
        } else if (mus.kind === 'file' && mus.el) {
            clearInterval(mus.fadeTimer); mus.fadeTimer = null;
            mus.el.volume = Math.min(1, level());
        }
    } catch { /* never throw */ }
};

/* ---------- Garden ambience (GAME-8 G-E) ---------- */

/*
 * The Shuuchuu Garden's quiet bed: wind, the stream, birds by day, crickets at night (recipes in services/soundscapes.js, 'garden:day',
 * 'garden:dusk' and 'garden:night'). Off by default (Settings > Sections > Garden sounds). Made in code, nothing is fetched. It has its
 * own bus apart from the UI sounds and the focus music, follows Settings > Sound volume, stays silent in quiet hours and never plays over
 * focus music. The page starts it only while the garden is visible and no focus session runs, and stops it on leaving.
 */
const AMB_MASTER = 0.55;
const AMB_FADE = { in: 2.5, out: 1.5 };
let amb = { ctx: null, bus: null, cur: null };

export const ambientState = () => ({ playing: Boolean(amb.cur), phase: amb.cur ? amb.cur.phase : null });

const ambLevel = (volume) => Math.max(FLOOR, clamp01(volume ?? settingsNow().soundVolume ?? 0.5) * AMB_MASTER);

const ambFade = (cur, secs) => {
    if (!cur || !ctx) return;
    try {
        const p = cur.g.gain;
        const t = ctx.currentTime;
        p.cancelScheduledValues(t);
        p.setValueAtTime(Math.max(FLOOR, p.value), t);
        p.linearRampToValueAtTime(FLOOR, t + secs);
        cur.scape.stop(t + secs);
    } catch { /* ignore */ }
    setTimeout(() => { try { cur.g.disconnect(); } catch { /* gone */ } }, secs * 1000 + 700);
};

/** Start (or change to another time of day, or retune the volume of) the garden bed. phase: 'day' | 'dusk' | 'night'. Never throws. */
export const ambientPlay = ({ phase = 'day', volume } = {}) => {
    try {
        if (isQuietNow(settingsNow().notifications?.quiet) || mus.state === 'playing') return false;
        if (!ensure()) return false;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        if (!amb.bus || amb.ctx !== ctx) {
            const comp = ctx.createDynamicsCompressor();
            comp.threshold.value = -6; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.3;
            comp.connect(ctx.destination);
            amb = { ctx, bus: comp, cur: null };
        }
        const level = ambLevel(volume);
        if (amb.cur && amb.cur.phase === phase) { amb.cur.g.gain.setTargetAtTime(level, ctx.currentTime, 0.1); return true; }
        if (amb.cur) ambFade(amb.cur, AMB_FADE.out);
        const g = ctx.createGain();
        g.gain.value = FLOOR;
        g.connect(amb.bus);
        const scape = buildSoundscape(ctx, `garden:${phase}`, g, { makeImpulse });
        g.gain.linearRampToValueAtTime(level, ctx.currentTime + AMB_FADE.in);
        amb.cur = { phase, g, scape };
        return true;
    } catch {
        return false;
    }
};

/** Fade the garden bed out (1.5 s) and let it go, or at once with { immediate: true }. */
export const ambientStop = ({ immediate = false } = {}) => {
    try {
        const cur = amb.cur;
        amb.cur = null;
        if (!cur) return;
        const secs = immediate ? 0.05 : AMB_FADE.out;
        ambFade(cur, secs);
        setTimeout(() => {
            if (ctx && !amb.cur && mus.state === 'stopped' && Date.now() >= busyUntil && ctx.state === 'running') ctx.suspend().catch(() => {});
        }, secs * 1000 + 900);
    } catch { /* never throw */ }
};

/* ---------- Rendering to a file (offline) ---------- */

/** Render one sound to an AudioBuffer with an OfflineAudioContext (no speakers needed). */
export const renderSoundBuffer = (name, { volume = 0.8 } = {}) => {
    const def = SOUNDS[name];
    const rate = 44100;
    const off = new OfflineAudioContext(2, Math.ceil(rate * (def.len + 1.4)), rate);
    schedule(off, makeBus(off, volume), def, 0.02);
    return off.startRendering();
};

/**
 * Render a built-in focus sound to an AudioBuffer (FOCUS-10, for tests and calibration): the same recipe and
 * a music bus like the live one (gain, then compressor -6 dB / 4:1; `raw` skips the compressor). Lo-fi tracks start after their intro
 * (opts.startBar, default 2) so a short render holds the full groove.
 */
export const renderSoundscapeBuffer = (id, secs = 12, { startBar = 2, rate = 44100, raw = false } = {}) => {
    const off = new OfflineAudioContext(2, Math.ceil(rate * secs), rate);
    const gain = off.createGain();
    const comp = off.createDynamicsCompressor();
    comp.threshold.value = -6; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.3;
    if (raw) gain.connect(off.destination); // before the bus compressor (the true level of the recipe)
    else { gain.connect(comp); comp.connect(off.destination); }
    buildSoundscape(off, id, gain, { makeImpulse, renderSecs: secs, startBar });
    return off.startRendering();
};

/** 16-bit PCM WAV bytes for an AudioBuffer. */
export const bufferToWav = (buf) => {
    const ch = buf.numberOfChannels;
    const len = buf.length;
    const out = new DataView(new ArrayBuffer(44 + len * ch * 2));
    const str = (o, s) => { for (let i = 0; i < s.length; i += 1) out.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); out.setUint32(4, 36 + len * ch * 2, true); str(8, 'WAVEfmt ');
    out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true);
    out.setUint32(24, buf.sampleRate, true); out.setUint32(28, buf.sampleRate * ch * 2, true);
    out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true); str(36, 'data'); out.setUint32(40, len * ch * 2, true);
    const data = Array.from({ length: ch }, (_, c) => buf.getChannelData(c));
    let o = 44;
    for (let i = 0; i < len; i += 1) {
        for (let c = 0; c < ch; c += 1) {
            const s = Math.max(-1, Math.min(1, data[c][i]));
            out.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
            o += 2;
        }
    }
    return new Uint8Array(out.buffer);
};

export default { play, configureSound, ambientPlay, ambientStop, ambientState, renderSoundscapeBuffer, renderSoundBuffer, musicPlay, musicPause, musicStop, musicSetVolume, musicState, onMusicState };
