import { SPECIES_BY_ID } from '../data/gardenSpecies.js';
import { canPlantAt, footprintTiles } from './gardenFields.js';
import { canPlaceDecor } from './gardenRelax.js';

/*
 * Shuuchuu Garden tools (GAME-8, G-C). Pure: no React, no database, no three.js. Brief: docs/phase-one/briefs/shuuchuu-garden.md section 3.
 *
 * Eight tools on keys 1..8 (the eighth, Decor, places lanterns, benches, bird baths and sprinklers, GAME-8 G-E). A tool acts on a tile (a click) or on many (a sweep: press, drag across tiles, release). checkTool says
 * whether a tool can act on one tile and, when it cannot, the gentle one-line hint to show. planSweep walks a sweep once per tile.
 * The watering can holds CAN_MAX waterings (one per plant); it is refilled at the well or the stream.
 */

export const CAN_MAX = 10;
export const clampCan = (n) => Math.max(0, Math.min(CAN_MAX, Math.floor(Number(n)) || 0));

export const TOOLS = [
    { id: 'hands', key: '1', label: 'Hands', icon: 'Hand', tip: 'Look around. Hover or click a tile or a plant for its card.' },
    { id: 'clear', key: '2', label: 'Clear', icon: 'Sickle', tip: 'Sickle: click or drag over wild land to clear it.' },
    { id: 'till', key: '3', label: 'Till', icon: 'Hoe', tip: 'Hoe: click or drag over cleared ground to till it.' },
    { id: 'compost', key: '4', label: 'Compost', icon: 'Compost', tip: 'Compost: feed tilled soil. The next plant there grows a little faster.' },
    { id: 'seeds', key: '5', label: 'Seeds', icon: 'Sprout', tip: 'Seeds: click or drag over tilled soil to plant. Trees need a free 2 by 2.' },
    { id: 'water', key: '6', label: 'Water', icon: 'WateringCan', tip: 'Watering can: click or drag over plants. Each plant uses one watering.' },
    { id: 'sun', key: '7', label: 'Sunshine', icon: 'Sun', tip: 'Sunshine: give a plant a drop, worth 3 hours of growth.' },
    { id: 'decor', key: '8', label: 'Decor', icon: 'Armchair', tip: 'Decor: pick a lantern, bench, bird bath or sprinkler, then click cleared ground. Pick one up again with Hands.' },
];
export const TOOL_IDS = TOOLS.map(t => t.id);
export const toolByKey = (key) => TOOLS.find(t => t.key === String(key)) || null;
export const SOIL_TOOLS = ['clear', 'till', 'compost'];
/** Tools that act on a plant, not on soil. */
export const PLANT_TOOLS = ['water', 'sun'];

export const NO_ROOM = 'That field is still wild. It opens as your garden grows.';

const no = (hint) => ({ ok: false, hint });
const YES = { ok: true, hint: '' };

/**
 * Can `tool` act on one tile?
 * cell: { x, z, soil, fieldOpen, locked, soilOf(x, z), occupied: Set of "x,z", plant: { id, full } | null, item: placed decor on the tile | null, itemCounts }  (plant = the plant covering the tile)
 * st:   { species, seedCount, can, sun, decor (item id), level }
 * Returns { ok, hint } (hint is '' when ok, and for the Hands tool, which never acts).
 */
export const checkTool = (tool, cell, st = {}) => {
    if (!cell || tool === 'hands') return no('');
    if (SOIL_TOOLS.includes(tool) || tool === 'seeds') {
        if (cell.locked) return no(NO_ROOM);
    }
    if (SOIL_TOOLS.includes(tool)) {
        if (cell.plant) return no('Something is growing there.');
        if (cell.item) return no('Something stands there. Pick it up with Hands first.');
        const soil = cell.soil;
        if (tool === 'clear') return soil === 'wild' ? YES : no(soil === 'cleared' ? 'Already cleared. Till it next.' : 'This ground is already worked.');
        if (tool === 'till') return soil === 'cleared' ? YES : no(soil === 'wild' ? 'Clear the land first.' : 'Already tilled.');
        return soil === 'tilled' ? YES : no(soil === 'wild' ? 'Clear the land first.' : soil === 'cleared' ? 'Till the soil first.' : 'Already rich soil.');
    }
    if (tool === 'seeds') {
        const sp = SPECIES_BY_ID[st.species];
        if (!sp) return no('Open the seed pouch and pick a seed first.');
        if (!(st.seedCount > 0)) return no(`You are out of ${sp.name.toLowerCase()} seeds.`);
        const can = canPlantAt({ x: cell.x, z: cell.z, footprint: sp.footprint, soilOf: cell.soilOf, occupied: cell.occupied, fieldOpen: cell.fieldOpen });
        return can.ok ? YES : no(`${can.reason}.`);
    }
    if (tool === 'decor') {
        if (!st.decor) return no('Open the decor box and pick something first.');
        const r = canPlaceDecor(st.decor, st.level ?? 1, { x: cell.x, z: cell.z, soil: cell.soil, fieldOpen: cell.fieldOpen, plantHere: Boolean(cell.plant), itemHere: Boolean(cell.item), countInField: cell.itemCounts });
        return r.ok ? YES : no(r.reason);
    }
    if (tool === 'water') {
        if (!cell.plant) return no('Nothing to water here.');
        if (cell.plant.full) return no('Already at its fullest. No water needed.');
        if (!(st.can > 0)) return no('The can is empty. Refill it at the well.');
        return YES;
    }
    if (tool === 'sun') {
        if (!cell.plant) return no('Nothing to give sunshine to here.');
        if (cell.plant.full) return no('Already at its fullest.');
        if (!(st.sun > 0)) return no('No sunshine right now. A focus session of 10 minutes or more brings a drop.');
        return YES;
    }
    return no('');
};

/** Add a tile to a sweep (a list of tiles in the order they were crossed) once. Returns the same list when it is already in. */
export const sweepAdd = (list, tile) => (!tile || list.some(t => t.id === tile.id) ? list : [...list, tile]);

/**
 * Walk a sweep once. tiles: tile objects { id, fieldId, x, z, plantId? } in crossing order.
 * cellOf(tile, taken) -> a cell for checkTool; `taken` is a Set of `${fieldId}|${x},${z}` already planned in this sweep (seeds).
 * Returns { act: [tile], hint, stoppedBy } where stoppedBy is 'can' | 'seeds' | 'sun' when the supply ran out, else null.
 * Seeds stop at the number of seeds you hold, watering at the can level, sunshine at the drops you hold.
 */
export const planSweep = (tool, tiles, cellOf, st = {}) => {
    const act = [];
    const seen = new Set();
    const taken = new Set();
    let can = st.can ?? 0, seeds = st.seedCount ?? 0, sun = st.sun ?? 0;
    let hint = '';
    let stoppedBy = null;
    const sp = SPECIES_BY_ID[st.species];
    for (const tile of tiles) {
        if (!tile || seen.has(tile.id)) continue;
        seen.add(tile.id);
        const plantKey = tile.plantId ? `p:${tile.plantId}` : null;
        if (plantKey) { if (seen.has(plantKey)) continue; seen.add(plantKey); }
        const res = checkTool(tool, cellOf(tile, taken), { ...st, can, seedCount: seeds, sun });
        if (!res.ok) { if (!hint) hint = res.hint; if (tool === 'water' && !(can > 0)) stoppedBy = 'can'; if (tool === 'seeds' && !(seeds > 0)) stoppedBy = 'seeds'; if (tool === 'sun' && !(sun > 0)) stoppedBy = 'sun'; continue; }
        act.push(tile);
        if (tool === 'seeds') { for (const f of footprintTiles(tile.x, tile.z, sp.footprint)) taken.add(`${tile.fieldId}|${f.x},${f.z}`); seeds--; if (seeds <= 0) { stoppedBy = 'seeds'; break; } }
        else if (tool === 'water') { can--; if (can <= 0) { stoppedBy = 'can'; break; } }
        else if (tool === 'sun') { sun--; if (sun <= 0) { stoppedBy = 'sun'; break; } }
    }
    return { act, hint: act.length ? '' : hint, stoppedBy };
};

/** The line under the pouch cards and on the toolbar for the can: "7 of 10". */
export const canText = (level) => `${clampCan(level)} of ${CAN_MAX}`;

/** "Opens at level N" for a species the garden level has not unlocked. */
export const lockedText = (level) => `Opens at level ${level}`;

/** Grow time as a person says it: "1 day", "2 days", "9 days". */
export const growText = (hours) => {
    const days = Math.round(hours / 24);
    return days <= 1 ? '1 day' : `${days} days`;
};

/** The hover card's "next" line for a plant. v is gardenLife.view(). */
export const nextLine = (v, { tool = 'hands', sun = 0, can = 0 } = {}) => {
    if (v.returned) return '';
    if (v.full) return v.waiting ? 'Waiting for room in your tank' : v.leaving ? 'It returns to essence soon' : 'It will return to essence in time';
    if (tool === 'sun' && sun > 0) return 'Click to give it a drop of sunshine';
    if (v.dry || v.thirsty) return can > 0 ? 'Next: give it a drink' : 'Next: give it a drink (refill the can at the well)';
    return 'Next: wait, it is growing';
};

/**
 * Tiles on the straight line between two tiles of one field (both ends included), so a fast drag never skips a tile.
 * Returns [{ x, z }] from a to b.
 */
export const lineTiles = (a, b) => {
    const out = [];
    let x = a.x, z = a.z;
    const dx = Math.abs(b.x - a.x), dz = Math.abs(b.z - a.z);
    const sx = a.x < b.x ? 1 : -1, sz = a.z < b.z ? 1 : -1;
    let err = dx - dz;
    for (let guard = 0; guard < 64; guard++) {
        out.push({ x, z });
        if (x === b.x && z === b.z) break;
        const e2 = 2 * err;
        if (e2 > -dz) { err -= dz; x += sx; }
        if (e2 < dx) { err += dx; z += sz; }
    }
    return out;
};
