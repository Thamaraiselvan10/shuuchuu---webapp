/* DIARY-6: the drawn sticker set (48 stickers, 6 groups, original art, no emoji, no downloads).
   Placements use kind 'art' with the sticker id as the value. */
import { MOODS_ART, WEATHER_ART } from './stickerArtA';
import { FOOD_ART, ACTIVITY_ART } from './stickerArtB';
import { NATURE_ART, DOODLE_ART } from './stickerArtC';

export const STICKER_GROUPS = [
    { id: 'moods', label: 'Moods', items: MOODS_ART },
    { id: 'weather', label: 'Weather', items: WEATHER_ART },
    { id: 'food', label: 'Food', items: FOOD_ART },
    { id: 'activities', label: 'Activities', items: ACTIVITY_ART },
    { id: 'nature', label: 'Nature', items: NATURE_ART },
    { id: 'doodles', label: 'Doodles', items: DOODLE_ART },
];

export const STICKER_ART = STICKER_GROUPS.flatMap(g => g.items.map(s => ({ ...s, group: g.id })));
const BY_ID = Object.fromEntries(STICKER_ART.map(s => [s.id, s]));
export const artOf = (id) => BY_ID[id] || null;

/** A complete <svg> string for a sticker (also used by the diary PDF). */
export const stickerSvg = (id, extra = '') => {
    const s = BY_ID[id];
    if (!s) return '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="100%" height="100%" ${extra} aria-hidden="true"><g stroke="#4b3a33" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${s.svg}</g></svg>`;
};

/** Search by name, tag or group. */
export const searchStickers = (q) => {
    const t = q.trim().toLowerCase();
    if (!t) return STICKER_ART;
    return STICKER_ART.filter(s => s.name.toLowerCase().includes(t) || s.tags.some(x => x.includes(t)) || s.group.includes(t));
};
