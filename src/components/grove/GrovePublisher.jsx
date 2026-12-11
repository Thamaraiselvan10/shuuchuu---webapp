import { useEffect, useRef } from 'react';
import { useGrove } from '../../context/GroveContext';
import { useRewards } from '../../context/RewardsContext';
import { useSettings } from '../../context/SettingsContext';
import { groveService } from '../../services/groveService';

/*
 * SOC-6: keeps the progress snapshot in step. Headless. Runs after each Momentum sync (RewardsContext bumps `version`)
 * and when the "What friends can see" checklist changes, debounced; only when Grove is on and the card exists.
 * The main process uploads at most every 10 minutes and only if something changed. Never pays coins.
 */
const DEBOUNCE_MS = 3000;

const GrovePublisher = () => {
    const grove = useGrove();
    const { version } = useRewards();
    const { settings } = useSettings();
    const visibility = settings.grove?.visibility;
    const sig = JSON.stringify(visibility || {});
    const ready = grove.available && grove.enabled && Boolean(grove.me);
    const since = grove.me?.createdAt || null;
    const last = useRef('');

    useEffect(() => {
        if (!ready || !visibility) return undefined;
        const t = setTimeout(async () => {
            try {
                const data = await groveService.build({ visibility, groveSince: since });
                const body = JSON.stringify(data);
                if (body === last.current) return;
                const out = await groveService.publishData(data);
                if (out?.ok) last.current = body;
            } catch (err) { console.warn('Grove snapshot not published', err); }
        }, DEBOUNCE_MS);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- sig stands for visibility
    }, [ready, version, sig, since]);

    // Signing out or another account: forget what was last sent so the next card gets its own snapshot.
    useEffect(() => { if (!ready) last.current = ''; }, [ready]);
    return null;
};

export default GrovePublisher;
