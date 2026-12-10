/*
 * WELL-5: pure rules for the evening routine's per-day progress (no React, no DB).
 * State shape (syncedStore key `evening_routine`):
 *   { day, forDay, taskIds[], titles[], reviewed, breathed, doneAt }
 * `day` is the evening the routine belongs to, `forDay` the day the top 3 are planned for.
 */

export const ROUTINE_KEY = 'evening_routine';
export const TOP_MAX = 3;

export const blankRoutine = (day, forDay = null) => ({ day, forDay, taskIds: [], titles: [], reviewed: false, breathed: false, doneAt: null });

/** The saved state if it belongs to `day`, otherwise a fresh one. */
export const routineFor = (saved, day) => (saved && saved.day === day
    ? { ...blankRoutine(day), ...saved, taskIds: saved.taskIds || [], titles: saved.titles || [] }
    : blankRoutine(day));

/** Trim, drop blanks and extras. */
export const cleanTitles = (list) => (list || []).map(s => String(s || '').trim()).filter(Boolean).slice(0, TOP_MAX);

/** Three input boxes, filled from the saved titles. */
export const draftFrom = (titles) => Array.from({ length: TOP_MAX }, (_, i) => (titles && titles[i]) || '');

/** Ids picked last night for `today` (Arrival), or []. */
export const pickedLastNight = (saved, today) => (saved && saved.forDay === today && Array.isArray(saved.taskIds) ? saved.taskIds : []);

/** An evening diary entry only counts as a review once it holds more than the template's own words. */
export const isReviewed = (entry, templateWords) => Boolean(entry) && Number(entry.word_count || 0) > templateWords;

export const stepsDone = (r, { reviewed = r.reviewed, breathed = r.breathed } = {}) =>
    [r.taskIds.length > 0, Boolean(reviewed), Boolean(breathed)].filter(Boolean).length;
