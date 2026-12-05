/* Sync errors (SYNC-1 Step 4a-1). Every failure the engine sees is a SyncError with a stable code:
 * offline | auth | unreachable | other. The status object and the UI only ever see { code, message }. */
export class SyncError extends Error {
    constructor(code, message, cause) {
        super(message || code);
        this.name = 'SyncError';
        this.code = code;
        if (cause) this.cause = cause;
    }
}

export const MESSAGES = {
    offline: 'You\'re offline. Changes are saved on this PC and will sync when you\'re back online.',
    auth: 'Your sign-in has expired. Please sign in again to keep syncing.',
    unreachable: 'Can\'t reach the cloud right now (it may be paused). Your data is safe on this PC.',
    other: 'Sync ran into a problem. Your data is safe on this PC; we will try again.',
};

/** Map a Supabase / fetch error (or anything thrown) to a SyncError. */
export const mapCloudError = (err) => {
    if (err instanceof SyncError) return err;
    const msg = String(err?.message || err || '').toLowerCase();
    const code = String(err?.code || '');
    const status = Number(err?.status ?? err?.statusCode);
    let kind = 'other';
    if (/failed to fetch|fetch failed|network|enotfound|econnrefused|etimedout|econnreset|getaddrinfo|socket|offline|err_internet/.test(msg) || status === 0) kind = 'offline';
    else if (status === 401 || status === 403 || code === 'PGRST301' || code === 'PGRST303' || /jwt|not authenticated|invalid refresh|refresh token|auth session missing/.test(msg)) kind = 'auth';
    else if ([502, 503, 504, 520, 521, 522, 523, 524, 540].includes(status) || /paused|unreachable|bad gateway|service unavailable|gateway time/.test(msg) || /^<!doctype|^<html/.test(msg)) kind = 'unreachable';
    return new SyncError(kind, MESSAGES[kind], err instanceof Error ? err : undefined);
};

