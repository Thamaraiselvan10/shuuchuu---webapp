// WEB-ONLY. Draft text/objects for sheet forms, kept in sessionStorage so a rotate (shell swap) or reload does not lose them.
//   const [draft, setDraft, clearDraft] = useDraft('new-task', { title: '' });
// Keys are namespaced (mx_draft:<key>). Clear on successful submit. Never use for data that must sync.
import { useCallback, useEffect, useRef, useState } from 'react';

const PREFIX = 'mx_draft:';

const read = (key, initial) => {
    try {
        const raw = sessionStorage.getItem(PREFIX + key);
        return raw == null ? initial : JSON.parse(raw);
    } catch { return initial; }
};

export function useDraft(key, initial = '') {
    const [value, setValue] = useState(() => read(key, initial));
    const initialRef = useRef(initial);
    initialRef.current = initial;
    useEffect(() => { setValue(read(key, initialRef.current)); }, [key]);
    useEffect(() => {
        const t = setTimeout(() => {
            try { sessionStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* full or unavailable */ }
        }, 150);
        return () => clearTimeout(t);
    }, [key, value]);
    const clear = useCallback(() => {
        try { sessionStorage.removeItem(PREFIX + key); } catch { /* ignore */ }
        setValue(initialRef.current);
    }, [key]);
    return [value, setValue, clear];
}

export function clearAllDrafts() {
    try {
        Object.keys(sessionStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => sessionStorage.removeItem(k));
    } catch { /* ignore */ }
}
