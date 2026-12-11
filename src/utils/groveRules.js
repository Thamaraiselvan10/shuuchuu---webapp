/*
 * Grove rules for the renderer (SOC-3). Pure: no React, no Electron. The same code rules as social/rules.cjs
 * (Crockford base32 without I, L, O, U); a check script keeps the two in step.
 * Brief: docs/phase-one/briefs/friends.md
 */

export const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const CODE_LENGTH = 8;

/** "shu-7k3m-qx9p", "7K3MQX9P", "SHU7K3MQX9P" -> "7K3MQX9P"; O -> 0, I and L -> 1. null when it cannot be a code. */
export const normalizeCode = (input) => {
    let c = String(input == null ? '' : input).toUpperCase().replace(/[^0-9A-Z]/g, '');
    if (c.length === 11 && c.startsWith('SHU')) c = c.slice(3);
    c = c.replace(/O/g, '0').replace(/[IL]/g, '1');
    return c.length === CODE_LENGTH && [...c].every((ch) => CODE_ALPHABET.includes(ch)) ? c : null;
};

/** "7K3MQX9P" (or any accepted spelling) -> "SHU-7K3M-QX9P"; '' when it is not a code. */
export const formatCode = (code) => {
    const c = normalizeCode(code);
    return c ? `SHU-${c.slice(0, 4)}-${c.slice(4)}` : '';
};

/** Live typing: keeps what could still become a code and shows it as SHU-XXXX-XXXX while it grows. */
export const typingCode = (input) => {
    let c = String(input == null ? '' : input).toUpperCase().replace(/[^0-9A-Z]/g, '');
    if (c.startsWith('SHU')) c = c.slice(3);
    c = c.replace(/O/g, '0').replace(/[IL]/g, '1').replace(/U/g, '').slice(0, CODE_LENGTH);
    if (!c) return '';
    return c.length <= 4 ? `SHU-${c}` : `SHU-${c.slice(0, 4)}-${c.slice(4)}`;
};

const MASCOT_RE = /^mascot:[a-z0-9-]{1,24}$/;

/** Up to two letters for an initials badge, from a display name ('' when there are none). */
export const initialsOf = (name) => {
    const words = String(name || '').match(/[A-Za-z]+/g) || [];
    if (!words.length) return '';
    return (words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2)).toUpperCase();
};

/**
 * What a friend sees as your face, from the Profile: a mascot stays a mascot; anything else
 * (a photo, an old picture, nothing) becomes initials. Photos are never uploaded by default (D-30).
 */
export const groveAvatarFor = (profile) => {
    const photo = profile?.photo;
    if (typeof photo === 'string' && MASCOT_RE.test(photo)) return photo;
    const ini = initialsOf(profile?.name);
    return ini ? `initials:${ini}` : null;
};

/** The letters inside an "initials:AB" avatar value, or null when it is not one. */
export const initialsFromAvatar = (value) => (typeof value === 'string' && value.startsWith('initials:') ? value.slice(9).slice(0, 2) : null);

/** "2 h ago" style note for "Last updated ...". */
export const ago = (iso, now = Date.now()) => {
    const t = Date.parse(iso || '');
    if (!Number.isFinite(t)) return '';
    const m = Math.max(0, Math.round((now - t) / 60000));
    if (m < 1) return 'just now';
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    if (h < 24) return `${h} h ago`;
    return `${Math.round(h / 24)} d ago`;
};

/** Grove's default settings (Settings > Grove). `enabled` and `nativeNotify` are device-only (utils/settingsSync.js). */
export const DEFAULT_GROVE = {
    enabled: true,
    nativeNotify: false,
    // What friends can see (brief Section 7.5). Keys that are off are never uploaded.
    visibility: { showUpWeek: true, shelf: true, since: true, focusWeekMinutes: false, level: false, identity: false, habitsWeek: false },
};

export const VISIBILITY_ITEMS = [
    { key: 'showUpWeek', label: 'Days I showed up this week' },
    { key: 'shelf', label: 'My badge shelf' },
    { key: 'since', label: 'The month I started' },
    { key: 'focusWeekMinutes', label: 'Focus time this week' },
    { key: 'level', label: 'My level' },
    { key: 'identity', label: 'What I am becoming' },
    { key: 'habitsWeek', label: 'Habit check-ins this week' },
];

/** The four preset leaf words (SOC-7). No free text in v1. Ids match social/rules.cjs LEAF_WORDS. */
export const LEAF_WORDS = { nice: 'Nice one', keep_going: 'Keep going', proud: 'Proud of you', with_you: 'With you' };
export const LEAF_WORD_IDS = ['nice', 'keep_going', 'proud', 'with_you'];

/* ---------- Habit buddies (SOC-8) ---------- */

export const BUDDY_CAP = 4;
export const BUDDY_DOTS = 14;

const pad2 = (n) => String(n).padStart(2, '0');
/** Local calendar day 'yyyy-MM-dd' of a Date (the same day habit_logs.day uses). */
export const dayOf = (date = new Date()) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
/** 'yyyy-MM-dd' minus n days. */
export const dayMinus = (day, n) => { const [y, m, d] = day.split('-').map(Number); return dayOf(new Date(y, m - 1, d - n, 12)); };

const showedUp = (k) => k === 'done' || k === 'more';

/** The last `n` days (oldest first) of one person's check-ins ({ 'yyyy-MM-dd': 'done'|'more'|'rest' }) as dots: [{ day, kind | null }]. */
export const partnerDots = (days, today = dayOf(), n = BUDDY_DOTS) => {
    const map = days || {};
    return Array.from({ length: n }, (_, i) => { const day = dayMinus(today, n - 1 - i); return { day, kind: map[day] || null }; });
};

/** True when this person checked in today (a rest day is not a check-in). */
export const checkedInToday = (days, today = dayOf()) => showedUp((days || {})[today]);

/** One of my habit's log kinds -> what partners see: done | more | rest (same rule as social/rules.cjs checkinKind). */
export const checkinKind = (kind) => (kind === 'more' ? 'more' : kind === 'skip' ? 'rest' : 'done');

/** Days both I and at least one partner showed up. It never goes down: `previous` is the highest count seen before.
 *  mine: [{ day, kind }] (habit logs) or { day: kind }; others: [{ day: kind }]. Same rule as social/rules.cjs togetherDays. */
export const togetherDays = (mine, others, previous = 0) => {
    const mineMap = Array.isArray(mine) ? Object.fromEntries(mine.map((l) => [l.day, checkinKind(l.kind)])) : (mine || {});
    let n = 0;
    for (const [d, k] of Object.entries(mineMap)) if (showedUp(k) && (others || []).some((o) => o && showedUp(o[d]))) n++;
    return Math.max(Number(previous) || 0, n);
};

/** People I can invite: accepted both ways (I grow with them and they grow with me), not already in the buddy habit. */
export const mutualFriends = (lists, members = []) => {
    const followers = new Set((lists?.followers || []).map((p) => p.userId));
    const inside = new Set(members.filter((m) => m.status === 'active' || m.status === 'invited').map((m) => m.userId));
    return (lists?.following || []).filter((p) => p.status === 'accepted' && followers.has(p.userId) && !inside.has(p.userId));
};

/** Places left in a buddy habit (the cap counts active and invited people, me included). */
export const buddyRoom = (members = []) => Math.max(0, BUDDY_CAP - members.filter((m) => m.status === 'active' || m.status === 'invited').length);

/** Quiet one-liners for the panel. */
export const togetherLine = (n) => (n <= 0 ? 'No days together yet. The first one is the next time you both check in.' : n === 1 ? '1 day together' : `${n} days together`);

/* ---------- Shared goals (SOC-10) ---------- */

export const GOAL_CAP = 8;

/** Places left in a shared goal (the cap counts active and invited people, me included). */
export const goalRoom = (members = []) => Math.max(0, GOAL_CAP - members.filter((m) => m.status === 'active' || m.status === 'invited').length);
