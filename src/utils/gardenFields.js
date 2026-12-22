/*
 * Shuuchuu Garden map rules (GAME-8, G-A). Pure: no React, no database, no three.js.
 *
 * The garden is a 3 x 3 map of fields. Each field is 5 x 5 tiles. A field is addressed by (fx, fz) with fx, fz in 0..2,
 * id `f<fx>_<fz>`. The centre field is f1_1. A tile is addressed by (field, x, z) with x, z in 0..4 (local to its field),
 * id `<fieldId>:<x>:<z>`. z grows toward the viewer, x grows to the right.
 *
 * World space: field (fx, fz) has its centre at ((fx - 1) * FIELD_PITCH, (fz - 1) * FIELD_PITCH), so the map centre is the
 * origin. Tile (x, z) of a field covers [x, x + 1] x [z, z + 1] of the field's local plane, whose origin is its top-left corner.
 */

export const MAP_W = 3;
export const MAP_H = 3;
export const FIELD_SIZE = 5;
export const FIELD_GAP = 2;                    // path / hedge width between two fields, in tiles
export const FIELD_PITCH = FIELD_SIZE + FIELD_GAP;
export const CENTRE = { fx: 1, fz: 1 };

export const SOILS = ['wild', 'cleared', 'tilled', 'rich'];
export const WILD_KINDS = ['grass', 'stone', 'stump'];
/** Clicks a wild tile needs to clear (stumps are the only real work). */
export const CLEAR_CLICKS = { grass: 1, stone: 1, stump: 3 };
/** One clear on a wild tile (G-D): `hits` is how many clears it already took. Returns { hits, need, cleared, left }. A stump takes 3. */
export const clearStep = (kind, hits = 0) => {
    const need = CLEAR_CLICKS[kind] || 1;
    const n = Math.max(0, Math.floor(Number(hits) || 0)) + 1;
    return { hits: Math.min(n, need), need, cleared: n >= need, left: Math.max(0, need - n) };
};

export const fieldId = (fx, fz) => `f${fx}_${fz}`;
export const parseFieldId = (id) => {
    const m = /^f(\d+)_(\d+)$/.exec(String(id));
    return m ? { fx: Number(m[1]), fz: Number(m[2]) } : null;
};
export const CENTRE_ID = fieldId(CENTRE.fx, CENTRE.fz);

export const tileId = (field, x, z) => `${typeof field === 'string' ? field : fieldId(field.fx, field.fz)}:${x}:${z}`;
export const parseTileId = (id) => {
    const m = /^(f\d+_\d+):(\d+):(\d+)$/.exec(String(id));
    return m ? { field_id: m[1], x: Number(m[2]), z: Number(m[3]) } : null;
};

export const inMap = (fx, fz) => Number.isInteger(fx) && Number.isInteger(fz) && fx >= 0 && fx < MAP_W && fz >= 0 && fz < MAP_H;
export const inField = (x, z) => Number.isInteger(x) && Number.isInteger(z) && x >= 0 && x < FIELD_SIZE && z >= 0 && z < FIELD_SIZE;

/** All 9 fields in map order (rows of fz, then fx). */
export const allFields = () => {
    const out = [];
    for (let fz = 0; fz < MAP_H; fz++) for (let fx = 0; fx < MAP_W; fx++) out.push({ id: fieldId(fx, fz), fx, fz });
    return out;
};

/**
 * The order wild fields open as the Garden level rises: the four sides of the centre first, then the corners.
 * (Level L has opened up to L - 1 neighbours; see utils/gardenEssence.js.)
 */
export const OPEN_ORDER = ['f1_0', 'f2_1', 'f1_2', 'f0_1', 'f2_0', 'f2_2', 'f0_2', 'f0_0'].map(id => ({ id, ...parseFieldId(id) }));

/** Neighbours of a field as { dir, id, fx, fz } for the four directions that stay on the map. */
export const neighbours = (fx, fz) => {
    const out = [];
    for (const [dir, dx, dz] of [['north', 0, -1], ['east', 1, 0], ['south', 0, 1], ['west', -1, 0]]) {
        const nx = fx + dx;
        const nz = fz + dz;
        if (inMap(nx, nz)) out.push({ dir, id: fieldId(nx, nz), fx: nx, fz: nz });
    }
    return out;
};

/** The neighbour in a direction ('north' | 'east' | 'south' | 'west'), or null at the edge of the map. */
export const neighbour = (fx, fz, dir) => neighbours(fx, fz).find(n => n.dir === dir) || null;

/** Step a field by a key: arrows and WASD. Returns the new { fx, fz }, or the same field when at the edge. */
export const stepByKey = (fx, fz, key) => {
    const dir = { ArrowUp: 'north', w: 'north', W: 'north', ArrowDown: 'south', s: 'south', S: 'south', ArrowLeft: 'west', a: 'west', A: 'west', ArrowRight: 'east', d: 'east', D: 'east' }[key];
    const n = dir ? neighbour(fx, fz, dir) : null;
    return n ? { fx: n.fx, fz: n.fz } : { fx, fz };
};

/** Map-order index (0..8) of a field. */
export const fieldIndex = (fx, fz) => fz * MAP_W + fx;

/** Deterministic wild look of a tile (grass | stone | stump), so every device paints the same wild land. */
const hashText = (s) => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
};
export const wildKindFor = (fieldIdText, x, z) => {
    const h = hashText(`wild:${fieldIdText}:${x}:${z}`) % 100;
    return h < 62 ? 'grass' : h < 82 ? 'stone' : 'stump';
};

/** Every tile row of one field (for inserting). soilFor(x, z) gives the starting soil. */
export const fieldTiles = (fx, fz, soilFor = () => 'wild') => {
    const fid = fieldId(fx, fz);
    const out = [];
    for (let z = 0; z < FIELD_SIZE; z++) for (let x = 0; x < FIELD_SIZE; x++) {
        out.push({ id: tileId(fid, x, z), field_id: fid, x, z, soil: soilFor(x, z), wild_kind: wildKindFor(fid, x, z) });
    }
    return out;
};

/** Tiles a plant footprint covers, anchored on its top-left tile (x, z). Trees are 2 x 2. */
export const footprintTiles = (x, z, footprint = { w: 1, d: 1 }) => {
    const out = [];
    for (let dz = 0; dz < footprint.d; dz++) for (let dx = 0; dx < footprint.w; dx++) out.push({ x: x + dx, z: z + dz });
    return out;
};

/** Which tiles a 2 x 2 tree covers when anchored at (x, z). */
export const treeTiles = (x, z) => footprintTiles(x, z, { w: 2, d: 2 });

/** Does a footprint anchored at (x, z) stay inside the field? (A tree needs x, z in 0..3.) */
export const fits = (x, z, footprint = { w: 1, d: 1 }) => inField(x, z) && x + footprint.w <= FIELD_SIZE && z + footprint.d <= FIELD_SIZE;

/**
 * Tile positions in a field a plant could be anchored on, given what is there.
 * soilOf(x, z) -> 'wild' | 'cleared' | 'tilled' | 'rich'; occupied: Set of "x,z" covered by other plants.
 */
export const canPlantAt = ({ x, z, footprint = { w: 1, d: 1 }, soilOf, occupied = new Set(), fieldOpen = true }) => {
    if (!fieldOpen) return { ok: false, reason: 'That field is still wild' };
    if (!fits(x, z, footprint)) return { ok: false, reason: footprint.w > 1 ? 'A tree needs a 2 by 2 spot inside one field' : 'That is outside the field' };
    for (const t of footprintTiles(x, z, footprint)) {
        const soil = soilOf(t.x, t.z);
        if (soil !== 'tilled' && soil !== 'rich') return { ok: false, reason: soil === 'wild' ? 'Clear the land first' : 'Till the soil first' };
        if (occupied.has(`${t.x},${t.z}`)) return { ok: false, reason: 'Something is already growing here' };
    }
    return { ok: true, reason: '' };
};

/** Set of "x,z" covered by plants of one field. plants: rows with x, z and footprint (or species -> footprintOf). */
export const occupiedTiles = (plants, footprintOf = () => ({ w: 1, d: 1 })) => {
    const s = new Set();
    for (const p of plants) for (const t of footprintTiles(p.x, p.z, footprintOf(p))) s.add(`${t.x},${t.z}`);
    return s;
};

/** World centre of a field. */
export const fieldCentre = (fx, fz) => ({ x: (fx - CENTRE.fx) * FIELD_PITCH, z: (fz - CENTRE.fz) * FIELD_PITCH });

/** World centre of a tile (centre of its square). */
export const tileWorld = (fx, fz, x, z) => {
    const c = fieldCentre(fx, fz);
    return { x: c.x - FIELD_SIZE / 2 + x + 0.5, z: c.z - FIELD_SIZE / 2 + z + 0.5 };
};

/** World centre of a footprint anchored at (x, z): a tree sits on the shared corner of its four tiles. */
export const footprintWorld = (fx, fz, x, z, footprint = { w: 1, d: 1 }) => {
    const c = fieldCentre(fx, fz);
    return { x: c.x - FIELD_SIZE / 2 + x + footprint.w / 2, z: c.z - FIELD_SIZE / 2 + z + footprint.d / 2 };
};

/**
 * Camera framing for the field view: the camera looks straight at the field centre. `size` is the world width and depth the
 * view must show (the 5 x 5 tiles plus a margin), `distance` is how far back a camera with the given vertical field of view
 * (degrees) and aspect ratio must be to fit it. height/tilt lets the scene lift the camera for a gentle angle.
 */
export const FIELD_MARGIN = 1.2;
export const fieldFraming = (fx, fz, { fov = 40, aspect = 16 / 9 } = {}) => {
    const c = fieldCentre(fx, fz);
    const size = FIELD_SIZE + FIELD_MARGIN * 2;
    const vFov = (fov * Math.PI) / 180;
    const halfH = Math.tan(vFov / 2);
    const halfW = halfH * aspect;
    const distance = (size / 2) / Math.min(halfH, halfW);
    return { centre: { x: c.x, z: c.z }, size, distance };
};

/** Framing for the map view: all fields in view. */
export const mapFraming = ({ fov = 40, aspect = 16 / 9 } = {}) => {
    const size = MAP_W * FIELD_SIZE + (MAP_W - 1) * FIELD_GAP + FIELD_MARGIN * 2;
    const vFov = (fov * Math.PI) / 180;
    const halfH = Math.tan(vFov / 2);
    const halfW = halfH * aspect;
    return { centre: { x: 0, z: 0 }, size, distance: (size / 2) / Math.min(halfH, halfW) };
};

/** Which field a clicked neighbour glide should go to (clamped on the map). */
export const clampField = (fx, fz) => ({ fx: Math.max(0, Math.min(MAP_W - 1, fx)), fz: Math.max(0, Math.min(MAP_H - 1, fz)) });
