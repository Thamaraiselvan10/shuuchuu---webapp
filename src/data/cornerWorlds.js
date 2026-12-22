/*
 * Shuuchuu Corners worlds (GAME-7). A world sets the walls, floor, outdoor backdrop and light; every item works in every world.
 * wallPattern / floorPattern / ground / sky: the world's own look, ids from data/cornerDecor.js (a room's decor overrides them).
 * lights follow components/game/scene/Lights PhaseLights: { sun, sunI, amb, hemi: [sky, ground] }. glow = lamps and candles shine.
 */

export const CORNER_WORLDS = [
    {
        id: 'winter-cabin', name: 'Winter Cabin', line: 'Pines, soft snow and red and cream wood.',
        wall: '#e9d9bf', wall2: '#d9c3a0', floor: '#b5794a', floor2: '#a46c40', trim: '#8a3b34', accent: '#c4483f',
        wallPattern: 'wainscot', floorPattern: 'planks', ground: 'snow', sky: 'day', glow: false,
        lights: { sun: '#fff1dc', sunI: 2.3, amb: 0.62, hemi: ['#eaf1fa', '#b8a08a'] },
        firstCategory: 'seasonal',
    },
    {
        id: 'plant-studio', name: 'Plant Studio', line: 'White walls, terracotta and a lot of green.',
        wall: '#f6f2ea', wall2: '#ece5d8', floor: '#d9b58c', floor2: '#cba57b', trim: '#c9714c', accent: '#4f8a55',
        wallPattern: 'wainscot', floorPattern: 'planks', ground: 'meadow', sky: 'day', glow: false,
        lights: { sun: '#fff6e8', sunI: 2.6, amb: 0.66, hemi: ['#f4f7ff', '#b49a80'] },
        firstCategory: 'plants',
    },
    {
        id: 'seaside-loft', name: 'Seaside Loft', line: 'Pale blue, driftwood and a breeze off the water.',
        wall: '#dbe9ef', wall2: '#c9dce5', floor: '#e3d3b6', floor2: '#d6c4a4', trim: '#f3efe6', accent: '#5f8fb0',
        wallPattern: 'wainscot', floorPattern: 'planks', ground: 'sand', sky: 'day', glow: false,
        lights: { sun: '#fff4df', sunI: 2.7, amb: 0.7, hemi: ['#eaf6ff', '#c8b79a'] },
        firstCategory: 'furniture',
    },
    {
        id: 'night-study', name: 'Night Study', line: 'Moonlight, warm lamps and shelves of books.',
        wall: '#676b7d', wall2: '#585c6e', floor: '#85593a', floor2: '#734b31', trim: '#d6ae68', accent: '#f0c068',
        wallPattern: 'wainscot', floorPattern: 'tiles', ground: 'meadow', sky: 'night', glow: true,
        lights: { sun: '#b9c4ea', sunI: 1.0, amb: 0.85, hemi: ['#b3b6d0', '#5e4838'] },
        firstCategory: 'lights',
    },
];

export const WORLD_BY_ID = Object.fromEntries(CORNER_WORLDS.map(w => [w.id, w]));
export const DEFAULT_WORLD = 'plant-studio';
export const cornerWorld = (id) => WORLD_BY_ID[id] || WORLD_BY_ID[DEFAULT_WORLD];
