/*
 * Reward ledger rules for several devices (SYNC-1 Step 4a-2). Pure functions: no React, no DB, no crypto.
 * Used by services/rewardService.js; tested by scripts/check-sync-engine.mjs.
 *
 * Each device owns one hash chain (rows with its device_id; legacy rows with no device_id belong to this device).
 * Rows from other devices are only ever read. Two things can go wrong when ledgers merge, and each device fixes
 * only ITS OWN rows, using one shared ordering, so two devices never fix the same row twice:
 *   - the same thing paid twice (same source + source_id on two devices): the later one gets a 'dup' row
 *   - more than the daily cap earned across devices: rows that went over get a 'cap' row
 * Order everywhere: (created_at, device_id, seq).
 */

export const OWN = (row, localId) => row.device_id || localId || '';

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export const byOrder = (localId) => (a, b) =>
    cmp(a.created_at || '', b.created_at || '') || cmp(OWN(a, localId), OWN(b, localId)) || (Number(a.seq) - Number(b.seq));

/** Ids of rows cancelled by a 'dup' row (the dup row's source_id is the id of the row it cancels). */
export const dupedIds = (ledger) => new Set(ledger.filter(r => r.source === 'dup').map(r => String(r.source_id)));

/** Sum of 'cap' reversals already written against each earning row id (positive numbers). */
export const cappedByRow = (ledger) => {
    const m = new Map();
    for (const r of ledger) {
        if (r.source !== 'cap') continue;
        const id = String(r.source_id).replace(/#\d+$/, '');
        m.set(id, (m.get(id) || 0) + -(Number(r.coins) || 0));
    }
    return m;
};

/** Verify every device's chain on its own. Returns { ok, rows, brokenAt, device }. hashFn(text) is async. */
export const verifyChains = async (ledger, localId, hashFn, rowText) => {
    const chains = new Map();
    for (const r of ledger) {
        const d = OWN(r, localId);
        if (!chains.has(d)) chains.set(d, []);
        chains.get(d).push(r);
    }
    for (const [device, rows] of chains) {
        rows.sort((a, b) => Number(a.seq) - Number(b.seq));
        let prev = '';
        for (const r of rows) {
            if (r.prev_hash !== prev || r.hash !== await hashFn(rowText(r, prev))) {
                return { ok: false, rows: ledger.length, brokenAt: r.seq, device };
            }
            prev = r.hash;
        }
    }
    return { ok: true, rows: ledger.length, brokenAt: null, device: null };
};

/**
 * Rows of THIS device that duplicate a row that sorts earlier (same source + source_id, any device) and are not
 * cancelled yet. Returns [{ row, coins, xp }]: what the cancelling 'dup' row must carry (negative).
 */
export const planDuplicates = (ledger, localId) => {
    const done = dupedIds(ledger);
    const capped = cappedByRow(ledger);
    const groups = new Map();
    for (const r of ledger) {
        if (r.source === 'dup' || r.source === 'cap' || done.has(String(r.id))) continue;
        const k = `${r.source}|${r.source_id}`;
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(r);
    }
    const out = [];
    const order = byOrder(localId);
    for (const rows of groups.values()) {
        if (rows.length < 2) continue;
        rows.sort(order);
        for (const r of rows.slice(1)) {
            if (OWN(r, localId) !== localId) continue;
            out.push({ row: r, coins: -((Number(r.coins) || 0) - (capped.get(String(r.id)) || 0)), xp: -(Number(r.xp) || 0) });
        }
    }
    return out;
};

/** Does this row count toward the day's cap? (earning rows only; restore gives back coins already counted.) */
export const countsTowardCap = (r, earnSources) => earnSources.has(r.source) && r.source !== 'restore' && Number(r.coins) > 0;

/**
 * Rows of THIS device that pushed a day over the cap (counting every device) and are not reversed enough yet.
 * Returns [{ row, amount (positive) }].
 */
export const planCapReversals = (ledger, localId, cap, earnSources) => {
    const done = dupedIds(ledger);
    const capped = cappedByRow(ledger);
    const days = new Map();
    for (const r of ledger) {
        if (done.has(String(r.id)) || !countsTowardCap(r, earnSources)) continue;
        if (!days.has(r.day)) days.set(r.day, []);
        days.get(r.day).push(r);
    }
    const out = [];
    const order = byOrder(localId);
    for (const rows of days.values()) {
        rows.sort(order);
        let before = 0;
        for (const r of rows) {
            const coins = Number(r.coins);
            const over = Math.max(0, coins - Math.max(0, cap - before));
            before += coins;
            if (over <= 0 || OWN(r, localId) !== localId) continue;
            const already = capped.get(String(r.id)) || 0;
            if (over > already) out.push({ row: r, amount: over - already });
        }
    }
    return out;
};
