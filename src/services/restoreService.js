import { dbQuery } from '../platform';

/*
 * Capture rows before they are deleted, and put them back with the same ids (UI-1 Undo).
 * Used by the services' capture and restore helpers and utils/undo.js. Table and column names
 * come from code, never from the person, but they are checked anyway.
 */

const NAME = /^[a-z_][a-z0-9_]*$/;
const checkName = (n) => {
    if (!NAME.test(n)) throw new Error(`restoreService: bad name "${n}"`);
    return n;
};

/**
 * Read the rows a delete is about to remove.
 * specs: [[table, 'column = ?', [value]], ...]   ->   [{ table, rows }]
 */
export const captureRows = async (specs) => {
    const out = [];
    for (const [table, where, params = []] of specs) {
        const rows = await dbQuery(`SELECT * FROM ${checkName(table)} WHERE ${where}`, params);
        out.push({ table, rows: Array.isArray(rows) ? rows : [] });
    }
    return out;
};

/** Put captured rows back, parents before children (the order they were captured in). */
export const restoreRows = async (captured) => {
    for (const { table, rows } of captured) {
        for (const row of rows) {
            const cols = Object.keys(row).map(checkName);
            if (!cols.length) continue;
            await dbQuery(
                `INSERT OR REPLACE INTO ${checkName(table)} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
                cols.map(c => (row[c] === undefined ? null : row[c]))
            );
        }
    }
};
