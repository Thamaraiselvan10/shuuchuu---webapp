// WEB-ONLY. Haptics: navigator.vibrate, off for reduced motion and when sounds are off (piggybacks settings.soundEnabled,
// no new setting). Use sparingly: tick on checkbox, commit on swipe commit, success on level-up, start on timer start/end.
// Nothing on navigation or scroll.
const PATTERNS = { tick: 8, commit: 12, start: 15, success: [10, 40, 10], warn: [20, 30, 20] };

let enabled = true; // MobileRoot keeps this in step with settings.soundEnabled

export function setHapticsEnabled(on) { enabled = on !== false; }

export function haptic(kind = 'tick') {
    if (!enabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    try {
        if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
        navigator.vibrate(PATTERNS[kind] ?? kind);
    } catch { /* not allowed before a user gesture: ignore */ }
}
