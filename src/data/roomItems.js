/*
 * Cozy room furniture (GAME-1). Prices are coins and live in docs/phase-one/ECONOMY.md.
 * w, d = footprint in grid cells (along x and z) before rotation.
 * layer: 'floor' blocks other floor items; 'rug' lies under floor items (rugs can't overlap
 * each other); 'wall' hangs on the back or left wall.
 * Models are drawn in code from simple shapes (components/room/Furniture.jsx), so they work
 * offline and can be swapped for a CC0 model pack later without touching game logic.
 */

import { SPECIES_BY_ID } from './gardenItems';
import { parseVaseId } from '../utils/gardenPick';

export const ROOM_ITEMS = [
    { id: 'room-cactus', name: 'Little cactus', price: 0, emoji: '🌵', w: 1, d: 1, layer: 'floor', starter: true, desc: 'A small friend to start with.' },
    { id: 'room-plant', name: 'Potted monstera', price: 40, emoji: '🪴', w: 1, d: 1, layer: 'floor', desc: 'Big leaves for a calm corner.' },
    { id: 'room-sidetable', name: 'Side table', price: 45, emoji: '🪵', w: 1, d: 1, layer: 'floor', desc: 'With a mug of tea on top.' },
    { id: 'room-rug', name: 'Round rug', price: 50, emoji: '🟠', w: 2, d: 2, layer: 'rug', desc: 'Soft and warm underfoot.' },
    { id: 'room-chair', name: 'Wooden chair', price: 60, emoji: '🪑', w: 1, d: 1, layer: 'floor', desc: 'Simple and sturdy.' },
    { id: 'room-lamp', name: 'Reading lamp', price: 70, emoji: '💡', w: 1, d: 1, layer: 'floor', desc: 'Warm light for evenings.' },
    { id: 'room-painting', name: 'Sunset painting', price: 90, emoji: '🖼️', w: 1, d: 1, layer: 'wall', desc: 'Hangs on a wall.' },
    { id: 'room-armchair', name: 'Armchair', price: 120, emoji: '🛋️', w: 1, d: 1, layer: 'floor', desc: 'The best seat in the room.' },
    { id: 'room-bookshelf', name: 'Bookshelf', price: 150, emoji: '📚', w: 2, d: 1, layer: 'floor', desc: 'Room for the books you finish.' },
    { id: 'room-desk', name: 'Desk', price: 180, emoji: '🖥️', w: 2, d: 1, layer: 'floor', desc: 'A place for deep work.' },
    { id: 'room-cat', name: 'Sleeping cat', price: 220, emoji: '🐈', w: 1, d: 1, layer: 'floor', desc: 'Curled up and content.' },
    { id: 'room-window', name: 'Window seat', price: 260, emoji: '🪟', w: 2, d: 1, layer: 'floor', desc: 'Cushions for thinking time.' },
    { id: 'room-bed', name: 'Cozy bed', price: 300, emoji: '🛏️', w: 2, d: 3, layer: 'floor', desc: 'Rest is part of the work.' },
    { id: 'room-second', name: 'A second room', price: 900, emoji: '🚪', w: 0, d: 0, layer: 'upgrade', desc: 'Your room grows into a small house.' },
];

export const ROOM_ITEM = Object.fromEntries(ROOM_ITEMS.map(i => [i.id, i]));
/**
 * One lookup for everything that can stand in the room: the catalog, plus vases picked in the garden (GAME-6).
 * A vase id is 'vase:<species>' or 'vase:<species>:rare'. Vases are free (price 0), floor items, one cell, never in the shop.
 */
export const roomItem = (id) => {
    if (ROOM_ITEM[id]) return ROOM_ITEM[id];
    const v = parseVaseId(id);
    const sp = v && SPECIES_BY_ID[v.species];
    if (!sp) return undefined;
    return {
        id, name: `${v.variant === 'rare' ? 'Rare ' : ''}${sp.name.toLowerCase()} bouquet`.replace(/^./, c => c.toUpperCase()),
        price: 0, emoji: sp.emoji, w: 1, d: 1, layer: 'floor', fromGarden: true, rare: v.variant === 'rare', species: v.species,
        desc: 'Picked in your garden.',
    };
};

export const SHOP_ITEMS = ROOM_ITEMS.filter(i => !i.starter);
