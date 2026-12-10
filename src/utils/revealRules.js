import { BADGES, RARITY, levelFor } from './rewardRules';

/*
 * "Since last time" reveal rules (MOM-8). Pure: no React, no DB, no storage.
 * Presentational only: nothing here pays coins (rule 5). The page reads and writes the "seen" markers.
 */

export const MAX_CRATES = 3;
const BY_ID = Object.fromEntries(BADGES.map(b => [b.id, b]));

/**
 * What is new since the person last looked.
 *  state: rewardService.getState() result.  seen: { day: 'yyyy-MM-dd'|null, xp: number|null }.  today: 'yyyy-MM-dd'.
 * Returns { streak, xp, badges, markXpSilently }.
 *  streak: { streak, best, showedToday } on the first Momentum view of the day (only while there is a streak).
 *  xp: { from, to } when XP rose since the last look. The first ever look has no baseline: markXpSilently is true instead.
 *  badges: unseen unlocked badges (full badge objects), oldest first.
 */
export const planReveals = ({ state, seen = {}, today }) => {
    const stats = state?.stats || {};
    const streakNow = Number(stats.showUpStreak) || 0;
    const showedToday = Boolean(stats.activeDays?.includes(today));
    const streak = streakNow > 0 && seen.day !== today ? { streak: streakNow, best: stats.bestShowUpStreak || streakNow, showedToday } : null;

    const xpNow = Number(state?.xp) || 0;
    const baseline = Number.isFinite(seen.xp) ? seen.xp : null;
    const xp = baseline !== null && xpNow > baseline ? { from: baseline, to: xpNow } : null;
    const markXpSilently = baseline === null || xpNow < baseline;

    const rows = Object.values(state?.badges || {}).filter(r => !Number(r.seen) && BY_ID[r.badge_id]);
    rows.sort((a, b) => String(a.unlocked_at).localeCompare(String(b.unlocked_at)));
    const badges = rows.map(r => ({ ...BY_ID[r.badge_id], unlocked_at: r.unlocked_at }));
    return { streak, xp, badges, markXpSilently };
};

/** Queue of beats: streak, xp, up to MAX_CRATES crates, then one "and N more" grid. */
export const buildBeats = (plan) => {
    const beats = [];
    if (plan.streak) beats.push({ type: 'streak', ...plan.streak });
    if (plan.xp) {
        const a = levelFor(plan.xp.from);
        const b = levelFor(plan.xp.to);
        beats.push({ type: 'xp', from: plan.xp.from, to: plan.xp.to, gain: plan.xp.to - plan.xp.from, before: a, after: b, levelUp: b.level > a.level });
    }
    plan.badges.slice(0, MAX_CRATES).forEach(b => beats.push({ type: 'badge', badge: b }));
    const more = plan.badges.slice(MAX_CRATES);
    if (more.length) beats.push({ type: 'more', badges: more });
    return beats;
};

/** Badge ids a beat marks as seen when it is finished or skipped. */
export const beatBadgeIds = (beat) => (beat.type === 'badge' ? [beat.badge.id] : beat.type === 'more' ? beat.badges.map(b => b.id) : []);

/** Eased count from `from` to `to`; t in 0..1. */
export const countUp = (from, to, t) => {
    const k = Math.min(1, Math.max(0, t));
    const e = 1 - (1 - k) ** 3;
    return Math.round(from + (to - from) * e);
};

/** How a card arrives, by rarity: common slides up, rare and above also flip, epic and legendary glow longer. */
export const arrivalStyle = (rarity) => {
    const order = RARITY[rarity]?.order ?? 0;
    return { flip: order >= 1, glow: order >= 2, foil: order >= 3 };
};
