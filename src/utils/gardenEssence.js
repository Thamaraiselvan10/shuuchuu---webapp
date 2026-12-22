import { SPECIES, SPECIES_BY_ID } from '../data/gardenSpecies.js';
import { CENTRE_ID, OPEN_ORDER } from './gardenFields.js';

/*
 * Shuuchuu essence, the tank and Garden levels (GAME-8, G-A). Pure: no React, no database.
 * Brief: docs/phase-one/briefs/shuuchuu-garden.md sections 5 and 9.
 *
 * Essence is a garden-only measure like experience. It is NOT coins and never becomes coins (CLAUDE.md rule 5).
 * It is kept as a ledger (garden_essence): one row per plant return (id `return:<plantId>`, amount > 0) and one per pour
 * (id `pour:<level reached>`, amount < 0, the whole tank). The tank is the sum of the ledger, so it is idempotent and syncs safely.
 */

export const MAX_LEVEL = 10;
const CAPACITY = [100, 150, 220, 300, 400, 520, 660, 820, 1000, 1200];

/** Tank capacity at a Garden level (100 -> 150 -> 220 -> ...). Past the table it grows by 250 a level. */
export const capacityAt = (level) => {
    const l = Math.max(1, Math.floor(Number(level) || 1));
    return l <= CAPACITY.length ? CAPACITY[l - 1] : CAPACITY[CAPACITY.length - 1] + (l - CAPACITY.length) * 250;
};

/** What reaching a level gives. `field` is the id of the wild field that may now be opened (null when none). */
export const LEVELS = (() => {
    const tools = { 5: ['sprinkler'], 8: ['wheelbarrow'] };
    const decor = { 4: ['lantern'], 6: ['bench'], 10: ['birdbath'] };
    const out = {};
    for (let l = 1; l <= MAX_LEVEL; l++) {
        out[l] = {
            level: l,
            capacity: capacityAt(l),
            species: SPECIES.filter(s => s.unlockLevel === l).map(s => s.id),
            field: l >= 2 && OPEN_ORDER[l - 2] ? OPEN_ORDER[l - 2].id : null,
            tools: tools[l] || [],
            decor: decor[l] || [],
        };
    }
    return out;
})();

export const clampLevel = (level) => Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(level) || 1)));

/** What reaching `level` unlocks (see LEVELS). */
export const unlocksAt = (level) => LEVELS[clampLevel(level)];

/** Everything unlocked up to and including a level. */
export const unlockedAt = (level) => {
    const l = clampLevel(level);
    const out = { species: [], fields: [CENTRE_ID], tools: [], decor: [], capacity: capacityAt(l) };
    for (let i = 1; i <= l; i++) {
        const u = LEVELS[i];
        out.species.push(...u.species);
        if (u.field) out.fields.push(u.field);
        out.tools.push(...u.tools);
        out.decor.push(...u.decor);
    }
    return out;
};

/** The Garden level that opens a wild field (the centre field is open from level 1). null for an id that is not on the map. */
export const fieldOpenLevel = (id) => {
    if (id === CENTRE_ID) return 1;
    const i = OPEN_ORDER.findIndex(f => f.id === id);
    return i < 0 ? null : i + 2;
};

export const speciesUnlocked = (speciesId, level) => Boolean(SPECIES_BY_ID[speciesId]) && SPECIES_BY_ID[speciesId].unlockLevel <= clampLevel(level);
export const fieldUnlocked = (fieldId, level) => unlockedAt(level).fields.includes(fieldId);
export const toolUnlocked = (tool, level) => unlockedAt(level).tools.includes(tool);
/** The lowest level that has every given species and every given opened field (used when an old garden moves in). */
export const levelNeeded = ({ species = [], openFields = 0 } = {}) => {
    let l = 1;
    for (const id of species) if (SPECIES_BY_ID[id]) l = Math.max(l, SPECIES_BY_ID[id].unlockLevel);
    l = Math.max(l, Math.min(MAX_LEVEL, 1 + Math.max(0, openFields)));
    return clampLevel(l);
};

/* ---------- The tank ---------- */

/** Tank content from ledger rows (never below 0). */
export const tankAmount = (rows = []) => Math.max(0, rows.reduce((s, r) => s + (Number(r.amount) || 0), 0));
export const roomLeft = (amount, capacity) => Math.max(0, capacity - Math.max(0, amount));
export const fillRatio = (amount, capacity) => (capacity > 0 ? Math.max(0, Math.min(1, amount / capacity)) : 0);

/** Add essence with a cap. Returns { amount, added, overflow }. Plants only return when everything fits, so overflow stays 0 in play. */
export const addEssence = (amount, add, capacity) => {
    const want = Math.max(0, Math.round(Number(add) || 0));
    const added = Math.min(want, roomLeft(amount, capacity));
    return { amount: amount + added, added, overflow: want - added };
};

/** The ledger row for a plant return. Unique id, so a second try (or a second device) writes the same row. */
export const returnRow = (plant, essence, at = new Date().toISOString()) => ({ id: `return:${plant.id}`, amount: Math.max(0, Math.round(essence)), kind: 'return', created_at: at });

/**
 * Can the tank be poured? When it is full. If plants are waiting in their full stage because the last few drops do not fit,
 * a tank at 80 % or more may be poured too, so the garden never gets stuck (nothing is lost either way).
 */
export const POUR_WHEN_BLOCKED = 0.8;
export const canPour = ({ amount, level, waiting = 0 }) => {
    const l = clampLevel(level);
    if (l >= MAX_LEVEL) return false;
    const cap = capacityAt(l);
    return amount >= cap || (waiting > 0 && amount >= cap * POUR_WHEN_BLOCKED);
};

/**
 * Pour the tank: the garden goes up one level, the tank empties, the capacity grows.
 * Returns { level, amount: 0, capacity, row, unlocks } or null when the tank cannot be poured.
 */
export const pour = ({ amount, level, waiting = 0 }, at = new Date().toISOString()) => {
    if (!canPour({ amount, level, waiting })) return null;
    const next = clampLevel(level) + 1;
    return {
        level: next, amount: 0, capacity: capacityAt(next),
        row: { id: `pour:${next}`, amount: -Math.max(0, Math.round(amount)), kind: 'pour', created_at: at },
        unlocks: LEVELS[next],
    };
};

/** One line for the HUD: "40 of 100". */
export const tankText = (amount, capacity) => `${Math.round(amount)} of ${capacity}`;
