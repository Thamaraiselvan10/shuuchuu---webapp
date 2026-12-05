import { format } from 'date-fns';

/*
 * Onboarding rules (SET-4). Pure: no React, no storage, no clock unless passed in.
 * Brief: docs/phase-one/briefs/beta-release.md (Step 1)
 *
 * Stored in app_meta.onboarding as { welcomed: 'yyyy-MM-dd' | null, tour: 'done' | 'skipped' | null, existing?: true }.
 * `existing` marks someone who already had data when the Welcome shipped: they are welcomed silently.
 */

export const dayKey = (d = new Date()) => format(d, 'yyyy-MM-dd');

export const EMPTY_ONBOARDING = { welcomed: null, tour: null };

/** Tables whose rows mean "this person has already used the app". Counted once, on the first launch of this version. */
export const USAGE_TABLES = ['tasks', 'goals', 'habits', 'reward_ledger', 'pomodoro_sessions', 'notes', 'diary_entries'];

/** counts: { [table]: number }. Any row in any table means an existing user. */
export const isExistingUser = (counts = {}) => Object.values(counts).some((n) => Number(n) > 0);

/**
 * Should the Welcome open by itself? Only on a true first launch: never welcomed, no earlier data,
 * a normal window (not the capture box or mini timer) and not a development build.
 */
export const shouldShowWelcome = ({ meta = null, existing = false, special = false, dev = false } = {}) => {
    if (special || dev) return false;
    if (meta?.welcomed) return false;
    return !existing;
};

/** Existing users are marked welcomed without any screen (and offered the tour in a toast). */
export const shouldMarkExisting = ({ meta = null, existing = false, special = false, dev = false } = {}) => {
    if (special || dev) return false;
    return !meta?.welcomed && existing;
};

/**
 * Arrival day-one gate: on the day of the first Welcome, Arrival stays quiet and starts the next day.
 * Until the onboarding state is known (`meta === undefined`) Arrival waits too, so a brand-new user
 * never sees Arrival before the Welcome. Existing users are never held back by the day-one rule.
 *
 *   meta   undefined = not loaded yet; null/object = loaded
 */
export const holdArrival = ({ meta, today = dayKey(), dev = false } = {}) => {
    if (dev) return false;
    if (meta === undefined) return true;
    if (!meta || !meta.welcomed) return true;      // first launch, Welcome about to open (or being decided)
    if (meta.existing) return false;
    return meta.welcomed === today;
};
