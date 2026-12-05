/*
 * Cozy garden grid rules (GAME-2). Pure: no React, no three.js.
 * Tile (x, z) covers world [x, x+1] x [z, z+1]. The land is made of 4 x 4 blocks. The starting
 * plot is block (0, 0). Each bought patch is another block touching one already owned.
 * A patch is stored as patch_id `p<N>@<bx>,<bz>`, so the side you picked is remembered.
 */

export const BLOCK = 4;
export const ISLAND_RADIUS = 2; // blocks away from the start that can ever be land (an island of 5 x 5 blocks)

export const BASE = { bx: 0, bz: 0 };
export const patchId = (n, bx, bz) => `p${n}@${bx},${bz}`;

export const parsePatch = (id) => {
    const m = /^p(\d+)@(-?\d+),(-?\d+)$/.exec(String(id));
    return m ? { n: Number(m[1]), bx: Number(m[2]), bz: Number(m[3]) } : null;
};

const key = (bx, bz) => `${bx},${bz}`;

/** Owned blocks: the starting plot plus every bought patch. */
export const ownedBlocks = (landRows = []) => [BASE, ...landRows.map(r => parsePatch(r.patch_id)).filter(Boolean).map(({ bx, bz }) => ({ bx, bz }))];

/** Set of "x,z" tile keys that are soil. */
export const tilesOf = (blocks) => {
    const s = new Set();
    for (const { bx, bz } of blocks) {
        for (let i = 0; i < BLOCK; i++) for (let j = 0; j < BLOCK; j++) s.add(`${bx * BLOCK + i},${bz * BLOCK + j}`);
    }
    return s;
};

/** Blocks next to the owned land where a patch could go (the signposts). */
export const saleSites = (blocks) => {
    const owned = new Set(blocks.map(b => key(b.bx, b.bz)));
    const out = new Map();
    for (const { bx, bz } of blocks) {
        for (const [dx, dz, side] of [[1, 0, 'east'], [-1, 0, 'west'], [0, 1, 'south'], [0, -1, 'north']]) {
            const nx = bx + dx;
            const nz = bz + dz;
            const k = key(nx, nz);
            if (owned.has(k) || out.has(k)) continue;
            if (Math.abs(nx) > ISLAND_RADIUS || Math.abs(nz) > ISLAND_RADIUS) continue;
            out.set(k, { bx: nx, bz: nz, side, from: { bx, bz } });
        }
    }
    return [...out.values()];
};

export const isSite = (blocks, bx, bz) => saleSites(blocks).some(s => s.bx === bx && s.bz === bz);

/** Which patch number is next (1-based). */
export const nextPatchNumber = (landRows = []) => landRows.length + 1;

/** Tile bounds { minX, maxX, minZ, maxZ } (inclusive tile indexes) of some blocks. */
export const boundsOf = (blocks) => {
    const xs = blocks.map(b => b.bx);
    const zs = blocks.map(b => b.bz);
    return { minX: Math.min(...xs) * BLOCK, maxX: Math.max(...xs) * BLOCK + BLOCK - 1, minZ: Math.min(...zs) * BLOCK, maxZ: Math.max(...zs) * BLOCK + BLOCK - 1 };
};

/** Can a seed go on tile (x, z)? plants = rows with x, z. */
export const canPlant = ({ x, z, plants, tiles, ignoreId }) => {
    if (!tiles.has(`${x},${z}`)) return { ok: false, reason: 'That ground is not yours yet' };
    if (plants.some(p => p.id !== ignoreId && p.x === x && p.z === z)) return { ok: false, reason: 'Something is already growing here' };
    return { ok: true, reason: '' };
};

/** First empty tile, scanning the base plot first (used by quick planting). */
export const firstFreeTile = ({ tiles, plants }) => {
    const taken = new Set(plants.map(p => `${p.x},${p.z}`));
    const all = [...tiles].map(k => k.split(',').map(Number)).sort((a, b) => (a[1] - b[1]) || (a[0] - b[0]));
    const free = all.find(([x, z]) => !taken.has(`${x},${z}`));
    return free ? { x: free[0], z: free[1] } : null;
};
