import { v4 as uuidv4 } from 'uuid';
import { dbQuery } from '../platform';
import { gardenService } from './gardenService';
import { SEED_PACK, SPECIES_BY_ID, kindOf } from '../data/gardenSpecies';
import {
    CENTRE_ID, FIELD_SIZE, OPEN_ORDER, allFields, canPlantAt, clearStep, fieldId, fieldTiles, footprintTiles, inField, occupiedTiles, parseTileId, tileId,
} from '../utils/gardenFields';
import { COMPOST_BONUS, RICH, SEEDS_BACK, SUN_HOLD_MAX, nextSoil, planReturns, plantVariantFor, summarize, tick, view, withSunshine, essenceOf } from '../utils/gardenLife';
import {
    capacityAt, clampLevel, fieldUnlocked, levelNeeded, pour as pourRules, roomLeft, speciesUnlocked, tankAmount, canPour, fillRatio, unlockedAt, unlocksAt, returnRow,
} from '../utils/gardenEssence';
import { ownedBlocks, BLOCK } from '../utils/gardenGrid';
import { CAN_MAX, clampCan } from '../utils/gardenTools';
import { canPlaceDecor, decorRowId, localDay, parseDecorId, sprinklerTargets } from '../utils/gardenRelax';
import { DECOR_BY_ID } from '../data/gardenDecor';

/*
 * Shuuchuu Garden data (GAME-8, G-A). Brief: docs/phase-one/briefs/shuuchuu-garden.md. Rules live in utils/gardenFields.js,
 * gardenLife.js and gardenEssence.js (pure); this file only reads and writes through the platform layer.
 *
 * The garden is free (decision Q-2): nothing here charges or pays coins, and reward_ledger is never touched (CLAUDE.md rule 5).
 * Essence is a separate ledger (garden_essence). Free seeds are keyed rows in garden_gifts (starter, gift:<day>, sun:<sessionId>,
 * unlock:<species>, seed:<plantId>), so every one is idempotent. Everything here syncs through the normal triggers (SYNC_TABLES).
 *
 * The old plot and patches move in on the first ensureReady() (migration flag garden_meta 'migrated_v1'). Until then the old page
 * keeps reading global tile coordinates; after it, garden_plants.x/z are local to field_id. Only the new page may call ensureReady.
 */

const nowIso = () => new Date().toISOString();
const EPOCH = '1970-01-01T00:00:00.000Z'; // seed rows made on a fresh device lose to any real edit made elsewhere
const parseJSON = (s, f) => { try { return s == null ? f : JSON.parse(s); } catch { return f; } };
const rows = async (sql, params) => (await dbQuery(sql, params)) || [];

const getMeta = async (k, f = null) => { const r = await rows('SELECT value FROM garden_meta WHERE key = ?', [k]); return r[0] ? parseJSON(r[0].value, f) : f; };
const setMeta = (k, v) => dbQuery('INSERT OR REPLACE INTO garden_meta (key, value) VALUES (?, ?)', [k, JSON.stringify(v)]);

/** Run one task per key at a time, so React StrictMode or two screens can't do the same thing twice. */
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
/** A free seed grant that can only land once per key. Returns true when it landed now. */
const grantOnce = async (key, kind, species, n) => {
    if ((await rows('SELECT key FROM garden_gifts WHERE key = ?', [key])).length) return false;
    await dbQuery('INSERT OR IGNORE INTO garden_gifts (key, kind, payload, created_at) VALUES (?, ?, ?, ?)', [key, kind, species, nowIso()]);
    await addSeeds(species, n);
    return true;
};

const footprintOfPlant = (p) => SPECIES_BY_ID[p.species]?.footprint || { w: 1, d: 1 };

/* ---------- The map ---------- */

/** Fresh centre field: all cleared, with a ready 3 x 3 of tilled soil in the middle. */
const freshCentreSoil = (x, z) => (x >= 1 && x <= 3 && z >= 1 && z <= 3 ? 'tilled' : 'cleared');

const insertFieldsAndTiles = async () => {
    const have = Number((await rows('SELECT COUNT(*) AS n FROM garden_fields'))[0]?.n) || 0;
    if (have >= 9) return false;
    const fields = allFields();
    await dbQuery(
        `INSERT OR IGNORE INTO garden_fields (id, fx, fz, state, opened_at, updated_at) VALUES ${fields.map(() => '(?, ?, ?, ?, ?, ?)').join(', ')}`,
        fields.flatMap(f => [f.id, f.fx, f.fz, f.id === CENTRE_ID ? 'open' : 'wild', f.id === CENTRE_ID ? EPOCH : null, EPOCH]));
    const tiles = fields.flatMap(f => fieldTiles(f.fx, f.fz, f.id === CENTRE_ID ? freshCentreSoil : () => 'wild'));
    await dbQuery(
        `INSERT OR IGNORE INTO garden_tiles (id, field_id, x, z, soil, wild_kind, updated_at) VALUES ${tiles.map(() => '(?, ?, ?, ?, ?, ?, ?)').join(', ')}`,
        tiles.flatMap(t => [t.id, t.field_id, t.x, t.z, t.soil, t.wild_kind, EPOCH]));
    return true;
};

/** First visit on a fresh garden: starter pouch (3 sunflower, 2 daisy) and one sprout in the middle tile. */
const freshStart = async () => {
    const t = nowIso();
    if (!(await rows("SELECT key FROM garden_gifts WHERE key = 'starter'")).length) {
        await dbQuery("INSERT OR IGNORE INTO garden_gifts (key, kind, payload, created_at) VALUES ('starter', 'starter', 'pouch', ?)", [t]);
        await addSeeds('sunflower', 3);
        await addSeeds('daisy', 2);
        const sf = SPECIES_BY_ID.sunflower;
        await dbQuery(
            `INSERT OR IGNORE INTO garden_plants (id, species, x, z, planted_at, watered_at, growth_ms, last_tick, kind, field_id, essence)
             VALUES ('starter-sunflower', 'sunflower', 2, 2, ?, ?, ?, ?, 'flower', ?, ?)`,
            [t, t, Math.round(sf.growHours * 3600000 * 0.2), t, CENTRE_ID, sf.essence]);
    }
    const started = await rows("SELECT value FROM reward_meta WHERE key = 'garden_started'");
    if (!started.length) await dbQuery("INSERT OR REPLACE INTO reward_meta (key, value) VALUES ('garden_started', ?)", [JSON.stringify(t)]);
};

/** Does this device hold an older (Cozy) garden that has not moved in yet? */
const hasOldGarden = async () => (await rows('SELECT id FROM garden_plants WHERE field_id IS NULL LIMIT 1')).length > 0
    || (await rows('SELECT patch_id FROM garden_land LIMIT 1')).length > 0
    || (await rows("SELECT key FROM garden_gifts WHERE key = 'starter'")).length > 0;

const blockOf = (v) => Math.floor(v / BLOCK);

/**
 * The old garden moves in (decision in the brief, section 7). Plot block (0,0) becomes the centre field, each bought patch the
 * field on the same side (a patch too far out takes the next free neighbour). Old 4 x 4 blocks fill the top-left of a 5 x 5 field.
 * Existing plants keep growing (growth_ms is kept) and get field_id and kind; blooms that are already open start their full
 * window now, on this first run. Seeds are kept as they are. Level starts where the old garden's species and patches need it.
 */
const migrateOld = async () => {
    const plants = await rows('SELECT * FROM garden_plants WHERE field_id IS NULL');
    const land = await rows('SELECT * FROM garden_land ORDER BY bought_at ASC');
    const seeds = await gardenService.listSeeds();
    const t = nowIso();
    // block -> field
    const blocks = ownedBlocks(land);
    const taken = new Set([CENTRE_ID]);
    const byBlock = new Map([['0,0', CENTRE_ID]]);
    const spare = () => OPEN_ORDER.find(f => !taken.has(f.id))?.id || null;
    for (const b of blocks) {
        const k = `${b.bx},${b.bz}`;
        if (byBlock.has(k)) continue;
        const direct = Math.abs(b.bx) <= 1 && Math.abs(b.bz) <= 1 ? fieldId(1 + b.bx, 1 + b.bz) : null;
        const f = direct && !taken.has(direct) ? direct : spare();
        if (f) { byBlock.set(k, f); taken.add(f); }
    }
    // open the mapped fields: the old block is tilled soil, the rest of the 5 x 5 is cleared
    for (const f of taken) {
        await dbQuery('UPDATE garden_fields SET state = ?, opened_at = ? WHERE id = ? AND state <> ?', ['open', t, f, 'open']);
        await dbQuery("UPDATE garden_tiles SET soil = CASE WHEN x < ? AND z < ? THEN 'tilled' ELSE 'cleared' END WHERE field_id = ?", [BLOCK, BLOCK, f]);
    }
    // plants
    for (const p of plants) {
        const bx = blockOf(p.x);
        const bz = blockOf(p.z);
        const fid = byBlock.get(`${bx},${bz}`) || CENTRE_ID;
        const lx = Math.max(0, Math.min(FIELD_SIZE - 1, p.x - bx * BLOCK));
        const lz = Math.max(0, Math.min(FIELD_SIZE - 1, p.z - bz * BLOCK));
        const sp = SPECIES_BY_ID[p.species];
        const bloomed = Boolean(p.bloomed_at);
        await dbQuery(
            'UPDATE garden_plants SET field_id = ?, x = ?, z = ?, kind = ?, essence = ?, full_at = ?, bloomed_at = ? WHERE id = ?',
            [fid, lx, lz, kindOf(p.species), sp ? sp.essence : 6, bloomed ? t : null, bloomed ? t : null, p.id]);
        await dbQuery("UPDATE garden_tiles SET soil = 'tilled' WHERE id = ? AND soil <> 'tilled' AND soil <> 'rich'", [tileId(fid, lx, lz)]);
    }
    const speciesSeen = new Set([...Object.keys(seeds), ...plants.map(p => p.species)]);
    await setMeta('level_base', levelNeeded({ species: [...speciesSeen], openFields: Math.max(0, taken.size - 1) }));
};

/* ---------- Level and tank ---------- */

const ledger = () => rows('SELECT id, amount, kind, created_at FROM garden_essence');

const levelFrom = async (rowsIn) => {
    const base = Number(await getMeta('level_base', 1)) || 1;
    const top = rowsIn.filter(r => String(r.id).startsWith('pour:')).reduce((m, r) => Math.max(m, Number(String(r.id).slice(5)) || 0), 0);
    return clampLevel(Math.max(base, top));
};

const livePlants = () => rows('SELECT * FROM garden_plants WHERE field_id IS NOT NULL AND returned_at IS NULL ORDER BY planted_at ASC');

const settle = async (p, now) => {
    const up = tick(p, now);
    const changed = up.growth_ms !== Number(p.growth_ms) || (up.full_at || null) !== (p.full_at || null) || up.last_tick !== p.last_tick;
    if (changed) await dbQuery('UPDATE garden_plants SET growth_ms = ?, last_tick = ?, full_at = ?, bloomed_at = ? WHERE id = ?', [up.growth_ms, up.last_tick, up.full_at, up.bloomed_at, p.id]);
    return { ...p, ...up };
};

export const shuuchuuGardenService = {
    /** Make sure the map exists and the old garden has moved in. Safe to call on every visit. Returns true the first time it migrates. */
    ensureReady: () => once('ready', async () => {
        const fresh = await insertFieldsAndTiles();
        if (await getMeta('migrated_v1')) return false;
        const oldData = await hasOldGarden();
        if (oldData) await migrateOld(); else { await freshStart(); }
        await setMeta('migrated_v1', { at: nowIso(), fresh: Boolean(fresh && !oldData) });
        return Boolean(oldData);
    }),

    /* ---------- Reads ---------- */

    listFields: () => rows('SELECT * FROM garden_fields ORDER BY fz ASC, fx ASC'),
    listTiles: (fieldIdText) => (fieldIdText
        ? rows('SELECT * FROM garden_tiles WHERE field_id = ? ORDER BY z ASC, x ASC', [fieldIdText])
        : rows('SELECT * FROM garden_tiles ORDER BY field_id ASC, z ASC, x ASC')),
    /** Plants still in the garden (not returned yet). Optional field filter. */
    listPlants: async (fieldIdText) => (await livePlants()).filter(p => !fieldIdText || p.field_id === fieldIdText),
    listSeeds: () => gardenService.listSeeds(),
    getLastVisit: () => gardenService.getLastVisit(),
    setLastVisit: (iso) => gardenService.setLastVisit(iso),

    /** { level, capacity, amount, room, ratio, canPour, waiting, unlocked } */
    tank: async ({ now = new Date() } = {}) => {
        const led = await ledger();
        const level = await levelFrom(led);
        const capacity = capacityAt(level);
        const amount = tankAmount(led);
        const plan = planReturns(await livePlants(), now, roomLeft(amount, capacity));
        return {
            level, capacity, amount, room: roomLeft(amount, capacity), ratio: fillRatio(amount, capacity),
            canPour: canPour({ amount, level, waiting: plan.waiting.length }), waiting: plan.waiting.length, unlocked: unlockedAt(level),
        };
    },
    level: async () => levelFrom(await ledger()),
    /** Clears each stump has taken so far: { [tileId]: n } (garden_meta rows hits:<tileId>). */
    stumpHits: async () => Object.fromEntries((await rows("SELECT key, value FROM garden_meta WHERE key LIKE 'hits:%'")).map(r => [r.key.slice(5), Number(parseJSON(r.value, 0)) || 0])),

    /* ---------- Land: clear, till, compost ---------- */

    /**
     * Use a soil tool on tiles. action: 'clear' | 'till' | 'compost'. tileIds can be one id or many (a drag sweep).
     * Tiles it does not apply to are skipped. Throws a gentle message only when nothing could change.
     * Clearing a tile of an unlocked wild field opens that field. A stump takes three clears: the first two only count (hit: [{ id, hits, left }]). Returns { changed: [tileId], hit, skipped: n }.
     */
    useTool: async (action, tileIds) => {
        if (!['clear', 'till', 'compost'].includes(action)) throw new Error('Pick a tool first.');
        const ids = [].concat(tileIds).filter(Boolean);
        const led = await ledger();
        const level = await levelFrom(led);
        const fields = new Map((await rows('SELECT * FROM garden_fields')).map(f => [f.id, f]));
        const plants = await livePlants();
        const items = await shuuchuuGardenService.listItems();
        const changed = [];
        const hit = [];
        let skipped = 0;
        let reason = '';
        for (const id of ids) {
            const pt = parseTileId(id);
            const tile = pt ? (await rows('SELECT * FROM garden_tiles WHERE id = ?', [id]))[0] : null;
            const field = tile ? fields.get(tile.field_id) : null;
            if (!tile || !field) { skipped++; continue; }
            if (field.state !== 'open' && !fieldUnlocked(field.id, level)) { skipped++; reason = 'That field is still wild. It opens as your garden grows.'; continue; }
            const occ = occupiedTiles(plants.filter(p => p.field_id === tile.field_id), footprintOfPlant);
            if (occ.has(`${tile.x},${tile.z}`)) { skipped++; reason = 'Something is growing there.'; continue; }
            if (items.some(i => i.field_id === tile.field_id && i.x === tile.x && i.z === tile.z)) { skipped++; reason = 'Something stands there. Pick it up with Hands first.'; continue; }
            const next = nextSoil(tile.soil, action);
            if (!next) { skipped++; continue; }
            if (action === 'clear' && tile.wild_kind === 'stump') { // a stump takes a few clears (brief section 3): each one counts
                const step = clearStep('stump', Number(await getMeta(`hits:${id}`, 0)) || 0);
                if (!step.cleared) { await setMeta(`hits:${id}`, step.hits); hit.push({ id, hits: step.hits, left: step.left }); continue; }
                await dbQuery('DELETE FROM garden_meta WHERE key = ?', [`hits:${id}`]);
            }
            await dbQuery('UPDATE garden_tiles SET soil = ? WHERE id = ?', [next, id]);
            changed.push(id);
            if (field.state !== 'open') {
                await dbQuery("UPDATE garden_fields SET state = 'open', opened_at = ? WHERE id = ?", [nowIso(), field.id]);
                field.state = 'open';
            }
        }
        if (!changed.length && !hit.length && reason) throw new Error(reason);
        return { changed, hit, skipped };
    },
    clearTile: (id) => shuuchuuGardenService.useTool('clear', id),
    tillTile: (id) => shuuchuuGardenService.useTool('till', id),
    compostTile: (id) => shuuchuuGardenService.useTool('compost', id),

    /** Open an unlocked wild field with one click (the level allows it; no coins). */
    openField: async (id) => {
        const field = (await rows('SELECT * FROM garden_fields WHERE id = ?', [id]))[0];
        if (!field) throw new Error('There is no such field.');
        if (field.state === 'open') return field;
        if (!fieldUnlocked(id, await shuuchuuGardenService.level())) throw new Error('That field opens at a higher garden level.');
        await dbQuery("UPDATE garden_fields SET state = 'open', opened_at = ? WHERE id = ?", [nowIso(), id]);
        return { ...field, state: 'open' };
    },

    /* ---------- Planting and care ---------- */

    /** Plant a seed from the pouch. A tree covers 2 x 2 tiles anchored on (x, z). Returns the new plant id. */
    plant: async ({ species, fieldId: fid, x, z }) => {
        const sp = SPECIES_BY_ID[species];
        if (!sp) throw new Error('Pick a seed first.');
        const level = await shuuchuuGardenService.level();
        if (!speciesUnlocked(species, level)) throw new Error('That seed is not unlocked yet.');
        const field = (await rows('SELECT * FROM garden_fields WHERE id = ?', [fid]))[0];
        if (!field || !inField(x, z)) throw new Error('Pick a tile.');
        const tiles = new Map((await rows('SELECT * FROM garden_tiles WHERE field_id = ?', [fid])).map(t => [`${t.x},${t.z}`, t]));
        const occupied = occupiedTiles((await livePlants()).filter(p => p.field_id === fid), footprintOfPlant);
        const can = canPlantAt({ x, z, footprint: sp.footprint, soilOf: (tx, tz) => tiles.get(`${tx},${tz}`)?.soil || 'wild', occupied, fieldOpen: field.state === 'open' });
        if (!can.ok) throw new Error(`${can.reason}.`);
        const have = await rows('SELECT count FROM garden_seeds WHERE species = ?', [species]);
        if (!(Number(have[0]?.count) > 0)) throw new Error('You are out of those seeds.');
        await dbQuery('UPDATE garden_seeds SET count = count - 1 WHERE species = ? AND count > 0', [species]);
        const foot = footprintTiles(x, z, sp.footprint);
        const variant = plantVariantFor(foot.map(f => tiles.get(`${f.x},${f.z}`)?.soil));
        const t = nowIso();
        const id = uuidv4();
        // Planting waters the seed, so it starts growing right away.
        await dbQuery(
            'INSERT INTO garden_plants (id, species, x, z, planted_at, watered_at, growth_ms, last_tick, kind, field_id, essence, variant) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)',
            [id, species, x, z, t, t, t, sp.kind, fid, sp.essence, variant]);
        for (const f of foot) { // the compost goes into the plant
            const tl = tiles.get(`${f.x},${f.z}`);
            const next = tl ? nextSoil(tl.soil, 'plant') : null;
            if (next && next !== tl.soil) await dbQuery('UPDATE garden_tiles SET soil = ? WHERE id = ?', [next, tl.id]);
        }
        return id;
    },

    /** Water plants (one or many). Settles growth up to now first, then restarts the watering window. */
    water: async (ids) => {
        const now = new Date();
        const t = now.toISOString();
        let watered = 0;
        const full = [];
        for (const p of (await livePlants()).filter(x => ids.includes(x.id))) {
            const up = tick(p, now);
            const nowFull = Boolean(up.full_at) && !p.full_at;
            await dbQuery('UPDATE garden_plants SET growth_ms = ?, last_tick = ?, full_at = ?, bloomed_at = ?, watered_at = ? WHERE id = ?', [up.growth_ms, t, up.full_at, up.bloomed_at, t, p.id]);
            watered++;
            if (nowFull) full.push(p.id);
        }
        return { watered, full };
    },

    /* ---------- Watering can (G-C): garden_meta 'can_level', full (CAN_MAX) until it is first used ---------- */

    canLevel: async () => clampCan(await getMeta('can_level', CAN_MAX)),
    /** Use n waterings from the can. Returns the new level. */
    useCan: async (n = 1) => {
        const left = clampCan(clampCan(await getMeta('can_level', CAN_MAX)) - Math.max(0, Math.floor(n)));
        await setMeta('can_level', left);
        return left;
    },
    /** Fill the can at the well or the stream. Returns the new level. */
    refillCan: async () => { await setMeta('can_level', CAN_MAX); return CAN_MAX; },

    /** Spend one sunshine drop on a plant: +3 hours of growth. */
    applySunshine: async (plantId) => {
        const plant = (await rows('SELECT * FROM garden_plants WHERE id = ?', [plantId]))[0];
        if (!plant || plant.returned_at) throw new Error('Pick a plant.');
        const now = new Date();
        const settled = tick(plant, now);
        if (settled.full_at) throw new Error('That one is already full.');
        const drop = (await rows("SELECT key FROM garden_gifts WHERE kind = 'sun' AND payload = 'new' ORDER BY created_at ASC LIMIT 1"))[0];
        if (!drop) throw new Error('No sunshine to give right now.');
        await dbQuery("UPDATE garden_gifts SET payload = 'used' WHERE key = ? AND payload = 'new'", [drop.key]);
        const boosted = withSunshine({ ...plant, ...settled }, now);
        await dbQuery('UPDATE garden_plants SET growth_ms = ?, last_tick = ?, full_at = ?, bloomed_at = ? WHERE id = ?', [boosted.growth_ms, settled.last_tick, boosted.full_at, boosted.bloomed_at, plantId]);
        return { full: Boolean(boosted.full_at) };
    },
    syncSunshine: () => gardenService.syncSunshine(),
    sunshineHeld: () => gardenService.sunshineHeld(),
    sunshineForSession: (id) => gardenService.sunshineForSession(id),
    giftState: (opts) => gardenService.giftState(opts),
    claimDailyGift: (opts) => gardenService.claimDailyGift(opts),

    /* ---------- Decor (G-E): lantern, bench, bird bath and the sprinkler, one per tile, in garden_items (id d:<field>:<x>:<z>) ---------- */

    /** Placed decor: [{ id, item_id, field_id, x, z }]. Picked-up items stay in the table with placed = 0 (so the removal syncs). */
    listItems: async () => (await rows("SELECT id, item_id, x, z FROM garden_items WHERE placed = 1 AND id LIKE 'd:%'"))
        .map(r => ({ ...r, field_id: parseDecorId(r.id)?.field_id || null })).filter(r => r.field_id && DECOR_BY_ID[r.item_id]),

    /** Put decor on a cleared tile. Throws a gentle message when it cannot stand there. Returns the row id. */
    placeItem: async ({ itemId, fieldId: fid, x, z }) => {
        const level = await shuuchuuGardenService.level();
        const field = (await rows('SELECT * FROM garden_fields WHERE id = ?', [fid]))[0];
        const tile = (await rows('SELECT * FROM garden_tiles WHERE id = ?', [tileId(fid, x, z)]))[0];
        const plants = await livePlants();
        const items = await shuuchuuGardenService.listItems();
        const inThisField = items.filter(i => i.field_id === fid);
        const countInField = {};
        for (const i of inThisField) countInField[i.item_id] = (countInField[i.item_id] || 0) + 1;
        const can = canPlaceDecor(itemId, level, {
            x, z, soil: tile?.soil, fieldOpen: field?.state === 'open',
            plantHere: occupiedTiles(plants.filter(p => p.field_id === fid), footprintOfPlant).has(`${x},${z}`),
            itemHere: inThisField.some(i => i.x === x && i.z === z), countInField,
        });
        if (!can.ok) throw new Error(can.reason);
        const id = decorRowId(fid, x, z);
        const t = nowIso();
        await dbQuery('INSERT OR REPLACE INTO garden_items (id, item_id, placed, x, z, rot, created_at) VALUES (?, ?, 1, ?, ?, 0, ?)', [id, itemId, x, z, t]);
        return id;
    },

    /** Pick decor up again (Hands). */
    removeItem: async (id) => {
        await dbQuery('UPDATE garden_items SET placed = 0 WHERE id = ?', [id]);
    },

    /**
     * The sprinklers water the plants around them once a day, with no can. Runs on open, every minute while the garden is open and when
     * Momentum reads the status. Keyed by the local day in garden_meta 'sprinkler_day'. Returns the ids it watered ([] when nothing to do).
     */
    runSprinklers: ({ now = new Date() } = {}) => once('sprinkle', async () => {
        const day = localDay(now);
        const sprinklers = (await shuuchuuGardenService.listItems()).filter(i => i.item_id === 'sprinkler');
        if (!sprinklers.length || (await getMeta('sprinkler_day')) === day) return [];
        const ids = sprinklerTargets(sprinklers, await livePlants());
        if (ids.length) await shuuchuuGardenService.water(ids);
        await setMeta('sprinkler_day', day);
        return ids;
    }),

    /* ---------- Returns: a full plant gives its essence back ---------- */

    /**
     * Return every plant whose full window is over and whose essence fits in the tank (the rest wait, still full). Idempotent: each
     * return is the ledger row `return:<plantId>` and a plant already returned is skipped. Each return also gives one seed back
     * (key seed:<plantId>). The tile(s) under it go back to cleared. Sprinklers run first (once a day). Returns { returned: [{ id, species, essence, kind }], waiting: [ids], sprinkled: [plantIds], tank }.
     */
    processReturns: ({ now = new Date() } = {}) => once('returns', async () => {
        const sprinkled = await shuuchuuGardenService.runSprinklers({ now }).catch(() => []);
        const led = await ledger();
        const level = await levelFrom(led);
        const settled = [];
        for (const p of await livePlants()) settled.push(await settle(p, now));
        const plan = planReturns(settled, now, roomLeft(tankAmount(led), capacityAt(level)));
        const returned = [];
        const t = now.toISOString();
        const known = new Set(led.map(r => r.id));
        for (const r of plan.returning) {
            const p = settled.find(x => x.id === r.id);
            const row = returnRow(p, r.essence, t);
            if (!known.has(row.id)) await dbQuery('INSERT OR IGNORE INTO garden_essence (id, amount, kind, created_at) VALUES (?, ?, ?, ?)', [row.id, row.amount, row.kind, row.created_at]);
            await dbQuery('UPDATE garden_plants SET returned_at = ? WHERE id = ? AND returned_at IS NULL', [t, p.id]);
            const foot = footprintTiles(p.x, p.z, footprintOfPlant(p));
            for (const f of foot) await dbQuery("UPDATE garden_tiles SET soil = 'cleared' WHERE id = ? AND soil <> 'wild'", [tileId(p.field_id, f.x, f.z)]);
            const kind = kindOf(p.species);
            await grantOnce(`seed:${p.id}`, 'seedback', p.species, SEEDS_BACK[kind] || 1);
            returned.push({ id: p.id, species: p.species, essence: r.essence, kind, field_id: p.field_id, x: p.x, z: p.z });
        }
        return { returned, waiting: plan.waiting, sprinkled, tank: await shuuchuuGardenService.tank({ now }) };
    }),

    /**
     * Pour the tank into the shrine: the garden goes up one level, the tank empties and the capacity grows.
     * Grants the newly unlocked seeds (one pack each, once). Returns { level, capacity, unlocks, seeds: [speciesId] } or throws.
     */
    pour: () => once('pour', async () => {
        const led = await ledger();
        const level = await levelFrom(led);
        const amount = tankAmount(led);
        const plan = planReturns(await livePlants(), new Date(), roomLeft(amount, capacityAt(level)));
        const r = pourRules({ amount, level, waiting: plan.waiting.length });
        if (!r) throw new Error('The tank is not full yet.');
        await dbQuery('INSERT OR IGNORE INTO garden_essence (id, amount, kind, created_at) VALUES (?, ?, ?, ?)', [r.row.id, r.row.amount, r.row.kind, r.row.created_at]);
        const seeds = [];
        for (const id of unlocksAt(r.level).species) if (await grantOnce(`unlock:${id}`, 'unlock', id, SEED_PACK)) seeds.push(id);
        return { level: r.level, capacity: r.capacity, unlocks: r.unlocks, seeds };
    }),

    /* ---------- Hub status (Momentum "Your places" and the sidebar dot) ---------- */

    /**
     * { started, plants, thirsty, full, waitingToReturn, next, sun, giftReady, level, tank { amount, capacity, ratio, canPour }, fieldReady, waiting }.
     * waiting is the quiet "something is waiting" flag: thirsty plants, a full tank, a field ready to open, sunshine or the daily seed.
     */
    status: async ({ showedUp = false, now = new Date() } = {}) => {
        // Someone who never opened the garden keeps a quiet card: reading the status must not create the garden or hand out the starter pouch.
        if (!(await getMeta('migrated_v1')) && !(await hasOldGarden())) {
            return { started: false, plants: 0, thirsty: 0, full: 0, waitingToReturn: 0, next: null, sun: 0, giftReady: false, level: 1, tank: { amount: 0, capacity: capacityAt(1), ratio: 0, canPour: false }, fieldReady: false, waiting: false };
        }
        await shuuchuuGardenService.ensureReady();
        await shuuchuuGardenService.runSprinklers({ now }).catch(() => []);
        await gardenService.syncSunshine();
        const [plants, tank, sun, gift, fields] = await Promise.all([
            livePlants(), shuuchuuGardenService.tank({ now }), gardenService.sunshineHeld(), gardenService.giftState({ showedUp, now }), rows('SELECT id, state FROM garden_fields'),
        ]);
        const sum = summarize(plants, now, tank.room);
        const fieldReady = fields.some(f => f.state !== 'open' && fieldUnlocked(f.id, tank.level));
        return {
            started: true, plants: plants.length, thirsty: sum.thirsty, full: sum.full, waitingToReturn: sum.waiting, next: sum.next, sun,
            giftReady: Boolean(gift.available), level: tank.level, tank: { amount: tank.amount, capacity: tank.capacity, ratio: tank.ratio, canPour: tank.canPour },
            fieldReady, waiting: sum.thirsty > 0 || sun > 0 || Boolean(gift.available) || tank.canPour || fieldReady,
        };
    },
};

export { view as plantView, COMPOST_BONUS, RICH, SUN_HOLD_MAX, essenceOf };
