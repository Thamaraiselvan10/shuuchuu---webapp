/*
 * GOAL-5: cover banners for goals. The built-in covers are drawn in code (components/goals/GoalCover.jsx),
 * so nothing is fetched and they follow the theme and the accent colour.
 *
 * goals.cover is NULL (use the default for this goal), "preset:<id>", or a small image data URL the person
 * uploaded (resized in the renderer, see utils/coverImage.js). goals.cover_pos is the vertical focal point
 * (0-100) used for uploaded images.
 */

export const COVERS = [
    { id: 'mountain', label: 'Mountain path' },
    { id: 'sunrise', label: 'Sunrise' },
    { id: 'sprout', label: 'First sprout' },
    { id: 'river', label: 'River valley' },
    { id: 'night', label: 'Starry night' },
    { id: 'leaves', label: 'Paper leaves' },
    { id: 'dunes', label: 'Quiet dunes' },
    { id: 'pines', label: 'Pine mist' },
    { id: 'lake', label: 'Still lake' },
    { id: 'terraces', label: 'Terraces' },
    { id: 'clouds', label: 'Above the clouds' },
    { id: 'sea', label: 'Open sea' },
];

export const COVER_IDS = COVERS.map(c => c.id);

/** The most a cover image may weigh once compressed (bytes of the data URL's payload). */
export const COVER_MAX_BYTES = 200 * 1024;

const hashOf = (text) => {
    let h = 2166136261;
    const s = String(text || '');
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
};

/** A goal with no chosen cover still gets one: picked from its id, so it never changes. */
export const defaultCoverId = (goal) => COVER_IDS[hashOf(goal?.id || goal?.title) % COVER_IDS.length];

/** Only data:image/(jpeg|webp|png) base64 values are ever drawn. */
export const isImageCover = (cover) => typeof cover === 'string' && /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(cover);

/** { kind: 'preset', id } | { kind: 'image', src, pos } for any stored value. */
export const resolveCover = (goal) => {
    const raw = goal?.cover;
    if (isImageCover(raw)) {
        const pos = Number.isFinite(Number(goal.cover_pos)) ? Math.min(100, Math.max(0, Math.round(Number(goal.cover_pos)))) : 50;
        return { kind: 'image', src: raw, pos };
    }
    if (typeof raw === 'string' && raw.startsWith('preset:') && COVER_IDS.includes(raw.slice(7))) {
        return { kind: 'preset', id: raw.slice(7), chosen: true };
    }
    return { kind: 'preset', id: defaultCoverId(goal), chosen: false };
};
