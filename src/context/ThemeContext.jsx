import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { DEFAULT_ACCENT, accentById, isHex, resolveAccent } from '../data/themes';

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
    const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark');
    const [accent, setAccentId] = useState(() => {
        const saved = localStorage.getItem('accent') || DEFAULT_ACCENT;
        return saved === 'custom' || accentById(saved).id === saved ? saved : DEFAULT_ACCENT;
    });
    const [customAccent, setCustomAccent] = useState(() => {
        const saved = localStorage.getItem('accent_custom');
        return isHex(saved) ? saved : '#4988C4';
    });
    const [systemLight, setSystemLight] = useState(systemPrefersLight);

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
        localStorage.setItem('theme', theme);
    }, [theme, resolvedTheme]);

    useEffect(() => {
        const root = document.documentElement;
        const a = resolveAccent(accent, customAccent);
        root.style.setProperty('--primary-color', a.primary);
        root.style.setProperty('--accent-color', a.primary);
        root.style.setProperty('--secondary-color', a.secondary);
        root.style.setProperty('--primary-rgb', a.rgb);
        root.setAttribute('data-accent', accent);
        localStorage.setItem('accent', accent);
        localStorage.setItem('accent_custom', customAccent);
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
