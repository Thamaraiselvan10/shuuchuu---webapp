/*
 * Shuuchuu Corners outside (GAME-7 Step D): the pure planning half of the natural view round a room. No React, no three.js.
 * It answers "how high is the land here" and "what stands where", deterministically from the shape and the ground, so the
 * scene can build it once and the check script can test it. Coordinates are the room's: x right, z toward the camera, y up.
 * The camera-facing side stays low (small things only) so the room is never hidden; tall trees stand beside and behind it.
 */

const hash = (n) => { let h = Math.imul(n | 0, 0x27d4eb2d); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
export const smoothstep = (a, b, x) => smooth(Math.min(1, Math.max(0, (x - a) / (b - a))));

export const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export const mulberry32 = (seed) => () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Smooth value noise in 0..1. */
export const noise2 = (x, z, seed = 0) => {
    const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
    const h = (i, j) => hash(i * 374761393 + j * 668265263 + seed * 1442695041);
    const u = smooth(xf), v = smooth(zf);
    return lerp(lerp(h(xi, zi), h(xi + 1, zi), u), lerp(h(xi, zi + 1), h(xi + 1, zi + 1), u), v);
};
export const fbm = (x, z, seed = 0) => noise2(x, z, seed) * 0.55 + noise2(x * 2.1, z * 2.1, seed + 7) * 0.3 + noise2(x * 4.3, z * 4.3, seed + 13) * 0.15;

export const GROUND_Y = -0.16;      // the land beside the room
export const SEA_Y = -1.05;         // the calm sea of a sandy shore
const FOG = { near: 42, far: 135 };
export { FOG };

/**
 * The outside's frame: where the room is and which way the camera looks in from.
 * view 'left' (camera from +x +z) | 'right' (camera from -x +z). bounds: shapeBounds(shape). slabs: shape.slabs.
 */
export const outsideFrame = (shape, bounds) => {
    const cx = (bounds.minX + bounds.maxX) / 2, cz = (bounds.minZ + bounds.maxZ) / 2;
    const half = Math.hypot(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) / 2;
    const az = shape.view === 'right' ? -Math.PI / 4 : Math.PI / 4;
    return { cx, cz, half, fx: Math.sin(az), fz: Math.cos(az), slabs: shape.slabs, mirror: shape.view === 'right' };
};

/** Distance from a point to the nearest floor of the room (0 inside). */
export const distToRoom = (frame, x, z) => {
    let best = Infinity;
    for (const s of frame.slabs) best = Math.min(best, Math.hypot(Math.max(s.x - x, 0, x - (s.x + s.w)), Math.max(s.z - z, 0, z - (s.z + s.d))));
    return best;
};

/** How much a point lies toward the camera (1) or behind the room (-1), seen from the room's middle. */
export const frontness = (frame, x, z) => {
    const dx = x - frame.cx, dz = z - frame.cz, d = Math.hypot(dx, dz) || 1;
    return (dx * frame.fx + dz * frame.fz) / d;
};

/** The height of the land at (x, z). Flat beside the room, gently rolling, higher far away and behind; a sandy shore slopes into the sea behind. */
export const terrainHeight = (frame, ground, x, z, seed = 0) => {
    const e = distToRoom(frame, x, z);
    const ramp = smoothstep(1.2, 9, e);
    const fr = frontness(frame, x, z);
    const back = Math.max(0, -fr), side = 1 - Math.abs(fr);
    const far = smoothstep(14, 60, e);
    const sand = ground === 'sand';
    const roll = fbm(x * 0.055, z * 0.055, seed) - 0.35;               // about -0.35 .. 0.65
    const fine = fbm(x * 0.17, z * 0.17, seed + 3) - 0.4;
    const amp = (sand ? 0.7 : 1) * (0.55 + 2.4 * back * smoothstep(6, 30, e) + 1.2 * side * far + 3.2 * far * far);
    let y = GROUND_Y + ramp * (roll * amp + fine * 0.35 + 0.18 * ramp);
    if (sand) y -= smoothstep(10, 26, e) * Math.max(0, back * 1.15 - 0.1) * 3.6;
    return Math.max(y, GROUND_Y - 6);
};

/** How tall things may be here: nothing taller than a bush on the camera's side near the room. */
const treeAllowed = (frame, x, z) => {
    const fr = frontness(frame, x, z);
    const d = Math.hypot(x - frame.cx, z - frame.cz);
    return fr < 0.38 || d > 42;
};

/** Per-ground mix: how many of each kind to scatter (counts at full quality). */
const PROFILE = {
    meadow: { pine: 10, round: 20, birch: 12, bush: 26, rock: 8, tuft: 160, flower: 90, snowy: false },
    snow: { pine: 36, round: 0, birch: 5, bush: 10, rock: 10, tuft: 40, flower: 0, snowy: true },
    sand: { pine: 0, round: 0, birch: 0, palm: 7, bush: 8, rock: 16, tuft: 130, flower: 14, snowy: false },
    forest: { pine: 40, round: 22, birch: 8, bush: 34, rock: 14, tuft: 110, flower: 12, snowy: false },
    cobbles: { pine: 3, round: 14, birch: 6, bush: 22, rock: 6, tuft: 36, flower: 40, snowy: false, pebbles: 150 },
};
export const outsideProfile = (ground) => PROFILE[ground] || PROFILE.meadow;

/**
 * What stands outside. Returns { kind: [{ x, y, z, s, rot, tilt, k }] } for pine, round, birch, palm, bush, rock, tuft, flower, pebble.
 * s: size; rot: turn; tilt: lean (radians); k: a 0..1 number for colour and variety. quality 1 is the room, 0.4 a small preview.
 */
export const planOutside = (shape, frame, ground, seedStr, quality = 1) => {
    const rnd = mulberry32(hashStr(`${seedStr}|${shape.id}|${ground}`));
    const prof = outsideProfile(ground);
    const seed = hashStr(ground) % 1000;
    const out = { pine: [], round: [], birch: [], palm: [], bush: [], rock: [], tuft: [], flower: [], pebble: [] };
    const reach = 50;
    const place = (kind, count, { min = 2, max = reach, tall = false, size = [0.8, 1.4], keep = 1.7, near = 0 }) => {
        let tries = 0;
        while (out[kind].length < Math.round(count * quality) && tries++ < count * 40) {
            const a = rnd() * Math.PI * 2;
            // Denser close to the room: the view sees the near land most.
            const r = frame.half + min + (max - min) * (rnd() ** (1.5 - near));
            const x = frame.cx + Math.cos(a) * r, z = frame.cz + Math.sin(a) * r;
            if (distToRoom(frame, x, z) < keep) continue;
            if (tall && !treeAllowed(frame, x, z)) continue;
            if (ground === 'sand' && terrainHeight(frame, ground, x, z, seed) < SEA_Y + 0.12) continue;
            const s = size[0] + rnd() * (size[1] - size[0]);
            out[kind].push({ x, y: terrainHeight(frame, ground, x, z, seed), z, s, rot: rnd() * Math.PI * 2, tilt: (rnd() - 0.5) * 0.14, k: rnd() });
        }
    };
    place('pine', prof.pine, { min: 3, max: reach, tall: true, size: [0.8, 1.9], keep: 2.4 });
    place('round', prof.round, { min: 3, max: reach, tall: true, size: [0.8, 1.6], keep: 2.4 });
    place('birch', prof.birch, { min: 3, max: reach, tall: true, size: [0.8, 1.5], keep: 2.4 });
    place('palm', prof.palm || 0, { min: 4, max: 24, tall: true, size: [0.9, 1.4], keep: 3 });
    place('bush', prof.bush, { min: 1.6, max: 30, size: [0.55, 1.2], keep: 1.4, near: 0.5 });
    place('rock', prof.rock, { min: 1.8, max: 34, size: [0.35, 1.3], keep: 1.3, near: 0.4 });
    place('tuft', prof.tuft, { min: 1.4, max: 24, size: [0.7, 1.4], keep: 1.0, near: 0.7 });
    place('flower', prof.flower, { min: 1.8, max: 18, size: [0.7, 1.2], keep: 1.2, near: 0.7 });
    place('pebble', prof.pebbles || 0, { min: 1.3, max: 14, size: [0.5, 1.2], keep: 0.9, near: 0.8 });
    return out;
};
