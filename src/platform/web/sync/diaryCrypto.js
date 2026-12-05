/* Diary cloud encryption primitives (SYNC-1 Step 4a-2), WebCrypto port of diaryCrypto.cjs. Byte-for-byte
 * compatible with the desktop app, so a diary sealed there opens here and the other way round.
 * Format of every sealed value: 'enc:v1:<base64 iv>:<base64 ciphertext+tag>' (AES-256-GCM, random 12-byte IV,
 * 16-byte tag appended to the ciphertext). The key comes from the diary sync passphrase: PBKDF2-SHA256,
 * per-user random salt, many iterations. Keys are non-extractable CryptoKeys. */

export const PREFIX = 'enc:v1:';
export const ITERATIONS = 600000; // above the 310,000 floor; stored in the params, so it can be raised later
export const CHECK_TEXT = 'shuuchuu-diary-check-v1';

const subtle = () => globalThis.crypto.subtle;
const enc = new TextEncoder();
const dec = new TextDecoder();

const b64e = (bytes) => {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
};
const b64d = (str) => {
    const s = atob(String(str));
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
};

export const deriveKey = async (passphrase, salt, iterations = ITERATIONS) => {
    const base = await subtle().importKey('raw', enc.encode(String(passphrase)), 'PBKDF2', false, ['deriveKey']);
    return subtle().deriveKey(
        { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
        base,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt'],
    );
};

export const seal = async (key, text) => {
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv, tagLength: 128 }, key, enc.encode(String(text))));
    return `${PREFIX}${b64e(iv)}:${b64e(ct)}`;
};

/** Throws when the key is wrong or the value was changed. */
export const open = async (key, sealed) => {
    const s = String(sealed || '');
    if (!s.startsWith(PREFIX)) throw new Error('not sealed');
    const [ivB64, ctB64] = s.slice(PREFIX.length).split(':');
    const iv = b64d(ivB64);
    const all = b64d(ctB64);
    if (iv.length !== 12 || all.length < 16) throw new Error('bad envelope');
    const plain = await subtle().decrypt({ name: 'AES-GCM', iv, tagLength: 128 }, key, all);
    return dec.decode(plain);
};

export const isSealed = (v) => typeof v === 'string' && v.startsWith(PREFIX);

/** New per-user params (stored in the cloud as an app_meta row): public salt plus an encrypted check value. */
export const makeParams = async (passphrase) => {
    const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
    const key = await deriveKey(passphrase, salt, ITERATIONS);
    return { params: { v: 1, salt: b64e(salt), iter: ITERATIONS, check: await seal(key, CHECK_TEXT) }, key };
};

/** Key for this passphrase under these params, or null when the passphrase is wrong. */
export const keyFromParams = async (passphrase, params) => {
    if (!params || !params.salt || !params.check) return null;
    const iter = Math.max(Number(params.iter) || 0, 310000);
    const key = await deriveKey(passphrase, b64d(params.salt), iter);
    try { return (await open(key, params.check)) === CHECK_TEXT ? key : null; } catch { return null; }
};
