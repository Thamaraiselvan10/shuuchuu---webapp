/*
 * Which settings travel between devices (SYNC-1 Step 4a-2). Pure functions, no React.
 *
 * Device-only (never uploaded, never overwritten by another device's value):
 *   shortcuts            in-app hotkeys
 *   notes.captureHotkey  the global quick-capture hotkey (Windows-wide, per PC)
 *   playlist, currentTrack  custom music files are paths on this PC. currentTrack is { id, name, type }
 *                        (FOCUS-9); built-in ids are the same on every PC but the choice stays per device.
 *                        musicVolume does sync.
 *   aiEndpoint           address of the local AI server
 *   sidebar.pinned       how this window is laid out
 *   grove.enabled        "Use Grove" is per PC: it starts or stops this PC's Grove engine (SOC-3)
 *   grove.nativeNotify   Windows notices for Grove requests are a choice about this PC (SOC-3)
 *                        (grove.visibility, what friends may see, does sync: every device then publishes the same card)
 * (Window size and mini-timer position are not in these settings at all; they live in the main process.)
 * Last write wins for the whole payload, by the time of the last local change.
 */
export const DEVICE_ONLY_KEYS = ['shortcuts', 'playlist', 'currentTrack', 'aiEndpoint'];
export const DEVICE_ONLY_NESTED = { notes: ['captureHotkey'], sidebar: ['pinned'], grove: ['enabled', 'nativeNotify'] };

const clone = (v) => JSON.parse(JSON.stringify(v));

/** The settings to upload: a copy without the device-only keys. */
export const syncableSettings = (settings) => {
    const out = clone(settings || {});
    DEVICE_ONLY_KEYS.forEach(k => { delete out[k]; });
    for (const [group, keys] of Object.entries(DEVICE_ONLY_NESTED)) {
        if (out[group] && typeof out[group] === 'object') keys.forEach(k => { delete out[group][k]; });
    }
    return out;
};

/** Remote settings applied over local ones; device-only values always stay as they are here. */
export const mergeRemoteSettings = (local, remote) => {
    const incoming = syncableSettings(remote);
    const next = { ...local };
    for (const [k, v] of Object.entries(incoming)) {
        const nested = DEVICE_ONLY_NESTED[k];
        next[k] = nested && v && typeof v === 'object' && !Array.isArray(v)
            ? { ...v, ...Object.fromEntries(nested.filter(n => local[k] && n in local[k]).map(n => [n, local[k][n]])) }
            : v;
    }
    return next;
};
