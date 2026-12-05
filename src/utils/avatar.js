/*
 * SYNC-2: a profile photo travels to the cloud inside one app_meta row, so a big picture is shrunk first.
 * A data URL over 300 KB becomes a 256 px square JPEG (centre crop). Anything else is returned as it is.
 */
export const AVATAR_MAX_CHARS = 300 * 1024;
export const AVATAR_SIZE = 256;

export const needsDownscale = (photo) =>
    typeof photo === 'string' && photo.startsWith('data:image/') && photo.length > AVATAR_MAX_CHARS;

export const downscaleAvatar = (photo) => new Promise((resolve) => {
    if (!needsDownscale(photo) || typeof document === 'undefined') { resolve(photo); return; }
    const img = new Image();
    img.onload = () => {
        try {
            const side = Math.min(img.width, img.height) || 1;
            const c = document.createElement('canvas');
            c.width = AVATAR_SIZE; c.height = AVATAR_SIZE;
            const ctx = c.getContext('2d');
            ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
            resolve(c.toDataURL('image/jpeg', 0.85));
        } catch { resolve(photo); }
    };
    img.onerror = () => resolve(photo);
    img.src = photo;
});
