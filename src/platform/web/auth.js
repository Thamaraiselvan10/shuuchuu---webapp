/*
 * Accounts (AUTH-1), browser port of auth.cjs. Tokens live in this browser's localStorage under the
 * "shuuchuu-auth:" namespace (only those keys are ever touched; the whole-storage wipe is never used).
 *
 * - Backend: @supabase/supabase-js with the PUBLISHABLE key (src/config/cloud.js).
 * - Every flow returns { ok: true, ... } or { ok: false, error: { code, message } }. It never throws.
 * - The UI only ever gets { signedIn, email, userId } (plus resendSeconds) via events 'auth:changed'.
 */
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from '../../config/cloud.js';
import { emit as busEmit } from './events.js';

const RESEND_SECONDS = 60;
const MIN_PASSWORD = 8;
const CODE_LENGTH = 6;

/* ---------- Friendly errors ---------- */

const MESSAGES = {
    invalid_credentials: 'That email and password do not match. Check them and try again.',
    email_not_confirmed: 'This email has not been confirmed yet. We can send you a new code.',
    user_exists: 'There is already an account with this email. Sign in instead?',
    invalid_code: 'That code is not right, or it has expired. Check it or ask for a new one.',
    weak_password: `Use at least ${MIN_PASSWORD} characters for your password.`,
    same_password: 'Choose a password you have not used on this account before.',
    rate_limited: 'Too many tries for now. Please wait a minute and try again.',
    offline: 'You\'re offline. Your data is safe on this device; sign in when you\'re connected.',
    invalid_email: 'That does not look like an email address.',
    not_signed_in: 'You are not signed in.',
    unavailable: 'Accounts are not available right now. Your data is safe on this device.',
    unknown: 'Something went wrong. Please try again in a moment.',
};

const fail = (code) => ({ ok: false, error: { code, message: MESSAGES[code] || MESSAGES.unknown } });

/** Map a Supabase (or fake) error to one of our codes. */
const mapError = (err) => {
    if (!err) return 'unknown';
    const code = String(err.code || '');
    const msg = String(err.message || '').toLowerCase();
    const status = Number(err.status);
    if (err.name === 'AuthRetryableFetchError' || status === 0 || /failed to fetch|fetch failed|network|enotfound|econnrefused|etimedout|econnreset|getaddrinfo/.test(msg)) return 'offline';
    if (code === 'invalid_credentials' || /invalid login credentials/.test(msg)) return 'invalid_credentials';
    if (code === 'email_not_confirmed' || /email not confirmed/.test(msg)) return 'email_not_confirmed';
    if (code === 'user_already_exists' || code === 'email_exists' || /already registered|already been registered/.test(msg)) return 'user_exists';
    if (code === 'otp_expired' || code === 'otp_disabled' || /token has expired|invalid token|otp/.test(msg)) return 'invalid_code';
    if (code === 'weak_password' || /password should be|at least \d+ characters/.test(msg)) return 'weak_password';
    if (code === 'same_password' || /different from the old password/.test(msg)) return 'same_password';
    if (/rate_limit/.test(code) || status === 429 || /rate limit|too many|only request this after/.test(msg)) return 'rate_limited';
    if (code === 'validation_failed' && /email/.test(msg)) return 'invalid_email';
    if (/invalid.*email|unable to validate email/.test(msg)) return 'invalid_email';
    return 'unknown';
};

/* ---------- Session storage (namespaced localStorage) ---------- */

const NS = 'shuuchuu-auth:';

const makeStorage = () => {
    const mem = new Map(); // fallback when localStorage is unavailable (private mode, blocked)
    let ls = null;
    try {
        if (typeof localStorage !== 'undefined') {
            const probe = `${NS}probe`;
            localStorage.setItem(probe, '1');
            localStorage.removeItem(probe);
            ls = localStorage;
        }
    } catch { ls = null; }
    if (!ls) console.warn('[auth] localStorage is not available: the session is kept in memory only and is lost when the tab closes.');
    const keys = () => {
        if (!ls) return [...mem.keys()];
        const out = [];
        for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && k.startsWith(NS)) out.push(k.slice(NS.length)); }
        return out;
    };
    const get = (k) => {
        if (!ls) return mem.has(k) ? mem.get(k) : null;
        try { return ls.getItem(NS + k); } catch { return mem.has(k) ? mem.get(k) : null; }
    };
    const set = (k, v) => {
        if (!ls) { mem.set(k, String(v)); return; }
        try { ls.setItem(NS + k, v); } catch (e) { mem.set(k, String(v)); console.warn('[auth] could not save the session:', e && e.message); }
    };
    const remove = (k) => {
        mem.delete(k);
        if (ls) { try { ls.removeItem(NS + k); } catch { /* ignore */ } }
    };
    return {
        getItem: (k) => get(k),
        setItem: (k, v) => set(k, v),
        removeItem: (k) => remove(k),
        clear: () => { for (const k of keys()) remove(k); mem.clear(); }, // only our namespace, never the whole storage
        peek: () => Object.fromEntries(keys().map(k => [k, get(k)]).filter(([, v]) => v != null)),
    };
};

/* ---------- Real backend (supabase-js) ---------- */

const makeReal = (storage) => {
    if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) throw new Error('Cloud settings are missing.');
    const client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storage },
    });
    const a = client.auth;
    return {
        client, // sync uses it; never sent to the UI
        resendSeconds: RESEND_SECONDS,
        onAuthStateChange(cb) { a.onAuthStateChange((event, session) => cb(event, session)); },
        // Read the stored session without the network, so a signed-in person still looks signed in offline.
        initialSession() {
            for (const [k, v] of Object.entries(storage.peek())) {
                if (!/^sb-.*-auth-token$/.test(k)) continue;
                try { const s = JSON.parse(v); if (s?.user) return s; } catch { /* ignore */ }
            }
            return null;
        },
        signUp: (p) => a.signUp(p),
        verifyOtp: (p) => a.verifyOtp(p),
        resend: (p) => a.resend(p),
        signInWithPassword: (p) => a.signInWithPassword(p),
        resetPasswordForEmail: (email) => a.resetPasswordForEmail(email),
        updateUser: (p) => a.updateUser(p),
        signOut: () => a.signOut({ scope: 'local' }),
    };
};

/* ---------- The module ---------- */

let storage = null;
let backend = null;
let snapshot = { signedIn: false, email: null, userId: null };
let recoveryPending = false; // verified a reset code but not set the new password yet: not "signed in" to the app

const publicStatus = () => ({
    signedIn: snapshot.signedIn && !recoveryPending,
    email: snapshot.signedIn && !recoveryPending ? snapshot.email : null,
    userId: snapshot.signedIn && !recoveryPending ? snapshot.userId : null,
    resendSeconds: backend?.resendSeconds ?? RESEND_SECONDS,
});

let lastEmitted = '';
const emit = () => {
    const st = publicStatus();
    const key = JSON.stringify(st);
    if (key === lastEmitted) return;
    lastEmitted = key;
    busEmit('auth:changed', st);
};

const listeners = new Set();
const setSnapshot = (session) => {
    snapshot = session?.user
        ? { signedIn: true, email: session.user.email || null, userId: session.user.id || null }
        : { signedIn: false, email: null, userId: null };
    emit();
    notify();
};
const notify = () => { for (const fn of listeners) { try { fn(); } catch (e) { console.warn('[auth] listener:', e.message); } } };

/* A reset code was accepted but the new password was not saved yet. Persisted, so closing the app in that
 * state does not leave the person signed in. Stored next to the session (same namespace). */
const RECOVERY_FLAG = 'shuuchuu-recovery-pending';
const setRecoveryPending = (on) => {
    recoveryPending = on;
    if (!storage) return;
    if (on) storage.setItem(RECOVERY_FLAG, '1'); else if (storage.getItem(RECOVERY_FLAG) != null) storage.removeItem(RECOVERY_FLAG);
};

const init = () => {
    if (backend) return;
    storage = makeStorage();
    try {
        backend = makeReal(storage);
    } catch (e) {
        console.warn('[auth] could not start the account service:', e.message);
        backend = null;
        return;
    }
    backend.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_OUT') setSnapshot(null);
        else if (session) setSnapshot(session);
    });
    const first = backend.initialSession();
    if (storage.getItem(RECOVERY_FLAG) === '1') {
        // Closed after a reset code was accepted and before a new password was saved: do not stay signed in.
        recoveryPending = false;
        Promise.resolve(backend.signOut()).catch(() => {}).finally(() => { storage.clear(); setSnapshot(null); });
        return;
    }
    if (first) setSnapshot(first);
};

const isEmail = (e) => typeof e === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim()) && e.length <= 254;
const cleanEmail = (e) => String(e || '').trim().toLowerCase();
const isCode = (t) => typeof t === 'string' && new RegExp(`^\\d{${CODE_LENGTH}}$`).test(t.trim());

/** Run one backend call, never throw. */
const guard = async (fn) => {
    if (!backend) return fail('unavailable');
    try { return await fn(); } catch (e) { return fail(mapError(e)); }
};
const failFrom = (error) => fail(mapError(error));

const api = {
    status: async () => publicStatus(),

    async signUp({ email, password } = {}) {
        if (!isEmail(email)) return fail('invalid_email');
        if (typeof password !== 'string' || password.length < MIN_PASSWORD) return fail('weak_password');
        return guard(async () => {
            const { data, error } = await backend.signUp({ email: cleanEmail(email), password });
            if (error) return failFrom(error);
            // With "Confirm email" on, an address that already has an account comes back with no identities and no error.
            if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) return fail('user_exists');
            return { ok: true, email: cleanEmail(email), resendSeconds: publicStatus().resendSeconds };
        });
    },

    async verifySignup({ email, token } = {}) {
        if (!isEmail(email)) return fail('invalid_email');
        if (!isCode(token)) return fail('invalid_code');
        return guard(async () => {
            const { error } = await backend.verifyOtp({ email: cleanEmail(email), token: token.trim(), type: 'signup' });
            if (error) return failFrom(error);
            return { ok: true, status: publicStatus() };
        });
    },

    async resendSignup({ email } = {}) {
        if (!isEmail(email)) return fail('invalid_email');
        return guard(async () => {
            const { error } = await backend.resend({ type: 'signup', email: cleanEmail(email) });
            if (error) return failFrom(error);
            return { ok: true, resendSeconds: publicStatus().resendSeconds };
        });
    },

    async signIn({ email, password } = {}) {
        if (!isEmail(email)) return fail('invalid_email');
        if (typeof password !== 'string' || !password) return fail('invalid_credentials');
        return guard(async () => {
            const { error } = await backend.signInWithPassword({ email: cleanEmail(email), password });
            if (error) return failFrom(error);
            setRecoveryPending(false);
            emit();
            notify();
            return { ok: true, status: publicStatus() };
        });
    },

    async forgot({ email } = {}) {
        if (!isEmail(email)) return fail('invalid_email');
        return guard(async () => {
            const { error } = await backend.resetPasswordForEmail(cleanEmail(email));
            if (error) return failFrom(error);
            return { ok: true, email: cleanEmail(email), resendSeconds: publicStatus().resendSeconds };
        });
    },

    async verifyRecovery({ email, token } = {}) {
        if (!isEmail(email)) return fail('invalid_email');
        if (!isCode(token)) return fail('invalid_code');
        return guard(async () => {
            setRecoveryPending(true); // set first so the brief SIGNED_IN event does not look like a sign-in
            const { error } = await backend.verifyOtp({ email: cleanEmail(email), token: token.trim(), type: 'recovery' });
            if (error) { setRecoveryPending(false); return failFrom(error); }
            return { ok: true };
        });
    },

    async setNewPassword({ password } = {}) {
        if (typeof password !== 'string' || password.length < MIN_PASSWORD) return fail('weak_password');
        return guard(async () => {
            const { error } = await backend.updateUser({ password });
            if (error) return failFrom(error);
            setRecoveryPending(false);
            emit();
            notify();
            return { ok: true, status: publicStatus() };
        });
    },

    /** Local data always stays on this device for now (removing it is Step 4's job). */
    async signOut() {
        if (!backend) return fail('unavailable');
        try { await backend.signOut(); } catch (e) { console.warn('[auth] sign out:', e.message); }
        // Offline the server call can fail; the person still asked to leave, so always clear what is stored here.
        recoveryPending = false;
        storage.clear();
        setSnapshot(null);
        return { ok: true, status: publicStatus() };
    },
};


/** { client, userId, email } for the signed-in account, or null (signed out or mid-recovery). Never reaches the UI. */
const getSyncSession = () => {
    if (!backend || !backend.client) return null;
    if (!snapshot.signedIn || recoveryPending || !snapshot.userId) return null;
    return { client: backend.client, userId: snapshot.userId, email: snapshot.email };
};
const onSessionChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const isAvailable = () => Boolean(backend);

export { init, api, mapError, getSyncSession, onSessionChange, isAvailable, MESSAGES };
