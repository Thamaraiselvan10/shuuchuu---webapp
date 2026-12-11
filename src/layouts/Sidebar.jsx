import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import FaceAvatar from '../components/Avatar';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Pin, X } from '../components/icons';
import { useSettings } from '../context/SettingsContext';
import { useProfile } from '../context/ProfileContext';
import { useRewards } from '../context/RewardsContext';
import { useGrove } from '../context/GroveContext';
import { useTimerContext } from '../context/TimerContext';
import useKeyboardShortcuts from '../hooks/useKeyboardShortcuts';
import { FOOTER_ITEMS, TODAY_GLYPHS, flatItems, visibleGroups } from './navItems';
import Wordmark from '../components/brand/Wordmark';
import useNavSignals from './useNavSignals';
import { SIDEBAR_PEEK_EVENT } from '../components/onboarding/onboardingEvents';
import { ringState, sproutStage } from '../utils/navSignals';
import './sidebar.css';

/*
 * Sidebar (NAV-1). A slim rail that widens on hover intent (or stays open when pinned),
 * grouped by the flow of a day, with one soft dot only when something needs you now and
 * one live element: the Focus ring. Brief: docs/phase-one/briefs/sidebar.md
 *
 * Modes (Settings > General > Sidebar style): 'rail' (default), 'expanded', 'auto' (hidden until
 * the left edge is touched). Below 720 px wide the rail is replaced by a drawer opened from the header.
 */

const INTENT_IN = 150;   // ms over the rail before it widens
const INTENT_OUT = 250;  // ms after leaving before it narrows
const AUTO_OUT = 300;    // ms after leaving before auto-hide hides
const NO_SETTINGS = {};
const TIP_DELAY = 350;   // ms before a rail tooltip appears on hover

const fmtShortcut = (s) => (s ? [s.ctrl && 'Ctrl', s.alt && 'Alt', s.shift && 'Shift', s.key.length === 1 ? s.key.toUpperCase() : s.key].filter(Boolean).join('+') : '');

const useNarrow = () => {
    const query = '(max-width: 719px)';
    const [narrow, setNarrow] = useState(() => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : false));
    useEffect(() => {
        if (!window.matchMedia) return undefined;
        const mq = window.matchMedia(query);
        const on = () => setNarrow(mq.matches);
        on();
        mq.addEventListener('change', on);
        return () => mq.removeEventListener('change', on);
    }, []);
    return narrow;
};

/* ---------- Small pieces ---------- */

/** A tiny sprout that grows with the garden: seed, sprout, leafy, bloom. */
const SproutGlyph = ({ stage, size = 18 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 20.5h14" />
        {stage === 'seed' && <ellipse cx="12" cy="16.2" rx="2.8" ry="3.6" transform="rotate(18 12 16.2)" />}
        {stage !== 'seed' && <path d="M12 20.5V11" />}
        {stage === 'sprout' && <><path d="M12 14.5c-3.6 0-5.5-1.8-5.5-4.5 3.6 0 5.5 1.8 5.5 4.5z" /><path d="M12 12c0-2.8 1.9-4.6 5.5-4.6 0 2.8-1.9 4.6-5.5 4.6z" /></>}
        {stage === 'leafy' && <><path d="M12 18c-3.6 0-5.5-1.8-5.5-4.5 3.6 0 5.5 1.8 5.5 4.5z" /><path d="M12 18c0-2.8 1.9-4.6 5.5-4.6 0 2.8-1.9 4.6-5.5 4.6z" /><path d="M12 12.5c-3.6 0-5.5-1.8-5.5-4.5 3.6 0 5.5 1.8 5.5 4.5z" /><path d="M12 12.5c0-2.8 1.9-4.6 5.5-4.6 0 2.8-1.9 4.6-5.5 4.6z" /></>}
        {stage === 'bloom' && <><path d="M12 18c-3.2 0-4.9-1.6-4.9-4 3.2 0 4.9 1.6 4.9 4z" /><path d="M12 18c0-2.4 1.7-4 4.9-4 0 2.4-1.7 4-4.9 4z" /><circle cx="12" cy="5.2" r="1.5" /><circle cx="12" cy="11" r="1.5" /><circle cx="9.1" cy="8.1" r="1.5" /><circle cx="14.9" cy="8.1" r="1.5" /></>}
    </svg>
);

const R = 14;
const CIRC = 2 * Math.PI * R;
/** The thin ring around the Focus icon: empties as time passes. */
const Ring = ({ fraction, isBreak }) => (
    <svg className={`sb-ring${isBreak ? ' is-break' : ''}`} viewBox="0 0 32 32" aria-hidden="true">
        <circle className="sb-ring-track" cx="16" cy="16" r={R} />
        <circle className="sb-ring-bar" cx="16" cy="16" r={R} strokeDasharray={CIRC} strokeDashoffset={CIRC * (1 - fraction)} transform="rotate(-90 16 16)" />
    </svg>
);

const Mark = ({ signal, showCounts, where }) => (
    <span className={`sb-mark is-${where}${showCounts ? ' has-count' : ''}`} aria-hidden="true">
        {showCounts ? (signal.count > 9 ? '9+' : signal.count) : null}
    </span>
);

const Avatar = ({ profile }) => {
    const initial = profile.name ? profile.name.trim()[0].toUpperCase() : null;
    return (
        <span className="sb-avatar" aria-hidden="true">
            <FaceAvatar value={profile.photo}>{initial || <span className="sb-avatar-empty" />}</FaceAvatar>
        </span>
    );
};

/* ---------- The sidebar ---------- */

const Sidebar = ({ drawerOpen = false, onDrawerChange = () => {} }) => {
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const { settings, updateSettings } = useSettings();
    const { profile } = useProfile();
    const rewards = useRewards();
    const grove = useGrove();
    const { mode: timerMode, sessionType, timeLeft, duration } = useTimerContext();
    const { signals, glyph, bloomed } = useNavSignals();

    const sb = settings.sidebar || NO_SETTINGS;
    const mode = ['rail', 'expanded', 'auto'].includes(sb.mode) ? sb.mode : 'rail';
    const pinned = Boolean(sb.pinned);
    const showCounts = Boolean(sb.showCounts);
    const narrow = useNarrow();

    const groups = useMemo(() => visibleGroups({ rewardsEnabled: rewards.enabled, showExtensions: sb.showExtensions !== false }), [rewards.enabled, sb.showExtensions]);
    const items = useMemo(() => flatItems({ rewardsEnabled: rewards.enabled, showExtensions: sb.showExtensions !== false }), [rewards.enabled, sb.showExtensions]);

    /* ---- What is open ---- */
    const [hoverOpen, setHoverOpen] = useState(false);
    const [autoOpen, setAutoOpen] = useState(false);
    const intentTimer = useRef(null);
    const leaveTimer = useRef(null);
    useEffect(() => () => { clearTimeout(intentTimer.current); clearTimeout(leaveTimer.current); }, []);
    useEffect(() => { setHoverOpen(false); setAutoOpen(false); }, [mode, pinned, narrow]);

    // The quick tour's first stop shows the names for a moment (SET-4), then lets go.
    const [peek, setPeek] = useState(false);
    useEffect(() => {
        const on = (e) => setPeek(Boolean(e.detail));
        window.addEventListener(SIDEBAR_PEEK_EVENT, on);
        return () => window.removeEventListener(SIDEBAR_PEEK_EVENT, on);
    }, []);

    let expanded;
    let hidden = false;
    let slot;
    if (narrow) { expanded = drawerOpen; hidden = !drawerOpen; slot = 'none'; }
    else if (mode === 'expanded') { expanded = true; slot = 'wide'; }
    else if (mode === 'auto') { expanded = true; hidden = !(autoOpen || drawerOpen || pinned); slot = pinned ? 'wide' : 'none'; }
    else { expanded = pinned || hoverOpen || drawerOpen || peek; slot = pinned ? 'wide' : 'rail'; }
    const overlay = expanded && !hidden && slot !== 'wide';

    const onEnter = () => {
        clearTimeout(leaveTimer.current);
        if (narrow) return;
        if (mode === 'rail' && !pinned && !hoverOpen) {
            clearTimeout(intentTimer.current);
            intentTimer.current = setTimeout(() => setHoverOpen(true), INTENT_IN);
        }
    };
    const onLeave = () => {
        clearTimeout(intentTimer.current);
        clearTimeout(leaveTimer.current);
        setTip(null);
        if (narrow) return;
        if (mode === 'rail') leaveTimer.current = setTimeout(() => setHoverOpen(false), INTENT_OUT);
        else if (mode === 'auto' && !pinned) leaveTimer.current = setTimeout(() => setAutoOpen(false), AUTO_OUT);
    };
    const edgeEnter = () => {
        clearTimeout(leaveTimer.current);
        clearTimeout(intentTimer.current);
        intentTimer.current = setTimeout(() => setAutoOpen(true), INTENT_IN);
    };
    const edgeLeave = () => {
        clearTimeout(intentTimer.current);
        if (autoOpen) leaveTimer.current = setTimeout(() => setAutoOpen(false), AUTO_OUT);
    };

    const togglePin = useCallback(() => {
        if (narrow) { onDrawerChange(!drawerOpen); return; }
        if (mode === 'expanded') updateSettings({ sidebar: { ...sb, mode: 'rail', pinned: false } });
        else updateSettings({ sidebar: { ...sb, pinned: !pinned } });
    }, [narrow, drawerOpen, onDrawerChange, mode, sb, pinned, updateSettings]);

    /* ---- Keyboard ---- */
    useKeyboardShortcuts({ toggleSidebar: togglePin }); // Ctrl+B by default (Settings > Keyboard)

    useEffect(() => {
        const onKey = (e) => {
            if (!e.ctrlKey || e.altKey || e.shiftKey || e.metaKey || !/^[1-9]$/.test(e.key)) return; // Ctrl+digit never types text, so it works even from a text field (Notes focuses its capture box)
            const item = items.find(i => i.shortcut === Number(e.key));
            if (!item) return;
            e.preventDefault();
            navigate(item.to);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [items, navigate]);

    const asideRef = useRef(null);
    const onKeyDown = (e) => {
        if (e.key === 'Escape') {
            if (drawerOpen) onDrawerChange(false);
            setHoverOpen(false);
            if (!pinned) setAutoOpen(false);
            return;
        }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
        const links = [...asideRef.current.querySelectorAll('a.sb-item')];
        const i = links.indexOf(document.activeElement);
        if (i < 0) return;
        e.preventDefault();
        const last = links.length - 1;
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? last : e.key === 'ArrowDown' ? Math.min(i + 1, last) : Math.max(i - 1, 0);
        links[next].focus();
    };

    // Drawer: focus moves in when it opens and back out when it closes.
    const lastFocus = useRef(null);
    useEffect(() => {
        if (!drawerOpen) return undefined;
        lastFocus.current = document.activeElement;
        const t = setTimeout(() => (asideRef.current?.querySelector('a[aria-current="page"]') || asideRef.current?.querySelector('a.sb-item'))?.focus(), 30);
        return () => { clearTimeout(t); lastFocus.current?.focus?.(); };
    }, [drawerOpen]);
    useEffect(() => { onDrawerChange(false); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

    /* ---- The sliding pill ---- */
    const listRef = useRef(null);
    const [pill, setPill] = useState({ y: 0, h: 36, show: false, ready: false });
    useLayoutEffect(() => {
        const el = listRef.current?.querySelector('a[aria-current="page"]');
        if (!el) { setPill(p => (p.show ? { ...p, show: false } : p)); return; }
        setPill(p => (p.y === el.offsetTop && p.h === el.offsetHeight && p.show ? p : { ...p, y: el.offsetTop, h: el.offsetHeight, show: true }));
    }, [pathname, groups]);
    useEffect(() => { const id = requestAnimationFrame(() => setPill(p => ({ ...p, ready: true }))); return () => cancelAnimationFrame(id); }, []);

    /* ---- Tooltips (outside the aside so its transform cannot trap them) ---- */
    const [tip, setTip] = useState(null);
    const tipTimer = useRef(null);
    const showTip = (e, data, delay) => {
        if (expanded && !data.reason) return;
        const target = e.currentTarget;
        clearTimeout(tipTimer.current);
        const open = () => {
            const r = target.getBoundingClientRect();
            const a = asideRef.current.getBoundingClientRect();
            setTip({ ...data, top: r.top + r.height / 2, left: a.right + 8 });
        };
        if (delay) tipTimer.current = setTimeout(open, delay); else open();
    };
    const hideTip = () => { clearTimeout(tipTimer.current); setTip(null); };
    useEffect(() => () => clearTimeout(tipTimer.current), []);
    useEffect(() => { hideTip(); }, [expanded, pathname]);
    const tipProps = (data) => ({
        onMouseEnter: (e) => showTip(e, data, TIP_DELAY),
        onMouseLeave: hideTip,
        onFocus: (e) => { if (e.currentTarget.matches(':focus-visible')) showTip(e, data, 0); },
        onBlur: hideTip,
    });

    /* ---- Focus ring ---- */
    const live = timerMode === 'running';
    const isBreak = live && sessionType !== 'focus';
    const ring = ringState({ timeLeft, duration });
    const focus = {
        live,
        isBreak,
        fraction: ring.fraction,
        label: isBreak ? 'Break' : `${ring.minsLeft} min`,
        text: isBreak ? `Break, ${ring.minsLeft} min left` : `${ring.minsLeft} min left`,
    };
    const focusing = live && !isBreak;

    const shortcut = (item) => (item.shortcut ? `Ctrl+${item.shortcut}` : '');
    const onNavigate = () => { hideTip(); onDrawerChange(false); };

    /* ---- Items ---- */
    const renderItem = (item) => {
        const signal = signals[item.id];
        const isFocusItem = item.live === 'ring';
        const Icon = item.live === 'glyph' ? (TODAY_GLYPHS[glyph] || item.icon) : item.icon;
        const showRing = isFocusItem && focus.live;
        const reason = (isFocusItem && focus.live) ? focus.text : (signal?.reason || (item.soon ? 'Coming soon' : ''));
        const data = { label: item.label, reason, shortcut: shortcut(item), railOnly: !expanded };
        return (
            <NavLink
                key={item.id}
                to={item.to}
                end={item.end}
                data-nav={item.id}
                data-tour={`nav-${item.id}`}
                className={({ isActive }) => `sb-item${isActive ? ' is-active' : ''}${isFocusItem ? ' is-focus-item' : ''}${showRing ? ' is-live' : ''}`}
                onClick={onNavigate}
                {...tipProps(data)}
            >
                <span className="sb-icon">
                    {showRing && <Ring fraction={focus.fraction} isBreak={focus.isBreak} />}
                    <Icon size={18} strokeWidth={2} aria-hidden="true" />
                    {signal && !showRing && <Mark signal={signal} showCounts={showCounts} where="corner" />}
                </span>
                <span className="sb-label">{item.label}</span>
                {showRing && <span className={`sb-meta${focus.isBreak ? ' is-break' : ''}`}>{focus.label}</span>}
                {item.soon && <span className="sb-soon">Soon</span>}
                {signal && !showRing && <Mark signal={signal} showCounts={showCounts} where="end" />}
                {(signal || showRing) && <span className="sb-sr">{`, ${reason}`}</span>}
            </NavLink>
        );
    };

    const profileItem = FOOTER_ITEMS.profile;
    const settingsItem = FOOTER_ITEMS.settings;
    const SettingsIcon = settingsItem.icon;
    const showIdentity = rewards.enabled && rewards.ready;
    const identityText = showIdentity ? `Level ${rewards.level.level}, ${rewards.level.title}` : '';
    const identityData = { label: identityText, reason: `${rewards.balance} coins`, shortcut: '', railOnly: !expanded };
    const footerLink = (item, icon) => {
        const signal = signals[item.id];
        return (
            <NavLink
                to={item.to}
                data-nav={item.id}
                className={({ isActive }) => `sb-item sb-footer-item${isActive ? ' is-active' : ''}`}
                onClick={onNavigate}
                {...tipProps({ label: item.label, reason: signal?.reason || '', shortcut: '', railOnly: !expanded })}
            >
                <span className="sb-icon">
                    {icon}
                    {signal && <Mark signal={signal} showCounts={showCounts} where="corner" />}
                </span>
                <span className="sb-label">{item.label}</span>
                {signal && <Mark signal={signal} showCounts={showCounts} where="end" />}
                {signal && <span className="sb-sr">{`, ${signal.reason}`}</span>}
            </NavLink>
        );
    };
    const groveItem = FOOTER_ITEMS.grove;
    const GroveIcon = groveItem.icon;
    const showGrove = grove.available && grove.enabled;

    const pinLabel = narrow ? 'Close menu' : mode === 'expanded' ? 'Collapse to the slim rail' : pinned ? 'Unpin the sidebar' : 'Pin the sidebar open';
    const pinKey = fmtShortcut(settings.shortcuts?.toggleSidebar);

    return (
        <>
            <div className={`sb-slot is-${slot}${mode === 'auto' && !narrow && slot === 'none' ? ' is-auto' : ''}`} aria-hidden="true" />
            {mode === 'auto' && !narrow && hidden && <div className="sb-edge" onMouseEnter={edgeEnter} onMouseLeave={edgeLeave} aria-hidden="true" />}
            {drawerOpen && <div className="sb-scrim" onClick={() => onDrawerChange(false)} aria-hidden="true" />}
            <aside
                ref={asideRef}
                data-tour="sidebar"
                className={`sb${expanded ? ' is-expanded' : ''}${overlay ? ' is-overlay' : ''}${hidden ? ' is-hidden' : ''}${focusing ? ' is-focusing' : ''}`}
                onMouseEnter={onEnter}
                onMouseLeave={onLeave}
                onKeyDown={onKeyDown}
            >
                <div className="sb-top">
                    {/* The first "h" sits on the icon axis; the rest of the name fades in beside it (BRAND-1). */}
                    <Link to="/" className="sb-word" onClick={onNavigate} aria-label="Shuuchuu, go to Today" tabIndex={expanded ? 0 : -1}>
                        <Wordmark size="sm" split />
                    </Link>
                    <button
                        type="button"
                        className={`sb-pin${pinned || mode === 'expanded' ? ' is-on' : ''}`}
                        onClick={togglePin}
                        aria-pressed={narrow ? undefined : (pinned || mode === 'expanded')}
                        aria-label={pinLabel}
                        title={`${pinLabel}${pinKey && !narrow ? ` (${pinKey})` : ''}`}
                    >
                        {narrow ? <X size={16} aria-hidden="true" /> : <Pin size={15} aria-hidden="true" fill={pinned || mode === 'expanded' ? 'currentColor' : 'none'} />}
                    </button>
                </div>

                <nav className="sb-scroll" aria-label="Main" ref={listRef}>
                    <span className={`sb-pill${pill.show ? ' is-shown' : ''}${pill.ready ? ' is-ready' : ''}`} style={{ transform: `translateY(${pill.y}px)`, height: pill.h }} aria-hidden="true" />
                    {groups.map(g => (
                        <div className="sb-group" key={g.id} data-tour={`group-${g.id}`}>
                            <div className="sb-group-name" aria-hidden="true">{g.label}</div>
                            {g.items.map(renderItem)}
                        </div>
                    ))}
                </nav>

                <div className="sb-foot">
                    {showIdentity && (
                        <Link to={FOOTER_ITEMS.momentum.to} className="sb-item sb-identity" onClick={onNavigate} {...tipProps(identityData)}>
                            <span className="sb-icon"><SproutGlyph stage={sproutStage(bloomed)} /></span>
                            <span className="sb-label">{identityText}</span>
                            <span className="sb-meta">{rewards.balance}<span className="sb-sr"> coins</span></span>
                        </Link>
                    )}
                    {footerLink(profileItem, <Avatar profile={profile} />)}
                    {showGrove && footerLink(groveItem, <GroveIcon size={18} strokeWidth={2} aria-hidden="true" />)}
                    {footerLink(settingsItem, <SettingsIcon size={18} strokeWidth={2} aria-hidden="true" />)}
                </div>
            </aside>
            {tip && (
                <div className="sb-tip" role="tooltip" style={{ top: tip.top, left: tip.left }}>
                    {tip.railOnly && <strong>{tip.label}</strong>}
                    {tip.reason && <span className="sb-tip-reason">{tip.reason}</span>}
                    {tip.shortcut && <kbd>{tip.shortcut}</kbd>}
                </div>
            )}
        </>
    );
};

export default Sidebar;
