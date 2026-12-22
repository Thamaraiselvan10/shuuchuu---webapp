import { SPECIES_BY_ID } from '../data/gardenSpecies.js';
import { MAP_H, MAP_W, fieldFraming, mapFraming, occupiedTiles } from './gardenFields.js';
import { fieldOpenLevel, fieldUnlocked } from './gardenEssence.js';
import { view } from './gardenLife.js';

/*
 * Shuuchuu Garden camera and map badges (GAME-8, G-B). Pure: no React, no three.js, no database.
 *
 * Field view: the camera looks (almost) straight down at one field so its 25 tiles fill the view (gardenFields.fieldFraming).
 * Map view: zoomed out to show all nine fields (mapFraming). Moving between them is an eased glide of about 0.6 s; with
 * reduced motion the camera jumps. The person may nudge the look a little (drag turns, wheel zooms) inside LOOK_LIMITS;
 * every glide starts from the straight-on look again.
 */

export const FOV = 34;
export const GLIDE_MS = 600;
export const FIELD_POLAR = 0.4;       // angle from straight down, radians (a gentle tilt so plants show their height)
export const MAP_POLAR = 0.72;
export const FIT = 1.03;              // a little air so the edge tiles are never cut by the corner of the view
export const LOOK_LIMITS = { az: 0.5, polar: 0.2, zoomMin: 0.72, zoomMax: 1.35 };
export const NEUTRAL_LOOK = { az: 0, polar: 0, zoom: 1 };

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const clamp01 = (v) => clamp(v, 0, 1);

/** Keep a look inside the allowance. */
export const clampLook = (look = NEUTRAL_LOOK) => ({
    az: clamp(Number(look.az) || 0, -LOOK_LIMITS.az, LOOK_LIMITS.az),
    polar: clamp(Number(look.polar) || 0, -LOOK_LIMITS.polar, LOOK_LIMITS.polar),
    zoom: clamp(Number(look.zoom) || 1, LOOK_LIMITS.zoomMin, LOOK_LIMITS.zoomMax),
});
export const isNeutralLook = (look) => { const l = clampLook(look); return l.az === 0 && l.polar === 0 && l.zoom === 1; };

/** Ease in and out (cubic). */
export const easeInOut = (t) => { const k = clamp01(t); return k < 0.5 ? 4 * k * k * k : 1 - ((-2 * k + 2) ** 3) / 2; };

/** Eased progress of a glide, 0..1. `ms` 0 (reduced motion) jumps straight to 1. */
export const glideT = (elapsedMs, ms = GLIDE_MS) => (ms <= 0 ? 1 : easeInOut(elapsedMs / ms));
export const glideMs = (reduced) => (reduced ? 0 : GLIDE_MS);

/**
 * Where the camera stands and looks. mode 'field' | 'map', (fx, fz) the selected field, aspect = width / height of the canvas.
 * Returns { target: [x, y, z], position: [x, y, z], distance }.
 */
export const poseFor = ({ mode = 'field', fx = 1, fz = 1, aspect = 16 / 9, fov = FOV, look = NEUTRAL_LOOK } = {}) => {
    const lk = clampLook(look);
    const fr = mode === 'map' ? mapFraming({ fov, aspect }) : fieldFraming(fx, fz, { fov, aspect });
    const dist = fr.distance * FIT * lk.zoom;
    const polar = clamp((mode === 'map' ? MAP_POLAR : FIELD_POLAR) + lk.polar, 0.05, 1.3);
    const target = [fr.centre.x, 0.1, fr.centre.z];
    const position = [
        target[0] + dist * Math.sin(polar) * Math.sin(lk.az),
        target[1] + dist * Math.cos(polar),
        target[2] + dist * Math.sin(polar) * Math.cos(lk.az),
    ];
    return { target, position, distance: dist };
};

const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** A pose t of the way from a to b (t already eased). */
export const mixPose = (a, b, t) => ({ target: lerp3(a.target, b.target, t), position: lerp3(a.position, b.position, t), distance: lerp(a.distance, b.distance, t) });

/* ---------- Field names and map badges ---------- */

const NAMES = {
    f1_1: 'Home field', f1_0: 'North field', f2_1: 'East field', f1_2: 'South field', f0_1: 'West field',
    f2_0: 'North-east field', f0_0: 'North-west field', f2_2: 'South-east field', f0_2: 'South-west field',
};
export const fieldName = (fx, fz) => NAMES[`f${fx}_${fz}`] || 'Field';
/** "column 2, row 2" for a field (1-based, left to right and top to bottom). */
export const fieldCoords = (fx, fz) => `column ${fx + 1} of ${MAP_W}, row ${fz + 1} of ${MAP_H}`;
export const fieldChip = (fx, fz) => `${fieldName(fx, fz)} (${fx + 1}, ${fz + 1})`;

const footprintOfPlant = (p) => SPECIES_BY_ID[p.species]?.footprint || { w: 1, d: 1 };

/**
 * What a field shows on the map. fields: garden_fields rows; plants: live garden_plants rows; tiles: garden_tiles rows;
 * level: Garden level (decides which wild fields are locked). Returns { [fieldId]: { id, open, wild, locked, thirsty, ready, growing, free } }.
 *   thirsty: plants that would love water, ready: plants at their fullest, growing: the rest, free: tilled soil with nothing on it.
 */
export const fieldBadges = ({ fields = [], plants = [], tiles = [], level = 1, now = new Date() } = {}) => {
    const out = {};
    for (const f of fields) {
        const open = f.state === 'open';
        out[f.id] = { id: f.id, open, wild: !open, locked: !open && !fieldUnlocked(f.id, level), opensAt: fieldOpenLevel(f.id), thirsty: 0, ready: 0, growing: 0, free: 0 };
    }
    const byField = new Map();
    for (const p of plants) {
        if (p.returned_at || !out[p.field_id]) continue;
        const v = view(p, now);
        const b = out[p.field_id];
        if (v.full) b.ready++; else b.growing++;
        if (v.thirsty) b.thirsty++;
        (byField.get(p.field_id) || byField.set(p.field_id, []).get(p.field_id)).push(p);
    }
    const tilesBy = new Map();
    for (const t of tiles) (tilesBy.get(t.field_id) || tilesBy.set(t.field_id, []).get(t.field_id)).push(t);
    for (const [id, list] of tilesBy) {
        if (!out[id]) continue;
        const occ = occupiedTiles(byField.get(id) || [], footprintOfPlant);
        out[id].free = list.filter(t => (t.soil === 'tilled' || t.soil === 'rich') && !occ.has(`${t.x},${t.z}`)).length;
    }
    return out;
};

/**
 * The chips to show on a field in the map view, most important first. Each { kind, n, label }.
 * A locked field says "Locked", a wild one "Wild"; an open one lists thirsty, ready and (when nothing else) free soil.
 */
export const badgeChips = (b) => {
    if (!b) return [];
    if (b.locked) return [{ kind: 'locked', n: 0, label: b.opensAt ? `Opens at level ${b.opensAt}` : 'Locked' }];
    if (b.wild) return [{ kind: 'openable', n: 0, label: 'Ready to open' }];
    const chips = [];
    if (b.thirsty) chips.push({ kind: 'thirsty', n: b.thirsty, label: `${b.thirsty} would love water` });
    if (b.ready) chips.push({ kind: 'ready', n: b.ready, label: `${b.ready} at their fullest` });
    if (!chips.length && b.free) chips.push({ kind: 'free', n: b.free, label: `${b.free} free ${b.free === 1 ? 'spot' : 'spots'}` });
    return chips;
};

/** Short spoken line for a field (aria-label and the field list). */
export const fieldSummary = (b) => {
    if (!b) return '';
    if (b.locked) return b.opensAt ? `Opens at level ${b.opensAt}.` : 'Locked. It opens as your garden grows.';
    if (b.wild) return 'Ready to open. It is wild land.';
    const chips = badgeChips(b);
    return chips.length ? chips.map(c => c.label).join(', ') : b.growing ? `${b.growing} growing` : 'Quiet';
};

/* ---------- Sky ---------- */

/**
 * The Shuuchuu Corners sky id for the time of day. phase is dayPhase() ('morning' | 'day' | 'evening'); the evening turns to
 * night from 21:00 until 05:00 (dayPhase calls everything after midnight "evening").
 */
export const gardenSkyId = (phase, now = new Date()) => {
    const h = now.getHours();
    if (h >= 21 || h < 5) return 'night';
    return phase === 'morning' ? 'morning' : phase === 'evening' ? 'sunset' : 'day';
};
