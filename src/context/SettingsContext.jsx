import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { migrateStartup } from '../utils/arrivalRules';
import { sync, onSyncSettings, onSyncStatus, settingsForStorage, hydrateTracks } from '../platform'; // WEB: settingsForStorage, hydrateTracks (MP3 bytes live in IndexedDB)
import { configureSound } from '../services/sound';
import { defaultTrackRef, migrateMusic } from '../utils/focusMusic';
import { syncableSettings, mergeRemoteSettings } from '../utils/settingsSync';

const SettingsContext = createContext();

export const useSettings = () => useContext(SettingsContext);

/** DASH-4 P4: bump when the Today default layout changes in a way saved settings should take once. */
export const DASHBOARD_LAYOUT_V = 7;

/*
 * Defaults for every setting. Exported so the Settings page can show which values
 * were changed and reset them (brief: docs/phase-one/briefs/profile-settings.md).
 * Every key here is read by something in the app; dead options were removed
 * (notification tone, event lead time).
 */
export const DEFAULT_SETTINGS = {
    timer: { focus: 25, shortBreak: 5, longBreak: 15 },
    soundEnabled: true,
    soundVolume: 0.5,
    // UI-5: which kinds of sound play (they sync with the other settings). Interface clicks are off by default.
    soundCategories: { focus: true, wins: true, notifications: true, ui: false },
    taskNotificationMinutes: 60, // 1 hour
    notificationsEnabled: true,
    // Music Settings
    isMusicEnabled: true,
    // FOCUS-9: currentTrack is a reference { id, name, type } (never a src). Default (FOCUS-14) is Shuffle lo-fi beats.
    // playlist holds only the user's own MP3s (with src). Built-in sounds come from data/soundscapes.js.
    currentTrack: defaultTrackRef(),
    musicVolume: 0.5,
    playlist: [],
    // Shortcuts
    shortcuts: {
        toggleSidebar: { key: 'b', ctrl: true, alt: false, shift: false, meta: false },
        toggleMusic: { key: 'm', ctrl: true, alt: false, shift: false, meta: false },
        startTimer: { key: 'Enter', ctrl: true, alt: false, shift: false, meta: false },
        pauseTimer: { key: 'p', ctrl: true, alt: false, shift: false, meta: false },
        stopTimer: { key: 'Escape', ctrl: true, alt: false, shift: false, meta: false },
        goToDashboard: { key: 'd', ctrl: false, alt: true, shift: false, meta: false },
        goToTasks: { key: 't', ctrl: false, alt: true, shift: false, meta: false },
        goToGoals: { key: 'g', ctrl: false, alt: true, shift: false, meta: false },
        goToHabits: { key: 'h', ctrl: false, alt: true, shift: false, meta: false },
        goToNotes: { key: 'n', ctrl: false, alt: true, shift: false, meta: false },
        goToCalendar: { key: 'c', ctrl: false, alt: true, shift: false, meta: false },
        goToDiary: { key: 'j', ctrl: false, alt: true, shift: false, meta: false }, // j for journal
        goToWellness: { key: 'w', ctrl: false, alt: true, shift: false, meta: false },
        goToProfile: { key: 'u', ctrl: false, alt: true, shift: false, meta: false }, // u for user
        goToSettings: { key: 's', ctrl: false, alt: true, shift: false, meta: false },
    },
    // Dashboard Widget Configuration
    // Dashboard (DASH-1): which cards show, and their order (ids from utils/dashboardInsights CARDS)
    // DASH-4: Today shows the hero (with today's Wellness suggestion on the sky: key dailyArticle; the quick
    // capture field and the three stats on its ground band), then three cards in one row (What matters today,
    // Habits due today, Goal next steps). The Soon row starts hidden. The Focus progress card and the Quick
    // capture and notes card are gone (the focus goal is in the hero's focus stat, capture is in the hero).
    dashboardWidgets: { dayStrip: true, glance: true, dailyArticle: true, goals: true, tasks: true, habits: true, soon: false },
    dashboardLayoutV: DASHBOARD_LAYOUT_V,
    dashboardOrder: ['tasks', 'habits', 'goals'],
    // DASH-2: cards that start folded to their one-line summary (true = folded)
    dashboardCollapsed: { tasks: false, habits: false, goals: false }, // DASH-4 P5: all three cards start open
    // Sidebar (NAV-1, brief: docs/phase-one/briefs/sidebar.md). mode: 'rail' | 'expanded' | 'auto'.
    // pinned keeps the rail open (and pushes the page); showCounts swaps the soft dots for numbers.
    // showExtensions: the Extensions page (EXT-1), shown by default.
    sidebar: { showExtensions: true, mode: 'rail', showCounts: false, pinned: false },
    // Momentum (MOM-1): rewards can be turned off entirely; toasts are the small "+5 coins" notes. gardenSound (GAME-8 G-E): the Shuuchuu Garden's quiet ambience, off by default.
    momentum: { enabled: true, toasts: true, reveals: true, gardenSound: false },
    // Grove (SOC-3): friends. enabled and nativeNotify are device-only (utils/settingsSync.js); visibility is what friends may see.
    grove: { enabled: true, nativeNotify: false, visibility: { showUpWeek: true, shelf: true, since: true, focusWeekMinutes: false, level: false, identity: false, habitsWeek: false } },
    // Focus companion lines under the Focus title and in the mini timer (FOCUS-5)
    focusLines: true,
    // Meteor shower behind the Focus page (FOCUS-16)
    focusMeteors: true,
    // FOCUS-18: hydration reminders. Off by default; a big water-drops sound after every `everyMin` minutes of focus.
    hydration: { enabled: false, everyMin: 30 },
    // Motivational Notifications
    motivationalNotificationsEnabled: true,
    motivationalNotificationInterval: 60, // minutes
    notifyAboutHabits: true,
    notifyAboutFocusTasks: true,
    notifyAboutGoals: true,
    // Windows notifications stay silent between these times (set in Settings > Notifications)
    notifications: { quiet: { enabled: false, from: '22:00', to: '07:00' } },
    // Tasks auto-delete
    autoDeleteDoneTasks: true,
    autoDeleteDoneTasksHours: 1,
    aiEndpoint: 'http://localhost:11434', // F-4: local Ollama by default; later the backend (REL-1)
    // General: time format and week start apply to the Calendar (the Windows startup switch reads the real OS state)
    general: { timeFormat: '12', weekStartsOn: 1 },
    // Arrival (RIT-1, RIT-2): one calm moment the first time the window is shown each day.
    // arrival: 'daily' | 'weekdays' | 'off'. Brief: docs/phase-one/briefs/arrival.md
    startup: { arrival: 'daily', breath: true, identity: true, eveningClose: true },
    // Wellness (brief: docs/phase-one/briefs/wellness.md)
    wellness: {
        breaks: { enabled: true, everyMin: 50 },
        voice: 'natural', // WELL-6: 'natural' = pre-rendered narration, 'system' = the Windows voice
    },
    // Notes quick capture (NOTE-5): Electron accelerator for the global hotkey
    notes: { captureHotkey: 'CommandOrControl+Shift+Space' },
    // Writing (NOTE-13): red spelling underlines in Notes and Diary, off by default
    writing: { spellcheck: false },
    // Calendar (brief: docs/phase-one/briefs/calendar.md)
    calendar: {
        workStart: '09:00',
        workEnd: '18:00',
        showHolidays: true,
        layers: { events: true, tasks: true, goals: true, habits: true, focus: true, holidays: true },
    },
};

const clone = (v) => JSON.parse(JSON.stringify(v));

/** Sidebar settings from an older version (or a bad value) fall back to the defaults. */
const normalizeSidebar = (sb) => ({
    ...sb,
    mode: ['rail', 'expanded', 'auto'].includes(sb.mode) ? sb.mode : 'rail',
    showCounts: sb.showCounts === true,
    pinned: sb.pinned === true,
    showExtensions: sb.showExtensions !== false,
});

/** DASH-4 v7: the three Today cards, in their order. */
const THREE_CARDS = ['tasks', 'habits', 'goals'];

/**
 * DASH-4 P4: once per person, the new four-card Today. Saved settings from before (no dashboardLayoutV, or
 * an older one) take it one time; after that their own choices are respected.
 * v4: everything but tasks and habits hidden. v5: Goal next steps back on, and open.
 * v6: Quick capture on, the order is notes, tasks, habits, goals (the retired dailyProgress and dailyArticle cards
 * drop out; normalizeOrder drops them from any other saved order too), and the Wellness suggestion (dailyArticle) on in the hero.
 * v7 (DASH-4 P5): the Quick capture and notes card is gone (its field lives in the hero, always on): the notes key
 * drops out of widgets, folds and order, the order is tasks, habits, goals, and the three cards are opened once
 * (folded cards used to stretch into empty boxes beside an open one). Runs once: the saved v7 stops it, so a card
 * folded after that stays folded.
 */
export const migrateDashboardLayout = (s, { localFolds = null } = {}) => {
    const v = s ? Number(s.dashboardLayoutV) || 0 : DASHBOARD_LAYOUT_V;
    if (!s || v >= DASHBOARD_LAYOUT_V) return s;
    let widgets = { ...s.dashboardWidgets };
    if (v < 4) widgets = { ...widgets, notes: false, soon: false };
    if (v < 5) widgets = { ...widgets, goals: true };
    const collapsed = { ...s.dashboardCollapsed, ...(v < 5 ? { goals: false } : {}), notes: false };
    delete widgets.dailyProgress; // the Focus progress card is gone (v6)
    delete collapsed.dailyProgress;
    delete collapsed.dailyArticle; // no longer a card
    if (v < 6) widgets = { ...widgets, dailyArticle: true };
    delete widgets.notes; // v7: the Quick capture and notes card is gone (capture is in the hero)
    delete collapsed.notes;
    // Settings from an older build on another device: this PC already migrated, so its own folds stand.
    THREE_CARDS.forEach(id => { collapsed[id] = localFolds ? localFolds[id] === true : false; });
    return {
        ...s,
        dashboardLayoutV: DASHBOARD_LAYOUT_V,
        dashboardWidgets: widgets,
        dashboardCollapsed: collapsed,
        dashboardOrder: [...THREE_CARDS], // the only three cards left
    };
};

/** Saved settings merged over the defaults, so keys added later always exist. */
const load = () => {
    const d = clone(DEFAULT_SETTINGS);
    const saved = localStorage.getItem('app-settings');
    if (!saved) return d;
    try {
        const p = JSON.parse(saved);
        // Removed options are dropped: Alarms shortcut, notification tone, event lead time.
        const { goToAlarms, ...shortcuts } = p.shortcuts || d.shortcuts;
        delete p.notificationTone;
        delete p.eventNotificationMinutes;
        // The three old startup popups became Arrival: all three off means Arrival off.
        if (p.startup) {
            const migrated = migrateStartup(p.startup);
            const { whoAmI, briefing, focusRules, ...rest } = p.startup;
            p.startup = migrated ? { ...rest, arrival: migrated } : rest;
        }
        const merged = {
            ...d,
            ...p,
            shortcuts,
            dashboardWidgets: { ...d.dashboardWidgets, ...p.dashboardWidgets },
            dashboardCollapsed: { ...d.dashboardCollapsed, ...p.dashboardCollapsed },
            momentum: { ...d.momentum, ...p.momentum },
            hydration: { ...d.hydration, ...p.hydration },
            grove: { ...d.grove, ...p.grove, visibility: { ...d.grove.visibility, ...p.grove?.visibility } },
            soundCategories: { ...d.soundCategories, ...p.soundCategories },
            notes: { ...d.notes, ...p.notes },
            writing: { ...d.writing, ...p.writing },
            general: { ...d.general, ...p.general },
            startup: { ...d.startup, ...p.startup },
            sidebar: normalizeSidebar({ ...d.sidebar, ...p.sidebar }),
            notifications: { quiet: { ...d.notifications.quiet, ...p.notifications?.quiet } },
            wellness: {
                voice: p.wellness?.voice === 'system' ? 'system' : d.wellness.voice,
                breaks: { ...d.wellness.breaks, ...p.wellness?.breaks },
            },
            calendar: { ...d.calendar, ...p.calendar, layers: { ...d.calendar.layers, ...p.calendar?.layers } },
        };
        // FOCUS-9: no track or an old one with a src becomes a reference; no track means the shuffle default.
        const music = migrateMusic(merged);
        // FOCUS-14: the default changed from Soft rain to shuffled lo-fi. Once, an untouched Soft rain moves to the new default.
        try {
            if (!localStorage.getItem('music_default_shuffle')) {
                localStorage.setItem('music_default_shuffle', '1');
                if (music.currentTrack?.id === 'builtin:rain') music.currentTrack = defaultTrackRef();
            }
        } catch { /* storage unavailable */ }
        return migrateDashboardLayout({ ...merged, ...music });
    } catch (e) {
        console.error('Failed to parse settings', e);
        return d;
    }
};

export const SettingsProvider = ({ children }) => {
    const [settings, setSettings] = useState(load);

    // Cloud sync (SYNC-1 4a-2): last write wins. `app-settings-at` is the time of the last change made on this PC.
    const fromCloud = useRef(false); // the change in flight came from another device: do not send it back
    const changedHere = useRef(false); // set by a change made on this PC (not by loading, not by the cloud)
    const latest = useRef(settings);
    latest.current = settings;

    useEffect(() => {
        configureSound(settings); // UI-5: the sound engine reads the latest settings
        localStorage.setItem('app-settings', JSON.stringify(settingsForStorage(settings))); // WEB: MP3 srcs are stored as idb: references
        window.dispatchEvent(new Event('shuuchuu:settings')); // NOTE-13: same-window listeners (utils/spellcheck.js)
        if (fromCloud.current) { fromCloud.current = false; return; }
        if (!changedHere.current) return; // first render: nothing was changed yet
        const at = new Date().toISOString();
        localStorage.setItem('app-settings-at', at);
        sync.pushSettings(syncableSettings(settings), at);
    }, [settings]);

    // WEB: the user's MP3s are saved in IndexedDB; give them playable blob: URLs again after a reload (platform/web/trackStore.js).
    useEffect(() => {
        let alive = true;
        hydrateTracks(latest.current.playlist).then((list) => { if (alive && list) setSettings(prev => ({ ...prev, playlist: list })); }).catch(() => {});
        return () => { alive = false; };
    }, []);

    const setSettingsHere = useCallback((fn) => { changedHere.current = true; setSettings(fn); }, []);

    // Settings from another device (event, or already waiting when the window opened) and a re-send after sign-in.
    useEffect(() => {
        const apply = (p) => {
            if (!p || !p.data || !p.updatedAt) return;
            const mine = localStorage.getItem('app-settings-at') || '';
            if (p.updatedAt <= mine) return;
            localStorage.setItem('app-settings-at', p.updatedAt);
            fromCloud.current = true;
            setSettings(prev => migrateDashboardLayout(mergeRemoteSettings(prev, p.data),
                { localFolds: Number(prev.dashboardLayoutV) >= DASHBOARD_LAYOUT_V ? prev.dashboardCollapsed : null }));
        };
        sync.getSettings().then(apply);
        const offSettings = onSyncSettings(apply);
        let sent = false;
        const offStatus = onSyncStatus((st) => {
            const at = localStorage.getItem('app-settings-at');
            if (st && st.state !== 'off' && !sent && at) { sent = true; sync.pushSettings(syncableSettings(latest.current), at); }
        });
        return () => { offSettings(); offStatus(); };
    }, []);

    const updateSettings = useCallback((newSettings) => {
        setSettingsHere(prev => ({ ...prev, ...newSettings }));
    }, []);

    /** Put the given top-level keys back to their defaults. Your playlist and tracks are never touched. */
    const resetSettings = useCallback((keys) => {
        setSettingsHere(prev => {
            const next = { ...prev };
            keys.forEach(k => { next[k] = clone(DEFAULT_SETTINGS[k]); });
            return next;
        });
    }, []);

    const addTrack = (track) => {
        setSettingsHere(prev => ({
            ...prev,
            playlist: [...(prev.playlist || []), track]
        }));
    };

    const removeTrack = (trackId) => {
        setSettingsHere(prev => ({
            ...prev,
            playlist: prev.playlist.filter(t => t.id !== trackId),
            // FOCUS-9: if it was the one deleted, fall back to the default built-in (never another removed track)
            currentTrack: prev.currentTrack?.id === trackId ? defaultTrackRef() : prev.currentTrack
        }));
    };

    return (
        <SettingsContext.Provider value={{ settings, updateSettings, resetSettings, addTrack, removeTrack }}>
            {children}
        </SettingsContext.Provider>
    );
};
