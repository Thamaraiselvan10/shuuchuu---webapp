/*
 * Shuuchuu Garden species (GAME-8, G-A). Pure data. Brief: docs/phase-one/briefs/shuuchuu-garden.md sections 4 and 9.
 * Replaces data/gardenItems.js for the new garden (the old file stays for the old page, Shuuchuu Corners vases and the room).
 *
 * kind          flower | shrub | tree
 * footprint     { w, d } in tiles (trees 2 x 2, anchored on the top-left tile)
 * growHours     watered hours of growth needed to reach "full"
 * fullHours     how long it stays full before it returns as essence
 * essence       Shuuchuu essence it gives back (never coins). Every value is at most 100, the first tank
 * thirstHours   hours after watering when the plant looks thirsty
 * waterSpanHours  how long one watering keeps it growing (flowers and shrubs 24; trees 12, so a tree wants two drinks a day)
 * look          hints for the models: bloom shape, colours, and (trees) crown shape and leaf colour
 * unlockLevel   Garden level that unlocks the seed (see utils/gardenEssence.js LEVELS)
 *
 * The 8 flower ids, names, grow hours, colours and facts are the ones from the old garden, kept exactly.
 */

export const SEED_PACK = 3;

const flower = (id, name, emoji, growHours, essence, unlockLevel, look, fact) => ({
    id, name, kind: 'flower', emoji, footprint: { w: 1, d: 1 }, growHours, fullHours: 48, essence,
    thirstHours: 6, waterSpanHours: 24, unlockLevel, look, fact,
});
const shrub = (id, name, emoji, growHours, essence, unlockLevel, look, fact) => ({
    id, name, kind: 'shrub', emoji, footprint: { w: 1, d: 1 }, growHours, fullHours: 72, essence,
    thirstHours: 6, waterSpanHours: 24, unlockLevel, look, fact,
});
const tree = (id, name, emoji, growHours, essence, unlockLevel, look, fact) => ({
    id, name, kind: 'tree', emoji, footprint: { w: 2, d: 2 }, growHours, fullHours: 96, essence,
    thirstHours: 5, waterSpanHours: 12, unlockLevel, look, fact,
});

export const SPECIES = [
    /* ---- flowers: 1 tile, 1 to 3 days, full for 2 days, essence 5 to 15 ---- */
    flower('sunflower', 'Sunflower', '🌻', 24, 6, 1, { bloom: 'disc', petal: '#f4c430', center: '#6b4423', stem: '#5f9a4a' }, 'Young sunflowers follow the sun across the sky each day.'),
    flower('daisy', 'Daisy', '🌼', 24, 5, 1, { bloom: 'daisy', petal: '#fffaf0', center: '#f2c230', stem: '#6aa655' }, 'The name means "day\'s eye": daisies open with the morning light.'),
    flower('tulip', 'Tulip', '🌷', 36, 8, 1, { bloom: 'cup', petal: '#e8647c', center: '#c24560', stem: '#5f9a4a' }, 'Tulips keep growing a little even after they are cut.'),
    flower('marigold', 'Marigold', '🏵️', 30, 7, 1, { bloom: 'ball', petal: '#f08a24', center: '#d96a10', stem: '#5d964c' }, 'Marigolds are often planted beside vegetables to keep gardens cheerful.'),
    flower('cosmos', 'Cosmos', '🌸', 40, 9, 1, { bloom: 'daisy', petal: '#f08fb8', center: '#f2c230', stem: '#6aa655' }, 'Cosmos means "order" in Greek. They grow happily with very little fuss.'),
    flower('poppy', 'Poppy', '🌺', 48, 10, 1, { bloom: 'cup', petal: '#e2432f', center: '#2d2a2e', stem: '#6c9d58' }, 'Poppy seeds can sleep in the soil for years and wake when it is turned.'),
    flower('lavender', 'Lavender', '💜', 60, 12, 2, { bloom: 'spike', petal: '#9b7bd0', center: '#7e5cb8', stem: '#7a9f6a' }, 'Lavender\'s scent is known for helping people wind down.'),
    flower('hydrangea', 'Hydrangea', '🪻', 72, 14, 3, { bloom: 'cluster', petal: '#6f9be0', center: '#4f7cc8', stem: '#4f8a55' }, 'Hydrangea colour shifts with the soil: acidic leans blue, sweet leans pink.'),
    flower('moonflower', 'Moonflower', '🌙', 66, 13, 5, { bloom: 'cup', petal: '#f4f1ff', center: '#cfc6f5', stem: '#6f9a78', glow: '#e9e4ff' }, 'Moonflowers open at dusk and close again when the sun comes up.'),
    flower('peony', 'Peony', '🪷', 72, 15, 7, { bloom: 'ball', petal: '#f6a8c0', center: '#e8789c', stem: '#5f8f56' }, 'A peony can bloom in the same spot for many decades.'),

    /* ---- shrubs: 1 tile, 3 to 5 days, full for 3 days, essence 20 to 35 ---- */
    shrub('rose-bush', 'Rose bush', '🌹', 84, 22, 3, { crown: 'bush', leaf: '#4f8a4a', bloom: 'rose', petal: '#d9384f', stem: '#5a7a3f' }, 'Roses are older than people: fossils of them are millions of years old.'),
    shrub('blueberry', 'Blueberry', '🫐', 72, 26, 4, { crown: 'bush', leaf: '#5a8f55', bloom: 'berry', petal: '#4a5fc4', stem: '#6a5a3f' }, 'Blueberry leaves turn a deep red in autumn, a second show after the fruit.'),
    shrub('hibiscus', 'Hibiscus', '🌺', 96, 30, 6, { crown: 'bush', leaf: '#3f8a52', bloom: 'cup', petal: '#f0556b', stem: '#5a7a3f' }, 'A hibiscus flower lasts a single day, so the bush makes a new one every morning.'),
    shrub('camellia', 'Camellia', '🌸', 120, 35, 8, { crown: 'bush', leaf: '#2f7a4a', bloom: 'rose', petal: '#f7c6d4', stem: '#5a6a3f' }, 'Camellias flower in the cool months, when little else in the garden does.'),

    /* ---- trees: 2 x 2 tiles, 5 to 10 days, full for 4 days, essence 50 to 100 ---- */
    tree('cherry-blossom', 'Cherry blossom', '🌸', 144, 60, 4, { crown: 'round', leaf: '#f3b6c8', trunk: '#6b4a3a', fall: '#f8d4df' }, 'Cherry trees bloom for only about a week, which is why people stop to watch.'),
    tree('maple', 'Maple', '🍁', 168, 70, 6, { crown: 'round', leaf: '#d9602a', trunk: '#6a4a36', fall: '#e8a23a' }, 'Maple leaves turn red because the tree stops making green and the red was waiting underneath.'),
    tree('lemon-tree', 'Lemon tree', '🍋', 192, 80, 8, { crown: 'round', leaf: '#4f9a4a', trunk: '#7a5a3a', fruit: '#f4d23a' }, 'A lemon tree can flower and carry fruit at the same time.'),
    tree('pine', 'Pine', '🌲', 216, 90, 9, { crown: 'cone', leaf: '#2f6a4a', trunk: '#5a3f2e', fall: '#3f7a52' }, 'Pines stay green all year because their needles are made to survive the cold.'),
    tree('willow', 'Willow', '🌳', 240, 100, 10, { crown: 'droop', leaf: '#8fb85a', trunk: '#6a5a40', fall: '#b6cf7a' }, 'Willows love water and grow fastest beside a stream.'),
];

export const SPECIES_BY_ID = Object.fromEntries(SPECIES.map(s => [s.id, s]));
export const KINDS = ['flower', 'shrub', 'tree'];
export const KIND_LABEL = { flower: 'Flower', shrub: 'Shrub', tree: 'Tree' };
export const speciesOfKind = (kind) => SPECIES.filter(s => s.kind === kind);
export const kindOf = (speciesId) => SPECIES_BY_ID[speciesId]?.kind || 'flower';

/** Species a Garden level unlocks (that exact level). */
export const speciesUnlockedAt = (level) => SPECIES.filter(s => s.unlockLevel === level);
/** Species available at a level or below. */
export const speciesAtLevel = (level) => SPECIES.filter(s => s.unlockLevel <= level);

/** Common flowers handed out as the daily gift (never the rare or higher-level ones). */
export const GIFT_SPECIES = ['sunflower', 'daisy', 'tulip', 'marigold', 'cosmos', 'poppy'];
