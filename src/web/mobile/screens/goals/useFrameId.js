// WEB-ONLY. `useParams().id` inside a stack frame that is NOT on top leaks the LIVE url's id (the Layout route's params are merged
// into every frame's params), so a list frame under a detail frame would also render the detail. A frame therefore uses the live
// param only while it is on top, and remembers the last value that was still current once the stack has settled
// (the render right after a push still says "top" for one pass, hence the timeout).
import { useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { useFrame } from '../../hooks/useStack';

export function useFrameId() {
    const live = useParams().id ?? null;
    const { isTop } = useFrame();
    const kept = useRef(live);
    const topNow = useRef(isTop);
    topNow.current = isTop;
    useEffect(() => {
        if (!isTop) return undefined;
        const t = setTimeout(() => { if (topNow.current) kept.current = live; }, 0);
        return () => clearTimeout(t);
    }, [isTop, live]);
    return isTop ? live : kept.current;
}
