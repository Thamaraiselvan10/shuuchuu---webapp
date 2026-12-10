/*
 * Diary vault (DIARY-1): PIN lock with real encryption, using WebCrypto.
 *
 * - A random 256-bit AES-GCM data key encrypts entries.
 * - That key is stored only "wrapped": once with a key derived from the PIN,
 *   once with a key derived from a one-time recovery code (PBKDF2-SHA-256).
 * - A wrong PIN simply fails to unwrap (GCM authentication), so no PIN hash is stored.
 * - The unwrapped key lives only in memory (this module) and is dropped on lock.
 */

const ITERATIONS = 250000;
const enc = new TextEncoder();
const dec = new TextDecoder();

const b64 = (buf) => {
    const bytes = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
};
const unb64 = (str) => Uint8Array.from(atob(str), c => c.charCodeAt(0));
const random = (n) => crypto.getRandomValues(new Uint8Array(n));

const deriveKey = async (secret, salt) => {
    const base = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
        { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
        base,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
    );
};

const sealBytes = async (key, bytes) => {
    const iv = random(12);
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
    return `${b64(iv)}.${b64(ct)}`;
};
const openBytes = async (key, sealed) => {
    const [iv, ct] = String(sealed).split('.');
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, key, unb64(ct)));
};

/** "ABCD-EFGH-…" (20 chars, no look-alike letters). */
export const makeRecoveryCode = () => {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = random(20);
    const chars = [...bytes].map(b => alphabet[b % alphabet.length]).join('');
    return chars.match(/.{4}/g).join('-');
};
const normCode = (code) => String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

let dataKey = null; // CryptoKey while unlocked
let keyFor = null;  // DIARY-8: fingerprint of the vault the key was unlocked for

/** Same value across PIN changes (the data key stays the same); changes when another device replaces the vault. Same rule as sync/diary.cjs sameKey. */
export const vaultPrint = (record) => (record ? `${record.salt_rec}|${record.wrapped_rec}` : null);
/** Fingerprint of the vault the key in memory belongs to, or null when locked. */
export const unlockedFor = () => (dataKey ? keyFor : null);

export const isUnlocked = () => Boolean(dataKey);
export const lock = () => { dataKey = null; keyFor = null; };

const importDataKey = (raw) => crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']);

/** New vault: returns { record, recoveryCode } and leaves the vault unlocked. */
export const createVault = async (pin) => {
    const raw = random(32);
    const saltPin = random(16);
    const saltRec = random(16);
    const recoveryCode = makeRecoveryCode();
    const record = {
        salt_pin: b64(saltPin),
        wrapped_pin: await sealBytes(await deriveKey(pin, saltPin), raw),
        salt_rec: b64(saltRec),
        wrapped_rec: await sealBytes(await deriveKey(normCode(recoveryCode), saltRec), raw),
    };
    dataKey = await importDataKey(raw);
    keyFor = vaultPrint(record);
    return { record, recoveryCode };
};

/** Unlock with the PIN. Resolves true/false. */
export const unlockWithPin = async (record, pin) => {
    try {
        const raw = await openBytes(await deriveKey(pin, unb64(record.salt_pin)), record.wrapped_pin);
        dataKey = await importDataKey(raw);
        keyFor = vaultPrint(record);
        return true;
    } catch {
        return false;
    }
};

/** Recovery: unlock with the code and set a new PIN. Returns the new { salt_pin, wrapped_pin } or null. */
export const recoverWithCode = async (record, code, newPin) => {
    try {
        const raw = await openBytes(await deriveKey(normCode(code), unb64(record.salt_rec)), record.wrapped_rec);
        dataKey = await importDataKey(raw);
        keyFor = vaultPrint(record);
        const saltPin = random(16);
        return { salt_pin: b64(saltPin), wrapped_pin: await sealBytes(await deriveKey(newPin, saltPin), raw) };
    } catch {
        return null;
    }
};

/** Change PIN while unlocked. Returns the new { salt_pin, wrapped_pin }. */
export const rewrapPin = async (newPin) => {
    if (!dataKey) throw new Error('Diary is locked');
    const raw = new Uint8Array(await crypto.subtle.exportKey('raw', dataKey));
    const saltPin = random(16);
    return { salt_pin: b64(saltPin), wrapped_pin: await sealBytes(await deriveKey(newPin, saltPin), raw) };
};

/* Adopting a synced vault (sync Option A): the key of another vault record, without changing the unlocked state. */
export const keyFromRecord = async (record, pin) => {
    try { return await importDataKey(await openBytes(await deriveKey(pin, unb64(record.salt_pin)), record.wrapped_pin)); } catch { return null; }
};
export const currentKey = () => dataKey;
export const useKey = (key, record) => { dataKey = key; keyFor = record ? vaultPrint(record) : keyFor; };
export const decryptWith = async (key, sealed) => JSON.parse(dec.decode(await openBytes(key, sealed)));
export const encryptWith = (key, obj) => sealBytes(key, enc.encode(JSON.stringify(obj)));

export const encryptJSON = async (obj) => {
    if (!dataKey) throw new Error('Diary is locked');
    return sealBytes(dataKey, enc.encode(JSON.stringify(obj)));
};

export const decryptJSON = async (sealed) => {
    if (!dataKey) throw new Error('Diary is locked');
    return JSON.parse(dec.decode(await openBytes(dataKey, sealed)));
};
