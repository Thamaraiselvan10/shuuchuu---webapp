import { useEffect, useState } from 'react';

/*
 * Whether the Welcome or the Tour is on screen. Session End and Arrival wait for it to clear so they
 * never stack on top of it. Same tiny module store as useArrivalOpen.
 */
let open = false;
const listeners = new Set();

export const setOnboardingOpen = (value) => {
    const next = Boolean(value);
    if (next === open) return;
    open = next;
    listeners.forEach((fn) => fn(open));
};

export const isOnboardingOpen = () => open;

export const useOnboardingOpen = () => {
    const [value, setValue] = useState(open);
    useEffect(() => {
        listeners.add(setValue);
        setValue(open);
        return () => { listeners.delete(setValue); };
    }, []);
    return value;
};
