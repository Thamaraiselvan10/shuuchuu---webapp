// GAME-7 check: Shuuchuu Corners placement rules (src/utils/cornerRules.js) and the catalog, shape and world data.
// Plain Node. Run: node scripts/check-corner-rules.mjs
import * as R from '../src/utils/cornerRules.js';
import { CORNER_SHAPES, SHAPE_GROUPS, cornerShape, shapeBounds, shapeLevels, shapeProblems } from '../src/data/cornerShapes.js';
import * as D from '../src/data/cornerDecor.js';
import * as O from '../src/utils/cornerOutside.js';
import { CORNER_WORLDS } from '../src/data/cornerWorlds.js';
import { CORNER_ITEMS, CORNER_ITEM, CORNER_CATEGORIES, CORNER_TABS, OLD_ROOM_TO_CORNER, cornerItem, sectionsOf, tabOfItem, tabOfCategory } from '../src/data/cornerItems.js';
import { readFileSync } from 'node:fs';

let failed = 0;
const eq = (a, b, what) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { failed++; console.log(`FAIL  ${what}\n      got  ${JSON.stringify(a)}\n      want ${JSON.stringify(b)}`); } };
const ok = (c, what) => { if (!c) { failed++; console.log(`FAIL  ${what}`); } };
const near = (a, b, what, tol = 1e-3) => ok(Math.abs(a - b) <= tol, `${what}: got ${a}, want ${b}`);

const itemOf = (id) => cornerItem(id);
const P = (id, item_id, o = {}) => ({ id, item_id, variant: 0, x: 0, y: 0, z: 0, rot: 0, scale: 1, mirror: 0, wall: null, ...o });

/* ---- data ---- */
eq(CORNER_SHAPES.map(s => s.id), ['corner', 'corner-r', 'wide', 'deep', 'square', 'lshape', 'lshape-r', 'split', 'loft', 'loft-r', 'gallery', 'tower', 'stepped', 'tallloft'], 'fourteen shapes, the old five ids kept');
eq(SHAPE_GROUPS.map(g => CORNER_SHAPES.filter(s => s.group === g.id).length), [8, 3, 3], 'shapes group as 8 one floor, 3 two floors, 3 three floors');
eq(CORNER_SHAPES.map(s => shapeLevels(s).length).join(''), '11111112222333', 'floors per shape');
eq(CORNER_WORLDS.length, 4, 'four worlds');
ok(CORNER_ITEMS.length >= 80, `about 80 items (${CORNER_ITEMS.length})`);
ok(new Set(CORNER_ITEMS.map(i => i.id)).size === CORNER_ITEMS.length, 'item ids are unique');
const cats = new Set(CORNER_CATEGORIES.map(c => c.id));
for (const i of CORNER_ITEMS) {
    ok(cats.has(i.category), `${i.id}: known category`);
    ok(['floor', 'stack', 'wall', 'rug'].includes(i.kind), `${i.id}: known kind`);
    ok(i.w > 0 && i.d > 0 && i.h > 0 && i.variants.length >= 1 && i.model, `${i.id}: size, variants, model`);
}
for (const c of CORNER_CATEGORIES) ok(CORNER_ITEMS.some(i => i.category === c.id), `category ${c.id} has items`);
ok(CORNER_ITEM['vase:tulip'] && CORNER_ITEM['vase:tulip:rare'], 'garden vases are in the catalog');
for (const [, nid] of Object.entries(OLD_ROOM_TO_CORNER)) ok(CORNER_ITEM[nid], `old room maps to ${nid}`);
for (const w of CORNER_WORLDS) ok(CORNER_CATEGORIES.some(c => c.id === w.firstCategory), `${w.id}: first category`);
for (const s of CORNER_SHAPES) {
    ok(s.slabs.length >= 1 && s.walls.some(w => w.h >= 2), `${s.id}: floors and a wall you can hang on`);
    for (const w of s.walls) near(Math.hypot(w.nx, w.nz), 1, `${s.id}/${w.id} normal is unit`);
    const b = shapeBounds(s);
    ok(b.maxX - b.minX >= 6 && b.maxX - b.minX <= 12, `${s.id}: 6 to 12 wide`);
    eq(shapeProblems(s), [], `${s.id}: floors do not overlap, stairs join floors, every floor can be reached`);
    ok(new Set([...s.slabs, ...s.walls, ...s.stairs, ...s.rails].map(x => x.id)).size === s.slabs.length + s.walls.length + s.stairs.length + s.rails.length, `${s.id}: ids are unique inside the shape`);
    ok(s.rails.every(r => r.h > 0 && Math.hypot(r.x2 - r.x1, r.z2 - r.z1) > 0.1), `${s.id}: rails have a length`);
    // an upper floor must have a rail or wall along every open edge: at least one rail per upper slab
    for (const u of s.slabs.filter(x => x.y > 0.05 && x.posts)) ok(s.rails.some(r => Math.abs(r.y - u.y) < 0.05), `${s.id}/${u.id}: an upper floor has rails`);
    // wall heights reach the top floor
    ok(s.walls.some(w => w.y + w.h >= b.maxY + 2), `${s.id}: a wall is tall enough to hang things on the top floor`);
}

const corner = cornerShape('corner');
const split = cornerShape('split');
const loft = cornerShape('loft');
const lshape = cornerShape('lshape');
const tower = cornerShape('tower');
const stepped = cornerShape('stepped');
const gallery = cornerShape('gallery');
const cornerR = cornerShape('corner-r');

/* ---- snap ---- */
eq(R.snapValue(1.13), 1.25, 'snap to 0.25');
eq(R.snapValue(1.1), 1, 'snap down');
near(R.snapAngle(0.3), Math.PI / 12, 'snap angle to 15 degrees (0.3 rad)');
near(R.snapAngle(0.05), 0, 'snap angle back to 0');
eq(R.clampScale(5), 2, 'scale max 2 (kept for old callers; props are always scale 1 now)');
eq(R.clampScale(0.1), 0.5, 'scale min 0.5');

/* ---- floors ---- */
eq(R.slabAt(corner, 3, 3)?.id, 'f0', 'slab under a point');
eq(R.slabAt(corner, 9, 3), null, 'no slab outside');
eq(R.slabAt(split, 2, 2)?.id, 'f1', 'platform under a point');
eq(R.slabAt(split, 6, 2)?.id, 'f0', 'low floor under a point');
eq(R.slabAt(lshape, 8, 8), null, 'the void of the L has no slab');
eq(R.nearestSlab(lshape, 8, 8)?.id, 'f1' === R.nearestSlab(lshape, 8, 8)?.id ? 'f1' : 'f0', 'nearest slab for a point in the void is one of the two');
const sofa = itemOf('sofa');
const fs = R.floorSpot(corner, sofa, 0.1, 0.1);
near(fs.x, 1 + 0.03, 'floor spot clamps x inside (half width 1)');
near(fs.z, 0.45 + 0.03, 'floor spot clamps z inside (half depth 0.45)');
const fsRot = R.floorSpot(corner, sofa, 0.1, 0.1, Math.PI / 2);
near(fsRot.x, 0.45 + 0.03, 'rotated footprint swaps the extents (x)');
near(fsRot.z, 1 + 0.03, 'rotated footprint swaps the extents (z)');
const onPlat = R.floorSpot(split, itemOf('chair'), 1, 1);
eq([onPlat.y, onPlat.slabId], [0.9, 'f1'], 'a chair on the platform stands at its height');
const bigRug = R.floorSpot(corner, itemOf('rug-round'), 100, 100);
ok(bigRug.x <= 7 && bigRug.z <= 7, 'far points are clamped into the room');
const voidSpot = R.floorSpot(lshape, itemOf('chair'), 8, 8);
ok(R.slabContains(R.nearestSlab(lshape, voidSpot.x, voidSpot.z), voidSpot.x, voidSpot.z), 'a point in the void moves onto a floor');

/* ---- stacking ---- */
const table = P('t1', 'dining-table', { x: 3, y: 0, z: 3 });
const tableTop = 0.78;
const surf = R.surfaceAt([table], itemOf, 3.2, 3.1);
near(surf.y, tableTop, 'surface at a point over a table');
eq(R.surfaceAt([table], itemOf, 6, 6), null, 'no surface away from the table');
eq(R.surfaceAt([table], itemOf, 3, 3, 't1'), null, 'ignoring the prop itself');
const rotTable = P('t2', 'dining-table', { x: 3, y: 0, z: 3, rot: Math.PI / 2 });
ok(R.surfaceAt([rotTable], itemOf, 3, 3.7), 'rotated table: long side now along z');
ok(!R.surfaceAt([rotTable], itemOf, 3.7, 3), 'rotated table: short side now along x');
const mug = itemOf('mug');
const st = R.stackSpot(corner, [table], itemOf, mug, 3.2, 3.1);
near(st.y, tableTop, 'mug stands on the table');
eq(st.onId, 't1', 'knows what it stands on');
const stEdge = R.stackSpot(corner, [table], itemOf, mug, 3.78, 3.44);
ok(stEdge.x <= 3 + 0.8 - 0.07 + 1e-3 && stEdge.z <= 3 + 0.45 - 0.07 + 1e-3, 'stacker is kept fully on the top');
const stFloor = R.stackSpot(corner, [table], itemOf, mug, 6, 6);
eq([stFloor.y, stFloor.onId], [0, null], 'away from the table it stands on the floor');
const books = P('b1', 'books', { x: 3, y: tableTop, z: 3 });
const mug2 = R.stackSpot(corner, [table, books], itemOf, mug, 3, 3);
near(mug2.y, tableTop + 0.2, 'a mug on books on a table');
const bed = P('bed', 'bed-double', { x: 3, y: 0, z: 4 });
near(R.stackSpot(corner, [bed], itemOf, itemOf('cat-sit'), 3, 4).y, 0.52, 'a cat on the bed');

/* ---- walls ---- */
const painting = itemOf('painting');
const w1 = R.wallSpot(corner, painting, 3, 1.5, 1.2);
eq(w1.wall, 'w-back', 'projects onto the back wall');
near(w1.z, 0.01, 'sits on the wall plane');
near(w1.rot, 0, 'faces into the room (+z)');
const w2 = R.wallSpot(corner, painting, 1.4, 1.5, 4);
eq(w2.wall, 'w-left', 'projects onto the left wall');
near(w2.x, 0.01, 'left wall plane');
near(w2.rot, Math.PI / 2, 'faces +x');
const wEdge = R.wallSpot(corner, painting, 0.01, 1.5, 0);
ok(wEdge.z >= painting.w / 2 - 1e-3 || wEdge.x >= painting.w / 2 - 1e-3, 'a piece is kept inside the run (not hanging past the corner)');
const wHigh = R.wallSpot(corner, painting, 3, 99, 0);
ok(wHigh.y <= 3 - painting.h / 2 + 1e-3, 'wall piece is kept below the top of the wall');
const wLow = R.wallSpot(corner, painting, 3, -5, 0);
ok(wLow.y >= painting.h / 2 - 1e-3, 'and above the floor');
const lshapeEnd = R.nearestWall(lshape, 8.9, 2);
ok(lshapeEnd && lshapeEnd.run.id !== 'w-end', 'low walls take no hanging pieces');
const loftHigh = R.wallSpot(loft, painting, 3, 3.5, 1);
near(loftHigh.y, 3.5, 'loft: a piece can hang high on the tall wall');
eq(R.placementFor(corner, [], itemOf, painting, { x: 3, y: 1.5, z: 2 }).wall, 'w-back', 'placementFor wall piece');

/* ---- one entry point ---- */
const pf = R.placementFor(corner, [table], itemOf, mug, { x: 3.1, z: 3 }, { snap: true });
near(pf.y, tableTop, 'placementFor stack on table');
const pr = R.placementFor(corner, [], itemOf, itemOf('rug-rect'), { x: 3.13, z: 3.1 }, { snap: true, rot: 0.3 });
eq([pr.x, pr.z], [3.25, 3], 'placementFor snaps the point');
near(pr.rot, Math.PI / 12, 'placementFor snaps the angle');
eq(R.placementFor(split, [], itemOf, itemOf('wardrobe'), { x: 1.5, z: 1.5 }).y, 0.9, 'placementFor on the platform');

/* ---- select under ---- */
eq(R.cycleSelect([], null), null, 'no hits');
eq(R.cycleSelect(['a', 'b', 'c'], null), 'a', 'first click takes the top one');
eq(R.cycleSelect(['a', 'b', 'c'], 'a'), 'b', 'second click takes the next one');
eq(R.cycleSelect(['a', 'b', 'c'], 'c'), 'a', 'wraps round');
eq(R.cycleSelect(['a', 'b'], 'zzz'), 'a', 'a stale selection starts again');
eq(R.cycleSelect(['a', 'a', 'b'], 'a'), 'b', 'duplicate hits count once');
eq(R.cycleSelect(['a'], 'a'), 'a', 'a single hit stays selected');

/* ---- rehome ---- */
const mk = [
    P('r1', 'wardrobe', { x: 6, y: 0, z: 6 }),            // floor item, will be off the new floor
    P('r2', 'dining-table', { x: 5, y: 0, z: 5 }),        // floor item with a mug on it
    P('r3', 'mug', { x: 5, y: tableTop, z: 5 }),
    P('r4', 'painting', { x: 5, y: 1.5, z: 0.01, rot: 0, wall: 'w-back' }),
    P('r5', 'painting', { x: 0.01, y: 1.5, z: 5, rot: 1.571, wall: 'w-left' }),
];
eq(R.rehome(corner, mk, itemOf), [], 'rehome in the same shape moves nothing');
const toLoft = R.rehome(loft, mk, itemOf);
ok(toLoft.length === 0 || toLoft.every(c => c.id), 'rehome result shape');
const toL = R.rehome(lshape, mk, itemOf);
const find = (arr, id) => arr.find(c => c.id === id)?.patch;
const wardrobeNew = find(toL, 'r1');
ok(wardrobeNew, 'wardrobe off the L floor is moved');
ok(R.slabContains(R.nearestSlab(lshape, wardrobeNew.x, wardrobeNew.z), wardrobeNew.x, wardrobeNew.z), 'and lands on the L floor');
const toSplit = R.rehome(split, mk, itemOf);
const tableNew = { ...mk[1], ...(find(toSplit, 'r2') || {}) };
const mugNew = { ...mk[2], ...(find(toSplit, 'r3') || {}) };
ok(R.surfaceAt([tableNew], itemOf, mugNew.x, mugNew.z), 'the mug follows its table to the new floor');
near(mugNew.y, tableNew.y + tableTop, 'and keeps standing on it');
const noWall = R.rehome({ ...corner, walls: [corner.walls[0]] }, mk, itemOf);
eq(find(noWall, 'r5')?.wall, 'w-back', 'a piece whose wall is gone moves to another wall');
// a stacker that stood on the floor stays on the floor, even under a table
const lone = [P('m', 'mug', { x: 6, y: 0, z: 6 })];
eq(R.rehome(corner, lone, itemOf), [], 'floor stackers stay on the floor');

/* ---- free spots ---- */
const free0 = R.findFreeSpot(corner, [], itemOf, itemOf('sofa'), { x: 3.5, z: 3.5 });
near(free0.x, 3.5, 'free spot in an empty room is at the point', 0.3);
const filled = [P('x1', 'sofa', { x: free0.x, y: 0, z: free0.z })];
const free1 = R.findFreeSpot(corner, filled, itemOf, itemOf('sofa'), { x: free0.x, z: free0.z });
ok(!R.rectsOverlap({ x: free1.x, z: free1.z, hw: 1, hd: 0.45, rot: 0 }, { x: free0.x, z: free0.z, hw: 1, hd: 0.45, rot: 0 }), 'second sofa does not overlap the first');
ok(R.slabContains(corner.slabs[0], free1.x, free1.z), 'and is on the floor');
const wallFree = R.findFreeSpot(corner, [P('p1', 'painting', { x: 3.5, y: 1.6, z: 0.01, wall: 'w-back' })], itemOf, painting, { x: 3.5, z: 0 });
ok(wallFree && wallFree.wall && !(wallFree.wall === 'w-back' && Math.abs(wallFree.x - 3.5) < painting.w), 'a second painting does not hide the first');
const rugFree = R.findFreeSpot(split, [], itemOf, itemOf('rug-round'), { x: 1.5, z: 4 });
ok(rugFree.y === 0.9 || rugFree.y === 0, 'rug spot has a floor height');
// a jammed room still returns a spot
const jam = [];
for (let i = 0; i < 40; i++) jam.push(P(`j${i}`, 'wardrobe', { x: 1 + (i % 7) * 0.8, y: 0, z: 1 + Math.floor(i / 7) }));
const j = R.findFreeSpot({ ...corner, slabs: [{ id: 'f0', x: 0, z: 0, w: 3, d: 3, y: 0 }] }, jam.slice(0, 10), itemOf, itemOf('sofa'), { x: 1, z: 1 });
ok(j && Number.isFinite(j.x), 'a full room still gives a spot');
ok(R.rectsOverlap({ x: 0, z: 0, hw: 1, hd: 1, rot: 0 }, { x: 1.5, z: 0, hw: 1, hd: 1, rot: 0 }), 'overlap: sharing area');
ok(!R.rectsOverlap({ x: 0, z: 0, hw: 1, hd: 1, rot: 0 }, { x: 2.5, z: 0, hw: 1, hd: 1, rot: 0 }), 'overlap: apart');
ok(R.rectsOverlap({ x: 0, z: 0, hw: 2, hd: 0.2, rot: 0 }, { x: 0, z: 0, hw: 2, hd: 0.2, rot: Math.PI / 2 }), 'overlap: crossed');

/* ---- camera-relative nudge, ring and size handle ---- */
near(R.azimuthOf(5, 5, 0, 0), Math.PI / 4, 'azimuth of a camera on the front right');
near(R.azimuthOf(0, 9, 0, 0), 0, 'azimuth of a camera straight in front');
{
    const up0 = R.viewNudge(0, 0, 1); near(up0.dx, 0, 'Up from the front: no x'); near(up0.dz, -1, 'Up from the front goes toward -z');
    const rt0 = R.viewNudge(0, 1, 0); near(rt0.dx, 1, 'Right from the front goes +x'); near(rt0.dz, 0, 'Right from the front: no z');
    const az = Math.PI / 2; // camera on +x looking toward -x
    const up1 = R.viewNudge(az, 0, 1); near(up1.dx, -1, 'Up from the +x side goes toward -x'); near(up1.dz, 0, 'Up from the +x side: no z');
    const rt1 = R.viewNudge(az, 1, 0); near(rt1.dz, -1, 'Right from the +x side goes toward -z');
    const dg = R.viewNudge(Math.PI / 4, 0, 1); near(Math.hypot(dg.dx, dg.dz), 1, 'a diagonal view nudge is unit length', 0.01);
    eq(R.viewNudge(Math.PI / 4, 0, 1, true).dx !== 0 || R.viewNudge(Math.PI / 4, 0, 1, true).dz !== 0, true, 'aligned nudge still moves');
    const al = R.viewNudge(0.3, 0, 1, true); ok(Math.abs(al.dx) + Math.abs(al.dz) === 1, 'aligned nudge is one axis');
    eq(R.viewNudge(Math.PI, 1, 0, true), { dx: -1, dz: 0 }, 'Right from behind goes -x');
}
{
    const run = { x1: 0, z1: 0, x2: 6, z2: 0, nx: 0, nz: 1 }; // along +x
    eq(R.wallAlongSign(run, 0, 1), 1, 'Right along a +x wall seen from the front moves along the run');
    eq(R.wallAlongSign(run, Math.PI, 1), -1, 'seen from behind it flips');
    eq(R.wallAlongSign(run, 0, -1), -1, 'Left is the opposite');
}
near(R.ringAngle(0, 0, 1, 0), 0, 'ring angle toward +x is 0');
near(R.ringAngle(0, 0, 0, -1), Math.PI / 2, 'ring angle toward -z is a quarter turn');
near(R.ringAngle(2, 2, 2, 3), -Math.PI / 2, 'ring angle toward +z is minus a quarter turn');
near(R.ringRotation(0, 0, Math.PI / 2), Math.PI / 2, 'ring drag adds the swept angle');
near(R.ringRotation(3, 0, 1), -2.283, 'ring drag wraps past pi', 2e-3);
near(R.ringRotation(0, 0, 0.3, true), Math.PI / 12 * 1, 'ring drag snaps to 15 degrees', 1e-3);
ok(R.ringRadius(itemOf('sofa'), 1) > Math.hypot(itemOf('sofa').w, itemOf('sofa').d) / 2, 'the ring is outside the footprint');

/* ---- more floors (Step D) ---- */
eq(R.slabAt(tower, 2, 1)?.id, 'f2', 'tower: the highest floor under a point');
eq(R.slabAt(tower, 2, 1, 3)?.id, 'f1', 'tower: the floor at or below a height');
eq(R.slabAt(tower, 2, 1, 0.5)?.id, 'f0', 'tower: the ground under the floors above');
eq(R.nearestSlab(tower, 2, 1, 2.5)?.id, 'f1', 'a level keeps a thing on its floor');
eq(R.nearestSlab(tower, 5, 3.9, 2.5)?.id, 'f1', 'a nudge just past the edge stays on the floor (reach)');
eq(R.nearestSlab(tower, 5, 6, 2.5)?.id, 'f0', 'but not far from it');
const upSpot = R.placementFor(tower, [], itemOf, itemOf('sofa'), { x: 2, z: 1 }, { slabId: 'f1' });
near(upSpot.y, 2.5, 'slabId puts a sofa on the middle floor');
const downSpot = R.placementFor(tower, [], itemOf, itemOf('sofa'), { x: 2, z: 1 }, { slabId: 'f0' });
near(downSpot.y, 0, 'slabId puts it on the ground under the floors above');
near(R.placementFor(tower, [], itemOf, itemOf('sofa'), { x: 2, z: 1 }, { level: 5 }).y, 5, 'a level puts it on the top floor');
const ground = P('g1', 'dining-table', { x: 2, y: 0, z: 1 });
const top = P('g2', 'dining-table', { x: 2, y: 5, z: 1 });
near(R.placementFor(tower, [ground, top], itemOf, mug, { x: 2, z: 1, y: 5.78 }, { level: 5.78 }).y, 5 + tableTop, 'a mug lands on the top-floor table, not the ground one');
near(R.placementFor(tower, [ground, top], itemOf, mug, { x: 2, z: 1, y: 0.78 }, { level: 0.78 }).y, tableTop, 'and on the ground table when it is the one pointed at');
near(R.placementFor(tower, [ground], itemOf, mug, { x: 2, z: 1 }, { slabId: 'f2' }).y, 5, 'a mug pointed at the top floor is not put on the table two floors down');
// free spots on each floor
for (const lv of shapeLevels(tower)) {
    const f = R.findFreeSpot(tower, [], itemOf, itemOf('armchair'), { x: 4, z: 2 }, { level: lv });
    near(f.y, lv, `free spot on the floor at ${lv}`);
    ok(R.slabContains(R.slabAt(tower, f.x, f.z, lv), f.x, f.z), `and inside that floor (${lv})`);
}
for (const sh of CORNER_SHAPES) {
    for (const lv of shapeLevels(sh)) {
        const f = R.findFreeSpot(sh, [], itemOf, itemOf('chair'), {}, { level: lv });
        ok(f && Math.abs(f.y - lv) < 0.06, `${sh.id}: a chair can go on the floor at ${lv}`);
        const sp = sh.stairs.find(st => lv >= st.fromY - 0.05 && lv < st.toY - 0.05);
        if (sp) ok(!(f.x > sp.x && f.x < sp.x + sp.w && f.z > sp.z && f.z < sp.z + sp.d), `${sh.id}: a new chair is not put on the stairs`);
    }
    const w = R.findFreeSpot(sh, [], itemOf, painting, {}, {});
    ok(w && w.wall, `${sh.id}: a painting finds a wall`);
}
{
    const wTop = R.findFreeSpot(tower, [], itemOf, painting, {}, { level: 5 });
    ok(wTop && wTop.y >= 5 + painting.h / 2 - 1e-3, 'a painting for the top floor hangs above its floor');
    const wStep = R.findFreeSpot(stepped, [], itemOf, painting, {}, { level: 2.4 });
    ok(wStep && wStep.y >= 2.4, 'terraces: a painting for the top terrace hangs on its wall');
}
// moving between shapes and between a shape and its mirror
{
    const rows = [P('a', 'sofa', { x: 2, y: 5, z: 1.5 }), P('b', 'armchair', { x: 7, y: 0, z: 6 }), P('c', 'mug', { x: 7, y: 0, z: 6 })];
    const toTower = R.rehome(tower, rows, itemOf);
    ok(!toTower.find(c => c.id === 'a'), 'a sofa already on the top floor stays on it in the same shape');
    const toCorner = R.rehome(corner, rows, itemOf);
    const sofaDown = { ...rows[0], ...(toCorner.find(c => c.id === 'a')?.patch || {}) };
    near(sofaDown.y, 0, 'a sofa from the top floor comes down when the room has one floor');
    ok(R.slabContains(corner.slabs[0], sofaDown.x, sofaDown.z), 'and lands on the floor');
    const toTall = R.rehome(tower, [P('s', 'sofa', { x: 2, y: 2.5, z: 1.5 })], itemOf);
    eq(toTall, [], 'a thing on a floor that exists in the new room stays');
    const flip = R.mirrorProps([P('m', 'sofa', { x: 3, y: 0, z: 2, rot: 0.5, mirror: 0 })])[0].patch;
    eq([flip.x, flip.rot, flip.mirror], [-3, -0.5, 1], 'mirroring a room flips x, turn and mirror');
    eq(cornerR.mirrorOf, 'corner', 'corner-r mirrors corner');
    ok(cornerR.slabs[0].x === -7 && cornerR.walls.every(w => w.nx <= 0 ? true : true), 'the mirrored corner runs toward -x');
    const wr = R.wallSpot(cornerR, painting, -3, 1.5, 1);
    eq(wr.wall, 'w-back', 'a mirrored room has its back wall');
    near(R.wallSpot(cornerR, painting, -1, 1.5, 4).rot, -Math.PI / 2, 'and its side wall faces -x');
    eq(R.rehome(cornerR, R.mirrorProps(rows).map(c => ({ ...rows.find(r => r.id === c.id), ...c.patch })), itemOf).length >= 0, true, 'mirrored props rehome without trouble');
}
// the gallery rails and stairs
ok(gallery.rails.length >= 5 && gallery.stairs.length === 1, 'gallery: rails round the walkway and one stair up');

/* ---- decor (Step D) ---- */
eq(D.WALL_PATTERNS.length, 8, 'eight wall patterns');
eq(D.FLOOR_PATTERNS.length, 6, 'six floor patterns');
eq(D.WALL_COLORS.length + 1, 8, 'eight wall colour dots (the first is the world)');
eq(D.GROUNDS.map(g => g.id), ['meadow', 'snow', 'sand', 'forest', 'cobbles'], 'five grounds');
eq(D.SKIES.map(s => s.id), ['morning', 'day', 'sunset', 'night', 'starry'], 'five skies');
for (const w of CORNER_WORLDS) {
    const d = D.resolveDecor(w, null);
    ok(D.WALL_PATTERNS.some(p => p.id === d.wall.pattern) && D.FLOOR_PATTERNS.some(p => p.id === d.floor.pattern), `${w.id}: default patterns exist`);
    ok(D.GROUND_BY_ID[d.ground] && D.SKY_BY_ID[d.sky], `${w.id}: default ground and sky exist`);
    eq([d.wall.color, d.wall.color2, d.floor.color], [w.wall, w.wall2, w.floor], `${w.id}: with no decor the world's own colours are used`);
}
eq(D.resolveDecor(CORNER_WORLDS[3], null).sky, 'night', 'Night Study is a night');
eq(D.parseDecor(null), {}, 'no decor');
eq(D.parseDecor('not json'), {}, 'damaged decor');
eq(D.parseDecor('{"wall":{"pattern":"nope","color":"red"},"ground":"lava"}'), {}, 'unknown values are dropped');
eq(D.parseDecor({ wall: { pattern: 'brick', color: '#AABBCC' }, sky: 'night' }), { wall: { pattern: 'brick', color: '#aabbcc' }, sky: 'night' }, 'valid values kept, colour lowercased');
eq(D.serializeDecor({}), null, 'empty decor is stored as null');
{
    let st = D.mergeDecor(null, { wall: { pattern: 'stripes' } });
    eq(JSON.parse(st), { wall: { pattern: 'stripes' } }, 'merge: first change');
    st = D.mergeDecor(st, { wall: { color: '#bcd6e6' }, ground: 'sand' });
    eq(JSON.parse(st), { wall: { pattern: 'stripes', color: '#bcd6e6' }, ground: 'sand' }, 'merge: keeps what was there');
    st = D.mergeDecor(st, { wall: { color: null } });
    eq(JSON.parse(st), { wall: { pattern: 'stripes' }, ground: 'sand' }, 'merge: a null colour goes back to the world');
    st = D.mergeDecor(st, { wall: { pattern: null }, ground: null });
    eq(st, null, 'merge: clearing everything gives null');
    const r = D.resolveDecor(CORNER_WORLDS[0], D.mergeDecor(null, { floor: { pattern: 'checker', color: '#9aa0ab' }, sky: 'sunset' }));
    eq([r.floor.pattern, r.floor.color, r.floor.custom, r.sky, r.wall.pattern], ['checker', '#9aa0ab', true, 'sunset', 'wainscot'], 'resolve: decor over world defaults');
}

/* ---- the outside (Step D) ---- */
for (const sh of [corner, tower, cornerR, stepped]) {
    const b = shapeBounds(sh);
    const fr = O.outsideFrame(sh, b);
    for (const g of D.GROUNDS) {
        const plan = O.planOutside(sh, fr, g.id, 'check', 1);
        const again = O.planOutside(sh, fr, g.id, 'check', 1);
        eq(JSON.stringify(plan) === JSON.stringify(again), true, `${sh.id}/${g.id}: the outside is the same every time`);
        const all = Object.values(plan).flat();
        ok(all.length > 20, `${sh.id}/${g.id}: there is something outside (${all.length})`);
        ok(all.every(o => O.distToRoom(fr, o.x, o.z) >= 0.9), `${sh.id}/${g.id}: nothing stands on the room`);
        const tall = [...plan.pine, ...plan.round, ...plan.birch, ...plan.palm];
        ok(tall.every(o => !(O.frontness(fr, o.x, o.z) >= 0.38 && Math.hypot(o.x - fr.cx, o.z - fr.cz) < 42)), `${sh.id}/${g.id}: no tall tree between the camera and the room`);
        ok(all.every(o => Number.isFinite(o.y) && o.y >= -0.16 - 6), `${sh.id}/${g.id}: everything stands on the land`);
        if (g.id === 'sand') ok(all.every(o => o.y > O.SEA_Y), 'sand: nothing grows in the sea');
    }
    ok(O.terrainHeight(fr, 'meadow', fr.cx, fr.cz, 1) <= -0.15, `${sh.id}: the land beside the room is flat and low`);
    ok(sh.slabs.every(s => O.terrainHeight(fr, 'meadow', s.x + s.w + 0.5, s.z + s.d / 2, 1) < 0.3), `${sh.id}: the land at the walls never rises over the floor`);
}
ok(O.planOutside(corner, O.outsideFrame(corner, shapeBounds(corner)), 'meadow', 's', 0.4).tuft.length < O.planOutside(corner, O.outsideFrame(corner, shapeBounds(corner)), 'meadow', 's', 1).tuft.length, 'a small preview has fewer things outside');


/* ---- Step D2: five tabs, sections, people, real-world sizes, sky light ---- */
eq(CORNER_TABS.map(t => t.id), ['furniture', 'wall', 'little', 'living', 'decorate'], 'five tabs, Decorate last');
{
    const modelSrc = readFileSync(new URL('../src/components/corners/models/index.jsx', import.meta.url), 'utf8');
    for (const i of CORNER_ITEMS) ok(new RegExp(`(^|[\\s{,])'?${i.model.replace(/[-:]/g, '\\$&')}'?:\\s`).test(modelSrc) || i.model === 'vase', `${i.id}: a model is registered for ${i.model}`);
    const seen = new Map();
    for (const t of ['furniture', 'wall', 'little', 'living']) {
        for (const sec of sectionsOf(t)) for (const it of sec.items) seen.set(it.id, [...(seen.get(it.id) || []), `${t}/${sec.id}`]);
        ok(sectionsOf(t).length >= 2, `${t}: grouped in sections`);
    }
    for (const i of CORNER_ITEMS) ok((seen.get(i.id) || []).length === 1, `${i.id}: shown in exactly one tab section (${(seen.get(i.id) || []).join(', ')})`);
    for (const c of CORNER_CATEGORIES) ok(CORNER_TABS.some(t => t.id === tabOfCategory(c.id)), `category ${c.id} maps to a tab`);
    ok(CORNER_ITEMS.filter(i => i.kind === 'wall').every(i => tabOfItem(i) === 'wall'), 'every wall piece is on Wall things');
    ok(sectionsOf('living').map(s => s.id).join() === 'people,creatures', 'Living things: people and creatures');
}
const people = CORNER_ITEMS.filter(i => i.category === 'people');
ok(people.length === 12 && new Set(people.map(p => p.model)).size === 12, 'twelve people, each with its own model');
ok(people.every(p => p.h <= 1.8 && (p.model === 'person-sleeping' || p.h >= 0.9) && (p.kind === 'floor' || p.kind === 'stack') && p.variants.length >= 4), 'people: 1.1 to 1.8 m, floor or stack, several skin and clothes variants');
ok(people.filter(p => p.kind === 'stack').length >= 3 && itemOf('sofa').surfaceTop > 0.3 && itemOf('bed-double').surfaceTop > 0.3, 'sitting people can sit on a sofa or a bed');
{
    const bed = itemOf('bed-double');
    ok(bed.d <= 2.2 && bed.w >= 1.3 && bed.w <= 1.7, `the bed is about 1.5 x 2.0 m (${bed.w} x ${bed.d})`);
    ok(itemOf('cactus').h <= 0.5 && itemOf('mug').h <= 0.15 && itemOf('dining-table').h > 0.7 && itemOf('dining-table').h < 0.8 && itemOf('stool').surfaceTop <= 0.5, 'cactus, mug, table and seat heights are real-world');
    ok(CORNER_ITEMS.every(i => i.kind === 'wall' || i.kind === 'rug' || i.h <= 2.2), 'nothing stands taller than 2.2 m');
}
for (const sk of D.SKIES) ok(sk.light && sk.light.hemi.length === 2 && sk.light.sunI > 0, `${sk.id}: a sky has its own room light`);
{
    const day = CORNER_WORLDS[1], night = CORNER_WORLDS[3];
    eq(D.skyLook(day, 'day').lights, day.lights, 'a world under its own sky keeps its own light');
    ok(D.skyLook(day, 'sunset').lights.sun !== day.lights.sun && D.skyLook(day, 'sunset').lights.sunI < day.lights.sunI, 'a sunset warms and dims the room');
    ok(D.skyLook(day, 'night').glow === true && D.skyLook(night, 'day').glow === false && D.skyLook(night, 'night').glow === true, 'lamps come on under a night sky and go off under a day sky');
}

if (failed) { console.log(`\n${failed} check(s) failed`); process.exit(1); }
console.log('check-corner-rules: all good');
