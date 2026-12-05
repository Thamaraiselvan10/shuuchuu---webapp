/*
 * Cozy garden data (GAME-2). Prices are coins and live in docs/phase-one/ECONOMY.md.
 * Change both together. Brief: docs/phase-one/briefs/garden.md
 *
 * growHours = real hours of watered time a plant needs to bloom.
 * One purchase = a pack of SEED_PACK seeds. Seeds from gifts and sunshine are free.
 */

export const SEED_PACK = 3;

export const SPECIES = [
    { id: 'sunflower', name: 'Sunflower', tier: 'starter', emoji: '🌻', growHours: 24, price: 30, bloom: 'disc', petal: '#f4c430', center: '#6b4423', stem: '#5f9a4a', fact: 'Young sunflowers follow the sun across the sky each day.' },
    { id: 'daisy', name: 'Daisy', tier: 'starter', emoji: '🌼', growHours: 24, price: 25, bloom: 'daisy', petal: '#fffaf0', center: '#f2c230', stem: '#6aa655', fact: 'The name means "day\'s eye": daisies open with the morning light.' },
    { id: 'tulip', name: 'Tulip', tier: 'common', emoji: '🌷', growHours: 36, price: 25, bloom: 'cup', petal: '#e8647c', center: '#c24560', stem: '#5f9a4a', fact: 'Tulips keep growing a little even after they are cut.' },
    { id: 'marigold', name: 'Marigold', tier: 'common', emoji: '🏵️', growHours: 30, price: 20, bloom: 'ball', petal: '#f08a24', center: '#d96a10', stem: '#5d964c', fact: 'Marigolds are often planted beside vegetables to keep gardens cheerful.' },
    { id: 'cosmos', name: 'Cosmos', tier: 'common', emoji: '🌸', growHours: 40, price: 30, bloom: 'daisy', petal: '#f08fb8', center: '#f2c230', stem: '#6aa655', fact: 'Cosmos means "order" in Greek. They grow happily with very little fuss.' },
    { id: 'poppy', name: 'Poppy', tier: 'common', emoji: '🌺', growHours: 48, price: 35, bloom: 'cup', petal: '#e2432f', center: '#2d2a2e', stem: '#6c9d58', fact: 'Poppy seeds can sleep in the soil for years and wake when it is turned.' },
    { id: 'lavender', name: 'Lavender', tier: 'uncommon', emoji: '💜', growHours: 60, price: 80, bloom: 'spike', petal: '#9b7bd0', center: '#7e5cb8', stem: '#7a9f6a', fact: 'Lavender\'s scent is known for helping people wind down.' },
    { id: 'hydrangea', name: 'Hydrangea', tier: 'uncommon', emoji: '🪻', growHours: 72, price: 90, bloom: 'cluster', petal: '#6f9be0', center: '#4f7cc8', stem: '#4f8a55', fact: 'Hydrangea colour shifts with the soil: acidic leans blue, sweet leans pink.' },
];

export const SPECIES_BY_ID = Object.fromEntries(SPECIES.map(s => [s.id, s]));
export const COMMON_SPECIES = SPECIES.filter(s => s.tier === 'common').map(s => s.id);
export const TIER_LABEL = { starter: 'Starter', common: 'Common', uncommon: 'Uncommon', rare: 'Rare' };

/** Land patches: 4 x 4 tiles each. Only the first two are for sale in G1. */
export const LAND = [
    { n: 1, id: 'garden-land-1', name: 'Garden patch 1', price: 150, emoji: '🟫', available: true, desc: 'Four by four more tiles of soil. You choose the side.' },
    { n: 2, id: 'garden-land-2', name: 'Garden patch 2', price: 250, emoji: '🟫', available: true, desc: 'Another patch. Your garden keeps growing.' },
    { n: 3, id: 'garden-land-3', name: 'Garden patch 3', price: 400, emoji: '🟫', available: false, desc: 'Coming in a later update.' },
    { n: 4, id: 'garden-land-4', name: 'Garden patch 4', price: 600, emoji: '🟫', available: false, desc: 'Coming in a later update.' },
    { n: 5, id: 'garden-land-5', name: 'Garden patch 5', price: 850, emoji: '🟫', available: false, desc: 'Coming in a later update.' },
];
export const LAND_BY_ID = Object.fromEntries(LAND.map(l => [l.id, l]));

/** Seed packs as shop items (id matches the reward catalog: garden-sunflower, garden-lavender, ...). */
export const SEED_ITEMS = SPECIES.map(s => ({
    id: `garden-${s.id}`, kind: 'seed', species: s.id, name: `${s.name} seeds`, price: s.price, emoji: s.emoji, available: true,
    desc: `${SEED_PACK} seeds. Blooms in about ${s.growHours >= 48 ? `${Math.round(s.growHours / 24)} days` : s.growHours > 24 ? 'a day and a half' : 'a day'}.`,
}));
export const SEED_ITEM = Object.fromEntries(SEED_ITEMS.map(i => [i.id, i]));

/** Everything buyable for coins that lands in the garden (seeds and land). */
export const GARDEN_BUYABLES = [
    ...SEED_ITEMS,
    ...LAND.map(l => ({ ...l, kind: 'land' })),
];
