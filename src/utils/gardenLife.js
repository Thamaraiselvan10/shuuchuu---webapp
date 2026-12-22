import { GIFT_SPECIES, SPECIES_BY_ID } from '../data/gardenSpecies.js';
import { hashStr } from './rewardRules.js';

/*
 * Shuuchuu Garden life rules (GAME-8, G-A). Pure: no React, no database. Brief: docs/phase-one/briefs/shuuchuu-garden.md sections 3 to 5.
 *
 * A plant row (garden_plants) is read as { species, planted_at, watered_at, growth_ms, last_tick, bloomed_at, full_at, returned_at, essence, variant }.
 *
 * - Growth accrues in real time, only while inside the water span of the last watering (24 h; trees 12 h). Then it pauses.
 *   Nothing dies and nothing goes back.
 * - Stages by share of the grow time done: seed, sprout, young, mature, then FULL (blooms, blossom, fruit) and finally RETURNED.
 * - A plant stays full for fullHours, then it returns as essence. If the tank has no room it waits, full, until there is.
 * - Compost: a plant put in rich soil grows 15 % faster (row.variant = 'rich'). Sunshine from focus: one drop = +3 h of growth.
 * - full_at is when the plant became full. bloomed_at is kept equal to it so the old page, status and nav signals still read it.
 */

export const HOUR = 3600000;
export const SUN_BOOST_MS = 3 * HOUR;
export const SUN_HOLD_MAX = 6;
export const SUN_MIN_MINUTES = 10;
export const COMPOST_BONUS = 0.15;
export const RICH = 'rich';

export const STAGES = ['seed', 'sprout', 'young', 'mature', 'full', 'returned'];
export const STAGE_LABEL = { seed: 'Seed', sprout: 'Sprout', young: 'Young', mature: 'Mature', full: 'Full', returned: 'Returned' };

const ms = (iso) => (iso ? new Date(iso).getTime() : NaN);
const toMs = (d) => (d instanceof Date ? d.getTime() : Number(d));
const spec = (plant) => SPECIES_BY_ID[plant.species] || SPECIES_BY_ID.sunflower;

export const totalMs = (plant) => spec(plant).growHours * HOUR;
export const fullMs = (plant) => spec(plant).fullHours * HOUR;
export const spanMs = (plant) => spec(plant).waterSpanHours * HOUR;
export const thirstMs = (plant) => spec(plant).thirstHours * HOUR;
export const speedOf = (plant) => (plant.variant === RICH ? 1 + COMPOST_BONUS : 1);
/** When the plant became full (full_at, or the old bloomed_at), as an ISO string or null. */
export const fullAtOf = (plant) => plant.full_at || plant.bloomed_at || null;

/** Stage from the fraction of grow time done (0..1). */
export const stageFor = (fraction) => {
    if (fraction >= 1) return 'full';
    if (fraction >= 0.65) return 'mature';
    if (fraction >= 0.35) return 'young';
    if (fraction >= 0.1) return 'sprout';
    return 'seed';
};

/**
 * Bring a plant up to `now`. Returns { growth_ms, last_tick, full_at, bloomed_at } (never goes down).
 * Only the part of [last_tick, now] that falls inside the water span counts, scaled by compost. Returned plants do not change.
 */
export const tick = (plant, now = new Date()) => {
    const total = totalMs(plant);
    const nowMs = toMs(now);
    const last = ms(plant.last_tick) || ms(plant.planted_at) || nowMs;
    const base = Math.max(0, Number(plant.growth_ms) || 0);
    const done = fullAtOf(plant);
    const keep = (extra = {}) => ({ growth_ms: Math.round(Math.min(total, base)), last_tick: new Date(Math.max(last, nowMs)).toISOString(), full_at: done, bloomed_at: done, ...extra });
    if (plant.returned_at) return keep();
    if (done) return keep({ growth_ms: total });
    if (base >= total) return keep({ growth_ms: total, full_at: new Date(nowMs).toISOString(), bloomed_at: new Date(nowMs).toISOString() });
    const watered = ms(plant.watered_at);
    if (Number.isNaN(watered)) return keep();
    const from = Math.max(last, watered);
    const to = Math.min(nowMs, watered + spanMs(plant));
    const speed = speedOf(plant);
    const add = Math.max(0, to - from) * speed;
    const growth = Math.min(total, base + add);
    if (growth >= total) {
        const at = new Date(from + (total - base) / speed).toISOString();
        return keep({ growth_ms: total, full_at: at, bloomed_at: at });
    }
    return keep({ growth_ms: Math.round(growth) });
};

/** Add a sunshine drop (+3 h) to an already-ticked plant. Full or returned plants are unchanged. */
export const withSunshine = (plant, now = new Date()) => {
    const total = totalMs(plant);
    if (plant.returned_at || fullAtOf(plant)) return { growth_ms: Math.min(total, Number(plant.growth_ms) || 0), full_at: fullAtOf(plant), bloomed_at: fullAtOf(plant) };
    const growth = Math.min(total, (Number(plant.growth_ms) || 0) + SUN_BOOST_MS);
    const at = growth >= total ? new Date(toMs(now)).toISOString() : null;
    return { growth_ms: Math.round(growth), full_at: at, bloomed_at: at };
};

/** When the full window ends (ms epoch), or NaN when the plant is not full yet. */
export const returnAtMs = (plant) => {
    const f = ms(fullAtOf(plant));
    return Number.isNaN(f) ? NaN : f + fullMs(plant);
};

/** Is the full window over? (The plant may still be waiting for room in the tank.) */
export const windowOver = (plant, now = new Date()) => {
    if (plant.returned_at) return false;
    const r = returnAtMs(plant);
    return !Number.isNaN(r) && toMs(now) >= r;
};

/** Essence a plant gives: the stored value, or the species value. */
export const essenceOf = (plant) => Number(plant.essence) > 0 ? Number(plant.essence) : spec(plant).essence;

/**
 * "Full tomorrow afternoon". `eta` is a Date.
 */
export const etaText = (eta, now = new Date()) => {
    const mins = (eta - now) / 60000;
    if (mins <= 1) return 'Full now';
    const startToday = new Date(now); startToday.setHours(0, 0, 0, 0);
    const dayDiff = Math.round((new Date(eta).setHours(0, 0, 0, 0) - startToday.getTime()) / 86400000);
    const h = eta.getHours();
    const part = h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 21 ? 'evening' : 'night';
    if (dayDiff <= 0) return mins < 60 ? 'Full very soon' : (part === 'night' || part === 'evening' ? 'Full tonight' : `Full this ${part}`);
    if (dayDiff === 1) return `Full tomorrow ${part}`;
    return `Full in ${dayDiff} days`;
};

/**
 * Everything the screen needs about one plant at `now` (does not change the stored row).
 * thirsty: gentle droop after thirstHours. dry: out of the water span, growth is waiting for water.
 * waiting: the full window is over and the plant stays full because the tank has no room (pass `waiting` from planReturns).
 */
export const view = (plant, now = new Date(), { waiting = false } = {}) => {
    const total = totalMs(plant);
    const nowMs = toMs(now);
    const t = tick(plant, now);
    const returned = Boolean(plant.returned_at);
    const full = !returned && Boolean(t.full_at);
    const fraction = returned ? 1 : Math.min(1, t.growth_ms / total);
    const stage = returned ? 'returned' : full ? 'full' : stageFor(fraction);
    const watered = ms(plant.watered_at);
    const sinceWater = Number.isNaN(watered) ? Infinity : nowMs - watered;
    const growing = !returned && !full;
    const thirsty = growing && sinceWater >= thirstMs(plant);
    const dry = growing && sinceWater >= spanMs(plant);
    // Time to full: the remaining growth, counting only watered time. If the water runs out first, there is no honest eta.
    const remaining = total - t.growth_ms;
    const fromNow = Math.max(0, Math.min(spanMs(plant) - Math.max(0, sinceWater), remaining / speedOf(plant)));
    const eta = growing && !dry && remaining / speedOf(plant) <= spanMs(plant) - Math.max(0, sinceWater) ? new Date(nowMs + remaining / speedOf(plant)) : null;
    const rAt = returnAtMs({ ...plant, full_at: t.full_at });
    const leaving = full && !Number.isNaN(rAt) && nowMs >= rAt;
    let text;
    if (returned) text = 'Returned to essence';
    else if (full) text = leaving ? (waiting ? 'Waiting for room in the tank' : 'Returning to essence') : 'At its fullest';
    else if (dry) text = 'Waiting for a drink';
    else text = eta ? etaText(eta, now) : 'Growing';
    return {
        growth: t.growth_ms, fraction, stage, full, returned, thirsty, dry, eta, etaText: text, sinceWater,
        returnAt: Number.isNaN(rAt) ? null : new Date(rAt), leaving, waiting: Boolean(waiting && leaving), growMsLeft: remaining, nextDrinkMs: fromNow,
    };
};

/**
 * Which plants return now, given the room left in the tank (capacity - amount). Oldest return time first.
 * A plant returns only if all its essence fits (nothing is lost); the others wait, still full, and are tried again later.
 * Returns { returning: [{ id, essence }], waiting: [id], room } where room is what is left after the returning ones.
 */
export const planReturns = (plants, now = new Date(), room = 0) => {
    const due = plants.filter(p => windowOver(p, now)).sort((a, b) => returnAtMs(a) - returnAtMs(b) || String(a.id).localeCompare(String(b.id)));
    const returning = [];
    const waiting = [];
    let left = Math.max(0, room);
    for (const p of due) {
        const e = essenceOf(p);
        if (e <= left) { returning.push({ id: p.id, essence: e }); left -= e; } else waiting.push(p.id);
    }
    return { returning, waiting, room: left };
};

/** Summary for the whole garden: thirsty count, ready count (waiting to return) and the soonest full. */
export const summarize = (plants, now = new Date(), room = Infinity) => {
    const live = plants.filter(p => !p.returned_at);
    const plan = planReturns(live, now, room);
    const waiting = new Set(plan.waiting);
    let thirsty = 0;
    let full = 0;
    let next = null;
    for (const p of live) {
        const v = view(p, now, { waiting: waiting.has(p.id) });
        if (v.thirsty) thirsty++;
        if (v.full) full++;
        if (v.eta && (!next || v.eta < next.eta)) next = { plant: p, species: p.species, eta: v.eta, text: v.etaText };
    }
    return { thirsty, full, waiting: plan.waiting.length, returning: plan.returning.length, next, count: live.length };
};

/* ---------- Soil state machine (brief section 3) ---------- */

export const SOIL_ACTIONS = ['clear', 'till', 'compost', 'plant', 'return'];

/**
 * Next soil of a tile for an action, or null when the action does not apply:
 *   clear:   wild -> cleared
 *   till:    cleared -> tilled
 *   compost: tilled -> rich
 *   plant:   tilled -> tilled, rich -> tilled (the compost goes into the plant: it grows 15 % faster)
 *   return:  any soil under a plant that returned -> cleared (you till again)
 */
export const nextSoil = (soil, action) => {
    switch (action) {
        case 'clear': return soil === 'wild' ? 'cleared' : null;
        case 'till': return soil === 'cleared' ? 'tilled' : null;
        case 'compost': return soil === 'tilled' ? 'rich' : null;
        case 'plant': return soil === 'tilled' || soil === 'rich' ? 'tilled' : null;
        case 'return': return soil === 'tilled' || soil === 'rich' ? 'cleared' : null;
        default: return null;
    }
};

/** Does the plant get the compost bonus? Any rich tile under its footprint is enough. */
export const plantVariantFor = (soils) => (soils.some(s => s === 'rich') ? RICH : null);

/** Seeds give back one of the same kind when a plant returns (keeps the free loop going). */
export const SEEDS_BACK = { flower: 1, shrub: 1, tree: 1 };

/** The surprise seed of the day (a common flower): deterministic from the date, so it never changes on re-open. */
export const dailySeedSpecies = (dayKeyStr) => GIFT_SPECIES[hashStr(`garden-gift:${dayKeyStr}`) % GIFT_SPECIES.length];
