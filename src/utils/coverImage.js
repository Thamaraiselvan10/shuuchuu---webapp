import { COVER_MAX_BYTES } from '../data/goalCovers';

/*
 * GOAL-5: turn a picked file into a small cover image (data URL) in the renderer.
 * Rejects non-images (and SVG, which can carry script) and anything still over COVER_MAX_BYTES after
 * compressing. Throws Error with a message that is safe to show as a gentle toast.
 */

const MAX_INPUT_BYTES = 25 * 1024 * 1024;
const MAX_WIDTH = 1600;
const MAX_HEIGHT = 900;
const WIDTHS = [1, 0.8, 0.64, 0.5];
const QUALITIES = [0.82, 0.7, 0.58, 0.46];

const payloadBytes = (dataUrl) => {
    const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
    return Math.floor(b64.length * 3 / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0);
};

const decode = (file) => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file could not be read as a picture.')); };
    img.src = url;
});

export const isPickableImage = (file) => Boolean(file && /^image\//.test(file.type) && !/svg/i.test(file.type));

/** -> { dataUrl, bytes, width, height } */
export async function coverFromFile(file) {
    if (!isPickableImage(file)) throw new Error('Pick a picture file (JPEG, PNG or WebP).');
    if (file.size > MAX_INPUT_BYTES) throw new Error('That picture is very large. Try one under 25 MB.');
    const img = await decode(file);
    const sw = img.naturalWidth || img.width;
    const sh = img.naturalHeight || img.height;
    if (!sw || !sh) throw new Error('That file could not be read as a picture.');
    const base = Math.min(1, MAX_WIDTH / sw, MAX_HEIGHT / sh);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Pictures cannot be prepared here.');
    for (const wf of WIDTHS) {
        const w = Math.max(1, Math.round(sw * base * wf));
        const h = Math.max(1, Math.round(sh * base * wf));
        canvas.width = w; canvas.height = h;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h); // transparent PNGs get a white ground instead of black
        ctx.drawImage(img, 0, 0, w, h);
        for (const q of QUALITIES) {
            let url = canvas.toDataURL('image/webp', q);
            if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/jpeg', q); // no WebP encoder
            const bytes = payloadBytes(url);
            if (bytes <= COVER_MAX_BYTES) return { dataUrl: url, bytes, width: w, height: h };
        }
    }
    throw new Error('That picture is too detailed to keep as a cover. Try a simpler or smaller one.');
}
