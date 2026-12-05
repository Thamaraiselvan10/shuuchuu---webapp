/* When to run a sync cycle (SYNC-1 Step 4a-1). One cycle at a time. Timing:
 *  - about 2 s after a local write (nudge, debounced)
 *  - every 60 s while a window is visible and online, every 5 min otherwise
 *  - when the network comes back (isOnline polled every 15 s)
 *  - sync:now
 * After an error: back-off 5 s, 10 s, 20 s ... capped at 5 min. Timers are injectable for tests. */
const NUDGE_MS = 2000;
const ACTIVE_MS = 60 * 1000;
const IDLE_MS = 5 * 60 * 1000;
const NET_POLL_MS = 15 * 1000;
const BACKOFF_BASE_MS = 5000;
const BACKOFF_CAP_MS = 5 * 60 * 1000;

const defaultTimers = {
    // Arrow wrappers: an unbound window.setTimeout throws "Illegal invocation".
    setTimeout: (...a) => setTimeout(...a), clearTimeout: (...a) => clearTimeout(...a),
    setInterval: (...a) => setInterval(...a), clearInterval: (...a) => clearInterval(...a),
};

export const backoff = (fails) => Math.min(BACKOFF_CAP_MS, BACKOFF_BASE_MS * 2 ** Math.max(0, fails - 1));

/** run() -> Promise (never rejects; resolves { ok }). isOnline(), isVisible() are plain getters. */
export const createScheduler = ({ run, isOnline = () => true, isVisible = () => true, timers = defaultTimers }) => {
    let running = false, active = false, again = false;
    let fails = 0;
    let timer = null, netTimer = null, wasOnline = true;

    const clear = () => { if (timer) { timers.clearTimeout(timer); timer = null; } };
    const arm = (ms) => { clear(); if (active) timer = timers.setTimeout(tick, ms); };
    const normalDelay = () => (isVisible() && isOnline() ? ACTIVE_MS : IDLE_MS);

    const tick = async () => {
        timer = null;
        if (!active) return;
        if (running) { again = true; return; }
        running = true;
        let ok = true;
        try { ok = (await run()).ok !== false; } catch { ok = false; }
        running = false;
        fails = ok ? 0 : fails + 1;
        if (again && ok) { again = false; arm(NUDGE_MS); } else { again = false; arm(ok ? normalDelay() : backoff(fails)); }
    };

    return {
        start() {
            if (active) return;
            active = true; fails = 0; wasOnline = isOnline();
            netTimer = timers.setInterval(() => {
                const now = isOnline();
                if (now && !wasOnline && active) { fails = 0; arm(500); }
                wasOnline = now;
            }, NET_POLL_MS);
            arm(300);
        },
        stop() {
            active = false; clear(); again = false;
            if (netTimer) { timers.clearInterval(netTimer); netTimer = null; }
        },
        /** A local write happened: sync soon (does not shorten a back-off). */
        nudge() {
            if (!active) return;
            if (running) { again = true; return; }
            if (fails === 0) arm(NUDGE_MS);
        },
        /** Run now (sync:now / sign-in). Resets back-off. */
        now() {
            if (!active) return;
            fails = 0;
            if (running) { again = true; return; }
            arm(0);
        },
        isActive: () => active,
        isRunning: () => running,
        _fails: () => fails,
    };
};

