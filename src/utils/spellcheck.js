import { useEffect, useState } from 'react';

/*
 * NOTE-13: the one "underline spelling mistakes" switch for Notes and Diary (default off).
 * Setting: settings.writing.spellcheck (synced with the other settings). The quick-capture
 * window has no providers, so this reads the saved settings straight from localStorage;
 * the `storage` event keeps every window live. Use it as spellCheck={spell} on inputs
 * and textareas, and through NoteEditor for the editor body.
 */
export const readSpellcheck = () => {
    try {
        return JSON.parse(localStorage.getItem('app-settings') || '{}')?.writing?.spellcheck === true;
    } catch { return false; }
};

export const useSpellcheck = () => {
    const [on, setOn] = useState(readSpellcheck);
    useEffect(() => {
        const sync = () => setOn(readSpellcheck());
        window.addEventListener('storage', sync);
        window.addEventListener('shuuchuu:settings', sync);
        sync();
        return () => {
            window.removeEventListener('storage', sync);
            window.removeEventListener('shuuchuu:settings', sync);
        };
    }, []);
    return on;
};
