/*
 * Shuuchuu Corners decor (GAME-7 Step D). Pure data and helpers (no React, no canvas): the wall and floor patterns, the colour dots,
 * the ground and sky choices, and how a room's stored decor (JSON text in room_corners.decor) merges with its world's defaults.
 *
 * Stored shape (every key optional; a missing key follows the world):
 *   { wall: { pattern, color }, floor: { pattern, color }, ground, sky }
 * color: a '#rrggbb' string, or missing/null for "the world's own colour".
 */

export const WALL_PATTERNS = [
    { id: 'plain', name: 'Plain' },
    { id: 'wainscot', name: 'Wainscot' },
    { id: 'stripes', name: 'Stripes' },
    { id: 'panels', name: 'Wood panels' },
    { id: 'dots', name: 'Dots' },
    { id: 'stars', name: 'Stars' },
    { id: 'brick', name: 'Brick' },
    { id: 'tiles', name: 'Tiles' },
];

export const FLOOR_PATTERNS = [
    { id: 'planks', name: 'Planks' },
    { id: 'herringbone', name: 'Herringbone' },
    { id: 'tiles', name: 'Square tiles' },
    { id: 'checker', name: 'Checker' },
    { id: 'carpet', name: 'Carpet' },
    { id: 'stone', name: 'Stone' },
];

/** Seven colours after the first dot, which is always the world's own. */
export const WALL_COLORS = [
    { id: 'cream', name: 'Cream', hex: '#f1e6d0' },
    { id: 'sage', name: 'Sage', hex: '#b7cdb0' },
    { id: 'sky', name: 'Sky', hex: '#bcd6e6' },
    { id: 'blush', name: 'Blush', hex: '#e9c5c0' },
    { id: 'butter', name: 'Butter', hex: '#efd9a0' },
    { id: 'clay', name: 'Clay', hex: '#c98a6b' },
    { id: 'slate', name: 'Slate', hex: '#5d667c' },
];

export const FLOOR_COLORS = [
    { id: 'oak', name: 'Oak', hex: '#b9875a' },
    { id: 'pale', name: 'Pale wood', hex: '#dcc39b' },
    { id: 'walnut', name: 'Walnut', hex: '#7b5134' },
    { id: 'grey', name: 'Grey', hex: '#9aa0ab' },
    { id: 'sage', name: 'Sage', hex: '#8fb08a' },
    { id: 'blue', name: 'Blue', hex: '#6c8fba' },
    { id: 'terracotta', name: 'Terracotta', hex: '#c9714c' },
];

/** The ground outside. color/color2: the two tones of the rolling land. */
export const GROUNDS = [
    { id: 'meadow', name: 'Meadow', color: '#8dbb68', color2: '#6fa458', patch: '#a6cb7a' },
    { id: 'snow', name: 'Snow', color: '#f1f6fa', color2: '#d9e5ef', patch: '#ffffff' },
    { id: 'sand', name: 'Sand', color: '#ecdcb4', color2: '#d9c394', patch: '#f5e9c6' },
    { id: 'forest', name: 'Forest floor', color: '#6f7d4c', color2: '#575f3a', patch: '#8a6f4a' },
    { id: 'cobbles', name: 'Cobbles', color: '#a8a39a', color2: '#8c877e', patch: '#bdb8ad' },
];

/**
 * The sky. top/mid/horizon: the dome gradient. fog: the colour distant things fade to. tint: how much of `dusk` colour the
 * land and trees take (night is not just a dark sky). sun: where and what colour (null for none). stars/moon/glow: night things.
 */
export const SKIES = [
    { id: 'morning', name: 'Morning', top: '#9ec9e8', mid: '#cfe3ef', horizon: '#fbe7cf', fog: '#efe3d2', sun: { color: '#ffe6b8', az: 2.3, el: 0.22, size: 3.2 }, cloud: '#fff4e6', dusk: '#f6c9a0', tint: 0.16, light: { sun: '#ffe0b0', sunI: 2.0, amb: 0.6, hemi: ['#f6e6d4', '#b8a08a'] } },
    { id: 'day', name: 'Day', top: '#7fb6e6', mid: '#b4d8f0', horizon: '#e4f1f8', fog: '#d6e8f2', sun: { color: '#fff8e0', az: 2.4, el: 0.9, size: 3 }, cloud: '#ffffff', dusk: '#ffffff', tint: 0, light: { sun: '#fff6e8', sunI: 2.5, amb: 0.66, hemi: ['#f2f6ff', '#b49a80'] } },
    { id: 'sunset', name: 'Sunset', top: '#6c7fb8', mid: '#e9a98f', horizon: '#ffcf96', fog: '#e8bfa0', sun: { color: '#ffb072', az: 2.5, el: 0.1, size: 4.4 }, cloud: '#ffc9a3', dusk: '#f08a5a', tint: 0.34, light: { sun: '#ff8f4f', sunI: 1.9, amb: 0.5, hemi: ['#f0a08e', '#7d5a6e'] } },
    { id: 'night', name: 'Night', top: '#0d1424', mid: '#1b2640', horizon: '#34425f', fog: '#222d45', sun: null, moon: { color: '#f4efd8', az: 2.2, el: 0.75, size: 2.2 }, stars: 160, cloud: '#46526e', dusk: '#26345a', tint: 0.55, glow: true, light: { sun: '#9fb0ee', sunI: 0.8, amb: 0.6, hemi: ['#8f9bc8', '#4a4058'] } },
    { id: 'starry', name: 'Starry', top: '#060a16', mid: '#101a30', horizon: '#26324e', fog: '#141c30', sun: null, moon: { color: '#efe9d0', az: 2.7, el: 0.55, size: 1.6 }, stars: 420, cloud: '#2e3850', dusk: '#1a2548', tint: 0.62, glow: true, light: { sun: '#a9b6f0', sunI: 0.65, amb: 0.52, hemi: ['#7f8ab8', '#3c3650'] } },
];

export const GROUND_BY_ID = Object.fromEntries(GROUNDS.map(g => [g.id, g]));
export const SKY_BY_ID = Object.fromEntries(SKIES.map(s => [s.id, s]));

/** The Shuuchuu Garden's evening (GAME-8, G-D): a warm natural golden hour instead of the Shuuchuu Corners sunset, which turned a green garden red-brown. Greens stay green; the orange is a rim of light. Not in SKIES (not a Corners choice). */
export const GOLDEN_HOUR = { id: 'golden', name: 'Golden hour', top: '#7f9fd0', mid: '#f1d3a6', horizon: '#ffe3ae', fog: '#ecd9b8', sun: { color: '#ffd592', az: 2.5, el: 0.2, size: 4 }, cloud: '#ffe6c4', dusk: '#ffe2b8', tint: 0.1, light: { sun: '#ffc678', sunI: 2.3, amb: 0.64, hemi: ['#fff0d8', '#a39470'] } };
export const groundOf = (id) => GROUND_BY_ID[id] || GROUND_BY_ID.meadow;
export const skyOf = (id) => SKY_BY_ID[id] || SKY_BY_ID.day;

/**
 * The light and the lamps for a world under a sky. A world shows its own light under its own sky; any other sky brings its own
 * light (a sunset warms and dims the room, night turns it blue and the lamps come on, day brightens it). { lights, glow }.
 */
export const skyLook = (world, skyId) => {
    const sky = skyOf(skyId);
    if (!skyId || skyId === world.sky) return { lights: world.lights, glow: !!world.glow };
    return { lights: sky.light || world.lights, glow: !!sky.glow };
};

/* ---------- colour helpers ---------- */

const hexToRgb = (h) => { const n = parseInt(String(h).replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgbToHex = (a) => `#${a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
export const mixHex = (a, b, k) => { const x = hexToRgb(a), y = hexToRgb(b); return rgbToHex(x.map((v, i) => v + (y[i] - v) * k)); };
export const isHex = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);

/* ---------- stored decor <-> resolved decor ---------- */

/** Stored text or object -> a clean plain object holding only valid keys ({} when empty or damaged). */
export const parseDecor = (raw) => {
    let o = raw;
    if (typeof raw === 'string') { try { o = JSON.parse(raw); } catch { o = null; } }
    if (!o || typeof o !== 'object') return {};
    const out = {};
    const part = (key, patterns) => {
        const v = o[key];
        if (!v || typeof v !== 'object') return;
        const p = {};
        if (patterns.some(x => x.id === v.pattern)) p.pattern = v.pattern;
        if (isHex(v.color)) p.color = v.color.toLowerCase();
        if (Object.keys(p).length) out[key] = p;
    };
    part('wall', WALL_PATTERNS);
    part('floor', FLOOR_PATTERNS);
    if (GROUND_BY_ID[o.ground]) out.ground = o.ground;
    if (SKY_BY_ID[o.sky]) out.sky = o.sky;
    return out;
};

/** Stored text for a decor object (null when nothing is set, so the column stays empty for plain rooms). */
export const serializeDecor = (decor) => {
    const d = parseDecor(decor);
    return Object.keys(d).length ? JSON.stringify(d) : null;
};

/** Change some of a room's decor. patch: { wall: { pattern?, color? }, floor: {...}, ground?, sky? } (a color of null goes back to the world's). Returns stored text. */
export const mergeDecor = (raw, patch) => {
    const cur = parseDecor(raw);
    const next = { ...cur };
    for (const key of ['wall', 'floor']) {
        if (!patch[key]) continue;
        const m = { ...(cur[key] || {}), ...patch[key] };
        if (m.color == null) delete m.color;
        if (m.pattern == null) delete m.pattern;
        if (Object.keys(m).length) next[key] = m; else delete next[key];
    }
    if ('ground' in patch) { if (patch.ground) next.ground = patch.ground; else delete next.ground; }
    if ('sky' in patch) { if (patch.sky) next.sky = patch.sky; else delete next.sky; }
    return serializeDecor(next);
};

/**
 * What the scene draws: the world's defaults with the room's decor on top.
 * { wall: { pattern, color, color2, custom }, floor: { pattern, color, color2, custom }, ground, sky }
 * world: { wall, wall2, floor, floor2, wallPattern, floorPattern, ground, sky }.
 */
export const resolveDecor = (world, raw) => {
    const d = parseDecor(raw);
    const wallColor = d.wall?.color || world.wall;
    const floorColor = d.floor?.color || world.floor;
    return {
        wall: {
            pattern: d.wall?.pattern || world.wallPattern || 'wainscot',
            color: wallColor,
            color2: d.wall?.color ? mixHex(wallColor, '#3a2a1c', 0.14) : world.wall2,
            custom: !!d.wall?.color,
        },
        floor: {
            pattern: d.floor?.pattern || world.floorPattern || 'planks',
            color: floorColor,
            color2: d.floor?.color ? mixHex(floorColor, '#2a1a10', 0.14) : world.floor2,
            custom: !!d.floor?.color,
        },
        ground: d.ground || world.ground || 'meadow',
        sky: d.sky || world.sky || 'day',
    };
};
