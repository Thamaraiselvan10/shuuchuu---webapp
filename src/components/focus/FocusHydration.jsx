import React, { useEffect, useState } from 'react';
import { Droplets } from '../icons';
import { useSettings } from '../../context/SettingsContext';
import { play } from '../../services/sound';
import { readHydrationState } from '../../hooks/useHydrationReminder';
import { HYDRATION_INTERVALS, TICK_MS, minutesToNextSip } from '../../utils/hydration';

/*
 * FOCUS-18: the small hydration card on the Focus page rail. Off by default.
 * Turning it on plays the water-drops sound once, so the person knows what to listen for.
 * The reminder itself runs in hooks/useHydrationReminder (mounted in Layout).
 */
export default function FocusHydration({ active }) {
    const { settings, updateSettings } = useSettings();
    const h = settings.hydration || { enabled: false, everyMin: 30 };
    const setNested = (key, patch) => updateSettings({ [key]: { ...settings[key], ...patch } });
    const [, setTick] = useState(0);

    useEffect(() => {
        if (!h.enabled) return undefined;
        const id = setInterval(() => setTick((n) => n + 1), TICK_MS);
        return () => clearInterval(id);
    }, [h.enabled]);

    const toggle = () => {
        const on = !h.enabled;
        setNested('hydration', { enabled: on });
        if (on) play('waterDrops', { sample: true });
    };

    const left = minutesToNextSip(readHydrationState(), h.everyMin);
    const caption = !h.enabled
        ? 'A soft water-drops sound reminds you to sip.'
        : active
            ? `Next sip in ${left} min`
            : `Every ${h.everyMin} min of focus`;

    return (
        <section className={`fx-panel fx-water ${h.enabled ? 'is-on' : ''}`} aria-label="Hydration reminders">
            <div className="fx-water-head">
                <button type="button" className={`fx-music-toggle ${h.enabled ? 'is-on' : ''}`} onClick={toggle} aria-pressed={h.enabled}>
                    <Droplets size={16} />
                    <span>{h.enabled ? 'Water reminders on' : 'Water reminders off'}</span>
                </button>
                {h.enabled && <span className="fx-water-next" aria-live="polite">{caption}</span>}
            </div>
            {!h.enabled && <p className="fx-water-hint">{caption}</p>}
            {h.enabled && (
                <div className="fx-water-every" role="radiogroup" aria-label="Remind me every">
                    {HYDRATION_INTERVALS.map((m) => (
                        <button key={m} type="button" role="radio" aria-checked={h.everyMin === m}
                            className={`fx-water-pill ${h.everyMin === m ? 'is-on' : ''}`}
                            onClick={() => setNested('hydration', { everyMin: m })}>
                            {m} min
                        </button>
                    ))}
                </div>
            )}
        </section>
    );
}
