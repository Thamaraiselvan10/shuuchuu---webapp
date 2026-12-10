import { hashStr } from './rewardRules';
import { COMMON_SPECIES, SPECIES_BY_ID } from '../data/gardenItems';

/*
 * Cozy garden growth rules (GAME-2). Pure: no React, no database. Brief: docs/phase-one/briefs/garden.md
 *
 * - Growth accrues in real time, but only while within 24 hours of the last watering.
 * - After 5 hours without water the plant looks thirsty (a visible, gentle prompt).
 * - Nothing dies. The one deliberate step back is picking a bloom (GAME-6, utils/gardenPick.js): the plant returns to Leafy and
 *   regrows. tick() handles that row (bloomed_at NULL, growth below total) like any other. Growth is stored (growth_ms) and re-derived from
 *   growth_ms + last_tick + watered_at, so it is exact after any absence.
 */

export const HOUR = 3600000;
export const THIRSTY_AFTER_MS = 5 * HOUR;
export const WATER_WINDOW_MS = 24 * HOUR;
export const SUN_BOOST_MS = 3 * HOUR;
export const SUN_HOLD_MAX = 6;
export const SUN_MIN_MINUTES = 10; // same bar as ANTI-1 (a focus session that earns)

export const STAGES = ['seed', 'sprout', 'leafy', 'bud', 'bloom'];
export const STAGE_LABEL = { seed: 'Seed', sprout: 'Sprout', leafy: 'Leafy', bud: 'Budding', bloom: 'In bloom' };

const ms = (iso) => (iso ? new Date(iso).getTime() : NaN);
export const growMs = (speciesId) => (SPECIES_BY_ID[speciesId]?.growHours || 24) * HOUR;

/** Stage from the fraction of grow time done (0..1). */
export const stageFor = (fraction) => {
    if (fraction >= 1) return 'bloom';
    if (fraction >= 0.65) return 'bud';
    if (fraction >= 0.35) return 'leafy';
    if (fraction >= 0.1) return 'sprout';
    return 'seed';
};

/**
 * Bring a plant up to `now`. Returns { growth_ms, last_tick, bloomed_at } (never goes down).
 * Only the part of [last_tick, now] that falls before (watered_at + 24h) counts.
 */
export const tick = (plant, now = new Date()) => {
    const total = growMs(plant.species);
    const nowMs = now instanceof Date ? now.getTime() : Number(now);
    const last = ms(plant.last_tick) || ms(plant.planted_at) || nowMs;
    const base = Math.max(0, Number(plant.growth_ms) || 0);
    const watered = ms(plant.watered_at);
    let growth = base;
    let bloomedAt = plant.bloomed_at || null;
    if (!bloomedAt && !Number.isNaN(watered) && base < total) {
        const from = Math.max(last, watered);
        const to = Math.min(nowMs, watered + WATER_WINDOW_MS);
        const add = Math.max(0, to - from);
        growth = Math.min(total, base + add);
        if (growth >= total) bloomedAt = new Date(from + (total - base)).toISOString();
    } else if (base >= total && !bloomedAt) {
        bloomedAt = new Date(nowMs).toISOString();
    }
    return { growth_ms: Math.round(Math.min(total, growth)), last_tick: new Date(Math.max(last, nowMs)).toISOString(), bloomed_at: bloomedAt };
};

/** Add a sunshine boost to an already-ticked plant. */
export const withSunshine = (plant, now = new Date()) => {
    const total = growMs(plant.species);
    const growth = Math.min(total, (Number(plant.growth_ms) || 0) + SUN_BOOST_MS);
    return { growth_ms: growth, bloomed_at: plant.bloomed_at || (growth >= total ? new Date(now).toISOString() : null) };
};

/** "Blooms tomorrow afternoon". `eta` is a Date. */
export const etaText = (eta, now = new Date()) => {
    const mins = (eta - now) / 60000;
    if (mins <= 1) return 'Blooming now';
    const startToday = new Date(now); startToday.setHours(0, 0, 0, 0);
    const dayDiff = Math.round((new Date(eta).setHours(0, 0, 0, 0) - startToday.getTime()) / 86400000);
    const h = eta.getHours();
    const part = h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 21 ? 'evening' : 'night';
    if (dayDiff <= 0) {
        if (mins < 60) return 'Blooms very soon';
        return part === 'night' || part === 'evening' ? 'Blooms tonight' : `Blooms this ${part}`;
    }
    if (dayDiff === 1) return `Blooms tomorrow ${part}`;
    return `Blooms in ${dayDiff} days`;
};

/**
 * Everything the screen needs about one plant at `now` (does not change the stored row).
 * thirsty: gentle droop after 5h. dry: out of the 24h window, growth is waiting for water.
 */
export const view = (plant, now = new Date()) => {
    const total = growMs(plant.species);
    const t = tick(plant, now);
    const growth = t.growth_ms;
    const fraction = Math.min(1, growth / total);
    const bloomed = Boolean(t.bloomed_at) || fraction >= 1;
    const watered = ms(plant.watered_at);
    const sinceWater = Number.isNaN(watered) ? Infinity : now - watered;
    const stage = bloomed ? 'bloom' : stageFor(fraction);
    const thirsty = !bloomed && sinceWater >= THIRSTY_AFTER_MS;
    const dry = !bloomed && sinceWater >= WATER_WINDOW_MS;
    const eta = bloomed ? null : new Date(now.getTime() + (total - growth));
    let text;
    if (bloomed) text = 'In bloom';
    else if (dry) text = 'Waiting for a drink';
    else text = etaText(eta, now);
    return { growth, fraction, stage, bloomed, thirsty, dry, eta, etaText: text, sinceWater };
};

/** Summary for the whole garden: thirsty count and the soonest bloom. */
export const summarize = (plants, now = new Date()) => {
    let thirsty = 0;
    let next = null;
    for (const p of plants) {
        const v = view(p, now);
        if (v.thirsty) thirsty++;
        if (!v.bloomed && !v.dry && (!next || v.eta < next.eta)) next = { plant: p, species: p.species, eta: v.eta, text: v.etaText };
    }
    return { thirsty, next, count: plants.length, bloomed: plants.filter(p => view(p, now).bloomed).length };
};

/** The surprise species of the day: deterministic from the date, so it never changes on re-open. */
export const dailySeedSpecies = (dayKeyStr) => COMMON_SPECIES[hashStr(`garden-gift:${dayKeyStr}`) % COMMON_SPECIES.length];
