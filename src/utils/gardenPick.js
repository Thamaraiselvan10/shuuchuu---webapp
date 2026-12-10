/*
 * Picking flowers (GAME-6). Pure: no React, no DB.
 * A bloom can be picked: it goes into the basket as a vase (a room_items row, unplaced) and the plant
 * regrows from Leafy, taking REGROW_FRACTION of its grow time to bloom again. Pays nothing (no coins, no seeds).
 * Replaces the pressed-flower album (GAME-5); old album pages migrate into the basket (albumPageToRow).
 */
import { growMs } from './gardenGrowth';

export const REGROW_FRACTION = 0.35;
export const VASE_PREFIX = 'vase:';

/** FNV-1a: small, stable, same result on every device. */
const hash = (s) => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
};

/** About 1 pick in 10 is a rare colour. Decided by the plant id and pick number, so it never changes. */
export const variantFor = (plantId, n = 0) => (hash(`rare:${plantId}:${n}`) % 10 === 0 ? 'rare' : 'common');

/** Can this plant row be picked right now? */
export const canPick = (row, bloomed) => Boolean(row) && Boolean(bloomed);

/** Row changes for a picked plant: back to Leafy, bloom cleared, watering window untouched. */
export const pickPatch = (row, now = new Date()) => ({
    growth_ms: Math.round(REGROW_FRACTION * growMs(row.species)),
    bloomed_at: null,
    last_tick: now.toISOString(),
    gathered: (Number(row.gathered) || 0) + 1,
});

export const vaseItemId = (species, variant = 'common') => `${VASE_PREFIX}${species}${variant === 'rare' ? ':rare' : ''}`;

/** 'vase:tulip:rare' -> { species: 'tulip', variant: 'rare' }; anything else -> null. */
export const parseVaseId = (itemId) => {
    if (typeof itemId !== 'string' || !itemId.startsWith(VASE_PREFIX)) return null;
    const [species, v] = itemId.slice(VASE_PREFIX.length).split(':');
    return species ? { species, variant: v === 'rare' ? 'rare' : 'common' } : null;
};

const toHsl = (hex) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return null;
    const n = parseInt(m[1], 16);
    const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
    let h = 0, s = 0;
    if (d) {
        s = d / (1 - Math.abs(2 * l - 1));
        if (max === r) h = ((g - b) / d) % 6; else if (max === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
        h *= 60; if (h < 0) h += 360;
    }
    return [h, s, l];
};
const fromHsl = (h, s, l) => {
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
    const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return `#${[r, g, b].map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('')}`;
};

/** The rare colour: hue turned about -38 degrees, a little more saturated and brighter. */
export const rareColor = (hex) => {
    const hsl = toHsl(hex);
    if (!hsl) return hex;
    const [h, s, l] = hsl;
    return fromHsl((h - 38 + 360) % 360, Math.min(1, s * 1.12 + 0.03), Math.min(0.92, l + 0.05));
};

/** A GAME-5 album page { id: 'press:<plantId>', species, variant, pressedAt } as a basket row (stable id: migrating twice adds nothing). */
export const albumPageToRow = (page) => ({
    id: page.id,
    item_id: vaseItemId(page.species, page.variant),
    placed: 0,
    created_at: page.pressedAt || new Date(0).toISOString(),
});
