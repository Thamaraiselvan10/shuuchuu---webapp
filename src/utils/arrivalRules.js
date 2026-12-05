import { format } from 'date-fns';

/*
 * Arrival rules (RIT-1, RIT-2). Pure: no React, no storage, no clock unless passed in.
 * Brief: docs/phase-one/briefs/arrival.md
 */

const dayKey = (d = new Date()) => format(d, 'yyyy-MM-dd');

/** Whole days between two yyyy-MM-dd keys (b minus a). Missing input gives 0. */
export const daysBetween = (a, b) => {
    if (!a || !b) return 0;
    const [ay, am, ad] = String(a).slice(0, 10).split('-').map(Number);
    const [by, bm, bd] = String(b).slice(0, 10).split('-').map(Number);
    return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
};

export const FRESH_START_DAYS = 3;
export const WELCOME_BACK_HOURS = 2;

export const ARRIVAL_MODES = ['fresh', 'plan', 'begin', 'close'];

/**
 * Which Arrival to show. First match wins. Returns 'fresh' | 'plan' | 'begin' | 'close' | null.
 * null means "nothing to say right now" (for example the evening close is switched off,
 * or the day was already closed on the Dashboard).
 *
 *   phase:        'morning' | 'day' | 'evening' (dashboardInsights.dayPhase)
 *   lastActiveDay yyyy-MM-dd of the last day the app was used, or null on a first run
 *   openCount / doneCount: today's focus tasks (taskInsights.getFocusProgress)
 */
export const chooseMode = ({
    now = new Date(), phase, lastActiveDay = null, openCount = 0, doneCount = 0,
    eveningClose = true, closedToday = false,
}) => {
    if (lastActiveDay && daysBetween(lastActiveDay, dayKey(now)) >= FRESH_START_DAYS) return 'fresh';
    if (phase === 'evening') return eveningClose && !closedToday ? 'close' : null;
    return openCount + doneCount > 0 ? 'begin' : 'plan';
};

/**
 * Should Arrival open now? One answer, all the rules in one place.
 *
 *   setting:    'daily' | 'weekdays' | 'off'
 *   lastShownDay yyyy-MM-dd of the last time it was shown
 *   visible:    the window is actually on screen (not a background start at login)
 *   special:    capture box or mini timer window
 *   timerActive: a focus session is running
 *   quiet:      inside the user's quiet hours
 *   dev:        development build (auto-show skipped)
 *   force:      the Preview button (ignores everything except being in a normal window)
 */
export const shouldShowToday = ({
    setting = 'daily', now = new Date(), lastShownDay = null, visible = true, special = false,
    timerActive = false, quiet = false, dev = false, force = false,
}) => {
    if (special) return false;
    if (force) return true;
    if (dev || setting === 'off') return false;
    if (!visible || timerActive || quiet) return false;
    if (setting === 'weekdays' && [0, 6].includes(now.getDay())) return false;
    return lastShownDay !== dayKey(now);
};

/**
 * A small "Welcome back" chip: the app came back after 2+ hours away, on the same day,
 * and today's Arrival has already been dealt with (shown or not wanted).
 */
export const shouldWelcomeBack = ({ now = new Date(), lastSeenMs = null, lastShownDay = null, arrivalOpen = false, timerActive = false }) => {
    if (arrivalOpen || timerActive || !lastSeenMs) return false;
    const away = now.getTime() - lastSeenMs;
    if (away < WELCOME_BACK_HOURS * 3600 * 1000) return false;
    if (dayKey(new Date(lastSeenMs)) !== dayKey(now)) return false;
    return lastShownDay === dayKey(now);
};

/** One short focus tip a day. Twenty tips, one per day, in a steady rotation (seeded by the date). */
export const TIPS = [
    'Start with the smallest next step. Starting is the hard part.',
    'One thing at a time. Close the tabs you do not need.',
    'Put your phone out of reach for the first 25 minutes.',
    'Decide the first task tonight, so the morning has no meeting with indecision.',
    'A break is part of the work. Look at something far away for 20 seconds.',
    'Write the distraction down instead of following it. It will keep.',
    'If a task feels big, shrink it until it takes five minutes.',
    'Drink a glass of water before you begin.',
    'Do the thing you are avoiding first, for just five minutes.',
    'Three honest tasks beat ten hopeful ones.',
    'Rest is not the opposite of progress. It is how progress lasts.',
    'Tidy your desk for one minute. A clear space helps a clear mind.',
    'When you slip, begin again at once. Do not wait for tomorrow.',
    'Keep one question for later in a notebook. Do not leave the task.',
    'Stand up and stretch between sessions. Your back will thank you.',
    'Name what done looks like before you start.',
    'Work with the hardest thing while your energy is highest.',
    'Be kind about the pace. Steady beats fast.',
    'Say it out loud: "For the next 25 minutes, only this."',
    'Finish one small thing today. It builds the feeling of finishing.',
];

export const tipOfDay = (date = new Date()) => {
    const n = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
    return TIPS[((n % TIPS.length) + TIPS.length) % TIPS.length];
};

/** Old startup switches become one Arrival setting: all three off means Arrival off. */
export const migrateStartup = (startup) => {
    if (!startup || typeof startup !== 'object' || startup.arrival) return null;
    const hadAny = 'whoAmI' in startup || 'briefing' in startup || 'focusRules' in startup;
    if (!hadAny) return null;
    const allOff = startup.whoAmI === false && startup.briefing === false && startup.focusRules === false;
    return allOff ? 'off' : 'daily';
};
