import { useEffect, useRef } from 'react';
import { onSocialChanged } from '../platform';
import { useToast } from '../context/ToastContext';

/*
 * Shared goals in the window (SOC-10). The engine runs in the main process (social/). This hook only says the one-time notices
 * it sends on social:changed, as quiet toasts: you were removed (the goal left this PC), the owner stopped sharing (the goal page asks
 * keep or remove), ownership moved. Reloading goal data on social:applied lives in GoalsContext. Mount once, in the layout.
 */
export const useSocialBridge = () => {
    const { showToast } = useToast();
    const say = useRef(showToast);
    say.current = showToast;

    useEffect(() => onSocialChanged((p) => {
        for (const n of p?.notices || []) {
            const title = n.title || 'a shared goal';
            if (n.type === 'removed') say.current(`You were removed from “${title}”. It is no longer on this PC.`, 'info');
            else if (n.type === 'ended') say.current(`“${title}” is no longer shared. Open it to keep a copy.`, 'info');
            else if (n.type === 'owner') say.current(n.mine ? `You are now the owner of “${title}”.` : `${n.ownerName || 'Someone'} is now the owner of “${title}”.`, 'info');
        }
    }), []);
};
