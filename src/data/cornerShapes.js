/*
 * Shuuchuu Corners room shapes (GAME-7). Pure data, our own layouts.
 * World axes: x to the right, z toward the camera, y up. 1 unit is about 1 metre.
 * The back corner of every room is the origin; the camera looks in from +x +z (shapes with view 'right' are mirrored: x runs
 * the other way and the camera looks in from -x +z).
 *
 * slabs  { id, x, z, w, d, y, solid?, posts? }  a floor. y is the TOP surface height.
 *        solid: drawn as a block down to the ground (a platform). posts: a thin floor held up by posts (a loft).
 * walls  { id, x1, z1, x2, z2, y, h, nx, nz }   a wall run from (x1,z1) to (x2,z2), base height y, height h.
 *        (nx, nz) is the unit normal pointing INTO the room. Runs lower than 2 are low walls: nothing hangs on them.
 * stairs { id, x, z, w, d, fromY, toY, dir }     a straight stair. dir is the way you walk going UP: '+x' | '-x' | '+z' | '-z'.
 * rails  { id, x1, z1, x2, z2, y, h }            a flat railing along an open edge, standing on height y.
 * Upper floors are reached by a stair that ends at the edge of the floor above (no hole in the floor is needed).
 * group: 'one' | 'two' | 'three' (floors), used by the shape picker. view: 'left' (default) | 'right'. mirrorOf: the shape this one mirrors.
 */

export const MIN_HANG_HEIGHT = 2; // a wall run must be at least this tall to hang things on

export const SHAPE_GROUPS = [
    { id: 'one', name: 'One floor' },
    { id: 'two', name: 'Two floors' },
    { id: 'three', name: 'Three floors' },
];

const wall = (id, x1, z1, x2, z2, y, h, nx, nz) => ({ id, x1, z1, x2, z2, y, h, nx, nz });
const BACK = (x1, x2, y, h, id = 'w-back') => wall(id, x1, 0, x2, 0, y, h, 0, 1);
const LEFT = (z1, z2, y, h, id = 'w-left') => wall(id, 0, z1, 0, z2, y, h, 1, 0);

/** Rails along some edges of a slab. sides: 'n' (back, z min) 's' (front) 'w' (x min) 'e' (x max). cut: { side: [from, to] } leaves a gap (stair entries) or trims a run. */
const edgeRails = (prefix, s, sides, cut = {}) => {
    const out = [];
    const add = (side, a1, a2, fixed, alongX) => {
        const c = cut[side];
        const parts = c ? [[a1, c[0]], [c[1], a2]] : [[a1, a2]];
        let n = 0;
        for (const [p, q] of parts) {
            if (q - p < 0.15) continue;
            out.push(alongX
                ? { id: `${prefix}-${side}${n++}`, x1: p, z1: fixed, x2: q, z2: fixed, y: s.y, h: 0.9 }
                : { id: `${prefix}-${side}${n++}`, x1: fixed, z1: p, x2: fixed, z2: q, y: s.y, h: 0.9 });
        }
    };
    for (const side of sides) {
        if (side === 'n') add(side, s.x, s.x + s.w, s.z, true);
        if (side === 's') add(side, s.x, s.x + s.w, s.z + s.d, true);
        if (side === 'w') add(side, s.z, s.z + s.d, s.x, false);
        if (side === 'e') add(side, s.z, s.z + s.d, s.x + s.w, false);
    }
    return out;
};
const trim = (r, o) => ({ ...r, ...o });

const FLIP_DIR = { '+x': '-x', '-x': '+x', '+z': '+z', '-z': '-z' };
/** The same room reflected left to right (camera on the other side). */
const mirrored = (src, id, name, line) => ({
    ...src, id, name, line, view: 'right', mirrorOf: src.id,
    slabs: src.slabs.map(s => ({ ...s, x: -(s.x + s.w) })),
    walls: src.walls.map(w => ({ ...w, x1: -w.x1, x2: -w.x2, nx: -w.nx })),
    stairs: src.stairs.map(s => ({ ...s, x: -(s.x + s.w), dir: FLIP_DIR[s.dir] })),
    rails: src.rails.map(r => ({ ...r, x1: -r.x1, x2: -r.x2 })),
});

const corner = {
    id: 'corner', group: 'one', name: 'Corner, facing left', line: 'One floor, two walls. Simple and snug.',
    slabs: [{ id: 'f0', x: 0, z: 0, w: 7, d: 7, y: 0 }],
    walls: [BACK(0, 7, 0, 3), LEFT(0, 7, 0, 3)],
    stairs: [], rails: [],
};

const lshape = {
    id: 'lshape', group: 'one', name: 'L-shape, left', line: 'A bend in the floor, with a nook around the corner.',
    slabs: [
        { id: 'f0', x: 0, z: 0, w: 9, d: 4, y: 0 },
        { id: 'f1', x: 0, z: 4, w: 4, d: 5, y: 0 },
    ],
    walls: [BACK(0, 9, 0, 3), LEFT(0, 9, 0, 3), wall('w-end', 9, 0, 9, 4, 0, 1.2, -1, 0)],
    stairs: [], rails: [],
};

const loft = {
    id: 'loft', group: 'two', name: 'Loft, left', line: 'A ground floor with a sleeping loft up the stairs.',
    slabs: [
        { id: 'f0', x: 0, z: 0, w: 9, d: 8, y: 0 },
        { id: 'f1', x: 0, z: 0, w: 9, d: 3.5, y: 2.4, posts: true },
    ],
    walls: [BACK(0, 9, 0, 4.8), LEFT(0, 8, 0, 4.8)],
    stairs: [{ id: 's0', x: 7.4, z: 3.5, w: 1.5, d: 2.6, fromY: 0, toY: 2.4, dir: '-z' }],
    rails: [
        { id: 'r0', x1: 0, z1: 3.5, x2: 7.4, z2: 3.5, y: 2.4, h: 0.9 },
        { id: 'r1', x1: 9, z1: 0, x2: 9, z2: 3.5, y: 2.4, h: 0.9 },
    ],
};

const gallerySlabs = [
    { id: 'f0', x: 0, z: 0, w: 9, d: 10, y: 0 },
    { id: 'g0', x: 0, z: 0, w: 9, d: 1.8, y: 2.4, posts: true },
    { id: 'g1', x: 0, z: 1.8, w: 1.8, d: 5.4, y: 2.4, posts: true },
    { id: 'g2', x: 7.2, z: 1.8, w: 1.8, d: 5.4, y: 2.4, posts: true },
];

const tower = (() => {
    const slabs = [
        { id: 'f0', x: 0, z: 0, w: 9, d: 8, y: 0 },
        { id: 'f1', x: 0, z: 0, w: 9, d: 3.5, y: 2.5, posts: true },
        { id: 'f2', x: 0, z: 0, w: 4, d: 3.5, y: 5, posts: true },
    ];
    return {
        id: 'tower', group: 'three', name: 'Tower', line: 'Three floors with stairs zig-zagging up.',
        slabs,
        walls: [BACK(0, 4, 0, 7.5, 'w-back-a'), BACK(4, 9, 0, 5, 'w-back-b'), LEFT(0, 3.5, 0, 7.5, 'w-left-a'), LEFT(3.5, 8, 0, 3, 'w-left-b')],
        stairs: [
            { id: 's0', x: 7.4, z: 3.5, w: 1.5, d: 2.6, fromY: 0, toY: 2.5, dir: '-z' },
            { id: 's1', x: 4, z: 0.5, w: 2.6, d: 1.5, fromY: 2.5, toY: 5, dir: '-x' },
        ],
        rails: [
            ...edgeRails('f1', slabs[1], ['s', 'e'], { s: [7.4, 9] }),
            ...edgeRails('f2', slabs[2], ['s', 'e'], { e: [0.5, 2] }),
        ],
    };
})();

const stepped = (() => {
    const slabs = [
        { id: 'f0', x: 7, z: 0, w: 4, d: 8, y: 0 },
        { id: 'f1', x: 3.5, z: 0, w: 3.5, d: 8, y: 1.2, solid: true },
        { id: 'f2', x: 0, z: 0, w: 3.5, d: 8, y: 2.4, solid: true },
    ];
    return {
        id: 'stepped', group: 'three', name: 'Terraces', line: 'Three floors stepping up like garden terraces.',
        slabs,
        walls: [BACK(7, 11, 0, 3, 'w-back-a'), BACK(3.5, 7, 1.2, 2.8, 'w-back-b'), BACK(0, 3.5, 2.4, 2.6, 'w-back-c'), LEFT(0, 8, 2.4, 2.6)],
        stairs: [
            { id: 's0', x: 7, z: 6.2, w: 1.8, d: 1.6, fromY: 0, toY: 1.2, dir: '-x' },
            { id: 's1', x: 3.5, z: 6.2, w: 1.8, d: 1.6, fromY: 1.2, toY: 2.4, dir: '-x' },
        ],
        rails: [
            ...edgeRails('f1', slabs[1], ['s', 'e'], { e: [6.2, 7.8] }),
            ...edgeRails('f2', slabs[2], ['s', 'e'], { e: [6.2, 7.8] }),
        ],
    };
})();

const tallloft = (() => {
    const slabs = [
        { id: 'f0', x: 0, z: 0, w: 9, d: 8, y: 0 },
        { id: 'm1', x: 0, z: 0, w: 9, d: 3, y: 2.5, posts: true },
        { id: 'm2', x: 0, z: 3, w: 3, d: 5, y: 5, posts: true },
    ];
    return {
        id: 'tallloft', group: 'three', name: 'Tall loft', line: 'A tall room with two mezzanines up the stairs.',
        slabs,
        walls: [BACK(0, 9, 0, 7.5), LEFT(0, 8, 0, 7.5)],
        stairs: [
            { id: 's0', x: 7.5, z: 3, w: 1.5, d: 2.6, fromY: 0, toY: 2.5, dir: '-z' },
            { id: 's1', x: 0, z: 0.4, w: 1.5, d: 2.6, fromY: 2.5, toY: 5, dir: '+z' },
        ],
        rails: [
            trim(edgeRails('m1', slabs[1], ['s'])[0], { x1: 1.5, x2: 7.5 }),
            ...edgeRails('m1', slabs[1], ['e']),
            ...edgeRails('m2', slabs[2], ['s', 'e']),
            { id: 'm2-n0', x1: 1.5, z1: 3, x2: 3, z2: 3, y: 5, h: 0.9 },
        ],
    };
})();

const split = {
    id: 'split', group: 'one', name: 'Split level', line: 'A raised platform, a few steps down to the main floor.',
    slabs: [
        { id: 'f0', x: 4, z: 0, w: 6, d: 8, y: 0 },
        { id: 'f1', x: 0, z: 0, w: 4, d: 8, y: 0.9, solid: true },
    ],
    walls: [BACK(0, 10, 0, 3.4), LEFT(0, 8, 0, 3.4)],
    stairs: [{ id: 's0', x: 4, z: 5.2, w: 1.5, d: 1.8, fromY: 0, toY: 0.9, dir: '-x' }],
    rails: [
        { id: 'r0', x1: 4, z1: 0, x2: 4, z2: 5.2, y: 0.9, h: 0.9 },
        { id: 'r1', x1: 4, z1: 7, x2: 4, z2: 8, y: 0.9, h: 0.9 },
    ],
};

export const CORNER_SHAPES = [
    // One floor
    corner,
    mirrored(corner, 'corner-r', 'Corner, facing right', 'The same snug corner, turned the other way.'),
    { id: 'wide', group: 'one', name: 'Wide room', line: 'One big open floor to spread out in.',
        slabs: [{ id: 'f0', x: 0, z: 0, w: 10, d: 6, y: 0 }], walls: [BACK(0, 10, 0, 3), LEFT(0, 6, 0, 3)], stairs: [], rails: [] },
    { id: 'deep', group: 'one', name: 'Deep room', line: 'A long room that goes far back.',
        slabs: [{ id: 'f0', x: 0, z: 0, w: 6, d: 10, y: 0 }], walls: [BACK(0, 6, 0, 3), LEFT(0, 10, 0, 3)], stairs: [], rails: [] },
    { id: 'square', group: 'one', name: 'Square room', line: 'Four sides, low walls toward you so you can see in.',
        slabs: [{ id: 'f0', x: 0, z: 0, w: 8, d: 8, y: 0 }],
        walls: [BACK(0, 8, 0, 3), LEFT(0, 8, 0, 3), wall('w-right', 8, 0, 8, 8, 0, 1.1, -1, 0), wall('w-front', 0, 8, 8, 8, 0, 1.1, 0, -1)],
        stairs: [], rails: [] },
    lshape,
    mirrored(lshape, 'lshape-r', 'L-shape, right', 'The bend and the nook, the other way round.'),
    split,
    // Two floors
    loft,
    mirrored(loft, 'loft-r', 'Loft, right', 'The sleeping loft with the stairs on the other side.'),
    { id: 'gallery', group: 'two', name: 'Gallery', line: 'An upper walkway round three sides of the room.',
        slabs: gallerySlabs,
        walls: [BACK(0, 9, 0, 5), LEFT(0, 10, 0, 5)],
        stairs: [{ id: 's0', x: 0, z: 7.2, w: 1.8, d: 2.6, fromY: 0, toY: 2.4, dir: '-z' }],
        rails: [
            { id: 'g0-s0', x1: 1.8, z1: 1.8, x2: 7.2, z2: 1.8, y: 2.4, h: 0.9 },
            { id: 'g0-e0', x1: 9, z1: 0, x2: 9, z2: 1.8, y: 2.4, h: 0.9 },
            ...edgeRails('g1', gallerySlabs[2], ['e']),
            ...edgeRails('g2', gallerySlabs[3], ['w', 'e', 's']),
        ] },
    // Three floors
    tower,
    stepped,
    tallloft,
];

export const SHAPE_BY_ID = Object.fromEntries(CORNER_SHAPES.map(s => [s.id, s]));
export const DEFAULT_SHAPE = 'corner';
export const cornerShape = (id) => SHAPE_BY_ID[id] || SHAPE_BY_ID[DEFAULT_SHAPE];

/** The camera azimuth a shape is first seen from (radians round the room; 0 = looking in from +z). */
export const shapeAzimuth = (shape) => (shape.view === 'right' ? -Math.PI / 4 : Math.PI / 4);

/** { minX, maxX, minZ, maxZ, maxY, wallH } around everything in a shape (for the camera and the outside). */
export const shapeBounds = (shape) => {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, maxY = 0, wallH = 0;
    for (const s of shape.slabs) {
        minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x + s.w);
        minZ = Math.min(minZ, s.z); maxZ = Math.max(maxZ, s.z + s.d);
        maxY = Math.max(maxY, s.y);
    }
    for (const w of shape.walls) wallH = Math.max(wallH, w.y + w.h);
    return { minX, maxX, minZ, maxZ, maxY, wallH };
};

/** The floor heights of a shape, lowest first ([0] for one floor, [0, 2.4] for a loft, ...). */
export const shapeLevels = (shape) => [...new Set(shape.slabs.map(s => Math.round(s.y * 1000) / 1000))].sort((a, b) => a - b);

/* ---------- Checks (used by scripts/check-corner-rules.mjs) ---------- */

const rectOverlapArea = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.z + a.d, b.z + b.d) - Math.max(a.z, b.z));
const inRect = (s, x, z) => x >= s.x - 1e-6 && x <= s.x + s.w + 1e-6 && z >= s.z - 1e-6 && z <= s.z + s.d + 1e-6;
const DIR_VEC = { '+x': [1, 0], '-x': [-1, 0], '+z': [0, 1], '-z': [0, -1] };

/** The two ends of a stair as points just inside the floors it joins: { low: [x, z], high: [x, z] }. */
export const stairEnds = (st) => {
    const [ux, uz] = DIR_VEC[st.dir] || DIR_VEC['-x'];
    const L = ux ? st.w : st.d;
    const lowX = ux > 0 ? st.x : ux < 0 ? st.x + st.w : st.x + st.w / 2;
    const lowZ = uz > 0 ? st.z : uz < 0 ? st.z + st.d : st.z + st.d / 2;
    return { low: [lowX + ux * 0.1, lowZ + uz * 0.1], high: [lowX + ux * (L + 0.1), lowZ + uz * (L + 0.1)] };
};

/** Problems with a shape (an empty list = fine): overlapping floors on one level, stairs that join nothing, floors nobody can walk to. */
export const shapeProblems = (shape) => {
    const out = [];
    const slabs = shape.slabs;
    for (let i = 0; i < slabs.length; i++) for (let j = i + 1; j < slabs.length; j++) {
        if (Math.abs(slabs[i].y - slabs[j].y) < 0.05 && rectOverlapArea(slabs[i], slabs[j]) > 0.01) out.push(`floors ${slabs[i].id} and ${slabs[j].id} overlap`);
    }
    const slabAtLevel = (x, z, y) => slabs.find(s => Math.abs(s.y - y) < 0.05 && inRect(s, x, z));
    const links = [];
    for (let i = 0; i < slabs.length; i++) for (let j = i + 1; j < slabs.length; j++) {
        const a = slabs[i], b = slabs[j];
        if (Math.abs(a.y - b.y) > 0.05) continue;
        const gapX = Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w)), gapZ = Math.max(a.z - (b.z + b.d), b.z - (a.z + a.d));
        const touchX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), touchZ = Math.min(a.z + a.d, b.z + b.d) - Math.max(a.z, b.z);
        if ((Math.abs(gapX) < 1e-3 && touchZ > 0.5) || (Math.abs(gapZ) < 1e-3 && touchX > 0.5)) links.push([a.id, b.id]);
    }
    for (const st of shape.stairs) {
        const e = stairEnds(st);
        const lo = slabAtLevel(e.low[0], e.low[1], st.fromY), hi = slabAtLevel(e.high[0], e.high[1], st.toY);
        if (!lo) out.push(`stair ${st.id} starts on no floor at ${st.fromY}`);
        if (!hi) out.push(`stair ${st.id} reaches no floor at ${st.toY}`);
        if (lo && hi) links.push([lo.id, hi.id]);
    }
    const seen = new Set(slabs.filter(s => s.y === 0).map(s => s.id));
    for (let grew = true; grew;) {
        grew = false;
        for (const [a, b] of links) {
            if (seen.has(a) !== seen.has(b)) { seen.add(a); seen.add(b); grew = true; }
        }
    }
    for (const s of slabs) if (!seen.has(s.id)) out.push(`floor ${s.id} cannot be reached`);
    return out;
};
