/* Local value <-> cloud value (SYNC-1 Step 4a-1). SQLite is loosely typed; Postgres is not.
 * Cloud integer columns are bigint, so floats are rounded and numeric strings become numbers. The only
 * double column is article_state.progress. Everything else is text (any number there is sent as is). */

const BIGINT = {
    task_completions: ['priority', 'estimated_minutes', 'was_focus'],
    goals: ['priority', 'cover_pos'],
    goal_phases: ['order_index', 'is_completed'],
    goal_steps: ['done', 'estimate_minutes', 'order_index'],
    habits: ['max_streak', 'weekly_target', 'is_replacement'],
    events: ['all_day'], rest_blocks: ['all_day'],
    notes: ['pinned', 'archived', 'inbox'],
    diary_entries: ['mood_score', 'word_count', 'encrypted'],
    diary_vault: ['auto_lock_min'],
    room_items: ['placed', 'x', 'z', 'rot'],
    room_props: ['variant', 'mirror'],
    garden_plants: ['x', 'z', 'growth_ms', 'gathered', 'essence'],
    garden_fields: ['fx', 'fz'],
    garden_tiles: ['x', 'z'],
    garden_essence: ['amount'],
    garden_items: ['placed', 'x', 'z', 'rot'],
    garden_seeds: ['count'],
    tasks: ['priority', 'is_today_focus', 'estimated_minutes', 'is_recurring', 'planned_minutes'],
    pomodoro_sessions: ['duration_minutes', 'interrupted'],
    wellness_log: ['seconds'],
    reward_badges: ['seen'],
    article_state: ['article_id', 'bookmarked'],
    reward_ledger: ['seq', 'coins', 'xp'],
};
const DOUBLE = { article_state: ['progress'], room_props: ['x', 'y', 'z', 'rot', 'scale'] };
export const CLOUD_ONLY = ['user_id', 'synced_at', 'deleted_at'];
// SOC-9: columns that exist only on this device (shared-goal bookkeeping, Grove). Never sent to the personal cloud.
export const LOCAL_ONLY = {
    goals: ['shared_id'],
    goal_phases: ['shared_id'],
    goal_steps: ['shared_id', 'done_by'],
    goal_activity: ['shared_id'],
};
const localOnly = (tbl, k) => Boolean(LOCAL_ONLY[tbl] && LOCAL_ONLY[tbl].includes(k));

const has = (map, tbl, col) => Boolean(map[tbl] && map[tbl].includes(col));

/** One value to its cloud type. */
export const valueToCloud = (tbl, col, v) => {
    if (v === undefined || v === null) return null;
    if (v instanceof Uint8Array) return null; // no binary columns are synced
    if (has(BIGINT, tbl, col)) {
        const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v) : (typeof v === 'boolean' ? Number(v) : NaN));
        return Number.isFinite(n) ? Math.round(n) : null;
    }
    if (has(DOUBLE, tbl, col)) {
        const n = typeof v === 'number' ? v : Number(v);
        return Number.isFinite(n) ? n : null;
    }
    if (typeof v === 'number' && !Number.isFinite(v)) return null;
    return v;
};

/** A local row (or key object) ready to send. */
export const rowToCloud = (tbl, row) => {
    const out = {};
    for (const [k, v] of Object.entries(row || {})) {
        if (CLOUD_ONLY.includes(k) || localOnly(tbl, k)) continue;
        out[k] = valueToCloud(tbl, k, v);
    }
    return out;
};

/** A cloud row ready for applyRemote: cloud-only columns removed. */
export const rowFromCloud = (tbl, row) => {
    const out = {};
    for (const [k, v] of Object.entries(row || {})) {
        if (CLOUD_ONLY.includes(k) || localOnly(tbl, k)) continue;
        out[k] = v === undefined ? null : v;
    }
    return out;
};

