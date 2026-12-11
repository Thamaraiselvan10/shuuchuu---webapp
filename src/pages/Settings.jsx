import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import FaceAvatar from '../components/Avatar';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, X, RotateCcw, User } from '../components/icons';
import ActionMenu from '../components/ActionMenu';
import { SavedTick } from '../components/settings/controls';
import { useSettings, DEFAULT_SETTINGS } from '../context/SettingsContext';
import { useProfile } from '../context/ProfileContext';
import { useTheme } from '../context/ThemeContext';
import { useTimerContext } from '../context/TimerContext';
import { useToast } from '../context/ToastContext';
import { useAccount } from '../context/AccountContext';
import { DEFAULT_ACCENT } from '../data/themes';
import { getLaunchAtLogin, setLaunchAtLogin } from '../platform';
import { useGrove } from '../context/GroveContext';
import { GROUPS, buildRows } from '../components/settings/settingsRows';
import '../components/tasks/tasks.css';
import '../components/goals/goals.css';
import '../components/settings/settings.css';
import { Emoji } from '../components/icons/Emoji';

/*
 * Settings (brief: docs/phase-one/briefs/profile-settings.md).
 * Find any setting by plain words, understand it in one line, change it safely.
 * Every row marks when it differs from the default; each section can be reset (with Undo).
 */

const clone = (v) => JSON.parse(JSON.stringify(v));

const Settings = () => {
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const { settings, updateSettings, resetSettings, addTrack, removeTrack } = useSettings();
    const { profile } = useProfile();
    const { theme, setTheme, accent, setAccent, customAccent } = useTheme();
    const { setDuration } = useTimerContext();
    const { showToast } = useToast();

    const [group, setGroup] = useState(() => (GROUPS.some(g => g.id === params.get('group')) ? params.get('group') : 'general'));
    const [query, setQuery] = useState('');
    const [launch, setLaunch] = useState({ supported: false, enabled: false });
    const [savedRow, setSavedRow] = useState(null);
    const first = useRef(true);
    const searchRef = useRef(null);

    useEffect(() => { if (params.get('group')) setParams({}, { replace: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { getLaunchAtLogin().then(setLaunch); }, []);

    // SET-9: a small "Saved" tick beside the row the user just touched (auto-save stays; ~1.5 s).
    const touched = useRef({ id: null, at: 0 });
    const touch = (id) => { touched.current = { id, at: Date.now() }; };
    useEffect(() => {
        if (first.current) { first.current = false; return undefined; }
        const { id, at } = touched.current;
        if (!id || Date.now() - at > 2500) return undefined;
        setSavedRow(id);
        const t = setTimeout(() => setSavedRow(null), 1500);
        return () => clearTimeout(t);
    }, [settings, theme, accent, customAccent]);

    // "/" jumps to search.
    useEffect(() => {
        const onKey = (e) => {
            if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) { e.preventDefault(); searchRef.current?.focus(); }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    const onLaunch = useCallback(async (enabled) => setLaunch(await setLaunchAtLogin(enabled)), []);

    const { status: account } = useAccount();
    const grove = useGrove();
    const rows = useMemo(() => buildRows({
        settings, updateSettings, theme, setTheme, accent, setAccent, customAccent, notify: showToast, navigate,
        setDuration, launch, onLaunch, addTrack, removeTrack, account, grove,
    }), [account, grove, settings, updateSettings, theme, setTheme, accent, setAccent, customAccent, showToast, navigate, setDuration, launch, onLaunch, addTrack, removeTrack]);

    // /settings?row=<id> (from the command palette, NAV-2): open that row's group, scroll to it, flash it once.
    useEffect(() => {
        const id = params.get('row');
        if (!id) return;
        setParams({}, { replace: true });
        const r = rows.find(x => x.id === id);
        if (!r) return;
        setQuery('');
        setGroup(r.group);
        setTimeout(() => {
            const el = document.getElementById(`st-${id}`);
            if (!el) return;
            el.scrollIntoView({ block: 'center' });
            el.classList.add('is-flash');
            setTimeout(() => el.classList.remove('is-flash'), 1600);
        }, 80);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [params]);

    const changedBy = useMemo(() => {
        const m = {};
        rows.forEach(r => { if (r.changed) m[r.group] = (m[r.group] || 0) + 1; });
        return m;
    }, [rows]);

    const q = query.trim().toLowerCase();
    const matches = useMemo(() => (q
        ? rows.filter(r => `${r.title} ${r.desc} ${r.keywords}`.toLowerCase().includes(q))
        : rows.filter(r => r.group === group)), [rows, q, group]);
    const current = GROUPS.find(g => g.id === group);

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

    const totalChanged = Object.values(changedBy).reduce((a, b) => a + b, 0);

    const renderRow = (r) => (
        <li
            key={r.id} id={`st-${r.id}`} className={`st-row ${r.full ? 'is-full' : ''}`}
            onPointerDownCapture={() => touch(r.id)} onKeyDownCapture={() => touch(r.id)} onFocusCapture={() => touch(r.id)}
        >
            <div className="st-row-text">
                <span className="st-row-title">
                    {r.title}
                    {savedRow === r.id && <SavedTick />}
                    {r.reset && (
                        <ActionMenu
                            label={`More for ${r.title}`} triggerClassName="st-row-more"
                            items={[{ label: 'Reset to default', icon: <RotateCcw size={15} />, onSelect: () => { touch(r.id); r.reset(); } }]}
                        />
                    )}
                </span>
                {r.desc && <span className="st-row-desc">{r.desc}</span>}
            </div>
            <div className="st-row-control">{r.control}</div>
        </li>
    );

    return (
        <div className="gl-page st-page">
            <aside className="st-nav" aria-label="Settings sections">
                <button type="button" className="st-me" onClick={() => navigate('/profile')} title="Open your profile">
                    <span className="st-me-avatar">
                        <FaceAvatar value={profile.photo}>{profile.name ? profile.name[0].toUpperCase() : <User size={15} />}</FaceAvatar>
                    </span>
                    <span className="st-me-text"><strong>{profile.name || 'Your profile'}</strong><em>View profile</em></span>
                </button>

                <ul className="st-groups">
                    {GROUPS.filter(g => g.id !== 'grove' || grove.available).map(g => {
                        const Icon = g.icon;
                        return (
                            <li key={g.id}>
                                <button type="button" className={`st-group ${group === g.id && !q ? 'is-on' : ''}`} onClick={() => { setQuery(''); setGroup(g.id); }} aria-current={group === g.id && !q ? 'page' : undefined}>
                                    <Icon size={16} />
                                    <span>{g.label}</span>
                                </button>
                            </li>
                        );
                    })}
                </ul>

            </aside>

            <main className="st-main">
                <header className="st-head">
                    <div>
                        <h1 className="tk-title">{q ? 'Search results' : current.label}</h1>
                        <p className="tk-date">{q ? `${matches.length} setting${matches.length === 1 ? '' : 's'} for "${query.trim()}"` : current.blurb}</p>
                    </div>
                    <div className="st-search">
                        <Search size={15} />
                        <input ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a setting (press /)" aria-label="Find a setting" />
                        {query && <button type="button" onClick={() => setQuery('')} aria-label="Clear search"><X size={14} /></button>}
                    </div>
                </header>

                {!q && (current.resetKeys.length > 0 || current.resetTheme) && changedBy[group] > 0 && (
                    <div className="st-sectionbar">
                        <span>{changedBy[group]} setting{changedBy[group] === 1 ? '' : 's'} changed from the default.</span>
                        <span className="st-sectionbar-actions">
                            <button type="button" className="tk-btn tk-btn-ghost" onClick={() => resetGroup(current)}><RotateCcw size={13} /> Reset this section</button>
                            {totalChanged > changedBy[group] && <button type="button" className="tk-btn tk-btn-ghost" onClick={resetAll}>Reset all settings</button>}
                        </span>
                    </div>
                )}

                {matches.length === 0 ? (
                    <div className="gl-empty">
                        <span className="gl-empty-icon"><Emoji e="🔎" /></span>
                        <h3>No setting matches "{query.trim()}"</h3>
                        <p>Try a simpler word like "sound", "sleep", "backup" or "shortcut".</p>
                    </div>
                ) : q ? (
                    GROUPS.filter(g => matches.some(r => r.group === g.id)).map(g => (
                        <section key={g.id} className="st-block">
                            <h2 className="st-block-title">{g.label}</h2>
                            <ul className="st-rows">{matches.filter(r => r.group === g.id).map(renderRow)}</ul>
                        </section>
                    ))
                ) : (
                    <ul className="st-rows">{matches.map(renderRow)}</ul>
                )}

                <footer className="st-credit">Built by Thamaraiselvan S</footer>
            </main>
        </div>
    );
};

export default Settings;
