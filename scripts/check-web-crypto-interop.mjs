// Interop check: the browser WebCrypto diary codec (src/platform/web/sync/diaryCrypto.js) must read and write exactly
// what the desktop Node implementation does, or a diary sealed on one platform is unreadable on the other.
// The desktop reference (sync/diaryCrypto.cjs) is inlined below so this repo does not depend on the desktop one.
// Run: npm run check:crypto
import nodeCrypto from 'node:crypto';
import { startVite } from './lib/viteServer.mjs';

// ---- reference implementation: copy of desktop sync/diaryCrypto.cjs ----
const PREFIX = 'enc:v1:', ITERATIONS = 600000, CHECK_TEXT = 'shuuchuu-diary-check-v1';
const D = {
    deriveKey: (p, salt, it = ITERATIONS) => new Promise((res, rej) => nodeCrypto.pbkdf2(String(p), salt, it, 32, 'sha256', (e, k) => (e ? rej(e) : res(k)))),
    seal(key, text) {
        const iv = nodeCrypto.randomBytes(12), c = nodeCrypto.createCipheriv('aes-256-gcm', key, iv);
        const ct = Buffer.concat([c.update(String(text), 'utf8'), c.final(), c.getAuthTag()]);
        return `${PREFIX}${iv.toString('base64')}:${ct.toString('base64')}`;
    },
    open(key, sealed) {
        const s = String(sealed || '');
        if (!s.startsWith(PREFIX)) throw new Error('not sealed');
        const [ivB64, ctB64] = s.slice(PREFIX.length).split(':');
        const iv = Buffer.from(ivB64, 'base64'), all = Buffer.from(ctB64, 'base64');
        if (iv.length !== 12 || all.length < 16) throw new Error('bad envelope');
        const d = nodeCrypto.createDecipheriv('aes-256-gcm', key, iv);
        d.setAuthTag(all.subarray(all.length - 16));
        return Buffer.concat([d.update(all.subarray(0, all.length - 16)), d.final()]).toString('utf8');
    },
    isSealed: (v) => typeof v === 'string' && v.startsWith(PREFIX),
    async makeParams(p) {
        const salt = nodeCrypto.randomBytes(16), key = await D.deriveKey(p, salt, ITERATIONS);
        return { params: { v: 1, salt: salt.toString('base64'), iter: ITERATIONS, check: D.seal(key, CHECK_TEXT) }, key };
    },
    async keyFromParams(p, params) {
        if (!params || !params.salt || !params.check) return null;
        const key = await D.deriveKey(p, Buffer.from(params.salt, 'base64'), Math.max(Number(params.iter) || 0, 310000));
        try { return D.open(key, params.check) === CHECK_TEXT ? key : null; } catch { return null; }
    },
};

let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log(c ? '  ok   ' + m : '  FAIL ' + m); if (!c) bad++; };
const throws = async (fn) => { try { await fn(); return false; } catch { return true; } };

const { load, close } = await startVite({ stubPlatform: false });
try {
    const W = await load('/src/platform/web/sync/diaryCrypto.js');
    ok(W.PREFIX === PREFIX && W.ITERATIONS === ITERATIONS, 'web constants match desktop (prefix, iterations)');
    const pass = 'correct horse battery staple ünï';
    const txt = 'Dear diary — héllo 日本語 🌱';

    const made = await D.makeParams(pass);
    const wk = await W.keyFromParams(pass, made.params);
    ok(!!wk, 'desktop params + right passphrase -> web key');
    ok((await W.keyFromParams('wrong pass phrase', made.params)) === null, 'desktop params + wrong passphrase -> web null');
    ok((await W.keyFromParams(pass, null)) === null && (await W.keyFromParams(pass, { salt: 'x' })) === null, 'missing params -> web null');
    ok((await W.open(wk, D.seal(made.key, txt))) === txt, 'desktop seal -> web open (non-ASCII)');
    ok(D.open(made.key, await W.seal(wk, txt)) === txt, 'web seal -> desktop open (non-ASCII)');
    ok((await W.open(wk, D.seal(made.key, ''))) === '', 'empty string round-trips desktop -> web');

    const wm = await W.makeParams(pass);
    ok(wm.params.v === 1 && wm.params.iter === ITERATIONS && D.isSealed(wm.params.check), 'web params have the desktop shape');
    ok(!!(await D.keyFromParams(pass, wm.params)), 'web params + right passphrase -> desktop key');
    ok((await D.keyFromParams('nope nope nope', wm.params)) === null, 'web params + wrong passphrase -> desktop null');
    const dk = await D.keyFromParams(pass, wm.params);
    ok(D.open(dk, await W.seal(wm.key, txt)) === txt, 'web key seal -> desktop-derived key open');
    ok((await W.open(wm.key, D.seal(dk, txt))) === txt, 'desktop-derived key seal -> web key open');

    const s = await W.seal(wk, txt);
    ok(W.isSealed(s) && !W.isSealed('x') && !W.isSealed(null) && W.isSealed(D.seal(made.key, 'a')) && D.isSealed(s), 'isSealed agrees on both sides');
    ok(s !== (await W.seal(wk, txt)), 'fresh IV each seal');
    const parts = s.split(':');
    const ct = Buffer.from(parts[3], 'base64'); ct[0] ^= 1; parts[3] = ct.toString('base64');
    const tampered = parts.join(':');
    ok(await throws(() => W.open(wk, tampered)), 'tampered ciphertext rejected (web)');
    ok(await throws(() => D.open(made.key, tampered)), 'tampered ciphertext rejected (desktop)');
    const other = await W.keyFromParams(pass, wm.params);
    ok(await throws(() => W.open(other, D.seal(made.key, txt))), 'sealed under a different key rejected (web)');
    ok(await throws(() => W.open(wk, 'plain text')) && await throws(() => W.open(wk, 'enc:v1:AAAA:BBBB')), 'unsealed / short envelope rejected (web)');
} catch (e) { console.error(e); bad++; } finally { await close(); }
console.log(bad ? `\n${bad} of ${n} check(s) FAILED` : `\nAll ${n} web crypto interop checks passed`);
process.exit(bad ? 1 : 0);
