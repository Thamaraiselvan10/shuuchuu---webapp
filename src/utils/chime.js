/*
 * The session-end chime (FOCUS-4): a soft two-note chime made with WebAudio, so nothing is bundled
 * and nothing is fetched (offline first). E5 then A5, sine with a gentle attack and a long decay,
 * about 1.2 seconds. Played once, never looped. Volume is the app's sound volume (0 to 1).
 */

export const CHIME_NOTES = [
    { freq: 659.25, at: 0, len: 0.9 },    // E5
    { freq: 880.0, at: 0.28, len: 0.92 }, // A5
];
export const CHIME_SECONDS = 1.2;
const PEAK = 0.22; // headroom: the volume setting scales this

export const playChime = (volume = 0.5) => {
    try {
        const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
        if (!Ctx) return false;
        const v = Math.min(1, Math.max(0, Number(volume)));
        if (!(v > 0)) return false;
        const ctx = new Ctx();
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        const t0 = ctx.currentTime + 0.02;
        for (const n of CHIME_NOTES) {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.value = n.freq;
            osc.connect(gain);
            gain.connect(ctx.destination);
            const s = t0 + n.at;
            gain.gain.setValueAtTime(0.0001, s);
            gain.gain.linearRampToValueAtTime(PEAK * v, s + 0.06);          // gentle attack
            gain.gain.exponentialRampToValueAtTime(0.0001, s + n.len);      // soft decay
            osc.start(s);
            osc.stop(s + n.len + 0.05);
        }
        setTimeout(() => ctx.close().catch(() => {}), (CHIME_SECONDS + 0.6) * 1000);
        return true;
    } catch {
        return false;
    }
};
