import { dbQuery } from '../platform';
import { dayKey } from '../utils/rewardRules';
import { SUN_HOLD_MAX, SUN_MIN_MINUTES, dailySeedSpecies } from '../utils/gardenLife';

/*
 * Shared garden helpers (GAME-2, trimmed in GAME-8 G-E). The Shuuchuu Garden page and its rules live in services/shuuchuuGardenService.js;
 * what stays here is what both the garden and the rest of the app read: the seed pouch, the visit clock, sunshine from focus sessions
 * (SessionEnd asks sunshineForSession) and the daily seed gift. This service never touches coins (CLAUDE.md rule 5). Free things are keyed
 * (starter, gift:<day>, sun:<sessionId>) so they are idempotent, like the reward ledger.
 */

const nowIso = () => new Date().toISOString();
const parseJSON = (s, f) => { try { return s ? JSON.parse(s) : f; } catch { return f; } };
const rows = async (sql, params) => (await dbQuery(sql, params)) || [];

const getMeta = async (k, f = null) => { const r = await rows('SELECT value FROM reward_meta WHERE key = ?', [k]); return r[0] ? parseJSON(r[0].value, f) : f; };
const setMeta = (k, v) => dbQuery('INSERT OR REPLACE INTO reward_meta (key, value) VALUES (?, ?)', [k, JSON.stringify(v)]);

/** Run one task per key at a time, so React StrictMode or two screens can't claim a gift twice. */
const flights = new Map();
const once = (k, fn) => {
    if (flights.has(k)) return flights.get(k);
    const p = Promise.resolve().then(fn).finally(() => flights.delete(k));
    flights.set(k, p);
    return p;
};

const addSeeds = async (species, n) => {
    await dbQuery('INSERT OR IGNORE INTO garden_seeds (species, count) VALUES (?, 0)', [species]);
    await dbQuery('UPDATE garden_seeds SET count = count + ? WHERE species = ?', [n, species]);
};

export const gardenService = {
    listSeeds: async () => Object.fromEntries((await rows('SELECT species, count FROM garden_seeds WHERE count > 0')).map(r => [r.species, Number(r.count)])),

    getLastVisit: () => getMeta('garden_last_visit'),
    setLastVisit: (iso = nowIso()) => setMeta('garden_last_visit', iso),

    /* ---------- Sunshine (focus session -> drop) ---------- */

    /** Turn finished focus sessions of 10+ minutes into sunshine drops (one per session, hold up to 6). */
    syncSunshine: () => once('sun', async () => {
        const started = await getMeta('garden_started');
        if (!started) return 0;
        const from = new Date(started); from.setHours(0, 0, 0, 0);
        const week = new Date(Date.now() - 7 * 86400000);
        const since = (from > week ? from : week).toISOString();
        const sessions = await rows(
            "SELECT id, start_at, duration_minutes FROM pomodoro_sessions WHERE (type = 'focus' OR type IS NULL) AND start_at >= ? ORDER BY start_at ASC", [since]);
        let held = Number((await rows("SELECT COUNT(*) AS n FROM garden_gifts WHERE kind = 'sun' AND payload = 'new'"))[0]?.n) || 0;
        let added = 0;
        for (const s of sessions) {
            if (held >= SUN_HOLD_MAX) break;
            if ((Number(s.duration_minutes) || 0) < SUN_MIN_MINUTES) continue;
            const k = `sun:${s.id}`;
            if ((await rows('SELECT key FROM garden_gifts WHERE key = ?', [k])).length) continue;
            await dbQuery("INSERT OR IGNORE INTO garden_gifts (key, kind, payload, created_at) VALUES (?, 'sun', 'new', ?)", [k, nowIso()]);
            held++; added++;
        }
        return added;
    }),

    /** Did this focus session earn a drop of sunshine? False until the garden has started (10+ minute rule lives in syncSunshine). */
    sunshineForSession: async (sessionId) => {
        if (!sessionId || !(await getMeta('garden_started'))) return false;
        await gardenService.syncSunshine();
        return (await rows('SELECT key FROM garden_gifts WHERE key = ?', [`sun:${sessionId}`])).length > 0;
    },

    sunshineHeld: async () => Number((await rows("SELECT COUNT(*) AS n FROM garden_gifts WHERE kind = 'sun' AND payload = 'new'"))[0]?.n) || 0,

    /* ---------- Daily seed gift ---------- */

    /** { available, claimed, species } for today. showedUp comes from rewardService.hasShownUpToday(). */
    giftState: async ({ showedUp, now = new Date() }) => {
        const day = dayKey(now);
        const row = (await rows('SELECT payload FROM garden_gifts WHERE key = ?', [`gift:${day}`]))[0];
        return { claimed: Boolean(row), available: Boolean(showedUp) && !row, species: row?.payload || dailySeedSpecies(day), day };
    },

    /** One common seed, on a day you showed up. Does not stack; a missed day loses nothing. */
    claimDailyGift: ({ showedUp, now = new Date() }) => once('gift', async () => {
        if (!showedUp) return null;
        const day = dayKey(now);
        const k = `gift:${day}`;
        if ((await rows('SELECT key FROM garden_gifts WHERE key = ?', [k])).length) return null;
        const species = dailySeedSpecies(day);
        await dbQuery("INSERT OR IGNORE INTO garden_gifts (key, kind, payload, created_at) VALUES (?, 'gift', ?, ?)", [k, species, nowIso()]);
        await addSeeds(species, 1);
        return { species };
    }),

};
