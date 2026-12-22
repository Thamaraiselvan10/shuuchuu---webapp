import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, Cloud, CornerDownLeft, FileText, KeyRound, LogIn, LogOut, Play, Plus, RefreshCw, Settings as SettingsIcon, Sliders, UserPlus } from '../components/icons';
import { useSettings } from '../context/SettingsContext';
import { useAccount } from '../context/AccountContext';
import { useTheme } from '../context/ThemeContext';
import { useRewards } from '../context/RewardsContext';
import { useGrove } from '../context/GroveContext';
import { FOOTER_ITEMS, flatItems } from './navItems';
import { GROUPS as SETTING_GROUPS, buildRows } from '../components/settings/settingsRows';
import { startTour } from '../components/onboarding/onboardingEvents';

/*
 * Command palette (NAV-2). Ctrl+K opens a centred sheet that jumps to a section, runs a quick action
 * or finds a Settings row by its keywords. Navigation and actions only: no AI, no content search.
 * Brief: docs/phase-one/briefs/header-brand.md
 */

const NOOP = () => {};
const NO_LAUNCH = { supported: false, enabled: false };
const MAX_SETTINGS = 6;

const fmtShortcut = (s) => (s ? [s.ctrl && 'Ctrl', s.alt && 'Alt', s.shift && 'Shift', s.key.length === 1 ? s.key.toUpperCase() : s.key].filter(Boolean).join('+') : '');

// Plain words people might type for a section (the sidebar labels stay the labels).
const ALIASES = {
    today: 'home dashboard overview',
    tasks: 'todo to-do checklist',
    focus: 'timer pomodoro deep work',
    calendar: 'schedule events agenda',
    goals: 'projects plan',
    habits: 'routine streak',
    notes: 'inbox capture write',
    diary: 'journal reflect mood',
    wellness: 'breathe rest break health',
    momentum: 'coins rewards level garden shuuchuu essence room',
    extensions: 'plugins add-ons tools',
    profile: 'me account',
    grove: 'friends people social buddies grow',
    settings: 'preferences options',
};

const matches = (hay, q) => q.split(/\s+/).filter(Boolean).every(t => hay.includes(t));

const CommandPalette = ({ open, onClose }) => {
    const navigate = useNavigate();
    const { settings, updateSettings } = useSettings();
    const { theme, setTheme, accent, setAccent, customAccent } = useTheme();
    const rewards = useRewards();
    const grove = useGrove();
    const groveOn = grove.available && grove.enabled;
    const { status: account, available: accountAvailable, openAccount, signOut, syncNow, syncStatus, goToSyncSettings } = useAccount();
    const [query, setQuery] = useState('');
    const [active, setActive] = useState(0);
    const inputRef = useRef(null);
    const listRef = useRef(null);
    const returnFocus = useRef(null);

    const shortcuts = settings.shortcuts;

    // Everything is built on open so closed palettes cost nothing.
    const { go, actions, settingRows } = useMemo(() => {
        if (!open) return { go: [], actions: [], settingRows: [] };
        const sc = shortcuts || {};
        const opts = { rewardsEnabled: rewards.enabled, showExtensions: settings.sidebar?.showExtensions !== false };
        const goItems = [
            ...flatItems(opts).map(i => ({ id: `go-${i.id}`, label: i.label, to: i.to, icon: i.icon, shortcut: i.shortcut ? `Ctrl+${i.shortcut}` : '', hay: `${i.label} ${ALIASES[i.id] || ''}` })),
            { id: 'go-profile', label: FOOTER_ITEMS.profile.label, to: '/profile', icon: FOOTER_ITEMS.profile.icon, shortcut: fmtShortcut(sc.goToProfile), hay: `profile ${ALIASES.profile}` },
            ...(groveOn ? [{ id: 'go-grove', label: 'Open Grove', to: '/grove', icon: FOOTER_ITEMS.grove.icon, hay: `open grove ${ALIASES.grove}` }] : []),
            { id: 'go-settings', label: FOOTER_ITEMS.settings.label, to: '/settings', icon: FOOTER_ITEMS.settings.icon, shortcut: fmtShortcut(sc.goToSettings), hay: `settings ${ALIASES.settings}` },
        ];
        const doItems = [
            { id: 'do-task', label: 'New task', icon: Plus, to: '/tasks?new=1', hay: 'new task add create todo' },
            { id: 'do-focus', label: 'Start focus', icon: Play, state: { autoStart: true, timestamp: Date.now() }, to: '/focus', shortcut: fmtShortcut(sc.startTimer), hay: 'start focus timer session pomodoro begin' },
            { id: 'do-capture', label: 'Quick capture', icon: FileText, to: '/notes?capture=1', hay: 'quick capture note inbox jot write idea' },
            { id: 'do-diary', label: 'New diary entry', icon: BookOpen, to: '/diary?new=free', hay: 'new diary entry journal write' },
            ...(groveOn ? [
                { id: 'do-grove-add', label: 'Add a friend by grove code', icon: UserPlus, to: '/grove?add=1', hay: 'add a friend by grove code grow with people' },
                { id: 'do-grove-code', label: 'Show my grove code', icon: KeyRound, to: '/grove?code=1', hay: 'show my grove code share friend code' },
            ] : []),
            { id: 'do-tour', label: 'Take the tour', icon: Play, run: startTour, hay: 'take the tour onboarding welcome help intro guide walkthrough' },
            ...(accountAvailable ? (account.signedIn
                ? [
                    ...(syncStatus.state !== 'off' ? [{ id: 'do-syncnow', label: 'Sync now', icon: RefreshCw, run: syncNow, hay: 'sync now cloud refresh save' }] : []),
                    { id: 'do-syncsettings', label: 'Account & sync settings', icon: Cloud, run: () => goToSyncSettings('account'), hay: 'account & sync settings cloud diary passphrase email' },
                    { id: 'do-signout', label: 'Sign out', icon: LogOut, run: signOut, hay: 'sign out log out logout account' },
                ]
                : [
                    { id: 'do-signin', label: 'Sign in', icon: LogIn, run: () => openAccount('signin'), hay: 'sign in log in login account sync' },
                    { id: 'do-signup', label: 'Create account', icon: UserPlus, run: () => openAccount('signup'), hay: 'create account sign up register new account sync' },
                ]) : []),
            { id: 'do-settings', label: 'Open settings', icon: SettingsIcon, to: '/settings', shortcut: fmtShortcut(sc.goToSettings), hay: 'open settings preferences' },
        ];
        // Reuse the Settings registry for titles and keywords; the controls it builds are never rendered here.
        const rows = buildRows({
            settings, updateSettings, theme, setTheme, accent, setAccent, customAccent, notify: NOOP, navigate,
            setDuration: NOOP, launch: NO_LAUNCH, onLaunch: NOOP, addTrack: NOOP, removeTrack: NOOP, grove,
        });
        const groupName = Object.fromEntries(SETTING_GROUPS.map(g => [g.id, g.label]));
        const settingItems = rows.map(r => ({
            id: `set-${r.id}`, label: r.title, hint: groupName[r.group] || '', icon: Sliders, to: `/settings?row=${r.id}`, hay: `${r.title} ${r.keywords || ''}`.toLowerCase(),
        }));
        return { go: goItems, actions: doItems, settingRows: settingItems };
    }, [open, rewards.enabled, settings, shortcuts, updateSettings, theme, setTheme, accent, setAccent, customAccent, navigate, account.signedIn, accountAvailable, openAccount, signOut, syncNow, syncStatus.state, goToSyncSettings, groveOn, grove]);

    const q = query.trim().toLowerCase();
    const sections = useMemo(() => {
        const f = (items) => (q ? items.filter(i => matches(i.hay.toLowerCase(), q)) : items);
        return [
            { id: 'go', name: 'Go to', items: f(go) },
            { id: 'do', name: 'Do', items: f(actions) },
            { id: 'settings', name: 'Settings', items: q ? f(settingRows).slice(0, MAX_SETTINGS) : [] },
        ].filter(s => s.items.length > 0);
    }, [q, go, actions, settingRows]);
    const flat = useMemo(() => sections.flatMap(s => s.items), [sections]);

    useEffect(() => { setActive(0); }, [q]);

    // Focus in on open, back out on close.
    useEffect(() => {
        if (!open) return undefined;
        returnFocus.current = document.activeElement;
        setQuery('');
        setActive(0);
        const t = setTimeout(() => inputRef.current?.focus(), 10);
        return () => { clearTimeout(t); returnFocus.current?.focus?.(); };
    }, [open]);

    useEffect(() => {
        listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
    }, [active, flat]);

    if (!open) return null;

    const run = (item) => {
        if (!item) return;
        onClose();
        if (item.run) { item.run(); return; }
        navigate(item.to, item.state ? { state: item.state } : undefined);
    };

    const onKeyDown = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); onClose(); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => (flat.length ? (a + 1) % flat.length : 0)); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => (flat.length ? (a - 1 + flat.length) % flat.length : 0)); }
        else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
        else if (e.key === 'End') { e.preventDefault(); setActive(Math.max(flat.length - 1, 0)); }
        else if (e.key === 'Enter') { e.preventDefault(); run(flat[active]); }
        else if (e.key === 'Tab') { e.preventDefault(); } // the sheet is one control: keep focus on the field
    };

    let index = -1;
    return createPortal(
        <div className="hd-cp-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="hd-cp" role="dialog" aria-modal="true" aria-label="Search or jump to" onKeyDown={onKeyDown}>
                <div className="hd-cp-field">
                    <input
                        ref={inputRef}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Search or jump to…"
                        spellCheck={false}
                        autoComplete="off"
                        role="combobox"
                        aria-expanded="true"
                        aria-controls="hd-cp-list"
                        aria-activedescendant={flat[active] ? `hd-cp-${flat[active].id}` : undefined}
                        aria-label="Search or jump to"
                    />
                    <kbd>Esc</kbd>
                </div>
                <div className="hd-cp-list" id="hd-cp-list" role="listbox" ref={listRef}>
                    {flat.length === 0 && <p className="hd-cp-empty">Nothing matches "{query.trim()}". Try a section, an action or a setting.</p>}
                    {sections.map(s => (
                        <div key={s.id} role="group" aria-label={s.name}>
                            <div className="hd-cp-group" aria-hidden="true">{s.name}</div>
                            {s.items.map(item => {
                                index += 1;
                                const i = index;
                                const Icon = item.icon;
                                return (
                                    <div
                                        key={item.id}
                                        id={`hd-cp-${item.id}`}
                                        role="option"
                                        aria-selected={i === active}
                                        className={`hd-cp-item${i === active ? ' is-active' : ''}`}
                                        onMouseMove={() => { if (i !== active) setActive(i); }}
                                        onClick={() => run(item)}
                                    >
                                        <span className="hd-cp-icon"><Icon size={16} strokeWidth={2} aria-hidden="true" /></span>
                                        <span className="hd-cp-label">{item.label}</span>
                                        {item.hint && <span className="hd-cp-hint">{item.hint}</span>}
                                        {item.shortcut && <kbd>{item.shortcut}</kbd>}
                                        {i === active && !item.shortcut && <ArrowRight size={14} className="hd-cp-go" aria-hidden="true" />}
                                    </div>
                                );
                            })}
                        </div>
                    ))}
                </div>
                <div className="hd-cp-foot" aria-hidden="true">
                    <span><kbd>↑</kbd><kbd>↓</kbd> move</span>
                    <span><kbd><CornerDownLeft size={11} /></kbd> open</span>
                    {!q && <span className="hd-cp-tip">Type to find a setting</span>}
                </div>
            </div>
        </div>,
        document.body,
    );
};

export default CommandPalette;
