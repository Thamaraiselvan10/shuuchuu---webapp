import { useEffect, useState } from 'react';

/*
 * DASH-4: should ambient motion (the Today sky's drifting clouds, twinkling stars) hold still?
 * True while the window is hidden, a focus session runs, or the system asks for reduced motion.
 * GameShell's useTabVisible could move here later.
 * Brief: docs/phase-one/briefs/dashboard-living-sky.md (4.4).
 */
const REDUCED = '(prefers-reduced-motion: reduce)';

const isHidden = () => typeof document !== 'undefined' && !!document.hidden;
const isReduced = () => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(REDUCED).matches;

export const useAmbientMotion = ({ focusRunning = false } = {}) => {
    const [hidden, setHidden] = useState(isHidden);
    const [reduced, setReduced] = useState(isReduced);

    useEffect(() => {
        const onVis = () => setHidden(isHidden());
        document.addEventListener('visibilitychange', onVis);
        const mq = window.matchMedia ? window.matchMedia(REDUCED) : null;
        const onMq = () => setReduced(!!mq?.matches);
        if (mq?.addEventListener) mq.addEventListener('change', onMq);
        else if (mq?.addListener) mq.addListener(onMq);
        return () => {
            document.removeEventListener('visibilitychange', onVis);
            if (mq?.removeEventListener) mq.removeEventListener('change', onMq);
            else if (mq?.removeListener) mq.removeListener(onMq);
        };
    }, []);

    return hidden || reduced || !!focusRunning;
};

export default useAmbientMotion;
