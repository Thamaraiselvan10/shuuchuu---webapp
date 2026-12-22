import * as THREE from 'three';
import { FIELD_PITCH, FIELD_SIZE } from '../../../utils/gardenFields';
import { hashStr, mulberry32 } from '../../../utils/cornerOutside';
import { blob, box, cone, cyl, join, mix, part, shade } from './kit';

/*
 * Builders for the Shuuchuu Garden land (GAME-8, G-B). Pure three.js geometry, no React. Each builder returns one
 * vertex-coloured BufferGeometry (or null). Field builders are in field-local space: the origin is the middle of the field,
 * tile (x, z) is centred at (x - 2, z - 2), y = 0 is the tile top.
 */

export const TOP_Y = 0.08;                       // top of a tile above the ground slab
export const HALF = FIELD_SIZE / 2;              // 2.5
export const MAP_HALF = (3 * FIELD_SIZE + 2 * (FIELD_PITCH - FIELD_SIZE)) / 2;  // 9.5: edge of the outer fields
export const SLAB = MAP_HALF + 2;                // the garden bed reaches two tiles beyond the outer fields

export const SOIL_COLOR = { wild: '#7f9a52', cleared: '#a3bf6c', tilled: '#6e4c34', rich: '#4d3426' };
/*
 * The west lane beside the home field (x = -3.5) is the part of the land you always see in the Field view, so the well, the
 * Garden Shrine and the tank stand there in a row: tank at the top (north), the shrine in the middle, the well at the bottom (G-D).
 */
export const LANE_X = -FIELD_PITCH / 2;
export const TANK_BASE = { x: LANE_X, z: -0.55 };                       // the glass tank stands here (ground level)
export const SHRINE_POS = { x: LANE_X, z: 1.0 };                         // the Garden Shrine pedestal; a pipe runs to it from the tank
export const WELL_POS = { x: LANE_X, z: 2.75 };                          // the well, south of the shrine
export const TANK_H = 1.2;                                               // height of the glass
/** Where the essence drops fly when a plant returns: into the top of the tank. */
export const TANK_POS = { x: TANK_BASE.x, y: 1.15, z: TANK_BASE.z };
export const STREAM_X = FIELD_PITCH / 2;                                // the stream runs through the gap east of the home field
export const streamCentre = (z) => STREAM_X + 0.1 * Math.sin(z * 0.7);

const GRASS = ['#86b25a', '#7aa84f', '#93bb62', '#a1c06a', '#6f9c48'];
const DRY_GRASS = ['#b4b068', '#a4a85a', '#98a456', '#bcb774'];
const STONE = ['#a7a49a', '#b4b0a4', '#99968d', '#c0bcb0'];
const WOOD = '#7b5134';
const pick = (rnd, list) => list[Math.floor(rnd() * list.length) % list.length];

const tuft = (list, rnd, x, z, h, pal) => {
    const n = 3 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
        const a = rnd() * 6.28;
        const r = rnd() * 0.07;
        list.push(part(cone(0.035 + rnd() * 0.02, h * (0.7 + rnd() * 0.5), 4), pick(rnd, pal), {
            x: x + Math.cos(a) * r, y: TOP_Y + h * 0.35, z: z + Math.sin(a) * r, rx: (rnd() - 0.5) * 0.5, rz: (rnd() - 0.5) * 0.5,
        }));
    }
};

const rock = (list, rnd, x, z, s) => {
    list.push(part(blob(s, 0), pick(rnd, STONE), { x, y: TOP_Y + s * 0.4, z, sy: 0.7, sx: 1 + rnd() * 0.3, sz: 1 + rnd() * 0.3, ry: rnd() * 3 }));
};

/** Where the stump of a wild tile stands, in field-local space. */
export const stumpSpot = (fieldId, x, z) => { const r = mulberry32(hashStr(`stump:${fieldId}:${x}:${z}`)); return { x: x - 2 + (r() - 0.5) * 0.2, z: z - 2 + (r() - 0.5) * 0.2, ry: r() * 6 }; };

const stump = (list, rnd, x, z) => {
    list.push(part(cyl(0.2, 0.25, 0.3, 7), '#6a4a32', { x, y: TOP_Y + 0.15, z }));
    list.push(part(cyl(0.17, 0.17, 0.02, 7), '#c9a273', { x, y: TOP_Y + 0.31, z }));
    list.push(part(cyl(0.09, 0.09, 0.025, 7), '#a67b4e', { x, y: TOP_Y + 0.318, z }));
    for (let i = 0; i < 3; i++) {
        const a = rnd() * 6.28;
        list.push(part(box(0.18, 0.06, 0.07), '#5d4029', { x: x + Math.cos(a) * 0.24, y: TOP_Y + 0.03, z: z + Math.sin(a) * 0.24, ry: -a }));
    }
};

/**
 * The look of a field's land: grass, stones and stumps on wild tiles, short grass on cleared ones, furrows on tilled and
 * rich ones. tiles: garden_tiles rows { x, z, soil, wild_kind }. occupied: Set of "x,z" under a plant (no furrows there).
 */
export const buildDecor = (fieldId, tiles, occupied = new Set()) => {
    const list = [];
    for (const t of tiles) {
        const rnd = mulberry32(hashStr(`decor:${fieldId}:${t.x}:${t.z}:${t.soil}`));
        const cx = t.x - 2, cz = t.z - 2;
        if (t.soil === 'wild') {
            const n = t.wild_kind === 'grass' ? 8 : 5;
            for (let i = 0; i < n; i++) tuft(list, rnd, cx + (rnd() - 0.5) * 0.8, cz + (rnd() - 0.5) * 0.8, 0.5 + rnd() * 0.3, rnd() > 0.7 ? DRY_GRASS : GRASS);
            if (t.wild_kind === 'stone') { rock(list, rnd, cx + (rnd() - 0.5) * 0.4, cz + (rnd() - 0.5) * 0.4, 0.22 + rnd() * 0.12); if (rnd() > 0.4) rock(list, rnd, cx + (rnd() - 0.5) * 0.6, cz + (rnd() - 0.5) * 0.6, 0.12 + rnd() * 0.08); }
            // stumps are separate meshes (they wobble when clicked, G-D): see buildStump and stumpSpot
            if (rnd() > 0.72) list.push(part(blob(0.05, 0), pick(rnd, ['#f4e6a0', '#ffffff', '#e8a0b8']), { x: cx + (rnd() - 0.5) * 0.7, y: TOP_Y + 0.45, z: cz + (rnd() - 0.5) * 0.7 }));
        } else if (t.soil === 'cleared') {
            for (let i = 0; i < 3; i++) tuft(list, rnd, cx + (rnd() - 0.5) * 0.8, cz + (rnd() - 0.5) * 0.8, 0.1 + rnd() * 0.06, GRASS);
            if (rnd() > 0.65) rock(list, rnd, cx + (rnd() - 0.5) * 0.7, cz + (rnd() - 0.5) * 0.7, 0.06 + rnd() * 0.03);
            if (rnd() > 0.7) list.push(part(box(0.22 + rnd() * 0.14, 0.012, 0.18), '#a89a72', { x: cx + (rnd() - 0.5) * 0.4, y: TOP_Y + 0.006, z: cz + (rnd() - 0.5) * 0.4, ry: rnd() * 3 })); // a patch of bare earth
        } else if (t.soil === 'tilled' || t.soil === 'rich') {
            const rich = t.soil === 'rich';
            const ridge = rich ? '#3f2a1f' : '#5a3d29';
            const lit = rich ? '#5a3d2e' : '#84603f';
            if (!occupied.has(`${t.x},${t.z}`)) {
                for (let i = 0; i < 4; i++) {
                    const zz = cz - 0.33 + i * 0.22;
                    list.push(part(box(0.84, 0.07, 0.12), i % 2 ? ridge : shade(ridge, 1.12), { x: cx, y: TOP_Y + 0.03, z: zz }));
                    list.push(part(box(0.84, 0.012, 0.05), lit, { x: cx, y: TOP_Y + 0.066, z: zz - 0.015 }));
                }
            }
            if (rich) for (let i = 0; i < 9; i++) list.push(part(box(0.04, 0.03, 0.04), pick(rnd, ['#c9a36a', '#8fa85a', '#d8c08a', '#a07c52']), { x: cx + (rnd() - 0.5) * 0.8, y: TOP_Y + 0.07, z: cz + (rnd() - 0.5) * 0.8, ry: rnd() * 3 }));
            else for (let i = 0; i < 3; i++) list.push(part(blob(0.04, 0), '#7a5a3c', { x: cx + (rnd() - 0.5) * 0.8, y: TOP_Y + 0.03, z: cz + (rnd() - 0.5) * 0.8 }));
        }
    }
    return join(list);
};

/** One old stump, origin on its own ground point. Rendered once per stump tile so it can wobble. */
export const buildStump = (seed = 'stump') => { const list = []; stump(list, mulberry32(hashStr(seed)), 0, 0); return join(list); };

/** A low hedge round a field with a one tile opening in the middle of each side. */
export const buildHedges = (fieldId, wild) => {
    const list = [];
    const rnd = mulberry32(hashStr(`hedge:${fieldId}`));
    const D = HALF + 0.22;
    const base = wild ? '#6f9a50' : '#4f8f4a';
    const along = [];
    for (let s = -HALF + 0.2; s <= HALF - 0.2 + 1e-6; s += 0.42) if (Math.abs(s) > 0.62) along.push(s);
    const put = (x, z) => {
        const h = 0.17 + rnd() * 0.07;
        list.push(part(blob(0.23, 1), mix(base, '#87b85a', rnd() * 0.5), { x, y: h, z, sy: 0.85 + rnd() * 0.15, sx: 1, sz: 1, ry: rnd() * 3 }));
        if (rnd() > 0.7) list.push(part(blob(0.04, 0), rnd() > 0.5 ? '#f4e6a0' : '#ffffff', { x: x + (rnd() - 0.5) * 0.2, y: h + 0.2, z: z + (rnd() - 0.5) * 0.2 }));
    };
    for (const s of along) { put(s, -D); put(s, D); put(-D, s); put(D, s); }
    // corner posts so the opening ends read as gates
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(sx * D, sz * D);
    return join(list);
};

/** A small wooden sign with a padlock, for a field the garden level has not opened yet. */
export const buildSign = () => {
    const list = [
        part(box(0.08, 0.9, 0.08), WOOD, { y: 0.45 }),
        part(box(0.8, 0.46, 0.06), '#d9b58c', { y: 0.78, z: 0.05 }),
        part(box(0.86, 0.04, 0.07), '#a67b4e', { y: 1.02, z: 0.05 }),
        part(box(0.86, 0.04, 0.07), '#a67b4e', { y: 0.54, z: 0.05 }),
        part(box(0.2, 0.15, 0.04), '#5d4a30', { y: 0.74, z: 0.095 }),
        part(new THREE.TorusGeometry(0.06, 0.018, 5, 8, Math.PI), '#5d4a30', { y: 0.82, z: 0.095 }),
    ];
    return join(list);
};

/** The well: a stone ring, a roof on two posts, a bucket. Local origin at its middle on the ground. */
export const buildWell = () => {
    const list = [
        part(cyl(0.62, 0.66, 0.5, 9), '#b9b4a6', { y: 0.25 }),
        part(cyl(0.5, 0.5, 0.04, 9), '#6f8f6a', { y: 0.5 }),
        part(cyl(0.46, 0.46, 0.03, 9), '#5fa8d8', { y: 0.485 }),
        part(box(0.1, 1.15, 0.1), WOOD, { x: -0.55, y: 0.95 }),
        part(box(0.1, 1.15, 0.1), WOOD, { x: 0.55, y: 0.95 }),
        part(box(1.3, 0.08, 0.1), '#8a6240', { y: 1.4 }),
        part(cone(0.95, 0.5, 4), '#b4543c', { y: 1.75, ry: Math.PI / 4 }),
        part(cyl(0.05, 0.05, 1.2, 6), '#8a6240', { y: 1.15, rz: Math.PI / 2, x: 0 }),
        part(cyl(0.12, 0.1, 0.16, 7), '#8a6a44', { x: 0.2, y: 0.78 }),
        part(box(0.012, 0.35, 0.012), '#d9c8a0', { x: 0.2, y: 0.98 }),
    ];
    for (let i = 0; i < 9; i++) list.push(part(box(0.2, 0.14, 0.12), STONE[i % 4], { x: Math.cos((i / 9) * 6.28) * 0.64, y: 0.5, z: Math.sin((i / 9) * 6.28) * 0.64, ry: -(i / 9) * 6.28 }));
    return join(list);
};

const treeRound = (list, x, z, s, c = '#5f9a4f') => {
    list.push(part(cyl(0.1 * s, 0.17 * s, 1.5 * s, 5), '#7b5134', { x, y: 0.75 * s, z }));
    list.push(part(blob(1.0 * s, 1), c, { x, y: 2.3 * s, z, sy: 0.92 }));
    list.push(part(blob(0.7 * s, 1), shade(c, 1.12), { x: x + 0.7 * s, y: 1.95 * s, z: z + 0.2 * s }));
    list.push(part(blob(0.62 * s, 1), shade(c, 0.94), { x: x - 0.6 * s, y: 2.05 * s, z: z - 0.3 * s }));
};
const treePine = (list, x, z, s) => {
    list.push(part(cyl(0.1 * s, 0.17 * s, 0.9 * s, 5), '#6b4a35', { x, y: 0.45 * s, z }));
    [[1.0, 1.4, 1.5, '#3e6f56'], [0.8, 1.3, 2.3, '#487c5e'], [0.58, 1.1, 3.0, '#3e6f56'], [0.34, 0.9, 3.65, '#4c8264']].forEach(([r, h, y, c]) => list.push(part(cone(r * s, h * s, 7), c, { x, y: y * s, z })));
};
const bush = (list, x, z, s) => {
    list.push(part(blob(0.5 * s, 1), '#5a984f', { x, y: 0.32 * s, z, sy: 0.75 }));
    list.push(part(blob(0.38 * s, 1), '#68a85a', { x: x + 0.38 * s, y: 0.26 * s, z: z + 0.08 * s, sy: 0.8 }));
};

/** Trees and bushes at the edge of the garden bed and in the plaza (world space). Tall ones stay off the camera side. */
export const buildScenery = () => {
    const list = [];
    const E = SLAB - 0.9;
    const px = LANE_X, pz = FIELD_PITCH / 2 * -1;
    treeRound(list, px - 0.1, pz + 0.1, 0.78, '#6aa353');                 // the big tree in the north-west plaza
    treeRound(list, -E, -E, 0.9); treePine(list, E, -E, 0.8); treeRound(list, -E, 0.5, 0.8, '#78a850');
    treePine(list, E - 0.2, 0.3, 0.7); treePine(list, -3.0, -E - 0.2, 0.85); treeRound(list, -7.2, -E, 0.75, '#6ba04e'); treePine(list, 7.4, -E, 0.8);
    treeRound(list, -E, 7.2, 0.55, '#6aa353'); treePine(list, E, 7.2, 0.5);
    [[-7, E + 0.3, 0.8], [0, E + 0.4, 0.9], [7.4, E + 0.3, 0.8], [-E + 0.5, E + 0.2, 1.0], [E - 0.4, E + 0.2, 1.0], [-10.4, 3.5, 0.7], [10.5, -3.8, 0.7]].forEach(([x, z, s]) => bush(list, x, z, s));
    for (let i = 0; i < 16; i++) {
        const rnd = mulberry32(hashStr(`bank:${i}`));
        list.push(part(blob(0.1 + rnd() * 0.1, 0), STONE[i % 4], { x: STREAM_X + (i % 2 ? 0.62 : -0.62) + (rnd() - 0.5) * 0.15, y: 0.05, z: -9 + i * 1.2 + rnd() * 0.4, sy: 0.6 })); // stones on the stream bank
    }
    return join(list);
};

/** Flagstones along the path strips, and a round plaza under the well. Returns { x, z, w, d, ry, k }[]. */
export const flagstones = () => {
    const out = [];
    const rnd = mulberry32(hashStr('flagstones'));
    const reach = SLAB - 0.3;
    for (const lane of [-FIELD_PITCH / 2, FIELD_PITCH / 2]) {
        // the horizontal paths cross the whole bed
        for (let x = -reach; x <= reach; x += 0.58) if (Math.abs(x - STREAM_X) > 0.7) out.push({ x: x + (rnd() - 0.5) * 0.08, z: lane + (rnd() - 0.5) * 0.12, w: 0.5 + rnd() * 0.08, d: 0.66 + rnd() * 0.16, ry: (rnd() - 0.5) * 0.25, k: rnd() });
    }
    // the western vertical path (the eastern gap holds the stream)
    for (let z = -reach; z <= reach; z += 0.58) out.push({ x: -FIELD_PITCH / 2 + (rnd() - 0.5) * 0.12, z: z + (rnd() - 0.5) * 0.08, w: 0.66 + rnd() * 0.16, d: 0.5 + rnd() * 0.08, ry: (rnd() - 0.5) * 0.25, k: rnd() });
    return out;
};

/** The stream: a ribbon along streamCentre(z) from one end of the bed to the other. */
export const buildStream = (width, y, half = SLAB - 0.4) => {
    const pos = [];
    const idx = [];
    const N = 48;
    for (let i = 0; i <= N; i++) {
        const z = -half + (2 * half * i) / N;
        const cx = streamCentre(z);
        pos.push(cx - width / 2, y, z, cx + width / 2, y, z);
        if (i < N) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
};

/** Plank bridge over the stream where a path crosses it (centred at x = STREAM_X on z = lane). */
export const buildBridge = () => {
    const list = [];
    for (let i = 0; i < 6; i++) list.push(part(box(0.2, 0.05, 0.78), i % 2 ? '#b98a5a' : '#a67b4e', { x: -0.5 + i * 0.2, y: 0.17 }));
    for (const sz of [-0.4, 0.4]) {
        list.push(part(box(1.3, 0.05, 0.05), WOOD, { y: 0.34, z: sz }));
        for (const sx of [-0.6, 0.6]) list.push(part(box(0.06, 0.2, 0.06), WOOD, { x: sx, y: 0.24, z: sz }));
    }
    return join(list);
};

/** The tank's foot and cap: a wooden plinth with brass bands, a brass cap, a short pipe toward the shrine. Local origin at the middle of the tank on the ground. */
export const buildTankBody = () => {
    const BRASS = '#c9a24a', DARK = '#8f6f2c';
    const top = 0.19 + TANK_H;
    const list = [
        part(cyl(0.64, 0.7, 0.14, 14), WOOD, { y: 0.07 }),
        part(cyl(0.57, 0.6, 0.06, 16), BRASS, { y: 0.17 }),
        part(cyl(0.53, 0.53, 0.03, 16), DARK, { y: 0.215 }),
        // an open brass rim (no lid, so the glowing surface shows from above) and two filler lugs
        part(new THREE.TorusGeometry(0.52, 0.045, 6, 22), BRASS, { y: top, rx: Math.PI / 2 }),
        part(new THREE.TorusGeometry(0.52, 0.03, 5, 22), DARK, { y: top - 0.12, rx: Math.PI / 2 }),
        part(box(0.16, 0.06, 0.1), DARK, { x: 0.58, y: top, z: 0 }),
        part(box(0.16, 0.06, 0.1), DARK, { x: -0.58, y: top, z: 0 }),
        // the pipe to the shrine, a valve wheel and a tap that leans into the basin
        part(cyl(0.06, 0.06, 0.5, 8), BRASS, { x: 0, y: 0.34, z: 0.7, rx: Math.PI / 2 }),
        part(cyl(0.085, 0.085, 0.07, 8), DARK, { x: 0, y: 0.34, z: 0.52, rx: Math.PI / 2 }),
        part(cyl(0.015, 0.015, 0.2, 5), BRASS, { x: 0, y: 0.46, z: 0.52 }),
        part(cyl(0.07, 0.015, 0.02, 8), DARK, { x: 0, y: 0.56, z: 0.52, rz: Math.PI / 2 }),
    ];
    for (const a of [0.4, 2.0, 3.6, 5.2]) list.push(part(cyl(0.03, 0.03, TANK_H + 0.1, 5), BRASS, { x: Math.cos(a) * 0.51, y: 0.19 + TANK_H / 2, z: Math.sin(a) * 0.51 }));
    return join(list);
};

/** The Garden Shrine: a round stone step, a pillar, a basin and four small lanterns. Local origin at the middle on the ground. */
export const buildShrine = () => {
    const STONE_L = '#cfc9ba', STONE_D = '#b4ae9f';
    const list = [
        part(cyl(0.72, 0.8, 0.12, 10), STONE_D, { y: 0.06 }),
        part(cyl(0.56, 0.62, 0.12, 10), STONE_L, { y: 0.18 }),
        part(cyl(0.3, 0.4, 0.5, 8), STONE_L, { y: 0.49 }),
        part(cyl(0.5, 0.34, 0.16, 12), STONE_D, { y: 0.82 }),
        part(cyl(0.46, 0.46, 0.03, 12), '#6e8f78', { y: 0.905 }),
    ];
    for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2;
        list.push(part(cyl(0.035, 0.045, 0.34, 5), '#7b5134', { x: Math.cos(a) * 0.64, y: 0.29, z: Math.sin(a) * 0.64 }));
        list.push(part(box(0.1, 0.1, 0.1), '#f2e3b0', { x: Math.cos(a) * 0.64, y: 0.5, z: Math.sin(a) * 0.64 }));
        list.push(part(cone(0.09, 0.08, 4), '#b4543c', { x: Math.cos(a) * 0.64, y: 0.59, z: Math.sin(a) * 0.64, ry: Math.PI / 4 }));
    }
    return join(list);
};
