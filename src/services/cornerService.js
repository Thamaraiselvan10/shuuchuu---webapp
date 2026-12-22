import { v4 as uuidv4 } from 'uuid';
import { dbQuery } from '../platform';
import { cornerItem, OLD_ROOM_TO_CORNER } from '../data/cornerItems';
import { DEFAULT_SHAPE, cornerShape } from '../data/cornerShapes';
import { DEFAULT_WORLD } from '../data/cornerWorlds';
import { placementFor } from '../utils/cornerRules';
import { serializeDecor } from '../data/cornerDecor';

/*
 * Shuuchuu Corners storage (GAME-7). Rooms are room_corners rows, what stands in them room_props rows.
 * Both tables sync like other personal tables (the triggers in database.cjs record every change), so this service
 * only reads and writes through the platform layer. Nothing here touches coins (rule 5) or the old room_items table
 * (garden vases still land there; the editor reads them for "From your garden").
 */

const now = () => new Date().toISOString();

const PROP_FIELDS = ['variant', 'x', 'y', 'z', 'rot', 'scale', 'mirror', 'wall'];
const num = (n, d = 0) => (Number.isFinite(Number(n)) ? Number(n) : d);

const cleanProp = (p) => ({
    variant: Math.max(0, Math.round(num(p.variant))),
    x: num(p.x), y: num(p.y), z: num(p.z), rot: num(p.rot),
    scale: 1, // props never resize (Step D): whatever was stored is written back as 1
    mirror: p.mirror ? 1 : 0,
    wall: p.wall || null,
});

const insertProp = (id, cornerId, itemId, p, createdAt, updatedAt) => dbQuery(
    'INSERT OR REPLACE INTO room_props (id, corner_id, item_id, variant, x, y, z, rot, scale, mirror, wall, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [id, cornerId, itemId, p.variant, p.x, p.y, p.z, p.rot, p.scale, p.mirror, p.wall, createdAt, updatedAt],
);

export const cornerService = {
    /* ---------- Corners ---------- */

    /** All rooms, oldest first. */
    list: async () => (await dbQuery('SELECT * FROM room_corners ORDER BY created_at ASC')) || [],

    get: async (id) => (await dbQuery('SELECT * FROM room_corners WHERE id = ?', [id]))?.[0] || null,

    /** { name, world, shape, decor } -> the new corner row. decor: stored JSON text or object (optional). */
    create: async ({ name, world = DEFAULT_WORLD, shape = DEFAULT_SHAPE, decor = null } = {}) => {
        const t = now();
        const row = { id: uuidv4(), name: (name || '').trim() || 'My corner', world, shape, decor: serializeDecor(decor), created_at: t, updated_at: t };
        await dbQuery('INSERT INTO room_corners (id, name, world, shape, decor, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [row.id, row.name, row.world, row.shape, row.decor, t, t]);
        return row;
    },

    rename: (id, name) => dbQuery('UPDATE room_corners SET name = ?, updated_at = ? WHERE id = ?', [(name || '').trim() || 'My corner', now(), id]),
    setWorld: (id, world) => dbQuery('UPDATE room_corners SET world = ?, updated_at = ? WHERE id = ?', [world, now(), id]),
    /** Only changes the shape. The caller then runs utils/cornerRules.rehome and passes the result to updateMany. */
    setShape: (id, shape) => dbQuery('UPDATE room_corners SET shape = ?, updated_at = ? WHERE id = ?', [shape, now(), id]),
    /** The room's decor (walls, floor, ground, sky) as JSON text or an object (see data/cornerDecor.js). Null or empty goes back to the world's own look. */
    setDecor: (id, decor) => dbQuery('UPDATE room_corners SET decor = ?, updated_at = ? WHERE id = ?', [serializeDecor(decor), now(), id]),
    /** Bump updated_at (the editor does this after prop edits so the corner list sorts and syncs sensibly). */
    touch: (id) => dbQuery('UPDATE room_corners SET updated_at = ? WHERE id = ?', [now(), id]),

    /** A copy with new ids for the corner and every prop. Returns the new corner row. */
    duplicate: async (id) => {
        const src = await cornerService.get(id);
        if (!src) return null;
        const copy = await cornerService.create({ name: `${src.name || 'My corner'} copy`, world: src.world, shape: src.shape, decor: src.decor });
        const props = await cornerService.listProps(id);
        const t = now();
        for (const p of props) await insertProp(uuidv4(), copy.id, p.item_id, cleanProp(p), t, t);
        return copy;
    },

    /** Deletes the corner and its props. Returns { corner, props } to hand to restore() for an Undo toast. */
    remove: async (id) => {
        const corner = await cornerService.get(id);
        if (!corner) return null;
        const props = await cornerService.listProps(id);
        await dbQuery('DELETE FROM room_props WHERE corner_id = ?', [id]);
        await dbQuery('DELETE FROM room_corners WHERE id = ?', [id]);
        return { corner, props };
    },

    /** Undo for remove(): puts the same corner and props back with the same ids. */
    restore: async ({ corner, props = [] }) => {
        if (!corner) return;
        await dbQuery('INSERT OR REPLACE INTO room_corners (id, name, world, shape, decor, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [corner.id, corner.name, corner.world, corner.shape, serializeDecor(corner.decor), corner.created_at, now()]);
        for (const p of props) await insertProp(p.id, corner.id, p.item_id, cleanProp(p), p.created_at || now(), now());
    },

    /* ---------- Props ---------- */

    listProps: async (cornerId) => {
        const rows = (await dbQuery('SELECT * FROM room_props WHERE corner_id = ? ORDER BY created_at ASC, id ASC', [cornerId])) || [];
        // Resizing is gone (Step D): a prop stored with another scale is put back to 1, once.
        if (rows.some(r => Number(r.scale) !== 1)) {
            await dbQuery('UPDATE room_props SET scale = 1, updated_at = ? WHERE corner_id = ? AND scale != 1', [now(), cornerId]);
            return rows.map(r => (Number(r.scale) !== 1 ? { ...r, scale: 1 } : r));
        }
        return rows;
    },

    /** How many things stand in all rooms (for the Momentum "placed" stat). */
    countProps: async () => Number((await dbQuery('SELECT COUNT(*) AS n FROM room_props'))?.[0]?.n) || 0,

    /** fields: { x, y, z, rot, scale, mirror, wall, variant }. Returns the new prop row (with its id). */
    addProp: async (cornerId, itemId, fields = {}) => {
        const t = now();
        const p = cleanProp(fields);
        const id = fields.id || uuidv4();
        await insertProp(id, cornerId, itemId, p, t, t);
        return { id, corner_id: cornerId, item_id: itemId, ...p, created_at: t, updated_at: t };
    },

    /** patch: any of { variant, x, y, z, rot, scale, mirror, wall }. */
    updateProp: async (id, patch = {}) => {
        const keys = PROP_FIELDS.filter(k => k in patch);
        if (!keys.length) return;
        const clean = cleanProp({ variant: 0, x: 0, y: 0, z: 0, rot: 0, scale: 1, ...patch });
        const sets = keys.map(k => `${k} = ?`);
        await dbQuery(`UPDATE room_props SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`, [...keys.map(k => clean[k]), now(), id]);
    },

    /** [{ id, patch }] (the shape of utils/cornerRules.rehome), in one go. */
    updateMany: async (changes = []) => { for (const c of changes) await cornerService.updateProp(c.id, c.patch); },

    /** Deletes a prop and returns its row so Undo can put it back. */
    removeProp: async (id) => {
        const row = (await dbQuery('SELECT * FROM room_props WHERE id = ?', [id]))?.[0] || null;
        if (row) await dbQuery('DELETE FROM room_props WHERE id = ?', [id]);
        return row;
    },

    /** Undo for removeProp (and for a duplicate): the same row back with the same id. */
    restoreProp: async (row) => {
        if (!row) return;
        await insertProp(row.id, row.corner_id, row.item_id, cleanProp(row), row.created_at || now(), now());
    },

    /* ---------- Thumbnails (the picture on a My corners card) ---------- */

    /** { [cornerId]: dataUrl } for every saved thumbnail. Kept in app_meta under a local_ key: device-only (never synced, it is redrawn on the next visit), in backups. */
    thumbs: async () => {
        const rows = (await dbQuery("SELECT key, value FROM app_meta WHERE key LIKE 'local_corner_thumb:%'")) || [];
        const out = {};
        for (const r of rows) { try { out[String(r.key).slice('local_corner_thumb:'.length)] = JSON.parse(r.value); } catch { /* skip a damaged row */ } }
        return out;
    },
    getThumb: async (id) => { try { const r = await dbQuery('SELECT value FROM app_meta WHERE key = ?', [`local_corner_thumb:${id}`]); return r?.[0] ? JSON.parse(r[0].value) : null; } catch { return null; } },
    setThumb: (id, dataUrl) => dbQuery('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [`local_corner_thumb:${id}`, JSON.stringify(dataUrl)]),
    clearThumb: (id) => dbQuery('DELETE FROM app_meta WHERE key = ?', [`local_corner_thumb:${id}`]),

    /* ---------- From the garden ---------- */

    /** { [itemId]: howMany } for the vases the person picked in the Garden (room_items rows vase:<species>[:rare]). Read only. */
    pickedVases: async () => {
        const rows = (await dbQuery("SELECT item_id, COUNT(*) AS n FROM room_items WHERE item_id LIKE 'vase:%' GROUP BY item_id")) || [];
        return Object.fromEntries(rows.map(r => [r.item_id, Number(r.n) || 0]));
    },

    /* ---------- From the old Cozy Room ---------- */

    /**
     * Once: if the old room (room_items) has furniture placed, make a "My first room" corner (Plant Studio, Corner shape)
     * and copy each placed item that has a matching new item. room_items is not changed. Returns the new corner row or null.
     * The "done" flag lives in reward_meta (like roomService.ensureStarter), so it syncs and never runs twice.
     */
    migrateFromOldRoom: async () => {
        const seen = await dbQuery("SELECT value FROM reward_meta WHERE key = 'corners_migrated'");
        if (seen?.length) return null;
        const flag = () => dbQuery("INSERT OR REPLACE INTO reward_meta (key, value) VALUES ('corners_migrated', ?)", [JSON.stringify(now())]);
        // A corner already exists (made on another device): nothing to carry over.
        if ((await dbQuery('SELECT COUNT(*) AS n FROM room_corners'))?.[0]?.n > 0) { await flag(); return null; }
        const old = (await dbQuery('SELECT * FROM room_items WHERE placed = 1 ORDER BY created_at ASC')) || [];
        const mapped = old.map(r => ({ r, id: OLD_ROOM_TO_CORNER[r.item_id] || (String(r.item_id).startsWith('vase:') ? r.item_id : null) }))
            .filter(m => m.id && cornerItem(m.id));
        // Only the starter cactus (or nothing) is not worth a room of its own.
        if (!mapped.length || (mapped.length === 1 && mapped[0].r.id === 'starter-cactus')) { await flag(); return null; }
        const shape = cornerShape(DEFAULT_SHAPE);
        const corner = await cornerService.create({ name: 'My first room', world: DEFAULT_WORLD, shape: DEFAULT_SHAPE });
        const placed = [];
        const itemOf = (id) => cornerItem(id);
        for (const { r, id } of mapped) {
            const item = cornerItem(id);
            let spot;
            if (item.kind === 'wall') {
                const wall = Number(r.rot) === 1 ? 'w-left' : 'w-back';
                const pt = wall === 'w-left' ? { x: 0, z: Number(r.z) + 0.5 } : { x: Number(r.x) + 0.5, z: 0 };
                spot = placementFor(shape, placed, itemOf, item, { ...pt, y: 1.65 }, { hintWall: wall });
            } else {
                // Old cells are 1 m squares: the footprint's middle is the cell plus half its size.
                const quarter = Number(r.rot) % 2 === 1;
                const w = (quarter ? item.d : item.w), d = (quarter ? item.w : item.d);
                const cx = Number(r.x) + Math.max(1, Math.round(w)) / 2, cz = Number(r.z) + Math.max(1, Math.round(d)) / 2;
                spot = placementFor(shape, placed, itemOf, item, { x: cx, z: cz }, { rot: -Number(r.rot) * Math.PI / 2 });
            }
            if (!spot) continue;
            const row = await cornerService.addProp(corner.id, id, spot);
            placed.push(row);
        }
        await flag();
        return corner;
    },
};
