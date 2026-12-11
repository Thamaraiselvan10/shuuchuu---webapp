import { dbQuery, social } from '../platform';
import { profileService } from './profileService';
import { rewardService } from './rewardService';
import { levelFor } from '../utils/rewardRules';
import { identityChips } from '../utils/profileInsights';
import { buildSnapshot } from '../utils/groveSnapshot';

/*
 * Grove data on the renderer side (SOC-6, SOC-7). Reads only the stats a friend may be shown, builds the snapshot from the
 * opted-in fields, and hands it to the main process (platform.social.publishSnapshot), which re-checks the whitelist and
 * uploads it at most every 10 minutes. Nothing here writes to reward_ledger or pays coins (D-30, rule 5).
 * Brief: docs/phase-one/briefs/friends.md
 */

const sentKey = (to, kind, targetId) => `${to}|${kind}|${targetId}`;
const SENT_STORE = 'grove-leaves-sent';
const readSent = () => { try { const a = JSON.parse(localStorage.getItem(SENT_STORE) || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };

export const groveService = {
    /** Build the snapshot from this PC's own stats and the visibility checklist. Only opted-in keys come back. */
    build: async ({ visibility, groveSince } = {}) => {
        const v = visibility || {};
        const needsStats = ['showUpWeek', 'focusWeekMinutes', 'habitsWeek', 'since'].some((k) => v[k] === true);
        const [profile, state, badges, habits] = await Promise.all([
            needsStats ? profileService.load() : null,
            v.level === true ? rewardService.getState() : null,
            v.shelf === true ? rewardService.listBadges() : [],
            v.identity === true ? dbQuery('SELECT identity, status FROM habits') : [],
        ]);
        return buildSnapshot({
            visibility: v, byDay: profile?.byDay, firstDay: profile?.firstDay, groveSince,
            level: levelFor(state?.xp || 0).level, badgeIds: (badges || []).map((b) => b.id), identity: identityChips(habits || []),
        });
    },

    /** Hand a built snapshot to the main process. Resolves { ok, data }. */
    publishData: (data) => social.publishSnapshot(data),

    /** Build and publish. */
    publish: async ({ visibility, groveSince } = {}) => groveService.publishData(await groveService.build({ visibility, groveSince })),

    /** A leaf is one per thing: remembered on this PC so a second press just says "Sent". The cloud enforces it too. */
    leafSent: (to, kind, targetId) => readSent().includes(sentKey(to, kind, targetId)),
    rememberLeaf: (to, kind, targetId) => {
        try { localStorage.setItem(SENT_STORE, JSON.stringify([...new Set([...readSent(), sentKey(to, kind, targetId)])].slice(-500))); } catch { /* storage full: the cloud still refuses a repeat */ }
    },
};

/** The thing a plain "send a leaf" to a person points at: today (local date), so a friend can get one a day (never a repeat within it). SOC-7 */
export const profileLeafTarget = (now = new Date()) => {
    const pad = (n) => String(n).padStart(2, '0');
    return `day-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};
