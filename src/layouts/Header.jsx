import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Clock, Menu, Search } from '../components/icons';
import { useProfile } from '../context/ProfileContext';
import { useSettings } from '../context/SettingsContext';
import { useTheme } from '../context/ThemeContext';
import { useRewards } from '../context/RewardsContext';
import { useTimerContext } from '../context/TimerContext';
import { useGoals } from '../context/GoalsContext';
import { useHabits } from '../context/HabitsContext';
import { setMiniTimer, capabilities } from '../platform';
import { CoinPill, NotificationMenu, ProfileMenu } from './HeaderMenus';
import CommandPalette from './CommandPalette';
import SyncIndicator from './SyncIndicator';
import { FOOTER_ITEMS, GROUPS } from './navItems';
import './headerMenus.css';
import './header.css';

/*
 * Header (NAV-2): a quiet context bar. The page title (or a trail on deeper pages), a "Search or jump to"
 * field that opens the command palette (Ctrl+K), the bell and a compact avatar menu. The coin and timer
 * pills only show when the sidebar is hidden, because the sidebar already carries both.
 * Brief: docs/phase-one/briefs/header-brand.md
 */

const NARROW = '(max-width: 719px)';
const useNarrow = () => {
    const [narrow, setNarrow] = useState(() => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(NARROW).matches : false));
    useEffect(() => {
        if (!window.matchMedia) return undefined;
        const mq = window.matchMedia(NARROW);
        const on = () => setNarrow(mq.matches);
        on();
        mq.addEventListener('change', on);
        return () => mq.removeEventListener('change', on);
    }, []);
    return narrow;
};

const PAGE_TITLES = Object.fromEntries([
    ...GROUPS.flatMap(g => g.items).map(i => [i.to, i.label]),
    [FOOTER_ITEMS.profile.to, FOOTER_ITEMS.profile.label],
    [FOOTER_ITEMS.grove.to, FOOTER_ITEMS.grove.label],
    [FOOTER_ITEMS.settings.to, FOOTER_ITEMS.settings.label],
]);

/** An editor (TipTap or any contenteditable) owns Ctrl+K for links, so the palette stays closed there. */
const inEditor = (el) => Boolean(el && (el.isContentEditable || el.closest?.('.ProseMirror, .tiptap, [contenteditable=""], [contenteditable="true"]')));

const sameCombo = (a, b) => a && b && a.key.toLowerCase() === b.key.toLowerCase() && !!a.ctrl === !!b.ctrl && !!a.alt === !!b.alt && !!a.shift === !!b.shift && !!a.meta === !!b.meta;
const PALETTE_KEY = { key: 'k', ctrl: true, alt: false, shift: false, meta: false };

const Header = ({
    scrolled, isRescueMode, onOpenDrawer,
    notifications, sessionChip,
}) => {
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const { profile } = useProfile();
    const { settings } = useSettings();
    const { theme, setTheme } = useTheme();
    const rewards = useRewards();
    const { timeLeft, mode, formatTime } = useTimerContext();
    const { goals } = useGoals();
    const { habits } = useHabits();
    const narrow = useNarrow();
    const [paletteOpen, setPaletteOpen] = useState(false);

    const sidebarHidden = narrow || settings.sidebar?.mode === 'auto';

    // Ctrl+K toggles the palette, except inside an editor, or when the user has given Ctrl+K to something else.
    const clash = useMemo(() => Object.values(settings.shortcuts || {}).some(s => sameCombo(s, PALETTE_KEY)), [settings.shortcuts]);
    useEffect(() => {
        const onKey = (e) => {
            if (clash || !e.ctrlKey || e.altKey || e.shiftKey || e.metaKey || e.key.toLowerCase() !== 'k') return;
            if (inEditor(e.target)) return;
            e.preventDefault();
            setPaletteOpen(o => !o);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [clash]);
    const closePalette = useCallback(() => setPaletteOpen(false), []);

    // Title or trail from the route.
    const trail = useMemo(() => {
        const parts = pathname.split('/').filter(Boolean);
        const root = `/${parts[0] || ''}`;
        const base = PAGE_TITLES[root === '/' ? '/' : root] || 'Shuuchuu';
        if (parts.length < 2) return [{ label: base }];
        const rest = parts[1];
        let name;
        if (root === '/goals') name = goals?.find(g => String(g.id) === rest)?.title;
        else if (root === '/habits') name = habits?.find(h => String(h.id) === rest)?.title;
        else if (root === '/momentum') name = rest.charAt(0).toUpperCase() + rest.slice(1);
        return [{ label: base, to: root }, { label: name || (root === '/goals' ? 'Goal' : root === '/habits' ? 'Habit' : root === '/grove' ? 'Friend' : rest) }];
    }, [pathname, goals, habits]);

    const hint = clash ? '' : 'Ctrl K';

    return (
        <header className={`header hd-bar${scrolled ? ' is-scrolled' : ''}`}>
            {/* Rescue Button for Stuck State */}
            {capabilities.miniTimer && isRescueMode && (
                <button type="button" className="hd-rescue" onClick={() => setMiniTimer(false)}>
                    ⤢ Restore Full Screen
                </button>
            )}


            <div className="hd-left">
                <button
                    type="button"
                    className={`sb-open-btn ${settings.sidebar?.mode === 'auto' ? 'is-auto' : ''}`}
                    onClick={onOpenDrawer}
                    aria-label="Open menu"
                    title="Open menu"
                >
                    <Menu size={20} aria-hidden="true" />
                </button>
                {trail.length > 1 && trail[0].to && (
                    <Link to={trail[0].to} className="hd-back" aria-label={`Back to ${trail[0].label}`} title={`Back to ${trail[0].label}`}>
                        <ArrowLeft size={18} aria-hidden="true" />
                    </Link>
                )}
                <nav className="hd-trail" aria-label="You are here">
                    {trail.map((t, i) => (
                        <React.Fragment key={t.label}>
                            {i > 0 && <span className="hd-trail-sep" aria-hidden="true">/</span>}
                            {t.to
                                ? <Link to={t.to} className="hd-trail-link">{t.label}</Link>
                                : <span className="hd-title" aria-current="page">{t.label}</span>}
                        </React.Fragment>
                    ))}
                </nav>
            </div>

            <div className="hd-mid">
                <button type="button" className="hd-search" data-tour="search" onClick={() => setPaletteOpen(true)} aria-haspopup="dialog" aria-label={`Search or jump to${hint ? ` (${hint})` : ''}`}>
                    <Search size={15} aria-hidden="true" />
                    <span>Search or jump to…</span>
                    {hint && <kbd>{hint}</kbd>}
                </button>
            </div>

            <div className="hd-cluster">
                {sessionChip && (
                    <button type="button" className="hd-endchip" onClick={sessionChip.onOpen} title="Reopen your session summary">
                        <Check size={14} aria-hidden="true" />
                        <span>{sessionChip.label}</span>
                    </button>
                )}
                {sidebarHidden && mode === 'running' && (
                    <div className="hd-timer" title="Focus timer running">
                        <Clock size={15} aria-hidden="true" />
                        <span>{formatTime(timeLeft)}</span>
                    </div>
                )}
                {sidebarHidden && rewards.enabled && rewards.ready && (
                    <CoinPill balance={rewards.balance} level={rewards.level} onOpen={() => navigate('/momentum')} />
                )}
                <SyncIndicator />
                <NotificationMenu {...notifications} />
                <ProfileMenu
                    profile={profile}
                    shortcuts={settings.shortcuts}
                    theme={theme}
                    setTheme={setTheme}
                    onOpenProfile={() => navigate('/profile')}
                    onOpenSettings={() => navigate('/settings')}
                />
            </div>

            <CommandPalette open={paletteOpen} onClose={closePalette} />
        </header>
    );
};

export default Header;
