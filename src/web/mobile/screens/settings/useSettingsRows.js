// MIRRORS src/pages/Settings.jsx @ 0102ed4
// The same wiring as the desktop Settings page: the SAME `buildRows()` registry (so the row count and the capability filtering are
// identical), the same reset-with-Undo logic, the same "Saved" tick. Nothing here stores anything on its own.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSettings, DEFAULT_SETTINGS } from '../../../../context/SettingsContext';
import { useTheme } from '../../../../context/ThemeContext';
import { useTimerContext } from '../../../../context/TimerContext';
import { useToast } from '../../../../context/ToastContext';
import { useAccount } from '../../../../context/AccountContext';
import { DEFAULT_ACCENT } from '../../../../data/themes';
import { getLaunchAtLogin, setLaunchAtLogin } from '../../../../platform';
import { GROUPS, buildRows } from '../../../../components/settings/settingsRows';

const clone = (v) => JSON.parse(JSON.stringify(v));

export { GROUPS };

export function useSettingsRows() {
    const navigate = useNavigate();
    const { settings, updateSettings, resetSettings, addTrack, removeTrack } = useSettings();
    const { theme, setTheme, accent, setAccent, customAccent } = useTheme();
    const { setDuration } = useTimerContext();
    const { showToast } = useToast();
    const { status: account } = useAccount();

    const [launch, setLaunch] = useState({ supported: false, enabled: false });
    const [savedRow, setSavedRow] = useState(null);
    const first = useRef(true);

    useEffect(() => { getLaunchAtLogin().then(setLaunch); }, []);

    // A small "Saved" tick beside the row the user just touched (auto-save stays; ~1.5 s).
    const touched = useRef({ id: null, at: 0 });
    const touch = useCallback((id) => { touched.current = { id, at: Date.now() }; }, []);
    useEffect(() => {
        if (first.current) { first.current = false; return undefined; }
        const { id, at } = touched.current;
        if (!id || Date.now() - at > 2500) return undefined;
        setSavedRow(id);
        const t = setTimeout(() => setSavedRow(null), 1500);
        return () => clearTimeout(t);
    }, [settings, theme, accent, customAccent]);

    const onLaunch = useCallback(async (enabled) => setLaunch(await setLaunchAtLogin(enabled)), []);

    const rows = useMemo(() => buildRows({
        settings, updateSettings, theme, setTheme, accent, setAccent, customAccent, notify: showToast, navigate,
        setDuration, launch, onLaunch, addTrack, removeTrack, account,
    }), [account, settings, updateSettings, theme, setTheme, accent, setAccent, customAccent, showToast, navigate, setDuration, launch, onLaunch, addTrack, removeTrack]);

    const changedBy = useMemo(() => {
        const m = {};
        rows.forEach(r => { if (r.changed) m[r.group] = (m[r.group] || 0) + 1; });
        return m;
    }, [rows]);
    const totalChanged = Object.values(changedBy).reduce((a, b) => a + b, 0);

    const resetGroup = (g) => {
        const before = { settings: clone(settings), theme, accent, customAccent };
        resetSettings(g.resetKeys);
        if (g.resetTheme) { setTheme('dark'); setAccent(DEFAULT_ACCENT); }
        showToast(`${g.label} settings are back to their defaults.`, 'info', {
            action: {
                label: 'Undo',
                onClick: () => {
                    updateSettings(Object.fromEntries(g.resetKeys.map(k => [k, before.settings[k]])));
                    if (g.resetTheme) { setTheme(before.theme); setAccent(before.accent, before.customAccent); }
                },
            },
        });
    };

    const resetAll = () => {
        const before = clone(settings);
        const keys = Object.keys(DEFAULT_SETTINGS).filter(k => !['playlist', 'currentTrack'].includes(k));
        const prevTheme = { theme, accent, customAccent };
        resetSettings(keys);
        setTheme('dark');
        setAccent(DEFAULT_ACCENT);
        showToast('All settings are back to their defaults. Your data was not touched.', 'info', {
            action: { label: 'Undo', onClick: () => { updateSettings(before); setTheme(prevTheme.theme); setAccent(prevTheme.accent, prevTheme.customAccent); } },
        });
    };

    return { rows, changedBy, totalChanged, resetGroup, resetAll, savedRow, touch, account };
}

/** Same keyword logic as desktop search. */
export const matchRows = (rows, query) => {
    const q = query.trim().toLowerCase();
    return q ? rows.filter(r => `${r.title} ${r.desc} ${r.keywords}`.toLowerCase().includes(q)) : [];
};
