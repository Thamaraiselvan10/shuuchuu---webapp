import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { DEFAULT_ACCENT, accentById, isHex, resolveAccent } from '../data/themes';
import { syncedStore } from '../services/syncedStore';

const ThemeContext = createContext();

export const useTheme = () => useContext(ThemeContext);

const systemPrefersLight = () =>
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches;

/*
 * Theme = mode (dark | light | system) + accent (a preset id from data/themes.js, or 'custom').
 * `theme` stays the user's choice ('system' included); `resolvedTheme` is what is applied.
 * The accent is written as CSS variables on <html>, so every section follows it.
 */
export const ThemeProvider = ({ children }) => {
    // SYNC-2: theme, accent and custom accent follow the person (app_meta state:*). Only a change made by the
    // person is written back; applying the defaults on start must not count as an edit.
    const readTheme = () => syncedStore.getRaw('theme') || 'dark';
    const readAccent = () => {
        const saved = syncedStore.getRaw('accent') || DEFAULT_ACCENT;
        return saved === 'custom' || accentById(saved).id === saved ? saved : DEFAULT_ACCENT;
    };
    const readCustom = () => {
        const saved = syncedStore.getRaw('accent_custom');
        return isHex(saved) ? saved : '#4988C4';
    };
    const [theme, setThemeState] = useState(readTheme);
    const [accent, setAccentState] = useState(readAccent);
    const [customAccent, setCustomState] = useState(readCustom);
    const [systemLight, setSystemLight] = useState(systemPrefersLight);

    const setTheme = useCallback((t) => { setThemeState(t); syncedStore.setRaw('theme', t); }, []);
    const setAccentId = useCallback((id) => { setAccentState(id); syncedStore.setRaw('accent', id); }, []);
    const setCustomAccent = useCallback((hex) => { setCustomState(hex); syncedStore.setRaw('accent_custom', hex); }, []);

    // A change made on another device.
    useEffect(() => {
        const offs = [
            syncedStore.subscribe('theme', ({ remote }) => { if (remote) setThemeState(readTheme()); }),
            syncedStore.subscribe('accent', ({ remote }) => { if (remote) setAccentState(readAccent()); }),
            syncedStore.subscribe('accent_custom', ({ remote }) => { if (remote) setCustomState(readCustom()); }),
        ];
        return () => offs.forEach(o => o());
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        const mq = window.matchMedia?.('(prefers-color-scheme: light)');
        if (!mq) return undefined;
        const on = () => setSystemLight(mq.matches);
        mq.addEventListener('change', on);
        return () => mq.removeEventListener('change', on);
    }, []);

    const resolvedTheme = theme === 'system' ? (systemLight ? 'light' : 'dark') : theme;

    useEffect(() => {
        document.documentElement.setAttribute('data-theme', resolvedTheme);
    }, [resolvedTheme]);

    useEffect(() => {
        const root = document.documentElement;
        const a = resolveAccent(accent, customAccent);
        root.style.setProperty('--primary-color', a.primary);
        root.style.setProperty('--accent-color', a.primary);
        root.style.setProperty('--secondary-color', a.secondary);
        root.style.setProperty('--primary-rgb', a.rgb);
        root.setAttribute('data-accent', accent);
    }, [accent, customAccent]);

    const setAccent = useCallback((id, hex) => {
        if (id === 'custom' && isHex(hex)) setCustomAccent(hex);
        setAccentId(id);
    }, []);

    return (
        <ThemeContext.Provider value={{ theme, setTheme, resolvedTheme, accent, setAccent, customAccent }}>
            {children}
        </ThemeContext.Provider>
    );
};
