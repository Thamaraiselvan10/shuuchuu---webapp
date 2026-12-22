import { SPECIES_BY_ID } from '../data/gardenSpecies.js';
import { CENTRE } from './gardenFields.js';
import { MAX_LEVEL, canPour, capacityAt, clampLevel, fillRatio, unlocksAt } from './gardenEssence.js';
import { fieldName } from './gardenCamera.js';

/*
 * Shuuchuu Garden tank, pour and level moment (GAME-8, G-D). Pure: no React, no three.js, no database.
 * The glowing liquid is drawn twice (a shader in the scene, CSS in the HUD); everything either one needs to decide lives here:
 * when it may animate, how it eases and sloshes, how the pour plays out, the number that counts up, and the words.
 * Essence is a garden-only measure and never coins (CLAUDE.md rule 5).
 */

/* ---------- When the liquid may move ---------- */

export const LIQUID_FPS = 20;
export const LIQUID_FRAME_MS = 1000 / LIQUID_FPS;

/** Is the tank in the picture? The map shows everything; a field view shows it beside the home field only. */
export const tankInView = (mode, field) => mode === 'map' || (field?.fx === CENTRE.fx && field?.fz === CENTRE.fz);

/**
 * The liquid animates (swirl, highlight, bubbles) only while it can be seen, the tab is visible, no focus session runs and
 * the person has not asked for reduced motion. Otherwise it is a still, glowing picture.
 */
export const liquidAnimates = ({ reduced = false, tabVisible = true, focusing = false, inView = true, ready = true } = {}) => Boolean(!reduced && tabVisible && !focusing && inView && ready);

/** True when a new frame is due at a capped rate (the liquid alone never needs more than LIQUID_FPS). */
export const frameDue = (lastMs, nowMs, fps = LIQUID_FPS) => nowMs - lastMs >= 1000 / fps - 1;

/** Move the shown fill toward the real fill; dt in seconds. Snaps when it is close. */
export const easeFill = (current, target, dt) => {
    const d = target - current;
    if (Math.abs(d) < 0.002) return target;
    return current + d * (1 - Math.exp(-Math.max(0, dt) * 2.6));
};

/** How far the surface still sloshes, 0..SLOSH_MAX, `elapsedMs` after essence arrived. Fades to 0 and stays there. */
export const SLOSH_MS = 3000;
export const SLOSH_MAX = 0.2;
export const sloshAmp = (elapsedMs) => (elapsedMs < 0 || elapsedMs >= SLOSH_MS ? 0 : SLOSH_MAX * Math.exp(-elapsedMs / 850) * (1 - elapsedMs / SLOSH_MS));

/* ---------- The number that counts up ---------- */

/** The shown number `elapsed` ms into a count from `from` to `to` (rounded; exact at the end). */
export const COUNT_MS = 900;
export const countUp = (from, to, elapsed, ms = COUNT_MS) => {
    if (ms <= 0 || elapsed >= ms) return Math.round(to);
    const k = Math.max(0, elapsed / ms);
    const e = 1 - (1 - k) ** 3;
    return Math.round(from + (to - from) * e);
};

/* ---------- The pour ---------- */

export const POUR_MS = 2800;
export const POUR_REDUCED_MS = 500;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2);

/**
 * What a pour looks like `elapsedMs` in (0 .. POUR_MS): the liquid runs along the pipe (`flow` 0..1, travelling then gone), the
 * shrine glows (`glow` 0..1, peaking at the middle and fading), the tank empties (`drain` 0..1). `done` once it is over.
 */
export const pourPhase = (elapsedMs, total = POUR_MS) => {
    const k = clamp01(elapsedMs / total);
    return {
        k,
        flow: clamp01((k - 0.04) / 0.4),
        streamOn: k > 0.04 && k < 0.62,
        glow: k < 0.3 ? ease(k / 0.3) * 0.5 : k < 0.7 ? 0.5 + 0.5 * ease((k - 0.3) / 0.25) : 1 - ease((k - 0.75) / 0.25),
        drain: ease(clamp01((k - 0.1) / 0.6)),
        done: elapsedMs >= total,
    };
};

/** How full the tank looks during a pour: the real fill, draining away. */
export const pourFill = (ratio, phase) => ratio * (1 - phase.drain);

/* ---------- Words ---------- */

const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const TOOL_NAME = { sprinkler: 'sprinkler', wheelbarrow: 'wheelbarrow' };
const DECOR_NAME = { lantern: 'a garden lantern', bench: 'a bench', birdbath: 'a bird bath' };
const speciesName = (id) => SPECIES_BY_ID[id]?.name || id;
const list = (items) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

/** "64 / 100" */
export const essenceText = (amount, capacity) => `${Math.round(amount)} / ${capacity}`;

/** The pieces of what a level gives, as short phrases ("East field opens", "Peony seeds", "A bigger tank"). */
export const unlockParts = (unlocks) => {
    if (!unlocks) return [];
    const out = [];
    if (unlocks.field) out.push(`${nameOfField(unlocks.field)} opens`);
    for (const id of unlocks.species || []) out.push(`${speciesName(id)} seeds`);
    for (const t of unlocks.tools || []) out.push(`The ${TOOL_NAME[t] || t}`);
    for (const d of unlocks.decor || []) out.push(cap1(DECOR_NAME[d] || d));
    out.push('A bigger tank');
    return out;
};
const fieldXZ = (id) => { const m = /^f(\d+)_(\d+)$/.exec(id); return m ? { fx: Number(m[1]), fz: Number(m[2]) } : { fx: 1, fz: 1 }; };
const nameOfField = (id) => { const { fx, fz } = fieldXZ(id); return fieldName(fx, fz); };

/** "Next: East field opens" (HUD). At the top level the garden is fully grown. */
export const nextUnlockText = (level) => {
    const l = clampLevel(level);
    if (l >= MAX_LEVEL) return 'Your garden is fully grown';
    const parts = unlockParts(unlocksAt(l + 1)).filter(p => p !== 'A bigger tank');
    const first = parts.slice(0, 2);
    return `Next: ${first.length ? list(first.map((p, i) => (i ? p.charAt(0).toLowerCase() + p.slice(1) : p))) : 'a bigger tank'}`;
};

/** The words of the level moment card: { title, line }. `seeds` are the species whose seed pack arrived with the pour. */
export const levelMoment = (unlocks, seeds = []) => {
    const lv = unlocks?.level || 1;
    const bits = [];
    if (seeds.length) bits.push(`New seeds in your pouch: ${list(seeds.map(speciesName))}.`);
    if (unlocks?.field) bits.push(`The ${nameOfField(unlocks.field).toLowerCase()} can be opened.`);
    if (unlocks?.tools?.length) bits.push(`${cap1(list(unlocks.tools.map(t => TOOL_NAME[t] || t)))} unlocked.`);
    if (unlocks?.decor?.length) bits.push(`You can place ${list(unlocks.decor.map(d => DECOR_NAME[d] || d))}.`);
    bits.push(`Your tank now holds ${unlocks?.capacity || capacityAt(lv)}.`);
    return { title: `Garden level ${lv}`, line: bits.join(' ') };
};

/** The state of a field for the side panel and the map: 'open' | 'ready' (unlocked, still wild) | 'locked'. */
export const fieldState = (b) => (!b ? 'locked' : b.open ? 'open' : b.locked ? 'locked' : 'ready');
export const fieldStateText = (b) => {
    const s = fieldState(b);
    return s === 'open' ? 'Open' : s === 'ready' ? 'Ready to open' : b?.opensAt ? `Opens at level ${b.opensAt}` : 'Locked';
};

/** What the pour button says and whether it can be used. */
export const pourState = ({ amount = 0, level = 1, waiting = 0 } = {}) => {
    const can = canPour({ amount, level, waiting });
    const cap = capacityAt(level);
    return {
        can, ratio: fillRatio(amount, cap), full: amount >= cap,
        label: 'Pour into the shrine',
        hint: level >= MAX_LEVEL ? 'Your garden is fully grown.' : can ? 'The tank is ready. Pour it into the shrine to grow your garden.' : `${essenceText(amount, cap)}. It is ready when the tank is full.`,
    };
};
