import { useEffect, useState } from 'react';

/*
 * Whether the Arrival card is on screen right now. Arrival sets it; Session End waits for it to clear
 * so the two never stack (brief: docs/phase-one/briefs/session-end.md). A tiny module store, no context needed.
 */
let open = false;
const listeners = new Set();

export const setArrivalOpen = (value) => {
    const next = Boolean(value);
    if (next === open) return;
    open = next;
    listeners.forEach((fn) => fn(open));
};

export const useArrivalOpen = () => {
    const [value, setValue] = useState(open);
    useEffect(() => {
        listeners.add(setValue);
        setValue(open);
        return () => { listeners.delete(setValue); };
    }, []);
    return value;
};
