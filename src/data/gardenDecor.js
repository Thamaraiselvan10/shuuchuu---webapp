/*
 * Shuuchuu Garden decor (GAME-8, G-E). Pure data. Brief: docs/phase-one/briefs/shuuchuu-garden.md sections 5, 6 and 8.
 * Placed on a cleared tile of an open field (one per tile), stored in garden_items with the id `d:<fieldId>:<x>:<z>`.
 * Free: nothing here costs coins. The level that unlocks each one is the level in utils/gardenEssence.js LEVELS (tools 5 and 8,
 * decor 4, 6 and 10): `from` says which list it is in.
 */

export const DECOR = [
    { id: 'lantern', name: 'Lantern', emoji: '🏮', from: 'decor', unlockLevel: 4, max: 6, tip: 'Glows softly at dusk and at night.' },
    { id: 'sprinkler', name: 'Sprinkler', emoji: '💦', from: 'tools', unlockLevel: 5, max: 2, tip: 'Waters the eight tiles around it once a day. No can needed.' },
    { id: 'bench', name: 'Bench', emoji: '🪑', from: 'decor', unlockLevel: 6, max: 4, tip: 'A quiet place to sit and watch.' },
    { id: 'birdbath', name: 'Bird bath', emoji: '🐦', from: 'decor', unlockLevel: 10, max: 2, tip: 'Birds stop by during the day.' },
];
export const DECOR_BY_ID = Object.fromEntries(DECOR.map(d => [d.id, d]));
