/*
 * The old Cozy garden's eight flowers (GAME-2). Kept after GAME-8 G-E only for the looks of vases in the room and in Shuuchuu Corners
 * ("From your garden": data/roomItems.js, data/cornerItems.js, room/Furniture.jsx), and so scripts/check-garden-life.mjs can prove the
 * new catalog (data/gardenSpecies.js) kept these flowers' names, grow times, colours and facts. The garden itself is free: no prices.
 */

export const SPECIES = [
    { id: 'sunflower', name: 'Sunflower', tier: 'starter', emoji: '🌻', growHours: 24, bloom: 'disc', petal: '#f4c430', center: '#6b4423', stem: '#5f9a4a', fact: 'Young sunflowers follow the sun across the sky each day.' },
    { id: 'daisy', name: 'Daisy', tier: 'starter', emoji: '🌼', growHours: 24, bloom: 'daisy', petal: '#fffaf0', center: '#f2c230', stem: '#6aa655', fact: 'The name means "day\'s eye": daisies open with the morning light.' },
    { id: 'tulip', name: 'Tulip', tier: 'common', emoji: '🌷', growHours: 36, bloom: 'cup', petal: '#e8647c', center: '#c24560', stem: '#5f9a4a', fact: 'Tulips keep growing a little even after they are cut.' },
    { id: 'marigold', name: 'Marigold', tier: 'common', emoji: '🏵️', growHours: 30, bloom: 'ball', petal: '#f08a24', center: '#d96a10', stem: '#5d964c', fact: 'Marigolds are often planted beside vegetables to keep gardens cheerful.' },
    { id: 'cosmos', name: 'Cosmos', tier: 'common', emoji: '🌸', growHours: 40, bloom: 'daisy', petal: '#f08fb8', center: '#f2c230', stem: '#6aa655', fact: 'Cosmos means "order" in Greek. They grow happily with very little fuss.' },
    { id: 'poppy', name: 'Poppy', tier: 'common', emoji: '🌺', growHours: 48, bloom: 'cup', petal: '#e2432f', center: '#2d2a2e', stem: '#6c9d58', fact: 'Poppy seeds can sleep in the soil for years and wake when it is turned.' },
    { id: 'lavender', name: 'Lavender', tier: 'uncommon', emoji: '💜', growHours: 60, bloom: 'spike', petal: '#9b7bd0', center: '#7e5cb8', stem: '#7a9f6a', fact: 'Lavender\'s scent is known for helping people wind down.' },
    { id: 'hydrangea', name: 'Hydrangea', tier: 'uncommon', emoji: '🪻', growHours: 72, bloom: 'cluster', petal: '#6f9be0', center: '#4f7cc8', stem: '#4f8a55', fact: 'Hydrangea colour shifts with the soil: acidic leans blue, sweet leans pink.' },
];

export const SPECIES_BY_ID = Object.fromEntries(SPECIES.map(s => [s.id, s]));
