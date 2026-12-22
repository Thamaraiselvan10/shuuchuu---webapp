import { DECOR_BY_ID } from '../data/gardenDecor.js';
import { SPECIES_BY_ID } from '../data/gardenSpecies.js';
import { FIELD_SIZE, MAP_H, MAP_W, footprintTiles, inField } from './gardenFields.js';
import { unlockedAt } from './gardenEssence.js';

/*
 * Shuuchuu Garden relax layer and level unlocks (GAME-8, G-E). Pure: no React, no database, no three.js, no WebAudio.
 * Brief: docs/phase-one/briefs/shuuchuu-garden.md sections 6 and 8.
 *
 * - Decor (lantern, sprinkler, bench, bird bath): where it may stand, the sprinkler's reach, and the daily watering plan.
 * - Wheelbarrow: a 2 x 2 brush for Clear, Till and Compost.
 * - Creatures: how many fireflies the sky allows, which full flowers get butterflies, which full trees drop leaves.
 * - Ambient sound mix by sky, the Sit and watch camera drift, and the one-minute breathe guide (in 4, hold 4, out 6).
 * Nothing here ever pays coins (CLAUDE.md rule 5).
 */

/* ---------- Decor ---------- */

export const decorRowId = (fieldId, x, z) => `d:${fieldId}:${x}:${z}`;
export const parseDecorId = (id) => {
    const m = /^d:(f\d+_\d+):(\d+):(\d+)$/.exec(String(id));
    return m ? { field_id: m[1], x: Number(m[2]), z: Number(m[3]) } : null;
};

/** Has the garden level unlocked this decor? (The sprinkler is a tool unlock, the rest are decor unlocks.) */
export const decorUnlocked = (itemId, level) => {
    const d = DECOR_BY_ID[itemId];
    if (!d) return false;
    const u = unlockedAt(level);
    return (d.from === 'tools' ? u.tools : u.decor).includes(itemId);
};
export const decorLockedText = (itemId) => (DECOR_BY_ID[itemId] ? `Opens at level ${DECOR_BY_ID[itemId].unlockLevel}` : '');

/**
 * May this decor stand on this tile? cell: { x, z, soil, fieldOpen, plantHere: bool, itemHere: bool, countInField: { [itemId]: n } }.
 * Returns { ok, reason } (reason is a gentle one-liner, '' when ok).
 */
export const canPlaceDecor = (itemId, level, cell) => {
    const d = DECOR_BY_ID[itemId];
    if (!d) return { ok: false, reason: 'Pick something to place first.' };
    if (!decorUnlocked(itemId, level)) return { ok: false, reason: `${d.name} ${decorLockedText(itemId).toLowerCase()}.` };
    if (!cell || !inField(cell.x, cell.z)) return { ok: false, reason: 'That is outside the field.' };
    if (!cell.fieldOpen) return { ok: false, reason: 'That field is still wild.' };
    if (cell.plantHere) return { ok: false, reason: 'Something is growing there.' };
    if (cell.itemHere) return { ok: false, reason: 'There is already something there. Pick it up with Hands first.' };
    if (cell.soil !== 'cleared') return { ok: false, reason: cell.soil === 'wild' ? 'Clear the land first.' : 'Decor stands on cleared ground, not on worked soil.' };
    if ((cell.countInField?.[itemId] || 0) >= d.max) return { ok: false, reason: `That field already has ${d.max === 1 ? 'one' : d.max} ${d.name.toLowerCase()}${d.max === 1 ? '' : 's'}.` };
    return { ok: true, reason: '' };
};

/* ---------- Sprinkler ---------- */

/** The tiles a sprinkler at (x, z) waters: the 3 x 3 around it, cut to the field (the sprinkler's own tile is included, it is bare ground). */
export const sprinklerTiles = (x, z) => {
    const out = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (inField(x + dx, z + dz)) out.push({ x: x + dx, z: z + dz });
    return out;
};

/**
 * Plants a day's sprinklers water. sprinklers: [{ field_id, x, z }]; plants: live rows { id, species, field_id, x, z, full_at?, returned_at? }.
 * A tree is watered when any of its four tiles is in reach. Full and returned plants are skipped. Returns [plantId] without duplicates.
 */
export const sprinklerTargets = (sprinklers, plants) => {
    const ids = new Set();
    for (const s of sprinklers) {
        const reach = new Set(sprinklerTiles(s.x, s.z).map(t => `${t.x},${t.z}`));
        for (const p of plants) {
            if (p.field_id !== s.field_id || p.returned_at || p.full_at) continue;
            const fp = SPECIES_BY_ID[p.species]?.footprint || { w: 1, d: 1 };
            if (footprintTiles(p.x, p.z, fp).some(t => reach.has(`${t.x},${t.z}`))) ids.add(p.id);
        }
    }
    return [...ids];
};

/** Local date as yyyy-mm-dd (the sprinkler's once-a-day key). */
export const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/* ---------- Wheelbarrow ---------- */

export const WHEELBARROW_LEVEL = 8;
export const BARROW_TOOLS = ['clear', 'till', 'compost'];

/** The 2 x 2 brush around a hovered tile: the hovered tile is the top-left, shifted back when it would leave the field. */
export const brushAnchor = (x, z, size = 2) => ({ x: Math.max(0, Math.min(FIELD_SIZE - size, x)), z: Math.max(0, Math.min(FIELD_SIZE - size, z)) });
export const brushTiles = (x, z, size = 2) => {
    const a = brushAnchor(x, z, size);
    return footprintTiles(a.x, a.z, { w: size, d: size });
};

/* ---------- Creatures ---------- */

/** Fireflies the sky allows: none by day, a few at dusk, many at night. */
export const fireflyCount = (skyId) => (skyId === 'night' ? 70 : skyId === 'sunset' ? 26 : 0);
export const FIREFLY_MAX = 70;
export const isDaySky = (skyId) => skyId === 'day' || skyId === 'morning';

/** Full flowers that get a butterfly by day. views: [{ row, v }] (v from gardenLife.view). At most `max`, spread out when there are many. Returns rows. */
export const butterflyPlants = (views, skyId, max = 6) => {
    if (!isDaySky(skyId)) return [];
    const list = views.filter(({ row, v }) => v.full && !row.returned_at && SPECIES_BY_ID[row.species]?.kind === 'flower').map(x => x.row).sort((a, b) => String(a.id).localeCompare(String(b.id)));
    if (list.length <= max) return list;
    const step = list.length / max;
    return Array.from({ length: max }, (_, i) => list[Math.floor(i * step)]);
};

/** Full trees that drop a few leaves (at most `max`). Returns rows. */
export const leafTrees = (views, max = 4) => views.filter(({ row, v }) => v.full && !row.returned_at && SPECIES_BY_ID[row.species]?.kind === 'tree').map(x => x.row).sort((a, b) => String(a.id).localeCompare(String(b.id))).slice(0, max);

/** Colour a falling leaf of a species takes (autumn colours for maples and the rest, petals for cherry). */
export const leafColor = (speciesId) => {
    const look = SPECIES_BY_ID[speciesId]?.look || {};
    return look.fall || look.leaf || '#d99a3d';
};

/* ---------- Ambient sound ---------- */

/**
 * What the ambience is made of at this sky: wind and the stream always, birds by day, crickets at night (a few at dusk).
 * Levels are 0..1 shares of the garden bed's volume (services/soundscapes.js scales them).
 */
export const ambientMix = (skyId) => ({
    wind: skyId === 'night' ? 0.7 : 1,
    stream: 0.8,
    birds: isDaySky(skyId) ? 1 : skyId === 'sunset' ? 0.4 : 0,
    crickets: skyId === 'night' ? 1 : skyId === 'sunset' ? 0.35 : 0,
});
export const ambientPhase = (skyId) => (skyId === 'night' ? 'night' : skyId === 'sunset' ? 'dusk' : 'day');

/* ---------- Sit and watch: the slow drift ---------- */

/**
 * The camera drift at time `t` (seconds since it started), over the open fields. box: { minX, maxX, minZ, maxZ } of open fields (map units).
 * Returns { fx, fz, look: { az, polar, zoom } }; fx and fz are fractional (the framing is linear in them), so the camera glides over the
 * fields. Every number stays inside the camera's look allowance (gardenCamera LOOK_LIMITS) and the box.
 */
export const driftAt = (t, box = { minX: 1, maxX: 1, minZ: 1, maxZ: 1 }) => {
    const midX = (box.minX + box.maxX) / 2, midZ = (box.minZ + box.maxZ) / 2;
    const rx = (box.maxX - box.minX) / 2, rz = (box.maxZ - box.minZ) / 2;
    const fx = midX + rx * Math.sin(t * 0.045) * 0.9 + 0.18 * Math.sin(t * 0.11);
    const fz = midZ + rz * Math.sin(t * 0.031 + 1.3) * 0.9 + 0.18 * Math.cos(t * 0.09);
    return {
        fx: Math.max(0, Math.min(MAP_W - 1, fx)),
        fz: Math.max(0, Math.min(MAP_H - 1, fz)),
        look: { az: 0.2 * Math.sin(t * 0.037), polar: 0.12 + 0.07 * Math.sin(t * 0.05 + 0.6), zoom: 0.8 + 0.06 * Math.sin(t * 0.027 + 2) },
    };
};

/** The bounding box of open fields (map units) for the drift. */
export const openBox = (fields) => {
    const open = fields.filter(f => f.state === 'open');
    if (!open.length) return { minX: 1, maxX: 1, minZ: 1, maxZ: 1 };
    return { minX: Math.min(...open.map(f => f.fx)), maxX: Math.max(...open.map(f => f.fx)), minZ: Math.min(...open.map(f => f.fz)), maxZ: Math.max(...open.map(f => f.fz)) };
};

/* ---------- Breathe: in 4, hold 4, out 6, for one minute ---------- */

export const BREATHE = { in: 4, hold: 4, out: 6, total: 60 };
export const BREATHE_CYCLE = BREATHE.in + BREATHE.hold + BREATHE.out;

/** Where a breathing guide is at `sec` seconds: { phase: 'in' | 'hold' | 'out' | 'done', label, size (0.55..1), left (seconds of the phase) }. */
export const breatheAt = (sec) => {
    if (sec >= BREATHE.total) return { phase: 'done', label: 'Well done', size: 0.55, left: 0 };
    const s = ((sec % BREATHE_CYCLE) + BREATHE_CYCLE) % BREATHE_CYCLE;
    const ease = (k) => 0.55 + 0.45 * (0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, k))));
    if (s < BREATHE.in) return { phase: 'in', label: 'Breathe in', size: ease(s / BREATHE.in), left: BREATHE.in - s };
    if (s < BREATHE.in + BREATHE.hold) return { phase: 'hold', label: 'Hold', size: 1, left: BREATHE.in + BREATHE.hold - s };
    const k = (s - BREATHE.in - BREATHE.hold) / BREATHE.out;
    return { phase: 'out', label: 'Breathe out', size: ease(1 - k), left: BREATHE_CYCLE - s };
};
