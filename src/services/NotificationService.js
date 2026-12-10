import { capabilities, sendNativeNotification } from "../platform";
import { isInTodayFocus } from "../utils/taskInsights";
import { isQuietNow } from "../utils/quietHours";
import { play as playSound } from "./sound";

/**
 * NotificationService - Handles periodic gentle nudges
 * for habits, focus tasks, and goals
 */

// Gentle nudges (FOCUS-5): calm, specific, no emoji, no exclamation marks. Real counts and names.
// Brief: docs/phase-one/briefs/focus-words.md
const plural = (n, one, many) => (n === 1 ? one : many);

const HABIT_MESSAGES = [
    (n) => `${n} ${plural(n, 'habit', 'habits')} left today. The tiny version counts.`,
    (n) => `${n} ${plural(n, 'habit is', 'habits are')} still open today. Two minutes is enough.`,
    (n) => `${n} ${plural(n, 'habit', 'habits')} to go. Pick the easiest one first.`,
    (n) => `A small step on ${plural(n, 'your open habit', `any of your ${n} open habits`)} keeps the chain alive.`,
    (n) => `${n} left today. Showing up matters more than doing it perfectly.`,
];

const GOAL_MESSAGES = [
    (t) => `A quick look at ${t} keeps it close.`,
    (t) => `${t} is still active. One small next step is plenty.`,
    (t) => `When you have a minute, check in on ${t}.`,
    (t) => `What is the next small step for ${t}?`,
    (t) => `${t} could use a moment of your attention today.`,
];

const FOCUS_TASK_MESSAGES = [
    (t) => `${t} is still on today's list. Ten minutes on it?`,
    (t) => `${t} is waiting when you're ready. A short session is enough.`,
    (t) => `One calm session on ${t} would move today forward.`,
    (t) => `${t} is next on your focus list. Start small.`,
    (t) => `Whenever you have a quiet moment, ${t} is ready for you.`,
];

// Rotates habit, focus task, goal: one nudge per interval
let rotation = 0;
let messageCounter = 0;

const nextMessage = (messages) => {
    messageCounter += 1;
    return messages[messageCounter % messages.length];
};

// Request notification permission
export const requestNotificationPermission = async () => {
    if (!('Notification' in window)) {
        console.log('This browser does not support notifications');
        return false;
    }

    if (Notification.permission === 'granted') {
        return true;
    }

    if (Notification.permission !== 'denied') {
        const permission = await Notification.requestPermission();
        return permission === 'granted';
    }

    return false;
};

// Check if notifications are supported and permitted
export const canSendNotifications = () => {
    return 'Notification' in window && Notification.permission === 'granted';
};

// Send a system notification
export const sendNotification = (title, body, icon = '🔔') => {
    if (!canSendNotifications()) {
        console.log('Notifications not permitted');
        return null;
    }

    try {
        // For Electron apps, use Electron's notification
        if (capabilities.nativeNotifications) {
            sendNativeNotification({ title, body });
            return null;
        }

        // For browser, use web Notification API
        const notification = new Notification(title, {
            body,
            icon: './favicon.svg', // Fallback icon
            badge: './favicon.svg',
            tag: 'shuuchuu-motivation',
            renotify: true,
            silent: false
        });

        notification.onclick = () => {
            window.focus();
            notification.close();
        };

        return notification;
    } catch (error) {
        console.error('Error sending notification:', error);
        return null;
    }
};

// Notification service state
let notificationInterval = null;

// Start the periodic notification service
export const startNotificationService = (settings, data, onNotification = null) => {
    stopNotificationService(); // Clear any existing interval

    if (!settings.motivationalNotificationsEnabled) {
        return;
    }

    if (!canSendNotifications()) {
        requestNotificationPermission();
        return;
    }

    const intervalMs = settings.motivationalNotificationInterval < 1
        ? settings.motivationalNotificationInterval * 1000 // seconds for testing
        : (settings.motivationalNotificationInterval || 60) * 60 * 1000;

    notificationInterval = setInterval(() => {
        sendMotivationalNotification(settings, data, onNotification);
    }, intervalMs);

    console.log(`Notification service started with ${settings.motivationalNotificationInterval || 60} minute interval`);
};

// Stop the notification service
export const stopNotificationService = () => {
    if (notificationInterval) {
        clearInterval(notificationInterval);
        notificationInterval = null;
    }
};

// Send one gentle nudge per call, rotating habit -> focus task -> goal.
export const sendMotivationalNotification = (settings, data, onNotification = null) => {
    // Quiet during wind-down (WELL-4), quiet hours and while a focus session is running.
    if (document.documentElement.dataset.winddown === 'on') return false;
    if (localStorage.getItem('focus_mode') === 'running') return false;
    if (isQuietNow(settings.notifications?.quiet)) return false;
    const { habits = [], tasks = [], goals = [] } = data;

    const pendingHabits = habits.filter(h => !h.completedToday && !h.completed_today);
    const focusTasks = tasks.filter(t => isInTodayFocus(t) && t.status !== 'completed');
    const activeGoals = goals.filter(g => g.status === 'active');

    const kinds = [
        {
            kind: 'habit', title: 'Habits', on: settings.notifyAboutHabits && pendingHabits.length > 0,
            text: () => nextMessage(HABIT_MESSAGES)(pendingHabits.length),
        },
        {
            kind: 'focus', title: "Today's focus", on: settings.notifyAboutFocusTasks && focusTasks.length > 0,
            text: () => nextMessage(FOCUS_TASK_MESSAGES)(`“${focusTasks[0].title}”`),
        },
        {
            kind: 'goal', title: 'Goals', on: settings.notifyAboutGoals && activeGoals.length > 0,
            text: () => {
                const g = activeGoals[messageCounter % activeGoals.length];
                return nextMessage(GOAL_MESSAGES)(`“${g.title}”`);
            },
        },
    ];

    for (let i = 0; i < kinds.length; i += 1) {
        const pick = kinds[(rotation + i) % kinds.length];
        if (!pick.on) continue;
        rotation = (rotation + i + 1) % kinds.length;
        const message = pick.text();
        sendNotification(pick.title, message);
        playSound('notify'); // UI-5: a gentle two-tone chime (silent in quiet hours and during focus)
        if (onNotification) onNotification({ title: pick.title, message, type: 'system', subType: pick.kind, timestamp: new Date() });
        return true;
    }
    return false;
};

export default {
    requestNotificationPermission,
    canSendNotifications,
    sendNotification,
    startNotificationService,
    stopNotificationService,
    sendMotivationalNotification
};
