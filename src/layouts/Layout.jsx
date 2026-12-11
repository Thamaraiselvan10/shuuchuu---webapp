import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import Arrival from '../components/arrival/Arrival';
import Onboarding from '../components/onboarding/Onboarding';
import './Layout.css';
import Sidebar from './Sidebar';
import Header from './Header';
import SessionEnd from '../components/focus/SessionEnd';
import { useArrivalOpen } from '../hooks/useArrivalOpen';
import { useOnboardingOpen } from '../hooks/useOnboardingOpen';
import { useSyncBridge } from '../hooks/useSyncBridge';
import { useSocialBridge } from '../hooks/useSocialBridge';
import { play as playSound, musicPlay, musicPause, musicStop, musicSetVolume } from '../services/sound';
import { resolveTrack, userTracks, nextUserTrack, trackRef } from '../utils/focusMusic';

import { differenceInMinutes } from 'date-fns';

import { useTimerContext } from '../context/TimerContext';
import { useTasks } from '../context/TasksContext';
import { useGoals } from '../context/GoalsContext';
import { useHabits } from '../context/HabitsContext';

import { useSettings } from '../context/SettingsContext';
import { useGrove } from '../context/GroveContext';
import { sendNativeNotification } from '../platform';
import { isQuietNow } from '../utils/quietHours';
import { groveLine } from './HeaderMenus';
import useKeyboardShortcuts from '../hooks/useKeyboardShortcuts'
;
import { startNotificationService, stopNotificationService, requestNotificationPermission } from '../services/NotificationService';
import { capabilities } from '../platform';
import { useDeviceClass } from '../web/mobile/hooks/useDeviceClass'; // WEB-MOBILE:

const MobileRoot = React.lazy(() => import('../web/mobile/MobileRoot')); // WEB-MOBILE:
const TabletOutlet = React.lazy(() => import('../web/mobile/TabletOutlet')); // WEB-MOBILE:


const Layout = () => {
    const deviceClass = useDeviceClass(); // WEB-MOBILE:
    const navigate = useNavigate();
    const { timeLeft, mode, setMode, lastSession, sessionType } = useTimerContext();
    const { tasks } = useTasks();
    const { goals, refreshGoals } = useGoals();
    const { habits } = useHabits();
    const { settings, updateSettings } = useSettings();
    const grove = useGrove();

    // Sync Google Profile to Local Profile: DISABLED by user request
    // User wants to keep local profile separate from Google Auth.
    /*
    useEffect(() => {
        if (currentUser && (!profile.name || !profile.photo)) {
             // ... Code removed ...
        }
    }, [currentUser, profile, updateProfile]);
    */

    // Rescue State for small windows
    const [isRescueMode, setIsRescueMode] = useState(capabilities.miniTimer && window.innerWidth < 500);
    // The sidebar owns its own mode (rail, expanded, auto-hide). The layout only keeps the drawer
    // that the header button opens on small windows and in auto-hide mode (NAV-1).
    const [drawerOpen, setDrawerOpen] = useState(false);
    // The header gets a hairline once the page has scrolled (NAV-2).
    const [scrolled, setScrolled] = useState(false);
    const pageRef = useRef(null);

    // Dynamic greeting
    const getGreeting = () => {
        const hour = new Date().getHours();
        if (hour < 12) return 'Good morning';
        if (hour < 18) return 'Good afternoon';
        return 'Good evening';
    };

    // Shortcuts
    useKeyboardShortcuts({
        toggleMusic: () => updateSettings({ isMusicEnabled: !settings.isMusicEnabled }),

        // Timer Controls - Updated to show rules popup
        startTimer: () => {
            // Navigate to focus page with autoStart flag to trigger rules popup
            navigate('/focus', { state: { autoStart: true, timestamp: Date.now() } });
        },
        pauseTimer: () => setMode('paused'),
        stopTimer: () => setMode('setup'),

        // Navigation
        goToDashboard: () => navigate('/'),
        goToTasks: () => navigate('/tasks'),
        goToGoals: () => navigate('/goals'),
        goToHabits: () => navigate('/habits'),
        goToNotes: () => navigate('/notes'),
        goToCalendar: () => navigate('/calendar'),
        goToDiary: () => navigate('/diary'),
        goToWellness: () => navigate('/wellness'),
        goToProfile: () => navigate('/profile'),
        goToSettings: () => navigate('/settings')
    });

    useEffect(() => {
        if (!capabilities.miniTimer) return undefined;
        const handleResize = () => {
            // Only trigger rescue mode if width is small BUT greater than 0
            // Windows sometimes reports 0 or very small width when minimized
            if (window.innerWidth > 0 && window.innerWidth < 500) {
                setIsRescueMode(true);
                setDrawerOpen(false);
            } else if (window.innerWidth >= 500) {
                setIsRescueMode(false);
            }
        };
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    const [taskNotifications, setTaskNotifications] = useState([]); // Renamed from notifications
    const [systemNotifications, setSystemNotifications] = useState([]); // New state

    // Notification Filtering Logic based on settings
    useEffect(() => {
        const now = new Date();
        const taskNotificationMinutes = settings.taskNotificationMinutes || 60;

        if (!settings.notificationsEnabled) {
            setTaskNotifications([]);
            return;
        }

        const upcomingTasks = tasks.filter(task => {
            if (!task.due_at || task.status === 'completed') return false;
            const dueDate = new Date(task.due_at);
            const minutesUntilDue = differenceInMinutes(dueDate, now);
            // Include tasks due within the notification threshold and not overdue by more than 60 mins
            return minutesUntilDue >= -60 && minutesUntilDue <= taskNotificationMinutes;
        });

        // Add type and timestamp to tasks for consistent handling
        const formattedTasks = upcomingTasks.map(t => ({
            ...t,
            type: 'task',
            timestamp: new Date(t.due_at) // Use due date as sort key
        }));

        setTaskNotifications(formattedTasks);
    }, [tasks, settings.taskNotificationMinutes, settings.notificationsEnabled]);

    // Grove in the bell (SOC-5): requests, news, invites and leaves. The bell does not shake during a focus session or quiet hours.
    const groveOn = grove.available && grove.enabled && Boolean(grove.me);
    const groveCalm = (mode === 'running' && sessionType === 'focus') || isQuietNow(settings.notifications?.quiet);
    const groveBell = useMemo(() => (groveOn ? {
        items: grove.inbox,
        offline: grove.status.state === 'offline',
        busy: grove.busy,
        onRespond: (item, accept) => grove.respondTo({ userId: item.userId, name: item.name }, accept),
        // SOC-8: accepting a habit invite opens the prefilled builder on Habits; other rows open Grove.
        onOpen: (item) => navigate(item?.kind === 'invite' && item.itemKind === 'habit' ? `/habits?invite=${encodeURIComponent(item.itemId)}` : '/grove'),
        onDecline: (item) => grove.declineInvite(item),
        // SOC-10: joining a shared goal from the bell opens it once it has arrived on this PC
        onAccept: async (item) => { const out = await grove.acceptGoalInvite(item); if (out?.ok) { await refreshGoals(); navigate(`/goals/${item.itemId}`); } },
        onDismiss: (item) => grove.dismissInbox(item),
    } : null), [groveOn, grove.inbox, grove.status.state, grove.busy, grove.respondTo, grove.declineInvite, grove.acceptGoalInvite, grove.dismissInbox, navigate, refreshGoals]);

    // A native notice for a new request or invite, only when "Tell me on this PC" is on (quiet hours are applied by the platform layer).
    // What was already waiting when the app opened is not announced.
    const announced = useRef(null);
    useEffect(() => {
        if (!groveOn || !grove.inboxLoaded) { announced.current = null; return; }
        const waiting = grove.inbox.filter(i => i.kind === 'request' || i.kind === 'invite');
        if (announced.current === null) { announced.current = new Set(waiting.map(i => i.id)); return; }
        for (const i of waiting) {
            if (announced.current.has(i.id)) continue;
            announced.current.add(i.id);
            if (settings.grove?.nativeNotify === true) sendNativeNotification({ title: 'Shuuchuu Grove', body: groveLine(i), route: '/grove' });
        }
    }, [groveOn, grove.inboxLoaded, grove.inbox, settings.grove?.nativeNotify]);

    // Helper to add system notifications
    const addSystemNotification = (notif) => {
        const newNotif = {
            id: Date.now(), // unique id
            timestamp: new Date(),
            ...notif
        };
        setSystemNotifications(prev => [newNotif, ...prev]);
    };

    // Appreciation Message State
    const [showAppreciation, setShowAppreciation] = useState(false);
    const [appreciationMessage, setAppreciationMessage] = useState('');
    const lastMilestone = useRef(0);
    const { duration } = useTimerContext(); // Ensure duration is available

    // Session end (FOCUS-4). The card is the overlay below (or the inline card on /focus).
    // 'open' shows it, 'folded' leaves a small "Session done" chip in the header, 'inline' is the card
    // showing on the Focus page, 'hidden' is an old session found on load (the Focus page still shows its inline card).
    const location = useLocation();
    const onFocusPage = location.pathname === '/focus';
    const arrivalOpen = useArrivalOpen();
    const onboardingOpen = useOnboardingOpen();
    useSocialBridge(); // SOC-10: one-time notices about shared goals (removed, stopped sharing, new owner)
    const syncVersion = useSyncBridge(); // SYNC-1: reload after the cloud changed data, ask the first-sync question
    const [endView, setEndView] = useState(() => {
        const at = lastSession?.endedAt ? new Date(lastSession.endedAt).getTime() : 0;
        return mode === 'completed' && !(at && Date.now() - at < 30 * 60 * 1000) ? 'hidden' : 'open';
    });
    // FOCUS-8: ended on /focus ('inline'), then left the page without acting: fold to the header chip, never lose it.
    useEffect(() => {
        if (!onFocusPage && endView === 'inline') setEndView('folded');
    }, [onFocusPage, endView]);
    const prevMode = useRef(mode);
    // On the way into 'completed': one soft chime (never a loop), and a quiet system notification when the
    // window is out of sight. Early stops (End button) are silent. Brief: docs/phase-one/briefs/session-end.md
    useEffect(() => {
        const was = prevMode.current;
        prevMode.current = mode;
        if (mode !== 'completed') { setEndView('open'); return; }
        if (was === 'completed') return;
        // Seen inline on the Focus page already: don't pop the overlay up later on another page.
        setEndView(onFocusPage ? 'inline' : 'open');
        if (lastSession?.interrupted) return;

        const isFocus = (lastSession?.type || sessionType) === 'focus';
        // FOCUS-7: the timer-end sound plays here only (the mini timer window sends commands, never plays).
        playSound(isFocus ? 'timerEnd' : 'breakEnd');

        const mins = Number(lastSession?.minutes) || duration;
        const title = isFocus ? `${mins} ${mins === 1 ? 'minute' : 'minutes'} of focus done` : "Break's over";
        const message = isFocus ? 'Time for a short break?' : 'Ready when you are';
        import('../services/NotificationService').then(({ sendNotification }) => {
            // Quiet hours are applied by the platform layer (sendNativeNotification).
            const away = document.visibilityState !== 'visible' || !document.hasFocus();
            if (away) sendNotification(title, message);
            addSystemNotification({ title, message, type: 'system', subType: 'timer' });
        });
    }, [mode]);

    // Marquee Trigger Logic (Every 5 minutes)
    useEffect(() => {
        if (mode === 'running') {
            const totalSeconds = (duration || 25) * 60;
            const elapsedSeconds = totalSeconds - timeLeft;

            const currentMinutes = Math.floor(elapsedSeconds / 60);

            // Trigger every 5 minutes
            if (currentMinutes > 0 && currentMinutes % 5 === 0 && currentMinutes > lastMilestone.current) {
                const msgs = [
                    `${currentMinutes} minutes of focus! Keep it up!`,
                    `You're doing great! ${currentMinutes} minutes in!`,
                    `Stay focused! ${currentMinutes} minutes passed.`,
                    `Excellent work! ${currentMinutes} minutes focused.`
                ];
                const randomMsg = msgs[Math.floor(Math.random() * msgs.length)];

                setAppreciationMessage(randomMsg);
                setShowAppreciation(true);
                lastMilestone.current = currentMinutes;

                setTimeout(() => {
                    setShowAppreciation(false);
                }, 5000);
            }
        } else {
            // Reset if mode is not running, if desired, or keep track
        }

        // Reset if new session (elapsed near 0)
        const totalSeconds = (duration || 25) * 60;
        if ((totalSeconds - timeLeft) < 10) {
            lastMilestone.current = 0;
        }

    }, [timeLeft, mode, duration]);

    // Focus music (FOCUS-9): the player lives in services/sound.js (built-in soundscapes and the user's MP3s).
    // Only this Layout (main window) drives it; the mini and capture windows never mount it.
    const { isMusicEnabled, currentTrack, playlist, musicVolume } = settings;
    const track = useMemo(() => resolveTrack(currentTrack, playlist), [currentTrack?.id, playlist]);
    const playlistRef = useRef(playlist);
    playlistRef.current = playlist;

    // Motivational Notification Service
    useEffect(() => {
        // Request permission on mount
        requestNotificationPermission();

        // Start the service with current settings and data
        if (settings.motivationalNotificationsEnabled) {
            startNotificationService(settings, { tasks, goals, habits }, addSystemNotification);
        }

        return () => {
            stopNotificationService();
        };
    }, [settings.motivationalNotificationsEnabled, settings.motivationalNotificationInterval]);

    // Re-sync notification data when tasks/goals/habits change
    useEffect(() => {
        if (settings.motivationalNotificationsEnabled) {
            startNotificationService(settings, { tasks, goals, habits }, addSystemNotification);
        }
    }, [tasks, goals, habits]);

    // Music follows the timer: fade in while running, fade out when paused, fade out and stop otherwise.
    // Setup/completed stop it with a 1.2 s fade. Music plays in breaks too (unchanged).
    useEffect(() => {
        if (isMusicEnabled && mode === 'running') {
            musicPlay(track, {
                volume: musicVolume ?? 0.5,
                loop: userTracks(playlistRef.current).length <= 1,
                onEnded: () => {
                    const n = nextUserTrack(playlistRef.current, track.id);
                    if (n) updateSettings({ currentTrack: trackRef(n) });
                },
            });
        } else if (isMusicEnabled && mode === 'paused') musicPause();
        else musicStop();
    }, [mode, isMusicEnabled, track.id]);
    useEffect(() => { musicSetVolume(musicVolume ?? 0.5); }, [musicVolume]);
    useEffect(() => () => musicStop({ immediate: true }), []);

    // ... (notification logic remains same)

    // WEB-MOBILE: phones render the mobile shell; every hook above still ran. Music lives in services/sound.js, not in Layout.
    if (deviceClass === 'phone') {
        return (
            <React.Suspense fallback={null}>
                <MobileRoot device="phone" layout={{
                    arrival: <Arrival />,
                    onboarding: <Onboarding />,
                    notifications: {
                        tasks: taskNotifications,
                        messages: systemNotifications,
                        enabled: !!settings.notificationsEnabled,
                        onDismissMessage: (id) => setSystemNotifications(prev => prev.filter(n => n.id !== id)),
                        onClearMessages: () => setSystemNotifications([]),
                        onOpenTasks: () => navigate('/tasks'),
                        onOpenSettings: () => navigate('/settings'),
                    },
                    sessionChip: mode === 'completed' && lastSession && endView === 'folded' && !onFocusPage
                        ? { label: (lastSession.type || 'focus') === 'focus' ? 'Session done' : 'Break over', onOpen: () => setEndView('open') }
                        : null,
                    appreciation: { show: showAppreciation, message: appreciationMessage },
                    sessionEnd: {
                        open: mode === 'completed' && !!lastSession && !onFocusPage && endView === 'open' && !arrivalOpen && !onboardingOpen,
                        onFold: () => setEndView('folded'),
                    },
                    syncVersion,
                }} />
            </React.Suspense>
        );
    }

    return (
        <div className="layout">
            {/* Arrival: one calm moment the first time the window is shown each day (RIT-1, RIT-2) */}
            <Arrival />
            {/* Welcome (first launch) and the Quick tour (SET-4) */}
            <Onboarding />

            <Sidebar drawerOpen={drawerOpen} onDrawerChange={setDrawerOpen} />
            <main className="content">
                <Header
                    scrolled={scrolled}
                    isRescueMode={isRescueMode}
                    showAppreciation={showAppreciation}
                    appreciationMessage={appreciationMessage}
                    onOpenDrawer={() => setDrawerOpen(true)}
                    sessionChip={mode === 'completed' && lastSession && endView === 'folded' && !onFocusPage
                        ? { label: (lastSession.type || 'focus') === 'focus' ? 'Session done' : 'Break over', onOpen: () => setEndView('open') }
                        : null}
                    notifications={{
                        tasks: taskNotifications,
                        messages: systemNotifications,
                        enabled: !!settings.notificationsEnabled,
                        onDismissMessage: (id) => setSystemNotifications(prev => prev.filter(n => n.id !== id)),
                        onClearMessages: () => setSystemNotifications([]),
                        onOpenTasks: () => navigate('/tasks'),
                        onOpenSettings: () => navigate('/settings'),
                        grove: groveBell,
                        calm: groveCalm,
                    }}
                />
                <div className="page-content" ref={pageRef} onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 4)}>
                    <React.Fragment key={syncVersion}>{deviceClass === 'tablet' ? <React.Suspense fallback={<Outlet />}><TabletOutlet fallback={<Outlet />} /></React.Suspense> : <Outlet />}</React.Fragment> {/* WEB-MOBILE: */}
                </div>
            </main>

            {/* Session End (FOCUS-4): waits while Arrival or the tour is open; the Focus page shows its own inline card */}
            {mode === 'completed' && lastSession && !onFocusPage && endView === 'open' && !arrivalOpen && !onboardingOpen && (
                <SessionEnd variant="overlay" onFold={() => setEndView('folded')} />
            )}

        </div >
    );
};

export default Layout;
