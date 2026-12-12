import React, { Suspense, lazy } from 'react'
import { HashRouter as Router, Routes, Route } from 'react-router-dom'
import { TimerProvider, useTimerContext } from './context/TimerContext'
import { getMiniTimerOpen, onMiniTimerChange, publishTimerState, onMiniCommand, setCaptureHotkey, isDesktop } from './platform'
import { useSettings } from './context/SettingsContext'
import { ProfileProvider } from './context/ProfileContext'
import { ThemeProvider } from './context/ThemeContext'
import { SettingsProvider } from './context/SettingsContext'
import { GoalsProvider } from './context/GoalsContext'
import { ToastProvider } from './context/ToastContext'
import { ConfirmProvider } from './context/ConfirmContext'
import { CelebrationProvider } from './context/CelebrationContext'
import { TasksProvider } from './context/TasksContext'
import { HabitsProvider } from './context/HabitsContext'
import { RewardsProvider } from './context/RewardsContext'

import Layout from './layouts/Layout'
import WellnessEngine from './components/wellness/WellnessEngine';
import TaskReminders from './components/tasks/TaskReminders';
import TooltipLayer from './components/TooltipLayer';

// Every page loads on demand (REL-0 step 3): a smaller first bundle and a faster start.
// Pages are small local files, so the fallback waits a beat and stays quiet (no spinner flash).
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Tasks = lazy(() => import('./pages/Tasks'));
const Timer = lazy(() => import('./pages/Timer'));
const Calendar = lazy(() => import('./pages/Calendar'));
const Diary = lazy(() => import('./pages/Diary'));
const Settings = lazy(() => import('./pages/Settings'));
const Profile = lazy(() => import('./pages/Profile'));
const Goals = lazy(() => import('./pages/Goals'));
const GoalDetails = lazy(() => import('./pages/GoalDetails'));
const Habits = lazy(() => import('./pages/Habits'));
const HabitDetails = lazy(() => import('./pages/HabitDetails'));
const Notes = lazy(() => import('./pages/Notes'));
const Momentum = lazy(() => import('./pages/Momentum'));
const Extensions = lazy(() => import('./pages/Extensions'));
const Wellness = lazy(() => import('./pages/Wellness'));
const CozyRoom = lazy(() => import('./pages/CozyRoom'));
const CozyGarden = lazy(() => import('./pages/CozyGarden'));
const Grove = lazy(() => import('./pages/Grove'));

const PageFallback = () => {
    const [show, setShow] = React.useState(false);
    React.useEffect(() => {
        const t = setTimeout(() => setShow(true), 250);
        return () => clearTimeout(t);
    }, []);
    return show ? <div style={{ padding: 40, opacity: 0.6 }} role="status">Loading…</div> : null;
};
const Page = ({ children }) => <Suspense fallback={<PageFallback />}>{children}</Suspense>;

import { useNavigate } from 'react-router-dom';

const NavigationHandler = ({ isMiniMode, prevMiniModeRef }) => {
    const navigate = useNavigate();

    React.useEffect(() => {
        if (prevMiniModeRef.current === true && isMiniMode === false) {
            setTimeout(() => {
                navigate('/focus');
            }, 100);
        }
        prevMiniModeRef.current = isMiniMode;
    }, [isMiniMode, navigate, prevMiniModeRef]);

    return null;
};

// Keeps the floating mini timer window in step with this window's timer,
// and runs the start/pause/resume buttons pressed on it.
const MiniTimerBridge = () => {
    const timer = useTimerContext();
    const { timeLeft, mode, duration, sessionType, linkedTask, lastSession, parked } = timer;
    const parkedAt = parked?.length ? new Date(parked[parked.length - 1].at).getTime() : 0;
    const { settings } = useSettings();

    const latest = React.useRef(timer);
    latest.current = timer;
    const latestSettings = React.useRef(settings);
    latestSettings.current = settings;

    React.useEffect(() => {
        publishTimerState({
            timeLeft,
            mode,
            duration,
            sessionType,
            linkedTaskTitle: linkedTask?.title || null,
            // For the mini companion line (FOCUS-5)
            focusLines: latestSettings.current.focusLines !== false,
            sessionStart: mode === 'running' || mode === 'paused' ? localStorage.getItem('focus_session_start') : null,
            lastParkedAt: parkedAt,
            // For the mini session-end card (FOCUS-4)
            lastMinutes: lastSession?.minutes ?? null,
            lastType: lastSession?.type || null,
            lastInterrupted: Boolean(lastSession?.interrupted),
        });
    }, [timeLeft, mode, duration, sessionType, linkedTask, lastSession, parkedAt, settings.focusLines]);

    React.useEffect(() => onMiniCommand((command) => {
        const t = latest.current;
        if (command === 'start') t.startTimer();
        else if (command === 'pause') t.pauseTimer();
        else if (command === 'resume') t.resumeTimer();
        else if (command === 'break') {
            // From the mini session-end card: the break length is the user's setting.
            t.setLastSession(null);
            t.setSessionType('shortBreak');
            t.startTimer(Number(latestSettings.current.timer?.shortBreak) || 5);
        } else if (command === 'focus') {
            t.setLastSession(null);
            t.setSessionType('focus');
            t.startTimer(Number(latestSettings.current.timer?.focus) || 25);
        }
    }), []);

    return null;
};

// Registers the user's quick-capture hotkey (NOTE-5) when the app starts.
// main.js registers the default; this applies a custom one from Settings.
const CaptureHotkeyBridge = () => {
    const { settings } = useSettings();
    const hotkey = settings.notes?.captureHotkey;
    React.useEffect(() => {
        if (isDesktop() && hotkey && hotkey !== 'CommandOrControl+Shift+Space') setCaptureHotkey(hotkey);
    }, [hotkey]);
    return null;
};

import { AuthProvider } from './context/AuthContext'
import { AccountProvider } from './context/AccountContext'
import { GroveProvider } from './context/GroveContext'
import GrovePublisher from './components/grove/GrovePublisher'

function App() {
    const [isMiniMode, setIsMiniMode] = React.useState(false);
    const prevMiniModeRef = React.useRef(false);

    React.useEffect(() => {
        getMiniTimerOpen().then(setIsMiniMode);
        return onMiniTimerChange(setIsMiniMode);
    }, []);

    return (
        <ThemeProvider>
            <SettingsProvider>
                <TimerProvider>
                    <MiniTimerBridge />
                    <CaptureHotkeyBridge />
                    <ProfileProvider>
                        <GoalsProvider>
                            <ToastProvider>
                              <ConfirmProvider>
                                <CelebrationProvider>
                                  <AccountProvider>
                                   <GroveProvider>
                                    <AuthProvider>
                                    <TasksProvider>
                                        <HabitsProvider>
                                          <RewardsProvider>
                                            <GrovePublisher />
                                            <Router>
                                                <NavigationHandler isMiniMode={isMiniMode} prevMiniModeRef={prevMiniModeRef} />
                                                <WellnessEngine />
                                                <TaskReminders />
                                                <TooltipLayer />

                                                {/* While the mini timer floats, this window is minimized but keeps its pages (and the timer) running. */}
                                                <Routes>
                                                        {/* Removed Login and RequireAuth — App is local only now */}
                                                        <Route path="/" element={<Layout />}>
                                                            <Route index element={<Page><Dashboard /></Page>} />
                                                            <Route path="tasks" element={<Page><Tasks /></Page>} />
                                                            <Route path="goals" element={<Page><Goals /></Page>} />
                                                            <Route path="goals/:id" element={<Page><GoalDetails /></Page>} />
                                                            <Route path="calendar" element={<Page><Calendar /></Page>} />
                                                            <Route path="diary" element={<Page><Diary /></Page>} />
                                                            <Route path="focus" element={<Page><Timer /></Page>} />
                                                            <Route path="habits" element={<Page><Habits /></Page>} />
                                                            <Route path="habits/:id" element={<Page><HabitDetails /></Page>} />
                                                            <Route path="notes" element={<Page><Notes /></Page>} />
                                                            <Route path="wellness" element={<Page><Wellness /></Page>} />
                                                            <Route path="settings" element={<Page><Settings /></Page>} />
                                                            <Route path="profile" element={<Page><Profile /></Page>} />
                                                            <Route path="extensions" element={<Page><Extensions /></Page>} />
                                                            <Route path="grove" element={<Page><Grove /></Page>} />
                                                            <Route path="grove/:userId" element={<Page><Grove /></Page>} />
                                                            <Route path="momentum" element={<Page><Momentum /></Page>} />
                                                            <Route path="momentum/room" element={<Page><CozyRoom /></Page>} />
                                                            <Route path="momentum/garden" element={<Page><CozyGarden /></Page>} />
                                                        </Route>
                                                    </Routes>
                                            </Router>
                                          </RewardsProvider>
                                        </HabitsProvider>
                                    </TasksProvider>
                                </AuthProvider>
                                   </GroveProvider>
                                  </AccountProvider>
                                </CelebrationProvider>
                              </ConfirmProvider>
                            </ToastProvider>
                        </GoalsProvider>
                    </ProfileProvider>
                </TimerProvider>
            </SettingsProvider>
        </ThemeProvider>
    )
}

export default App
