/*
 * Shuuchuu Corners placement rules (GAME-7). Pure: no React, no three.js, no DB.
 *
 * Coordinates: x right, z toward the camera, y up, metres. A prop row is
 *   { id, item_id, variant, x, y, z, rot, scale, mirror, wall }
 * rot is a yaw in radians (three.js rotation.y; 0 faces +z). For floor, rug and stack props, (x, y, z) is the middle of the
 * footprint at its base (y = top of the floor or of the surface it stands on). For wall props, (x, y, z) is the middle of
 * the piece, on the wall plane; `wall` is the wall run id and rot faces into the room.
 * itemOf(itemId) returns a catalog item ({ kind, w, d, h, surfaceTop }) or undefined.
 * shape is an object from data/cornerShapes.js.
 */

export const SNAP = 0.25;
export const SNAP_ANGLE = Math.PI / 12; // 15 degrees
export const MIN_SCALE = 0.5;
export const MAX_SCALE = 2;
const EDGE = 0.03;      // keep this far inside a slab edge
const WALL_GAP = 0.01;  // wall pieces sit just in front of the wall
const MIN_HANG = 2;     // wall runs shorter than this are low walls: nothing hangs there
const EPS = 1e-6;

const num = (n, d = 0) => (Number.isFinite(Number(n)) ? Number(n) : d);
const round3 = (n) => Math.round(n * 1000) / 1000;

export const snapValue = (v, step = SNAP) => Math.round(v / step) * step;
export const snapAngle = (rot, step = SNAP_ANGLE) => Math.round(rot / step) * step;
export const clampScale = (s) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, num(s, 1)));
export const normAngle = (r) => { const t = Math.PI * 2; return ((r % t) + t + Math.PI) % t - Math.PI; };

/* ---------- Floors ---------- */

export const slabContains = (slab, x, z) => x >= slab.x - EPS && x <= slab.x + slab.w + EPS && z >= slab.z - EPS && z <= slab.z + slab.d + EPS;

/** The slab under a point: the highest one at or below maxY (default: any), or null. Floors one above the other are told apart by maxY. */
export const slabAt = (shape, x, z, maxY = Infinity) => {
    let best = null;
    for (const s of shape.slabs) if (s.y <= maxY + 0.05 && slabContains(s, x, z) && (!best || s.y > best.y)) best = s;
    return best;
};

const distToSlab = (s, x, z) => {
    const dx = Math.max(s.x - x, 0, x - (s.x + s.w));
    const dz = Math.max(s.z - z, 0, z - (s.z + s.d));
    return Math.hypot(dx, dz);
};

/**
 * The slab for a point. With a level (a floor height the thing already stands on) a floor on that level wins when the point is on it or
 * within `reach` of it (so a nudge never walks off a loft); else the slab under the point, else the closest slab.
 */
export const nearestSlab = (shape, x, z, level = null, reach = 0.6) => {
    if (level != null) {
        let same = null, sd = Infinity;
        for (const s of shape.slabs) {
            if (Math.abs(s.y - level) > 0.05) continue;
            const d = distToSlab(s, x, z);
            if (d < sd) { sd = d; same = s; }
        }
        if (same && sd <= reach) return same;
    }
    const under = slabAt(shape, x, z, level == null ? Infinity : level);
    if (under) return under;
    let best = null, bd = Infinity;
    for (const s of shape.slabs) {
        const d = distToSlab(s, x, z) + (level == null ? 0 : Math.abs(s.y - level) * 0.3);
        if (d < bd) { bd = d; best = s; }
    }
    return best;
};

/** The slab an operation works on: opts.slabId (the floor under the pointer) first, else opts.level (the height it stands at), else the highest under the point. */
export const chooseSlab = (shape, x, z, opts = {}) => {
    if (opts.slabId) { const s = shape.slabs.find(t => t.id === opts.slabId); if (s) return s; }
    return nearestSlab(shape, x, z, opts.level ?? null, opts.reach ?? 0.6);
};

/** The height of the floor above `slab` at a point (what a prop stacked there must stay under), or Infinity. */
export const ceilingAbove = (shape, slab, x, z) => {
    let hi = Infinity;
    for (const s of shape.slabs) if (s.y > slab.y + 0.05 && slabContains(s, x, z)) hi = Math.min(hi, s.y);
    return hi;
};

/** Half sizes of a rotated, scaled footprint's bounding box. */
export const halfExtents = (item, rot = 0, scale = 1) => {
    const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot));
    const w = item.w * scale, d = item.d * scale;
    return { hw: (c * w + s * d) / 2, hd: (s * w + c * d) / 2 };
};

/** Clamp a centre so a footprint with half sizes (hw, hd) stays inside the slab (a footprint bigger than the slab is centred on it). */
export const clampToSlab = (slab, x, z, hw, hd, margin = EDGE) => {
    const fit = (v, lo, len, half) => {
        const a = lo + half + margin, b = lo + len - half - margin;
        return a > b ? lo + len / 2 : Math.min(b, Math.max(a, v));
    };
    return { x: fit(x, slab.x, slab.w, hw), z: fit(z, slab.z, slab.d, hd) };
};

/** A floor, rug or stack-on-floor spot for a point: clamped inside the nearest slab. { x, y, z, slabId }. */
export const floorSpot = (shape, item, x, z, rot = 0, scale = 1, opts = {}) => {
    const slab = chooseSlab(shape, x, z, opts);
    if (!slab) return { x, y: 0, z, slabId: null };
    const { hw, hd } = halfExtents(item, rot, scale);
    const p = clampToSlab(slab, x, z, hw, hd);
    return { x: round3(p.x), y: slab.y, z: round3(p.z), slabId: slab.id };
};

/* ---------- Footprints and stacking ---------- */

/** Is the world point inside the prop's rotated footprint? */
export const inFootprint = (prop, item, x, z, pad = 0) => {
    const sc = num(prop.scale, 1), r = num(prop.rot);
    const dx = x - num(prop.x), dz = z - num(prop.z);
    const c = Math.cos(r), s = Math.sin(r);
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    return Math.abs(lx) <= (item.w * sc) / 2 + pad && Math.abs(lz) <= (item.d * sc) / 2 + pad;
};

/** Height of the top of a prop (what a stacker would stand on), or null if it has no top. */
export const surfaceY = (prop, item) => (item && item.surfaceTop != null ? num(prop.y) + item.surfaceTop * num(prop.scale, 1) : null);

/** The highest prop under (x, z) with a surfaceTop: { prop, y } or null. Wall pieces never count. */
export const surfaceAt = (props, itemOf, x, z, ignoreId = null, band = null) => {
    let best = null;
    for (const p of props) {
        if (p.id === ignoreId) continue;
        if (band && (num(p.y) < band.lo || num(p.y) >= band.hi)) continue;
        const it = itemOf(p.item_id);
        if (!it || it.kind === 'wall' || it.surfaceTop == null) continue;
        if (!inFootprint(p, it, x, z)) continue;
        const y = surfaceY(p, it);
        if (!best || y > best.y) best = { prop: p, y };
    }
    return best;
};

/** Stand a stacker on a surface prop: the centre is kept inside the top where the stacker fits. */
export const spotOnSurface = (surface, surfaceItem, item, x, z, rot = 0, scale = 1) => {
    const sc = num(surface.prop.scale, 1), r = num(surface.prop.rot);
    const c = Math.cos(r), s = Math.sin(r);
    const dx = x - num(surface.prop.x), dz = z - num(surface.prop.z);
    let lx = dx * c - dz * s, lz = dx * s + dz * c;
    const { hw, hd } = halfExtents(item, rot - r, scale);
    const mx = Math.max(0, (surfaceItem.w * sc) / 2 - hw), mz = Math.max(0, (surfaceItem.d * sc) / 2 - hd);
    lx = Math.min(mx, Math.max(-mx, lx));
    lz = Math.min(mz, Math.max(-mz, lz));
    return { x: round3(num(surface.prop.x) + lx * c + lz * s), y: round3(surface.y), z: round3(num(surface.prop.z) - lx * s + lz * c), onId: surface.prop.id };
};

/** A stacker goes on top of a surface if there is one under the point, else on the floor. */
export const stackSpot = (shape, props, itemOf, item, x, z, rot = 0, scale = 1, ignoreId = null, opts = {}) => {
    // Only surfaces standing on the same floor count: a table on the ground floor is not under a loft you point at.
    const slab = chooseSlab(shape, x, z, opts);
    const band = slab ? { lo: slab.y - 0.02, hi: ceilingAbove(shape, slab, x, z) - 0.05 } : null;
    const surf = surfaceAt(props, itemOf, x, z, ignoreId, band);
    if (surf) return spotOnSurface(surf, itemOf(surf.prop.item_id), item, x, z, rot, scale);
    const f = floorSpot(shape, item, x, z, rot, scale, { slabId: slab?.id });
    return { x: f.x, y: f.y, z: f.z, onId: null, slabId: f.slabId };
};

/* ---------- Walls ---------- */

export const wallLength = (run) => Math.hypot(run.x2 - run.x1, run.z2 - run.z1);
export const canHang = (run) => run.h >= MIN_HANG;
/** Yaw that makes a wall piece face into the room. */
export const wallRot = (run) => Math.atan2(run.nx, run.nz);

const projectOnRun = (run, x, z) => {
    const len = wallLength(run) || 1;
    const ux = (run.x2 - run.x1) / len, uz = (run.z2 - run.z1) / len;
    const t = (x - run.x1) * ux + (z - run.z1) * uz;
    const tc = Math.min(len, Math.max(0, t));
    const px = run.x1 + ux * tc, pz = run.z1 + uz * tc;
    return { t, tc, ux, uz, dist: Math.hypot(x - px, z - pz), len };
};

/** The closest wall run you can hang things on: { run, t, dist } or null. hintId prefers that run when it is close enough. */
export const nearestWall = (shape, x, z, hintId = null) => {
    let best = null;
    for (const run of shape.walls) {
        if (!canHang(run)) continue;
        const pr = projectOnRun(run, x, z);
        const d = pr.dist - (run.id === hintId ? 0.75 : 0);
        if (!best || d < best.score) best = { run, t: pr.tc, dist: pr.dist, score: d };
    }
    return best ? { run: best.run, t: best.t, dist: best.dist } : null;
};

/** Hang a piece: projected onto the nearest hangable wall, facing in. { x, y, z, rot, wall } or null when no wall can take it. */
export const wallSpot = (shape, item, x, y, z, scale = 1, hintId = null) => {
    const nw = nearestWall(shape, x, z, hintId);
    if (!nw) return null;
    const { run } = nw;
    const pr = projectOnRun(run, x, z);
    const half = (item.w * scale) / 2;
    const t = pr.len <= half * 2 ? pr.len / 2 : Math.min(pr.len - half, Math.max(half, pr.t));
    const hh = (item.h * scale) / 2;
    const lo = run.y + hh, hi = run.y + run.h - hh;
    const yy = lo > hi ? run.y + run.h / 2 : Math.min(hi, Math.max(lo, num(y, 1.6)));
    return {
        x: round3(run.x1 + pr.ux * t + run.nx * WALL_GAP), y: round3(yy), z: round3(run.z1 + pr.uz * t + run.nz * WALL_GAP),
        rot: round3(wallRot(run)), wall: run.id,
    };
};

/* ---------- One entry point for "where does this item go if I drop it at this point" ---------- */

/**
 * point: { x, y?, z } (y only matters for wall pieces). opts: { rot, scale, snap, ignoreId, hintWall, slabId, level }.
 * slabId: the floor under the pointer; level: the floor height the thing already stands at (used when there is no pointer).
 * Returns the position fields { x, y, z, rot, wall } to store, or null (a wall piece and no wall to take it).
 */
export const placementFor = (shape, props, itemOf, item, point, opts = {}) => {
    const scale = clampScale(opts.scale ?? 1);
    let x = num(point.x), z = num(point.z);
    let rot = num(opts.rot);
    if (opts.snap) { x = snapValue(x); z = snapValue(z); rot = snapAngle(rot); }
    if (item.kind === 'wall') {
        const y = opts.snap ? snapValue(num(point.y, 1.6)) : point.y;
        const s = wallSpot(shape, item, x, y, z, scale, opts.hintWall);
        return s ? { x: s.x, y: s.y, z: s.z, rot: s.rot, wall: s.wall } : null;
    }
    if (item.kind === 'stack') {
        const s = stackSpot(shape, props, itemOf, item, x, z, rot, scale, opts.ignoreId, { slabId: opts.slabId, level: opts.level });
        return { x: s.x, y: s.y, z: s.z, rot: round3(rot), wall: null };
    }
    const f = floorSpot(shape, item, x, z, rot, scale, { slabId: opts.slabId, level: opts.level }); // floor and rug
    return { x: f.x, y: f.y, z: f.z, rot: round3(rot), wall: null };
};

/* ---------- Select under ---------- */

/** Click the same spot again to pick what is underneath. hits: prop ids nearest first. prev: the selected id (or null). */
export const cycleSelect = (hits, prev = null) => {
    const ids = [...new Set((hits || []).filter(Boolean))];
    if (!ids.length) return null;
    const i = ids.indexOf(prev);
    return i < 0 ? ids[0] : ids[(i + 1) % ids.length];
};

/* ---------- Shape changes ---------- */

const same = (a, b) => Math.abs(num(a) - num(b)) < 1e-3;

/**
 * After the shape changed (or any time): which props must move so everything stands on a floor, on a surface or on a wall again.
 * Returns [{ id, patch }] with only the props that changed. Pure: props are not modified.
 */
export const rehome = (shape, props, itemOf) => {
    const work = props.map(p => ({ ...p }));
    const out = new Map();
    const apply = (p, patch) => {
        const changed = Object.keys(patch).some(k => (typeof patch[k] === 'number' ? !same(patch[k], p[k]) : (patch[k] ?? null) !== (p[k] ?? null)));
        if (!changed) return;
        Object.assign(p, patch);
        out.set(p.id, { ...(out.get(p.id) || {}), ...patch });
    };
    const kindOf = (p) => itemOf(p.item_id)?.kind;

    // 1. walls, floors and rugs first
    for (const p of work) {
        const it = itemOf(p.item_id);
        if (!it) continue;
        if (it.kind === 'wall') {
            const s = wallSpot(shape, it, num(p.x), num(p.y, 1.6), num(p.z), num(p.scale, 1), p.wall);
            if (s) apply(p, s);
        } else if (it.kind === 'floor' || it.kind === 'rug') {
            const f = floorSpot(shape, it, num(p.x), num(p.z), num(p.rot), num(p.scale, 1), { level: num(p.y), reach: 3 });
            apply(p, { x: f.x, y: f.y, z: f.z });
        }
    }
    // 2. stackers, lowest first, so a mug on a book on a table finds the book where it ended up
    const stackers = work.filter(p => kindOf(p) === 'stack').sort((a, b) => num(a.y) - num(b.y));
    for (const p of stackers) {
        const it = itemOf(p.item_id);
        const slab = nearestSlab(shape, num(p.x), num(p.z), num(p.y), 3);
        const wasUp = slab ? num(p.y) > slab.y + 0.02 : false;
        const s = wasUp
            ? stackSpot(shape, work, itemOf, it, num(p.x), num(p.z), num(p.rot), num(p.scale, 1), p.id, { slabId: slab.id })
            : (() => { const f = floorSpot(shape, it, num(p.x), num(p.z), num(p.rot), num(p.scale, 1), { level: num(p.y), reach: 3 }); return { x: f.x, y: f.y, z: f.z }; })();
        apply(p, { x: s.x, y: s.y, z: s.z });
    }
    return [...out.entries()].map(([id, patch]) => ({ id, patch }));
};

/* ---------- Free spots ---------- */

const corners = (cx, cz, hw, hd, rot) => {
    const c = Math.cos(rot), s = Math.sin(rot);
    return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([lx, lz]) => [cx + lx * c + lz * s, cz - lx * s + lz * c]);
};
/** Do two rotated rectangles overlap? (separating axis test) a, b = { x, z, hw, hd, rot } with true half sizes. */
export const rectsOverlap = (a, b) => {
    const ca = corners(a.x, a.z, a.hw, a.hd, a.rot || 0), cb = corners(b.x, b.z, b.hw, b.hd, b.rot || 0);
    for (const r of [a.rot || 0, b.rot || 0]) {
        for (const ang of [r, r + Math.PI / 2]) {
            const ax = Math.cos(ang), az = -Math.sin(ang);
            const pa = ca.map(([x, z]) => x * ax + z * az), pb = cb.map(([x, z]) => x * ax + z * az);
            if (Math.max(...pa) <= Math.min(...pb) + 1e-6 || Math.max(...pb) <= Math.min(...pa) + 1e-6) return false;
        }
    }
    return true;
};

const rectOf = (p, it) => ({ x: num(p.x), z: num(p.z), hw: (it.w * num(p.scale, 1)) / 2, hd: (it.d * num(p.scale, 1)) / 2, rot: num(p.rot) });

/**
 * A free place near a point for a new item. opts: { rot, scale, level } (level: only that floor height). Returns { x, y, z, rot, wall } (always something:
 * if the room is full the nearest clamped spot is returned, because overlapping is allowed when decorating).
 */
export const findFreeSpot = (shape, props, itemOf, item, near = {}, opts = {}) => {
    const scale = clampScale(opts.scale ?? 1);
    const rot = num(opts.rot);
    const nx = num(near.x), nz = num(near.z);

    if (item.kind === 'wall') {
        const taken = props.filter(p => itemOf(p.item_id)?.kind === 'wall');
        let best = null;
        for (const run of shape.walls) {
            if (!canHang(run)) continue;
            const len = wallLength(run), half = (item.w * scale) / 2, hh = (item.h * scale) / 2;
            const ux = (run.x2 - run.x1) / len, uz = (run.z2 - run.z1) / len;
            const yWant = opts.level != null ? opts.level + 1.6 : run.y + 1.6;
            if (opts.level != null && (yWant + hh > run.y + run.h + 1e-6 || yWant - hh < run.y - 1e-6)) continue;
            const y = Math.min(run.y + run.h - hh, Math.max(run.y + hh, yWant));
            for (let t = Math.min(half, len / 2); t <= Math.max(len - half, len / 2) + EPS; t += 0.25) {
                const x = run.x1 + ux * t + run.nx * WALL_GAP, z = run.z1 + uz * t + run.nz * WALL_GAP;
                const busy = taken.some(p => {
                    if (p.wall !== run.id) return false;
                    const o = itemOf(p.item_id);
                    const pt = (num(p.x) - run.x1) * ux + (num(p.z) - run.z1) * uz;
                    return Math.abs(pt - t) < (o.w * num(p.scale, 1) + item.w * scale) / 2 && Math.abs(num(p.y) - y) < (o.h * num(p.scale, 1) + item.h * scale) / 2;
                });
                const d = Math.hypot(x - nx, z - nz) + (busy ? 1000 : 0);
                if (!best || d < best.d) best = { d, spot: { x: round3(x), y: round3(y), z: round3(z), rot: round3(wallRot(run)), wall: run.id } };
            }
        }
        return best ? best.spot : null;
    }

    const others = props.map(p => ({ p, it: itemOf(p.item_id) })).filter(o => o.it && (item.kind === 'rug' ? o.it.kind === 'rug' : (o.it.kind === 'floor' || o.it.kind === 'stack')));
    const mine = (x, z) => ({ x, z, hw: (item.w * scale) / 2, hd: (item.d * scale) / 2, rot });
    const candidates = [];
    // Stairs take floor room: a new thing is never put on one (they are blocks from their low floor up to their high floor).
    const stairBlocks = (shape.stairs || []).map(st => ({ x: st.x + st.w / 2, z: st.z + st.d / 2, hw: st.w / 2, hd: st.d / 2, rot: 0, from: st.fromY, to: st.toY }));
    for (const slab of shape.slabs) {
        if (opts.level != null && Math.abs(slab.y - opts.level) > 0.05) continue;
        const { hw, hd } = halfExtents(item, rot, scale);
        for (let x = slab.x + hw + EDGE; x <= slab.x + slab.w - hw - EDGE + EPS; x += 0.5) {
            for (let z = slab.z + hd + EDGE; z <= slab.z + slab.d - hd - EDGE + EPS; z += 0.5) {
                if (stairBlocks.some(b => slab.y >= b.from - 0.05 && slab.y < b.to - 0.05 && rectsOverlap({ x, z, hw: item.w * scale / 2, hd: item.d * scale / 2, rot }, b))) continue;
                candidates.push({ x, z, y: slab.y, d: Math.hypot(x - nx, z - nz) });
            }
        }
    }
    candidates.sort((a, b) => a.d - b.d);
    for (const c of candidates) {
        const r = mine(c.x, c.z);
        const clash = others.some(o => Math.abs(num(o.p.y) - c.y) < 0.05 && rectsOverlap(r, rectOf(o.p, o.it)));
        if (!clash) return { x: round3(c.x), y: c.y, z: round3(c.z), rot: round3(rot), wall: null };
    }
    const f = floorSpot(shape, item, nx, nz, rot, scale, { level: opts.level });
    return { x: f.x, y: f.y, z: f.z, rot: round3(rot), wall: null };
};

/* ---------- Camera-relative nudge, rotate ring and size handle (GAME-7 polish) ---------- */

/** Camera azimuth around its target: 0 when the camera sits on +z looking toward -z (the rig's camPosition convention). */
export const azimuthOf = (camX, camZ, targetX, targetZ) => Math.atan2(camX - targetX, camZ - targetZ);

/** Quantise a floor direction to the nearest of the four axes (used with Snap, so a step always lands on a new grid cell). */
export const axisAlign = (dx, dz) => (Math.abs(dx) >= Math.abs(dz) ? { dx: Math.sign(dx), dz: 0 } : { dx: 0, dz: Math.sign(dz) });

/**
 * A floor direction (unit-ish) for an arrow key as the player sees it. right: +1 for the Right key, -1 for Left;
 * away: +1 for Up (away from the camera), -1 for Down. az comes from azimuthOf. With align the answer is one of the four axes.
 */
export const viewNudge = (az, right = 0, away = 0, align = false) => {
    const dx = right * Math.cos(az) - away * Math.sin(az);
    const dz = -right * Math.sin(az) - away * Math.cos(az);
    if (align) { const a = axisAlign(dx, dz); return { dx: a.dx, dz: a.dz }; }
    return { dx: round3(dx), dz: round3(dz) };
};

/** Left/Right along a wall run as seen from the camera: +1 or -1 times the run direction so Right moves toward screen right. */
export const wallAlongSign = (run, az, right = 1) => {
    const len = wallLength(run) || 1;
    const ux = (run.x2 - run.x1) / len, uz = (run.z2 - run.z1) / len;
    const dot = ux * Math.cos(az) - uz * Math.sin(az); // the run direction on the screen-right axis
    return (dot >= 0 ? 1 : -1) * (right >= 0 ? 1 : -1);
};

/** The yaw (prop rot) that points a prop's local +x at the floor point (px, pz), seen from its centre (cx, cz). */
export const ringAngle = (cx, cz, px, pz) => Math.atan2(-(pz - cz), px - cx);

/** New prop rot while dragging the ring: the start rot plus how far the pointer went round. snap: 15 degree steps. */
export const ringRotation = (startRot, a0, a1, snap = false) => {
    let r = normAngle(num(startRot) + normAngle(a1 - a0));
    if (snap) r = normAngle(snapAngle(r));
    return round3(r);
};

/** Radius (metres, at scale 1 and the given scale) of the ring drawn around a footprint, and where the size handle sits. */
export const ringRadius = (item, scale = 1) => Math.hypot(item.w, item.d) * num(scale, 1) / 2 + 0.22;

/* ---------- Turning a room over ---------- */

/** The props of a room reflected left to right (for changing between a shape and its mirror): x, turn and mirror flip; rehome then settles the rest. */
export const mirrorProps = (props) => props.map(p => ({ id: p.id, patch: { x: round3(-num(p.x)), rot: round3(normAngle(-num(p.rot))), mirror: Number(p.mirror) ? 0 : 1 } }));
