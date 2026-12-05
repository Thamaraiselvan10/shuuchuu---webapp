// Pure rules for the sync status UI (SYNC-1, step 4b). No React, no Electron.
// Status shape: { state: 'off'|'synced'|'syncing'|'offline'|'error', pending, lastSyncedAt, error, diary, email, needsDecision }

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** "just now", "5 min ago", "2 hours ago", "yesterday", or a short date. `now` is a ms timestamp. */
export const relativeTime = (iso, now = Date.now()) => {
    if (!iso) return '';
    const t = new Date(iso).getTime();
    if (Number.isNaN(t)) return '';
    const mins = Math.floor((now - t) / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins} min ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
    const days = Math.floor(hours / 24);
    if (days === 1) return 'yesterday';
    if (days < 7) return `${days} days ago`;
    return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

/** The project is paused or not reachable at all (as opposed to a one-off failure). */
export const isResting = (error) => Boolean(error && (error.code === 'unreachable' || error.code === 'paused'));

/**
 * What the header shows for a status.
 * Returns { kind, short, text, retry, tone } where kind is one of
 * 'synced' | 'syncing' | 'offline' | 'error' | 'decision' | 'idle' (idle = nothing to show yet).
 */
export const describeSync = (status, now = Date.now()) => {
    const s = status || {};
    const pending = Number(s.pending) || 0;
    if (s.needsDecision) {
        return { kind: 'decision', short: 'Choose how to sync this PC', text: 'Choose how to sync this PC', retry: false, tone: 'notice' };
    }
    if (s.state === 'synced') {
        const when = relativeTime(s.lastSyncedAt, now) || 'just now';
        return { kind: 'synced', short: `Saved to cloud · ${when}`, text: `Saved to cloud · ${when}`, retry: false, tone: 'ok' };
    }
    if (s.state === 'syncing') {
        const text = pending > 0 ? `Syncing ${plural(pending, 'change', 'changes')}…` : 'Syncing…';
        return { kind: 'syncing', short: text, text, retry: false, tone: 'busy' };
    }
    if (s.state === 'offline') {
        const text = pending > 0
            ? `Offline · ${plural(pending, 'change', 'changes')} saved on this PC. They'll sync when you're back online.`
            : "Offline · everything is saved on this PC. It will sync when you're back online.";
        return { kind: 'offline', short: pending > 0 ? `Offline · ${plural(pending, 'change', 'changes')} saved on this PC` : 'Offline', text, retry: false, tone: 'muted' };
    }
    if (s.state === 'error') {
        const code = s.error && s.error.code;
        let text = "Can't reach the cloud. Your data is safe on this PC.";
        // 'other' = the cloud answered but something went wrong on our side: don't blame the connection.
        if (code === 'other') text = "Sync hit a problem on this PC. Your data is safe here; we'll try again.";
        else if (isResting(s.error)) text = "The cloud is resting. Your data is safe here; it will sync when it's back.";
        else if (code === 'auth') text = 'Your sign-in needs a refresh. Your data is safe on this PC.';
        return { kind: 'error', short: text, text, retry: true, tone: 'warn' };
    }
    return { kind: 'idle', short: '', text: '', retry: false, tone: 'muted' };
};

/** Diary line for the popover and Settings. */
export const diaryLine = (diary) => {
    if (diary === 'on') return 'Diary syncs encrypted';
    if (diary === 'needsPassphrase') return 'Diary sync is off. Set a diary passphrase to turn it on.';
    return '';
};

/** 0 = too short (under 8), 1 = ok (8+), 2 = good (12+ or a mix), 3 = strong (16+ with a mix, or a long phrase). */
export const passphraseStrength = (p) => {
    const v = String(p || '');
    if (v.length < 8) return 0;
    const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(v)).length;
    const words = v.trim().split(/\s+/).length;
    if (v.length >= 20 || (v.length >= 16 && classes >= 3) || (v.length >= 14 && words >= 3)) return 3;
    if (v.length >= 12 || classes >= 3) return 2;
    return 1;
};

export const PASSPHRASE_HINT = [
    'Use 8 or more characters.',
    'Good enough. A longer one is stronger.',
    'A good passphrase.',
    'A strong passphrase.',
];

export const FORGET_WARNING = "If you forget it, the diary copy in the cloud can't be read. Your diary on this PC is not affected.";
