/*
 * Old (Cozy) garden grid, kept only for the move into the Shuuchuu Garden (GAME-8 G-E trimmed the rest). Pure: no React, no three.js.
 * The old land was made of 4 x 4 blocks; the starting plot was block (0, 0) and each bought patch was another block, stored as
 * patch_id `p<N>@<bx>,<bz>`. services/shuuchuuGardenService.js migrateOld() reads them once to place old plants and patches in fields.
 */

export const BLOCK = 4;
export const BASE = { bx: 0, bz: 0 };

export const parsePatch = (id) => {
    const m = /^p(\d+)@(-?\d+),(-?\d+)$/.exec(String(id));
    return m ? { n: Number(m[1]), bx: Number(m[2]), bz: Number(m[3]) } : null;
};

/** Owned blocks: the starting plot plus every bought patch. */
export const ownedBlocks = (landRows = []) => [BASE, ...landRows.map(r => parsePatch(r.patch_id)).filter(Boolean).map(({ bx, bz }) => ({ bx, bz }))];
