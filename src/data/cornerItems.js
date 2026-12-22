/*
 * Shuuchuu Corners catalog (GAME-7). Everything is free and unlimited (no coins, no locks).
 * Item: { id, name, category, kind, w, d, h, surfaceTop, variants, model }
 *   kind: 'floor' stands on a floor and blocks nothing (decorating: overlaps are fine);
 *         'stack' sits on the floor OR on top of an item that has a surfaceTop;
 *         'wall' hangs on a wall run (its centre is the anchor, it faces into the room);
 *         'rug' lies flat on the floor under everything.
 *   w, d: footprint in metres before rotation (wall items: w = width, d = thickness). h: height (wall items: height of the piece).
 *   surfaceTop: height of a top that accepts stackers (metres above the item's base), else null.
 *   variants: colour sets { name, a, b, c } (the model decides what each colour means). Index stored in room_props.variant.
 *   model: key into components/corners/models.
 * Models are drawn in code; origin at the middle of the footprint on the floor (wall items: middle of the piece), facing +z.
 */

import { SPECIES } from './gardenItems.js';

export const CORNER_CATEGORIES = [
    { id: 'furniture', name: 'Furniture' },
    { id: 'seating', name: 'Seating' },
    { id: 'tables', name: 'Tables & shelves' },
    { id: 'beds', name: 'Beds' },
    { id: 'kitchen', name: 'Kitchen' },
    { id: 'lights', name: 'Lights' },
    { id: 'plants', name: 'Plants' },
    { id: 'wall', name: 'Wall things' },
    { id: 'rugs', name: 'Rugs' },
    { id: 'little', name: 'Little things' },
    { id: 'creatures', name: 'Creatures' },
    { id: 'people', name: 'People' },
    { id: 'seasonal', name: 'Seasonal' },
    { id: 'garden', name: 'From your garden' },
];

const v = (name, a, b, c) => ({ name, a, b, c });
const WOOD = [v('Oak', '#b9875a', '#7b5134', '#d9b58c'), v('Walnut', '#7b5134', '#4e3322', '#a67c52'), v('Birch', '#e0c9a6', '#b79b73', '#f3e8d3'), v('White', '#f1ece2', '#cfc6b6', '#e6dccb')];
const FAB = [v('Sage', '#8fb08a', '#a9c4a4', '#dba543'), v('Blue', '#6c8fba', '#83a3c9', '#dba543'), v('Terracotta', '#c9714c', '#dd8a66', '#efe4d0'), v('Cream', '#efe4d0', '#f6f2ea', '#8fb08a'), v('Plum', '#8a5a83', '#a577a0', '#e8c66f'), v('Red', '#b8483f', '#d0675c', '#efe4d0')];
const RUGS = [v('Terracotta', '#c9714c', '#efe4d0', '#dba543'), v('Sage', '#8fb08a', '#efe4d0', '#c9714c'), v('Blue', '#6c8fba', '#f6f2ea', '#dba543'), v('Plum', '#8a5a83', '#efe4d0', '#e8c66f'), v('Red', '#b8483f', '#efe4d0', '#3c6e44')];
const STONE = [v('Brick', '#a4553f', '#6e3a2c', '#e8925a'), v('Stone', '#9aa0ab', '#6f7682', '#e8925a'), v('White', '#efe9de', '#c9c1b2', '#e8925a')];
const POTS = [v('Terracotta', '#c9714c', '#4f8a55', '#3c6e44'), v('Cream', '#efe4d0', '#4f8a55', '#3c6e44'), v('Blue', '#6c8fba', '#4f8a55', '#3c6e44'), v('Mustard', '#dba543', '#4f8a55', '#3c6e44')];
const BRIGHT = [v('Red', '#c4483f', '#efe4d0', '#3c6e44'), v('Mustard', '#dba543', '#efe4d0', '#8a5a83'), v('Blue', '#6c8fba', '#efe4d0', '#c9714c'), v('Sage', '#8fb08a', '#efe4d0', '#c4483f')];
const GLOW = [v('Warm', '#f4e1b8', '#2d3142', '#ffc773'), v('Rose', '#f2c4c0', '#7b5134', '#ffb38a'), v('Mint', '#cfe6d4', '#2d3142', '#ffe2a1')];
const COATS = [v('Ginger', '#e8925a', '#d77d45', '#efe4d0'), v('Grey', '#9aa0ab', '#7b8290', '#f6f2ea'), v('Black', '#3a3d4a', '#2d3142', '#f6f2ea'), v('Cream', '#efe4d0', '#d9c8aa', '#c9714c')];
const DOGS = [v('Golden', '#d9a35f', '#b8823f', '#efe4d0'), v('Brown', '#7b5134', '#5e3b24', '#efe4d0'), v('Spotted', '#f6f2ea', '#3a3d4a', '#c9714c')];
const ONE = (name, a, b, c) => [v(name, a, b, c)];

const list = [];
const I = (id, name, category, kind, w, d, h, surfaceTop, variants, model = id) => list.push({ id, name, category, kind, w, d, h, surfaceTop, variants, model });

// Furniture
I('dresser', 'Dresser', 'furniture', 'floor', 1.2, 0.5, 0.95, 0.97, WOOD);
I('wardrobe', 'Wardrobe', 'furniture', 'floor', 1.1, 0.6, 2.0, null, WOOD);
I('sideboard', 'Sideboard', 'furniture', 'floor', 1.7, 0.5, 0.85, 0.87, WOOD);
I('chest', 'Storage chest', 'furniture', 'floor', 0.9, 0.5, 0.5, 0.52, WOOD);
I('coat-stand', 'Coat stand', 'furniture', 'floor', 0.5, 0.5, 1.75, null, WOOD);
I('screen', 'Folding screen', 'furniture', 'floor', 1.6, 0.12, 1.6, null, FAB);
I('fireplace', 'Fireplace', 'furniture', 'floor', 1.5, 0.55, 1.5, 1.52, STONE);
// Seating
I('sofa', 'Sofa', 'seating', 'floor', 2.0, 0.9, 0.9, 0.52, FAB);
I('armchair', 'Armchair', 'seating', 'floor', 0.85, 0.8, 0.95, 0.46, FAB);
I('chair', 'Wooden chair', 'seating', 'floor', 0.5, 0.5, 0.95, null, WOOD);
I('stool', 'Stool', 'seating', 'floor', 0.4, 0.4, 0.55, 0.57, WOOD);
I('beanbag', 'Bean bag', 'seating', 'floor', 0.8, 0.8, 0.55, null, FAB);
I('rocking-chair', 'Rocking chair', 'seating', 'floor', 0.7, 0.9, 1.0, null, WOOD);
I('window-seat', 'Window seat', 'seating', 'floor', 1.8, 0.7, 0.5, 0.51, ONE('Sunny', '#dba543', '#efe4d0', '#8fb08a'), 'window-seat');
// Tables and shelves
I('coffee-table', 'Coffee table', 'tables', 'floor', 1.1, 0.6, 0.42, 0.44, WOOD);
I('dining-table', 'Dining table', 'tables', 'floor', 1.6, 0.9, 0.76, 0.78, WOOD);
I('side-table', 'Side table', 'tables', 'floor', 0.6, 0.6, 0.52, 0.54, WOOD);
I('desk', 'Work desk', 'tables', 'floor', 1.7, 0.7, 0.77, 0.765, ONE('Birch', '#d9b58c', '#2d3142', '#b9875a'));
I('low-shelf', 'Low shelf', 'tables', 'floor', 1.2, 0.35, 0.8, 0.82, WOOD);
I('bookshelf', 'Bookshelf', 'tables', 'floor', 1.8, 0.4, 1.65, 1.64, ONE('Walnut', '#b9875a', '#7b5134', '#d9b58c'));
// Beds
I('bed-double', 'Cozy bed', 'beds', 'floor', 1.8, 2.8, 0.9, 0.58, ONE('Sage', '#8fb08a', '#efe4d0', '#b9875a'));
I('bed-single', 'Single bed', 'beds', 'floor', 1.0, 2.1, 0.7, 0.5, FAB);
I('hammock', 'Hammock', 'beds', 'floor', 2.3, 0.8, 1.0, null, FAB);
// Kitchen
I('counter', 'Kitchen counter', 'kitchen', 'floor', 1.2, 0.6, 0.9, 0.92, WOOD);
I('sink-counter', 'Sink counter', 'kitchen', 'floor', 1.2, 0.6, 0.9, null, WOOD, 'counter');
I('stove', 'Stove', 'kitchen', 'floor', 0.7, 0.65, 0.9, 0.92, ONE('Cream', '#efe4d0', '#2d3142', '#c9714c'));
I('fridge', 'Fridge', 'kitchen', 'floor', 0.75, 0.7, 1.75, 1.77, [v('Mint', '#cfe6d4', '#9aa0ab', '#efe4d0'), v('Cream', '#efe4d0', '#9aa0ab', '#efe4d0'), v('Blue', '#a9c4de', '#9aa0ab', '#efe4d0')]);
I('island', 'Kitchen island', 'kitchen', 'floor', 1.5, 0.8, 0.92, 0.94, WOOD);
// Lights
I('floor-lamp', 'Floor lamp', 'lights', 'floor', 0.4, 0.4, 1.6, null, ONE('Warm', '#f4e1b8', '#2d3142', '#ffc773'));
I('table-lamp', 'Table lamp', 'lights', 'stack', 0.3, 0.3, 0.45, null, GLOW);
I('lantern', 'Lantern', 'lights', 'stack', 0.25, 0.25, 0.4, null, GLOW);
I('wall-sconce', 'Wall sconce', 'lights', 'wall', 0.2, 0.2, 0.4, null, GLOW);
// Plants
I('monstera', 'Potted monstera', 'plants', 'floor', 0.7, 0.7, 1.2, null, ONE('Cream pot', '#efe4d0', '#4f8a55', '#3c6e44'));
I('cactus', 'Little cactus', 'plants', 'stack', 0.4, 0.4, 0.8, null, ONE('Terracotta', '#c9714c', '#4f8a55', '#f08fb0'));
I('fern', 'Fern', 'plants', 'floor', 0.6, 0.6, 0.8, null, POTS);
I('fiddle-tree', 'Fiddle-leaf tree', 'plants', 'floor', 0.7, 0.7, 1.7, null, POTS);
I('snake-plant', 'Snake plant', 'plants', 'floor', 0.45, 0.45, 0.95, null, POTS);
I('succulents', 'Succulents', 'plants', 'stack', 0.4, 0.3, 0.25, null, POTS);
I('bonsai', 'Bonsai', 'plants', 'stack', 0.4, 0.4, 0.45, null, POTS);
I('palm', 'Palm', 'plants', 'floor', 0.9, 0.9, 1.9, null, POTS);
I('hanging-plant', 'Hanging plant', 'plants', 'wall', 0.4, 0.4, 0.7, null, POTS);
// Wall things
I('painting', 'Sunset painting', 'wall', 'wall', 0.85, 0.05, 0.65, null, ONE('Sunset', '#7b5134', '#f0a46a', '#5f7fa8'));
I('window', 'Window', 'wall', 'wall', 1.2, 0.1, 1.3, null, [v('White', '#f6f2ea', '#cfe6ff', '#efe4d0'), v('Wood', '#7b5134', '#cfe6ff', '#efe4d0'), v('Night', '#2d3142', '#2b3a6b', '#e8c66f')]);
I('mirror', 'Round mirror', 'wall', 'wall', 0.7, 0.06, 0.7, null, WOOD);
I('wall-clock', 'Wall clock', 'wall', 'wall', 0.45, 0.06, 0.45, null, WOOD);
I('pennants', 'Pennant banner', 'wall', 'wall', 1.2, 0.04, 0.5, null, BRIGHT);
I('photos', 'Photo frames', 'wall', 'wall', 1.1, 0.04, 0.6, null, WOOD);
I('tapestry', 'Woven tapestry', 'wall', 'wall', 0.8, 0.04, 1.2, null, RUGS);
// Rugs
I('rug-round', 'Round rug', 'rugs', 'rug', 2.0, 2.0, 0.03, null, RUGS);
I('rug-rect', 'Striped rug', 'rugs', 'rug', 2.4, 1.6, 0.03, null, RUGS);
I('rug-runner', 'Runner', 'rugs', 'rug', 0.8, 2.6, 0.03, null, RUGS);
I('rug-oval', 'Oval rug', 'rugs', 'rug', 2.2, 1.4, 0.03, null, RUGS);
// Little things
I('books', 'Book stack', 'little', 'stack', 0.3, 0.22, 0.2, 0.2, BRIGHT);
I('mug', 'Mug', 'little', 'stack', 0.14, 0.14, 0.11, null, BRIGHT);
I('teapot', 'Teapot', 'little', 'stack', 0.32, 0.22, 0.22, null, BRIGHT);
I('candle', 'Candle', 'little', 'stack', 0.12, 0.12, 0.2, null, ONE('Cream', '#efe4d0', '#c9714c', '#ffc773'));
I('gifts', 'Gift boxes', 'little', 'stack', 0.4, 0.4, 0.35, null, BRIGHT);
I('cookies', 'Plate of cookies', 'little', 'stack', 0.3, 0.3, 0.08, null, ONE('Cream', '#efe4d0', '#b9875a', '#6b3f22'));
I('laptop', 'Laptop', 'little', 'stack', 0.4, 0.3, 0.25, null, ONE('Grey', '#9aa0ab', '#2d3142', '#9ec4e8'));
I('photo-frame', 'Photo frame', 'little', 'stack', 0.2, 0.08, 0.25, null, WOOD);
I('globe', 'Little globe', 'little', 'stack', 0.3, 0.3, 0.4, null, ONE('Blue', '#6c8fba', '#7b5134', '#8fb08a'));
I('radio', 'Radio', 'little', 'stack', 0.3, 0.15, 0.2, null, BRIGHT);
// Creatures
I('cat-sleep', 'Sleeping cat', 'creatures', 'stack', 0.75, 0.75, 0.4, null, ONE('Ginger', '#e8925a', '#d77d45', '#8a5a83'), 'cat-sleep');
I('cat-sit', 'Sitting cat', 'creatures', 'stack', 0.4, 0.5, 0.6, null, COATS);
I('dog', 'Dog', 'creatures', 'stack', 0.5, 0.9, 0.6, null, DOGS);
I('bunny', 'Bunny', 'creatures', 'stack', 0.35, 0.4, 0.4, null, COATS);
I('bird', 'Little bird', 'creatures', 'stack', 0.2, 0.2, 0.25, null, [v('Blue', '#6c8fba', '#efe4d0', '#e8925a'), v('Yellow', '#e8c66f', '#efe4d0', '#e8925a'), v('Red', '#c4483f', '#efe4d0', '#e8c66f')]);
I('fishbowl', 'Fish bowl', 'creatures', 'stack', 0.4, 0.4, 0.4, null, [v('Gold', '#e8925a', '#9ec4e8', '#8fb08a'), v('Blue', '#6c8fba', '#9ec4e8', '#8fb08a')]);
// People (GAME-7 Step D2): original low-poly cozy figures, about 1.7 m for an adult. Sitting and lying poses are stackers drawn on the
// ground (legs forward), so they can sit on a sofa, a bed or the floor.
const SKIN = [v('Sunny', '#e8a24c', '#4a5c80', '#f1c9a5'), v('Sage', '#8fb08a', '#6b5a4a', '#c68e66'), v('Rose', '#e48f8f', '#3f4a64', '#8d5a3b'), v('Sky', '#6c8fba', '#7b6a58', '#e8b890'), v('Plum', '#8a5a83', '#2d3142', '#a8704a')];
I('person-reading', 'Reading', 'people', 'stack', 0.6, 0.75, 0.95, null, SKIN);
I('person-baking', 'Baking', 'people', 'floor', 0.55, 0.5, 1.75, null, SKIN);
I('person-painting', 'Painting', 'people', 'floor', 1.0, 0.9, 1.75, null, SKIN);
I('person-violin', 'Playing violin', 'people', 'floor', 0.6, 0.5, 1.72, null, SKIN);
I('person-sleeping', 'Sleeping', 'people', 'stack', 0.6, 1.8, 0.3, null, SKIN);
I('person-mug', 'Tea break', 'people', 'stack', 0.6, 0.75, 0.95, null, SKIN);
I('person-gift', 'Carrying a gift', 'people', 'floor', 0.55, 0.55, 1.72, null, SKIN);
I('person-gardening', 'Gardening', 'people', 'floor', 0.8, 0.7, 1.72, null, SKIN);
I('person-child', 'Child with teddy', 'people', 'floor', 0.45, 0.4, 1.12, null, SKIN);
I('person-hug', 'Hugging', 'people', 'floor', 0.75, 0.5, 1.72, null, SKIN);
I('person-waving', 'Waving', 'people', 'floor', 0.75, 0.4, 1.78, null, SKIN);
I('person-knitting', 'Knitting', 'people', 'stack', 0.65, 0.8, 0.95, null, SKIN);
// Seasonal
I('pine-tree', 'Pine tree', 'seasonal', 'floor', 1.0, 1.0, 2.1, null, [v('Green', '#3c6e44', '#e8c66f', '#c4483f'), v('Snowy', '#4f8a55', '#f6f2ea', '#6c8fba')]);
I('snowman', 'Snowman', 'seasonal', 'floor', 0.6, 0.6, 1.25, null, [v('Red scarf', '#f6f2ea', '#c4483f', '#2d3142'), v('Blue scarf', '#f6f2ea', '#6c8fba', '#2d3142')]);
I('wreath', 'Wreath', 'seasonal', 'wall', 0.6, 0.1, 0.6, null, [v('Green', '#3c6e44', '#c4483f', '#efe4d0'), v('Gold', '#4f8a55', '#e8c66f', '#efe4d0')]);
I('string-lights', 'String lights', 'seasonal', 'wall', 2.0, 0.05, 0.4, null, [v('Warm', '#ffc773', '#2d3142', '#ffe2a1'), v('Rainbow', '#e8647c', '#2d3142', '#6c8fba')]);
I('snow-globe', 'Snow globe', 'seasonal', 'stack', 0.25, 0.25, 0.3, null, ONE('Classic', '#9ec4e8', '#7b5134', '#f6f2ea'));
I('pumpkin', 'Pumpkin', 'seasonal', 'stack', 0.35, 0.35, 0.3, null, [v('Orange', '#e8822a', '#4f8a55', '#2d3142'), v('Cream', '#efe4d0', '#4f8a55', '#2d3142')]);
I('star-lantern', 'Star lantern', 'seasonal', 'stack', 0.3, 0.3, 0.35, null, GLOW);

// From your garden (GAME-6): vase:<species> and vase:<species>:rare, the ids the Garden basket stores in room_items.
for (const sp of SPECIES) {
    for (const rare of [false, true]) {
        list.push({
            id: `vase:${sp.id}${rare ? ':rare' : ''}`, name: `${rare ? 'Rare ' : ''}${sp.name.toLowerCase()} bouquet`.replace(/^./, c => c.toUpperCase()),
            category: 'garden', kind: 'stack', w: 0.5, d: 0.5, h: 1.15, surfaceTop: null, variants: ONE(rare ? 'Rare' : 'Picked', '#efe4d0', '#4f8a55', '#e8c66f'),
            model: 'vase', fromGarden: true, species: sp.id, rare, emoji: sp.emoji,
        });
    }
}

export const CORNER_ITEMS = list;
export const CORNER_ITEM = Object.fromEntries(list.map(i => [i.id, i]));
// Real-world sizes (Step D2): a model drawn bigger or smaller than its catalog size is scaled to fit (modelScale), so the picture, the
// footprint and the ring always agree. Everything is shown next to a 2 m wall, a 0.75 m table and a 0.45 m seat.
const fit = (id, patch) => Object.assign(CORNER_ITEM[id], patch);
fit('bed-double', { name: 'Cozy bed', w: 1.5, d: 2.0, h: 0.95, surfaceTop: 0.52, modelScale: [1.5 / 1.8, 0.9, 2.0 / 2.8] });
fit('cactus', { w: 0.22, d: 0.22, h: 0.4, modelScale: [0.5, 0.5, 0.5] });
fit('cat-sleep', { w: 0.5, d: 0.5, h: 0.28, modelScale: [0.7, 0.7, 0.7] });
fit('stool', { h: 0.46, surfaceTop: 0.46, modelScale: [1, 0.82, 1] });
for (const it of list) if (it.model === 'vase') Object.assign(it, { w: 0.3, d: 0.3, h: 0.7, modelScale: [0.6, 0.6, 0.6] });

export const cornerItem = (id) => CORNER_ITEM[id];
export const itemsIn = (category) => list.filter(i => i.category === category);

/* ---------- The item sheet's five tabs (Step D2) ---------- */

export const CORNER_TABS = [
    { id: 'furniture', name: 'Furniture', icon: 'Sofa' },
    { id: 'wall', name: 'Wall things', icon: 'Image' },
    { id: 'little', name: 'Little things', icon: 'Coffee' },
    { id: 'living', name: 'Living things', icon: 'User' },
    { id: 'decorate', name: 'Decorate', icon: 'PaintRoller' },
];
/** Which tab an item lives in: wall pieces on Wall things, small things (and small lights, seasonal bits) on Little things, creatures and people on Living things. */
export const tabOfItem = (item) => {
    if (item.kind === 'wall') return 'wall';
    if (item.category === 'creatures' || item.category === 'people') return 'living';
    if (item.category === 'little' || item.category === 'garden') return 'little';
    if ((item.category === 'lights' || item.category === 'seasonal') && item.kind === 'stack') return 'little';
    return 'furniture';
};
/** Which tab a whole category opens on (the first category a world starts on). */
export const tabOfCategory = (category) => {
    const it = list.find(i => i.category === category);
    return it ? tabOfItem(it) : 'furniture';
};
/** [category, section label, icon name] in the order each tab shows them. */
const TAB_SECTIONS = {
    furniture: [['furniture', 'Furniture', 'Sofa'], ['seating', 'Seating', 'Armchair'], ['tables', 'Tables & shelves', 'Table'], ['beds', 'Beds', 'Bed'], ['kitchen', 'Kitchen', 'Utensils'],
        ['lights', 'Lights', 'Lightbulb'], ['plants', 'Plants', 'Sprout'], ['rugs', 'Rugs', 'Layers'], ['seasonal', 'Seasonal', 'Snowflake']],
    wall: [['wall', 'On your walls', 'Image'], ['lights', 'Wall lights', 'Lightbulb'], ['plants', 'Hanging plants', 'Sprout'], ['seasonal', 'Seasonal', 'Snowflake']],
    little: [['little', 'Little things', 'Coffee'], ['lights', 'Little lights', 'Lightbulb'], ['seasonal', 'Seasonal', 'Snowflake'], ['garden', 'From your garden', 'Flower2']],
    living: [['people', 'People', 'Users'], ['creatures', 'Creatures', 'PawPrint']],
};
/** The sections of an item tab: [{ id, name, icon, items }] (empty sections left out, except From your garden, which the sheet explains). */
export const sectionsOf = (tabId, keep = () => true) => (TAB_SECTIONS[tabId] || []).map(([cat, name, icon]) => ({
    id: cat, name, icon, items: list.filter(i => i.category === cat && tabOfItem(i) === tabId && keep(i)),
})).filter(s => s.items.length || s.id === 'garden');
/** Old Cozy Room item id -> new catalog id (used once, when the old room is carried over). Vases keep their id. */
export const OLD_ROOM_TO_CORNER = {
    'room-cactus': 'cactus', 'room-plant': 'monstera', 'room-sidetable': 'side-table', 'room-rug': 'rug-round', 'room-chair': 'chair',
    'room-lamp': 'floor-lamp', 'room-painting': 'painting', 'room-armchair': 'armchair', 'room-bookshelf': 'bookshelf', 'room-desk': 'desk',
    'room-cat': 'cat-sleep', 'room-window': 'window-seat', 'room-bed': 'bed-double',
};
