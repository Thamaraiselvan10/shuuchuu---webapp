import { useEffect, useRef } from 'react';
import { useTimerContext } from '../context/TimerContext';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import { play } from '../services/sound';
import { TICK_MS, hydrationStep } from '../utils/hydration';

/*
 * FOCUS-18: while a focus session runs, after every N minutes of focus play the water-drops sound
 * and show a small "sip of water" toast. Mounted once in Layout (the main window only).
 * The count lives in localStorage (device-only) so a reload keeps it.
 */
const KEY = 'hydration_state';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };
const write = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* no storage */ } };

export const useHydrationReminder = () => {
    const { mode, sessionType } = useTimerContext();
    const { settings } = useSettings();
    const { showToast } = useToast() || {};
    const h = settings.hydration || {};
    const live = useRef({});
    live.current = { focusing: Boolean(h.enabled) && mode === 'running' && (sessionType || 'focus') === 'focus', everyMin: h.everyMin, showToast };

    useEffect(() => {
        const tick = () => {
            const { focusing, everyMin, showToast: toast } = live.current;
            const { state, due } = hydrationStep(read(), { now: Date.now(), focusing, everyMin });
            write(state);
            if (due) {
                play('waterDrops');
                toast?.('Time for a sip of water. Your focus keeps going.', 'info');
            }
        };
        tick();
        const id = setInterval(tick, TICK_MS);
        return () => clearInterval(id);
    }, []);

    // React at once when the session starts, pauses or ends (not only on the next tick)
    useEffect(() => {
        const { focusing, everyMin } = live.current;
        write(hydrationStep(read(), { now: Date.now(), focusing, everyMin }).state);
    }, [mode, sessionType, h.enabled]);
};

export const readHydrationState = read;
