/*
 * Place previews for Momentum "Your places". When you leave a game, the last frame is shrunk
 * and kept in localStorage as a small JPEG data URL. Before the first visit the card shows an
 * illustrated fallback. Everything here is best-effort: storage can be missing or full.
 */

const keyOf = (place) => `game_snapshot_${place}`;

export const loadSnapshot = (place) => {
    try { return localStorage.getItem(keyOf(place)) || null; } catch { return null; }
};

/** Shrink a data URL to a card-sized JPEG and save it. */
export const saveSnapshot = (place, dataUrl) => new Promise((resolve) => {
    if (!dataUrl) { resolve(false); return; }
    const img = new Image();
    img.onload = () => {
        try {
            const w = 480;
            const h = Math.max(1, Math.round((img.height / img.width) * w));
            const c = document.createElement('canvas');
            c.width = w; c.height = h;
            c.getContext('2d').drawImage(img, 0, 0, w, h);
            localStorage.setItem(keyOf(place), c.toDataURL('image/jpeg', 0.7));
            resolve(true);
        } catch { resolve(false); }
    };
    img.onerror = () => resolve(false);
    img.src = dataUrl;
});
