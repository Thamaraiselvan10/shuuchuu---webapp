import { ROOM_ITEM } from '../data/roomItems';

/*
 * Cozy room grid rules (GAME-1). Pure: no React, no three.js.
 * Grid cell (x, z) covers world [x, x+1] × [z, z+1]. The back wall runs along z = 0,
 * the left wall along x = 0. The window is on the left wall.
 */

export const ROOM_DEPTH = 6;
export const roomWidth = (expanded) => (expanded ? 11 : 6); // second room: a doorway wall at x = 6
export const DIVIDER_X = 6;
export const WINDOW_SLOTS = [2, 3]; // left-wall z cells taken by the window

/** Footprint size after rotation. */
export const sizeOf = (item, rot = 0) => (rot % 2 === 0 ? { w: item.w, d: item.d } : { w: item.d, d: item.w });

/** All cells a floor or rug item covers. */
export const cellsOf = (item, x, z, rot) => {
    const { w, d } = sizeOf(item, rot);
    const out = [];
    for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) out.push(`${x + i},${z + j}`);
    return out;
};

/** World-space center of an item's footprint (y = 0). */
export const centerOf = (item, x, z, rot) => {
    const { w, d } = sizeOf(item, rot);
    return [x + w / 2, 0, z + d / 2];
};

/** Which wall a wall item at cell (x, z) would hang on: 'back' | 'left' | null. */
export const wallFor = (x, z) => (z === 0 ? 'back' : x === 0 ? 'left' : null);

/**
 * Can `item` go at (x, z, rot)? placed = [{ id, item_id, x, z, rot }] already in the room.
 * ignoreId = the piece being moved (so it doesn't block itself).
 * Returns { ok, reason }.
 */
export const canPlace = ({ item, x, z, rot, placed, expanded, ignoreId }) => {
    const width = roomWidth(expanded);
    if (item.layer === 'wall') {
        const wall = rot === 1 ? 'left' : 'back';
        if (wall === 'back' && (z !== 0 || x < 0 || x >= width || (expanded && x === DIVIDER_X))) return { ok: false, reason: 'Paintings hang on a wall' };
        if (wall === 'left' && (x !== 0 || z < 0 || z >= ROOM_DEPTH)) return { ok: false, reason: 'Paintings hang on a wall' };
        if (wall === 'left' && WINDOW_SLOTS.includes(z)) return { ok: false, reason: 'That spot is the window' };
        const taken = placed.some(p => p.id !== ignoreId && ROOM_ITEM[p.item_id]?.layer === 'wall'
            && (p.rot === 1 ? 'left' : 'back') === wall && (wall === 'back' ? p.x === x : p.z === z));
        return taken ? { ok: false, reason: 'Something already hangs there' } : { ok: true, reason: '' };
    }
    const cells = cellsOf(item, x, z, rot);
    for (const c of cells) {
        const [cx, cz] = c.split(',').map(Number);
        if (cx < 0 || cz < 0 || cx >= width || cz >= ROOM_DEPTH) return { ok: false, reason: 'Outside the room' };
        // The wall between rooms has a doorway at z = 2..3.
        if (expanded && (cx === DIVIDER_X) && !(cz >= 2 && cz <= 3)) return { ok: false, reason: 'That\'s the wall between rooms' };
    }
    const sameLayer = (p) => {
        const l = ROOM_ITEM[p.item_id]?.layer;
        return item.layer === 'rug' ? l === 'rug' : l === 'floor';
    };
    const blocked = new Set();
    placed.filter(p => p.id !== ignoreId && sameLayer(p)).forEach(p => cellsOf(ROOM_ITEM[p.item_id], p.x, p.z, p.rot).forEach(c => blocked.add(c)));
    if (cells.some(c => blocked.has(c))) return { ok: false, reason: 'Something is in the way' };
    return { ok: true, reason: '' };
};

/** Snap a floor point to the top-left cell of an item's footprint, centered on the pointer. */
export const snapToCell = (item, point, rot) => {
    if (item.layer === 'wall') {
        // Near the back wall → back; near the left wall → left.
        if (point.z < point.x) return { x: Math.floor(point.x), z: 0, rot: 0 };
        return { x: 0, z: Math.floor(point.z), rot: 1 };
    }
    const { w, d } = sizeOf(item, rot);
    return { x: Math.round(point.x - w / 2), z: Math.round(point.z - d / 2), rot };
};

/** First free spot for an item (used when placing from storage). */
export const findFreeSpot = ({ item, placed, expanded }) => {
    const width = roomWidth(expanded);
    if (item.layer === 'wall') {
        for (let x = 0; x < width; x++) if (canPlace({ item, x, z: 0, rot: 0, placed, expanded }).ok) return { x, z: 0, rot: 0 };
        for (let z = 0; z < ROOM_DEPTH; z++) if (canPlace({ item, x: 0, z, rot: 1, placed, expanded }).ok) return { x: 0, z, rot: 1 };
        return null;
    }
    for (const rot of [0, 1]) {
        for (let z = 1; z < ROOM_DEPTH; z++) for (let x = 1; x < width; x++) {
            if (canPlace({ item, x, z, rot, placed, expanded }).ok) return { x, z, rot };
        }
    }
    return null;
};
