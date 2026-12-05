import { v4 as uuidv4 } from 'uuid';
import { dbQuery } from '../platform';
import { dayKey } from '../utils/rewardRules';
import { LAND_BY_ID, SEED_PACK } from '../data/gardenItems';
import { SUN_HOLD_MAX, SUN_MIN_MINUTES, dailySeedSpecies, summarize, tick, view, withSunshine } from '../utils/gardenGrowth';
import { isSite, nextPatchNumber, ownedBlocks, patchId } from '../utils/gardenGrid';

/*
 * Cozy garden data (GAME-2). Buying happens in rewardService.buy (coins, ledger) and then calls
 * addOwned here. This service never touches coins: the garden only hands out seeds and sunshine
 * (CLAUDE.md rule 5). Free things are keyed (starter, gift:<day>, sun:<sessionId>) so they are
 * idempotent, like the reward ledger.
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
    listPlants: () => rows('SELECT * FROM garden_plants ORDER BY planted_at ASC'),
    listLand: () => rows('SELECT * FROM garden_land ORDER BY bought_at ASC'),
    listSeeds: async () => Object.fromEntries((await rows('SELECT species, count FROM garden_seeds WHERE count > 0')).map(r => [r.species, Number(r.count)])),

    /** First visit: starter pouch (3 sunflower, 2 daisy) and one sprout already in the soil. */
    ensureStarter: () => once('starter', async () => {
        if ((await rows("SELECT key FROM garden_gifts WHERE key = 'starter'")).length) return false;
        const t = nowIso();
        await dbQuery("INSERT OR IGNORE INTO garden_gifts (key, kind, payload, created_at) VALUES ('starter', 'starter', 'pouch', ?)", [t]);
        await addSeeds('sunflower', 3);
        await addSeeds('daisy', 2);
        // A sprout (about a fifth of the way there) so the plot is never empty.
        await dbQuery(
            "INSERT OR IGNORE INTO garden_plants (id, species, x, z, planted_at, watered_at, growth_ms, last_tick) VALUES ('starter-sunflower', 'sunflower', 1, 1, ?, ?, ?, ?)",
            [t, t, Math.round(24 * 3600000 * 0.2), t]);
        if (await getMeta('garden_started') == null) await setMeta('garden_started', t);
        return true;
    }),

    getLastVisit: () => getMeta('garden_last_visit'),
    setLastVisit: (iso = nowIso()) => setMeta('garden_last_visit', iso),

    /** Plant a seed from the pouch on a free tile. */
    plant: async ({ species, x, z }) => {
        const clash = await rows('SELECT id FROM garden_plants WHERE x = ? AND z = ?', [x, z]);
        if (clash.length) throw new Error('Something is already growing there.');
        const have = await rows('SELECT count FROM garden_seeds WHERE species = ?', [species]);
        if (!(Number(have[0]?.count) > 0)) throw new Error('You are out of those seeds.');
        await dbQuery('UPDATE garden_seeds SET count = count - 1 WHERE species = ? AND count > 0', [species]);
        const t = nowIso();
        const id = uuidv4();
        // Planting waters the seed, so it starts growing right away.
        await dbQuery('INSERT INTO garden_plants (id, species, x, z, planted_at, watered_at, growth_ms, last_tick) VALUES (?, ?, ?, ?, ?, ?, 0, ?)', [id, species, x, z, t, t, t]);
        return id;
    },

    /** Water plants (one or many). Settles growth up to now first, then restarts the watering window. */
    water: async (ids) => {
        const list = await rows('SELECT * FROM garden_plants');
        const now = new Date();
        const t = now.toISOString();
        let watered = 0;
        const bloomed = [];
        for (const p of list.filter(x => ids.includes(x.id))) {
            const up = tick(p, now);
            const nowBloomed = Boolean(up.bloomed_at) && !p.bloomed_at;
            await dbQuery('UPDATE garden_plants SET growth_ms = ?, last_tick = ?, bloomed_at = ?, watered_at = ? WHERE id = ?', [up.growth_ms, t, up.bloomed_at, t, p.id]);
            watered++;
            if (nowBloomed) bloomed.push(p.id);
        }
        return { watered, bloomed };
    },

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

    /** Spend one sunshine drop on a plant: +3 hours of growth. */
    applySunshine: async (plantId) => {
        const plant = (await rows('SELECT * FROM garden_plants WHERE id = ?', [plantId]))[0];
        if (!plant) throw new Error('Pick a plant.');
        if (plant.bloomed_at) throw new Error('That one is already in bloom.');
        const drop = (await rows("SELECT key FROM garden_gifts WHERE kind = 'sun' AND payload = 'new' ORDER BY created_at ASC LIMIT 1"))[0];
        if (!drop) throw new Error('No sunshine to give right now.');
        await dbQuery("UPDATE garden_gifts SET payload = 'used' WHERE key = ? AND payload = 'new'", [drop.key]);
        const now = new Date();
        const up = tick(plant, now);
        const boosted = withSunshine({ ...plant, ...up }, now);
        await dbQuery('UPDATE garden_plants SET growth_ms = ?, last_tick = ?, bloomed_at = ? WHERE id = ?', [boosted.growth_ms, up.last_tick, boosted.bloomed_at, plantId]);
        return { bloomed: Boolean(boosted.bloomed_at) && !plant.bloomed_at };
    },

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

    /* ---------- Purchases (called by rewardService.buy) ---------- */

    /** Throws before any coins move if the purchase can't land. opts.site = { bx, bz } for land. */
    validatePurchase: async (item, opts = {}) => {
        if (item.kind !== 'land') return true;
        const land = await gardenService.listLand();
        const spec = LAND_BY_ID[item.id];
        if (!spec?.available) throw new Error('That patch opens in a later update.');
        if (land.some(l => l.patch_id.startsWith(`p${spec.n}@`))) throw new Error('You already own that patch.');
        if (spec.n !== nextPatchNumber(land)) throw new Error(spec.n > nextPatchNumber(land) ? 'Buy the earlier patch first.' : 'You already own that patch.');
        const blocks = ownedBlocks(land);
        if (!opts.site || !isSite(blocks, opts.site.bx, opts.site.bz)) throw new Error('Pick a signpost next to your garden.');
        return true;
    },

    /** Lands the purchase: seeds go in the pouch, land becomes soil. Coins were already spent. */
    addOwned: async (item, opts = {}) => {
        await gardenService.validatePurchase(item, opts);
        if (item.kind === 'seed') { await addSeeds(item.species, SEED_PACK); return; }
        const n = LAND_BY_ID[item.id].n;
        await dbQuery('INSERT OR IGNORE INTO garden_land (patch_id, bought_at) VALUES (?, ?)', [patchId(n, opts.site.bx, opts.site.bz), nowIso()]);
    },

    /* ---------- Hub status (Momentum "Your places") ---------- */

    status: async ({ showedUp = false, now = new Date() } = {}) => {
        const plants = await gardenService.listPlants();
        const started = Boolean(await getMeta('garden_started'));
        if (started) await gardenService.syncSunshine();
        const sun = started ? await gardenService.sunshineHeld() : 0;
        const gift = started ? await gardenService.giftState({ showedUp, now }) : { available: false };
        const sum = summarize(plants, now);
        const land = await gardenService.listLand();
        return { started, plants: plants.length, thirsty: sum.thirsty, next: sum.next, sun, giftReady: Boolean(gift.available), land: land.length, waiting: sum.thirsty > 0 || sun > 0 || Boolean(gift.available) };
    },
};

export { view as plantView };
