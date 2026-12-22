// Browser port of the desktop database.cjs (sql.js persisted through a pluggable store).
// Schema, migrations, sync tracking and every method are the desktop code; only the
// Node/Electron parts changed: file persistence -> store (IndexedDB), crypto -> WebCrypto/uuid,
// importAll is async (safety copy goes through the store). Nothing runs at import time.
import { v4 as uuidv4 } from 'uuid';
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import { idbGet, idbPut } from './idbStore.js';

const newId = () => (globalThis.crypto && globalThis.crypto.randomUUID ? globalThis.crypto.randomUUID() : uuidv4());

const SAVE_DELAY_MS = 250;

/** Store backed by the shared IndexedDB ('main' = database bytes). */
export const createIdbStore = () => ({
    load: () => idbGet('main'),
    save: (bytes) => idbPut('main', bytes),
    saveCopy: (name, bytes) => idbPut(name, bytes),
});

/** In-memory store (tests, and fallback when IndexedDB is unavailable). */
export const createMemoryStore = () => {
    let main = null;
    const copies = {};
    return {
        load: async () => (main ? new Uint8Array(main) : null),
        save: async (bytes) => { main = new Uint8Array(bytes); },
        saveCopy: async (name, bytes) => { copies[name] = new Uint8Array(bytes); },
        copies,
    };
};

export class DatabaseManager {
    constructor({ store } = {}) {
        this.db = null;
        this.store = store || createMemoryStore();
        this.initPromise = null;
        this._timer = null;
        this._dirty = false;
        this._chain = Promise.resolve();
        this._bytes = 0;
    }

    async init({ SQL } = {}) {
        if (this.initPromise) return this.initPromise;

        this.initPromise = (async () => {
            try {
                if (!SQL) {
                    const initSqlJs = (await import('sql.js')).default;
                    SQL = await initSqlJs({ locateFile: () => wasmUrl });
                }

                let bytes = null;
                try {
                    bytes = await this.store.load();
                } catch (e) {
                    console.warn('Could not read the saved database (IndexedDB); using memory only:', e);
                    this.store = createMemoryStore();
                }

                if (bytes) {
                    this.db = new SQL.Database(new Uint8Array(bytes));
                    console.log('Database loaded');
                } else {
                    this.db = new SQL.Database();
                    console.log('New database created');
                }
                this.createTables(); // Ensure new tables are created
                await this.flush();
                return true;
            } catch (err) {
                console.error('Could not initialize database', err);
                throw err;
            }
        })();

        return this.initPromise;
    }

    /** Synchronous: marks the database dirty and schedules one coalesced write (~250ms). */
    save() {
        if (!this.db) return;
        this._dirty = true;
        if (this._timer) return;
        this._timer = setTimeout(() => {
            this._timer = null;
            this.flush().catch((e) => console.warn('Could not save the database:', e));
        }, SAVE_DELAY_MS);
    }

    /** Write now. Resolves after the store write; writes are serialized through a promise chain. */
    flush() {
        if (this._timer) { clearTimeout(this._timer); this._timer = null; }
        if (!this.db) return this._chain;
        this._dirty = false;
        const p = this._chain.then(async () => {
            const bytes = this.db.export();
            await this.store.save(bytes);
            this._bytes = bytes.length;
        });
        this._chain = p.catch(() => {});
        return p;
    }

    createTables() {
        this.db.run(`
            CREATE TABLE IF NOT EXISTS tasks (
              id TEXT PRIMARY KEY,
              title TEXT NOT NULL,
              description TEXT,
              category TEXT,
              priority INTEGER DEFAULT 0,
              is_today_focus INTEGER DEFAULT 0,
              status TEXT DEFAULT 'pending',
              due_at TEXT,
              estimated_minutes INTEGER,
              is_recurring INTEGER DEFAULT 0,
              recurrence_rule TEXT,
              created_at TEXT NOT NULL,
              updated_at TEXT
            );

            CREATE TABLE IF NOT EXISTS subtasks (
              id TEXT PRIMARY KEY,
              task_id TEXT NOT NULL,
              title TEXT NOT NULL,
              is_done INTEGER DEFAULT 0,
              FOREIGN KEY (task_id) REFERENCES tasks(id)
            );

            CREATE TABLE IF NOT EXISTS pomodoro_sessions (
              id TEXT PRIMARY KEY,
              task_id TEXT,
              start_at TEXT,
              end_at TEXT,
              duration_minutes INTEGER,
              interrupted INTEGER DEFAULT 0,
              type TEXT DEFAULT 'focus'
            );

            CREATE TABLE IF NOT EXISTS diary_entries (
              id TEXT PRIMARY KEY,
              title TEXT,
              content TEXT,
              mood TEXT,
              attachments TEXT,
              created_at TEXT,
              updated_at TEXT
            );

            CREATE TABLE IF NOT EXISTS goals (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                description TEXT,
                category TEXT,
                priority INTEGER DEFAULT 0,
                deadline TEXT,
                status TEXT DEFAULT 'active',
                created_at TEXT,
                updated_at TEXT
            );

            CREATE TABLE IF NOT EXISTS goal_phases (
                id TEXT PRIMARY KEY,
                goal_id TEXT,
                title TEXT NOT NULL,
                description TEXT,
                start_date TEXT,
                deadline TEXT,
                status TEXT DEFAULT 'pending',
                order_index INTEGER,
                is_completed INTEGER DEFAULT 0,
                completion_comment TEXT,
                created_at TEXT,
                updated_at TEXT,
                FOREIGN KEY(goal_id) REFERENCES goals(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS habits (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                category TEXT,
                created_at TEXT
            );

            CREATE TABLE IF NOT EXISTS habit_logs (
                id TEXT PRIMARY KEY,
                habit_id TEXT,
                completed_at TEXT,
                FOREIGN KEY(habit_id) REFERENCES habits(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS notes (
                id TEXT PRIMARY KEY,
                title TEXT,
                content TEXT,
                created_at TEXT,
                updated_at TEXT
            );
        `);

        this.migrate();
        this.save();
    }

    migrate() {
        // Add missing columns to goal_phases if they don't exist
        const columns = [
            { name: 'description', type: 'TEXT' },
            { name: 'start_date', type: 'TEXT' },
            { name: 'status', type: 'TEXT DEFAULT "pending"' },
            { name: 'completion_comment', type: 'TEXT' },
            { name: 'created_at', type: 'TEXT' },
            { name: 'updated_at', type: 'TEXT' }
        ];

        columns.forEach(col => {
            try {
                this.db.run(`ALTER TABLE goal_phases ADD COLUMN ${col.name} ${col.type}`);
                console.log(`Migrated: Added ${col.name} to goal_phases`);
            } catch (e) {
                // Column likely exists, ignore
            }
        });

        // Add is_today_focus to tasks
        try {
            this.db.run('ALTER TABLE tasks ADD COLUMN is_today_focus INTEGER DEFAULT 0');
            console.log('Migrated: Added is_today_focus to tasks');
        } catch (e) {
            // Column exists
        }

        // Add missing columns to diary_entries if they don't exist
        try {
            this.db.run(`ALTER TABLE diary_entries ADD COLUMN attachments TEXT`);
            console.log(`Migrated: Added attachments to diary_entries`);
        } catch (e) {
            // Column likely exists, ignore
        }

        // Tasks redesign (TASK-1): Today's Focus is per-day. A task is in
        // today's focus only when focus_date equals today's YYYY-MM-DD.
        try {
            this.db.run('ALTER TABLE tasks ADD COLUMN focus_date TEXT');
            console.log('Migrated: Added focus_date to tasks');
        } catch (e) {
            // Column exists
        }

        // Tasks redesign (TASK-3, progress stats): one row per completion.
        // Kept even when the task itself is auto-deleted, so history survives.
        this.db.run(`
            CREATE TABLE IF NOT EXISTS task_completions (
                id TEXT PRIMARY KEY,
                task_id TEXT,
                title TEXT,
                category TEXT,
                priority INTEGER DEFAULT 0,
                estimated_minutes INTEGER,
                was_focus INTEGER DEFAULT 0,
                completed_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_task_completions_completed_at ON task_completions(completed_at);
        `);

        // Add max_streak to habits
        try {
            this.db.run('ALTER TABLE habits ADD COLUMN max_streak INTEGER DEFAULT 0');
            console.log('Migrated: Added max_streak to habits');
        } catch (e) {
            // Column exists
        }

        // Goals & Projects redesign (brief: docs/phase-one/briefs/goals.md).
        // goals.status is reused as active | someday | achieved.
        [
            { name: 'why', type: 'TEXT' },
            { name: 'emoji', type: 'TEXT' },
            { name: 'color', type: 'TEXT' },
            { name: 'start_date', type: 'TEXT' },
            { name: 'achieved_at', type: 'TEXT' },
            // GOAL-5: cover banner. NULL = the default cover picked from the goal id; 'preset:<id>' or a small image data URL.
            // cover_pos is the vertical focal point (0-100) for an uploaded image. Both sync.
            { name: 'cover', type: 'TEXT' },
            { name: 'cover_pos', type: 'INTEGER' },
        ].forEach(col => {
            try {
                this.db.run(`ALTER TABLE goals ADD COLUMN ${col.name} ${col.type}`);
                console.log(`Migrated: Added ${col.name} to goals`);
            } catch (e) {
                // Column exists
            }
        });

        // Habits redesign (brief: docs/phase-one/briefs/habits.md).
        [
            { table: 'habits', name: 'emoji', type: 'TEXT' },
            { table: 'habits', name: 'color', type: 'TEXT' },
            { table: 'habits', name: 'identity', type: 'TEXT' },
            { table: 'habits', name: 'tiny_version', type: 'TEXT' },
            { table: 'habits', name: 'full_version', type: 'TEXT' },
            { table: 'habits', name: 'cue_type', type: 'TEXT' },          // after | time
            { table: 'habits', name: 'cue', type: 'TEXT' },
            { table: 'habits', name: 'place', type: 'TEXT' },
            { table: 'habits', name: 'schedule_type', type: 'TEXT' },     // daily | weekdays | weekly
            { table: 'habits', name: 'schedule_days', type: 'TEXT' },     // "1,3,5" (0 = Sunday)
            { table: 'habits', name: 'weekly_target', type: 'INTEGER' },
            { table: 'habits', name: 'time_of_day', type: 'TEXT' },       // morning | afternoon | evening | anytime
            { table: 'habits', name: 'goal_id', type: 'TEXT' },
            { table: 'habits', name: 'status', type: 'TEXT' },            // active | paused | archived
            { table: 'habits', name: 'is_replacement', type: 'INTEGER DEFAULT 0' },
            { table: 'habits', name: 'paused_at', type: 'TEXT' },
            { table: 'habits', name: 'shared_habit_id', type: 'TEXT' },   // SOC-8: habit buddy link; NULL = personal
            { table: 'habits', name: 'updated_at', type: 'TEXT' },
            { table: 'habit_logs', name: 'kind', type: 'TEXT' },          // done | more | skip (NULL = done)
            { table: 'habit_logs', name: 'day', type: 'TEXT' },           // yyyy-MM-dd (local)
        ].forEach(col => {
            try {
                this.db.run(`ALTER TABLE ${col.table} ADD COLUMN ${col.name} ${col.type}`);
                console.log(`Migrated: Added ${col.name} to ${col.table}`);
            } catch (e) {
                // Column exists
            }
        });

        // Calendar redesign (brief: docs/phase-one/briefs/calendar.md).
        // A task's due_at is its deadline; planned_start/planned_minutes is when it will be done.
        ['planned_start TEXT', 'planned_minutes INTEGER'].forEach(col => {
            try {
                this.db.run(`ALTER TABLE tasks ADD COLUMN ${col}`);
                console.log(`Migrated: Added ${col} to tasks`);
            } catch (e) {
                // Column exists
            }
        });
        this.db.run(`
            CREATE TABLE IF NOT EXISTS events (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                start_at TEXT NOT NULL,
                end_at TEXT,
                all_day INTEGER DEFAULT 0,
                place TEXT,
                color TEXT,
                repeat TEXT,
                exdates TEXT,
                notes TEXT,
                created_at TEXT,
                updated_at TEXT
            );
            CREATE INDEX IF NOT EXISTS idx_events_start ON events(start_at);

            CREATE TABLE IF NOT EXISTS rest_blocks (
                id TEXT PRIMARY KEY,
                start_at TEXT NOT NULL,
                end_at TEXT NOT NULL,
                all_day INTEGER DEFAULT 0,
                label TEXT,
                created_at TEXT
            );

            CREATE TABLE IF NOT EXISTS app_migrations (
                id TEXT PRIMARY KEY,
                ran_at TEXT
            );
        `);
                // UI-1: "This and following" ends a repeating series on a day (yyyy-MM-dd, last day included).
        try {
            this.db.run('ALTER TABLE events ADD COLUMN repeat_until TEXT');
            console.log('Migrated: Added repeat_until to events');
        } catch (e) {
            // Column exists
        }
this.runOnce('calendar-events-from-tasks', () => {
            // The old calendar saved events as tasks in fixed categories. Move the clearly
            // event-like ones (Event, Meeting) into the events table, once.
            const stmt = this.db.prepare("SELECT * FROM tasks WHERE category IN ('Event', 'Meeting') AND due_at IS NOT NULL");
            const rows = [];
            while (stmt.step()) rows.push(stmt.getAsObject());
            stmt.free();
            rows.forEach(t => {
                const start = new Date(t.due_at);
                if (Number.isNaN(start.getTime())) return;
                const end = new Date(start.getTime() + 60 * 60 * 1000);
                this.db.run(
                    'INSERT OR IGNORE INTO events (id, title, start_at, end_at, all_day, color, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
                    [t.id, t.title, start.toISOString(), end.toISOString(), 0, t.category === 'Meeting' ? 'teal' : 'violet', t.description || null, t.created_at, new Date().toISOString()]
                );
                this.db.run('DELETE FROM tasks WHERE id = ?', [t.id]);
            });
            if (rows.length) console.log(`Migrated: moved ${rows.length} calendar events out of tasks`);
        });

        // Wellness redesign (brief: docs/phase-one/briefs/wellness.md).
        this.db.run(`
            CREATE TABLE IF NOT EXISTS wellness_log (
                id TEXT PRIMARY KEY,
                kind TEXT NOT NULL,
                seconds INTEGER DEFAULT 0,
                created_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_wellness_log_created ON wellness_log(created_at);
            CREATE TABLE IF NOT EXISTS article_state (
                article_id INTEGER PRIMARY KEY,
                bookmarked INTEGER DEFAULT 0,
                progress REAL DEFAULT 0,
                read_at TEXT,
                updated_at TEXT
            );
        `);

        // Diary redesign (brief: docs/phase-one/briefs/diary.md).
        [
            'entry_date TEXT', "entry_type TEXT DEFAULT 'free'", 'prompt TEXT', 'mood_score INTEGER', 'emotions TEXT',
            'tags TEXT', 'stickers TEXT', 'word_count INTEGER DEFAULT 0', 'encrypted INTEGER DEFAULT 0', 'cipher TEXT',
        ].forEach(col => {
            try {
                this.db.run(`ALTER TABLE diary_entries ADD COLUMN ${col}`);
                console.log(`Migrated: Added ${col.split(' ')[0]} to diary_entries`);
            } catch (e) {
                // Column exists
            }
        });
        this.db.run(`
            CREATE TABLE IF NOT EXISTS stickers (
                id TEXT PRIMARY KEY,
                name TEXT,
                src TEXT NOT NULL,
                kind TEXT DEFAULT 'photo',
                created_at TEXT
            );
            CREATE TABLE IF NOT EXISTS diary_vault (
                id TEXT PRIMARY KEY,
                salt_pin TEXT NOT NULL,
                wrapped_pin TEXT NOT NULL,
                salt_rec TEXT NOT NULL,
                wrapped_rec TEXT NOT NULL,
                auto_lock_min INTEGER DEFAULT 5,
                created_at TEXT
            );
        `);
        this.runOnce('diary-mood-scale', () => {
            // Old 5-icon moods -> 1..5 scale (+ an emotion word), and a day key from created_at.
            const map = { happy: [4, 'content'], neutral: [3, null], sad: [2, 'sad'], productive: [4, 'proud'], stressed: [2, 'stressed'] };
            const stmt = this.db.prepare('SELECT id, mood, created_at FROM diary_entries WHERE mood_score IS NULL');
            const rows = [];
            while (stmt.step()) rows.push(stmt.getAsObject());
            stmt.free();
            rows.forEach(r => {
                const [score, emotion] = map[r.mood] || [3, null];
                const d = new Date(r.created_at || Date.now());
                const pad = (n) => String(n).padStart(2, '0');
                const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
                this.db.run('UPDATE diary_entries SET mood_score = ?, emotions = ?, entry_date = COALESCE(entry_date, ?), entry_type = COALESCE(entry_type, ?) WHERE id = ?',
                    [score, JSON.stringify(emotion ? [emotion] : []), day, 'free', r.id]);
            });
        });

        // Notes redesign (brief: docs/phase-one/briefs/notes.md).
        [
            'plain_text TEXT', 'color TEXT', 'pinned INTEGER DEFAULT 0', 'archived INTEGER DEFAULT 0',
            'trashed_at TEXT', 'inbox INTEGER DEFAULT 0', "kind TEXT DEFAULT 'note'", 'sketch TEXT',
        ].forEach(col => {
            try {
                this.db.run(`ALTER TABLE notes ADD COLUMN ${col}`);
                console.log(`Migrated: Added ${col.split(' ')[0]} to notes`);
            } catch (e) {
                // Column exists
            }
        });
        this.db.run(`
            CREATE TABLE IF NOT EXISTS labels (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                color TEXT,
                created_at TEXT
            );
            CREATE TABLE IF NOT EXISTS note_labels (
                note_id TEXT NOT NULL,
                label_id TEXT NOT NULL,
                PRIMARY KEY (note_id, label_id)
            );
            CREATE TABLE IF NOT EXISTS note_links (
                id TEXT PRIMARY KEY,
                note_id TEXT NOT NULL,
                target_type TEXT NOT NULL,
                target_id TEXT NOT NULL,
                created_at TEXT
            );
            CREATE INDEX IF NOT EXISTS idx_note_links_target ON note_links(target_type, target_id);
        `);

        // Steps: small actions inside a milestone (goal_phases row).
        // assignee_id / actor_id are NULL for "me"; phase two points them at real users.
        this.db.run(`
            CREATE TABLE IF NOT EXISTS goal_steps (
                id TEXT PRIMARY KEY,
                goal_id TEXT NOT NULL,
                phase_id TEXT,
                title TEXT NOT NULL,
                done INTEGER DEFAULT 0,
                done_at TEXT,
                estimate_minutes INTEGER DEFAULT 0,
                due_at TEXT,
                assignee_id TEXT,
                task_id TEXT,
                order_index INTEGER DEFAULT 0,
                created_at TEXT,
                updated_at TEXT
            );
            CREATE INDEX IF NOT EXISTS idx_goal_steps_goal ON goal_steps(goal_id);

            CREATE TABLE IF NOT EXISTS goal_activity (
                id TEXT PRIMARY KEY,
                goal_id TEXT NOT NULL,
                actor_id TEXT,
                type TEXT NOT NULL,
                payload TEXT,
                created_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_goal_activity_goal ON goal_activity(goal_id, created_at);
        `);

        // SOC-9 (Grove shared goals): shared_id marks a row of a shared goal (NULL = personal); done_by: NULL = me, else a Grove user id.
        // Device-only columns; shared rows never reach the personal cloud.
        [
            { table: 'goals', name: 'shared_id' },
            { table: 'goal_phases', name: 'shared_id' },
            { table: 'goal_steps', name: 'shared_id' },
            { table: 'goal_steps', name: 'done_by' },
            { table: 'goal_activity', name: 'shared_id' },
        ].forEach(col => {
            try { this.db.run(`ALTER TABLE ${col.table} ADD COLUMN ${col.name} TEXT`); } catch (e) { /* column exists */ }
        });
        this.db.run('CREATE INDEX IF NOT EXISTS idx_goals_shared ON goals(shared_id)');
        this.db.run('CREATE INDEX IF NOT EXISTS idx_goal_steps_shared ON goal_steps(shared_id)');

        // Momentum reward engine (MOM-1..4, ANTI-1..5, STREAK-1/2). Brief: docs/phase-one/briefs/momentum.md
        // reward_ledger is append-only and hash-chained (tamper-evident, ANTI-5). One row per
        // (source, source_id), so the same task, session or check-in can never pay twice.
        this.db.run(`
            CREATE TABLE IF NOT EXISTS reward_ledger (
                id TEXT PRIMARY KEY,
                seq INTEGER NOT NULL,
                day TEXT NOT NULL,
                source TEXT NOT NULL,
                source_id TEXT NOT NULL,
                coins INTEGER DEFAULT 0,
                xp INTEGER DEFAULT 0,
                note TEXT,
                meta TEXT,
                created_at TEXT NOT NULL,
                prev_hash TEXT,
                hash TEXT
            );
            CREATE INDEX IF NOT EXISTS idx_reward_ledger_day ON reward_ledger(day);

            CREATE TABLE IF NOT EXISTS reward_badges (
                badge_id TEXT PRIMARY KEY,
                unlocked_at TEXT NOT NULL,
                seen INTEGER DEFAULT 0
            );

            -- App-level key-value notes that are not rewards (Extensions interest and suggestions, EXT-1).
            CREATE TABLE IF NOT EXISTS app_meta (
                key TEXT PRIMARY KEY,
                value TEXT
            );

            CREATE TABLE IF NOT EXISTS reward_meta (
                key TEXT PRIMARY KEY,
                value TEXT
            );

            -- Cozy room (GAME-1): furniture you own. placed = 0 means it is in storage.
            -- x, z = grid cell; rot = 0..3 quarter turns (wall items: 0 back wall, 1 left wall).
            CREATE TABLE IF NOT EXISTS room_items (
                id TEXT PRIMARY KEY,
                item_id TEXT NOT NULL,
                placed INTEGER DEFAULT 0,
                x INTEGER DEFAULT 0,
                z INTEGER DEFAULT 0,
                rot INTEGER DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT
            );

            -- Shuuchuu Corners (GAME-7). Brief: docs/phase-one/briefs/room-builder.md
            CREATE TABLE IF NOT EXISTS room_corners (
                id TEXT PRIMARY KEY,
                name TEXT,
                world TEXT NOT NULL,
                shape TEXT NOT NULL,
                decor TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT
            );
            CREATE TABLE IF NOT EXISTS room_props (
                id TEXT PRIMARY KEY,
                corner_id TEXT NOT NULL,
                item_id TEXT NOT NULL,
                variant INTEGER DEFAULT 0,
                x REAL DEFAULT 0,
                y REAL DEFAULT 0,
                z REAL DEFAULT 0,
                rot REAL DEFAULT 0,
                scale REAL DEFAULT 1,
                mirror INTEGER DEFAULT 0,
                wall TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT
            );
            CREATE INDEX IF NOT EXISTS idx_room_props_corner ON room_props(corner_id);

            -- Cozy garden (GAME-2). Brief: docs/phase-one/briefs/garden.md
            -- Growth is stored as growth_ms + last_tick + watered_at so it can be recomputed after any absence.
            CREATE TABLE IF NOT EXISTS garden_plants (
                id TEXT PRIMARY KEY,
                species TEXT NOT NULL,
                x INTEGER DEFAULT 0,
                z INTEGER DEFAULT 0,
                planted_at TEXT,
                watered_at TEXT,
                growth_ms INTEGER DEFAULT 0,
                last_tick TEXT,
                bloomed_at TEXT,
                variant TEXT,
                gathered INTEGER DEFAULT 0
            );
            -- Decor (G2). Created now so backups and later versions agree on the shape.
            CREATE TABLE IF NOT EXISTS garden_items (
                id TEXT PRIMARY KEY,
                item_id TEXT NOT NULL,
                placed INTEGER DEFAULT 0,
                x INTEGER DEFAULT 0,
                z INTEGER DEFAULT 0,
                rot INTEGER DEFAULT 0,
                created_at TEXT,
                updated_at TEXT
            );
            CREATE TABLE IF NOT EXISTS garden_seeds (
                species TEXT PRIMARY KEY,
                count INTEGER DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS garden_land (
                patch_id TEXT PRIMARY KEY,
                bought_at TEXT
            );
            -- Free seeds and sunshine, one row per unique key (starter, gift:YYYY-MM-DD, sun:<sessionId>).
            CREATE TABLE IF NOT EXISTS garden_gifts (
                key TEXT PRIMARY KEY,
                kind TEXT,
                payload TEXT,
                created_at TEXT
            );

            -- Shuuchuu Garden (GAME-8, G-A). Brief: docs/phase-one/briefs/shuuchuu-garden.md section 7
            CREATE TABLE IF NOT EXISTS garden_fields (
                id TEXT PRIMARY KEY,
                fx INTEGER NOT NULL,
                fz INTEGER NOT NULL,
                state TEXT DEFAULT 'wild',
                opened_at TEXT,
                updated_at TEXT
            );
            CREATE TABLE IF NOT EXISTS garden_tiles (
                id TEXT PRIMARY KEY,
                field_id TEXT NOT NULL,
                x INTEGER NOT NULL,
                z INTEGER NOT NULL,
                soil TEXT DEFAULT 'wild',
                wild_kind TEXT,
                updated_at TEXT
            );
            CREATE INDEX IF NOT EXISTS idx_garden_tiles_field ON garden_tiles(field_id);
            -- One row per plant return (id return:<plantId>) or pour (id pour:<level>). Unique ids make it idempotent across devices.
            CREATE TABLE IF NOT EXISTS garden_essence (
                id TEXT PRIMARY KEY,
                amount INTEGER NOT NULL DEFAULT 0,
                kind TEXT,
                created_at TEXT,
                updated_at TEXT
            );
            CREATE TABLE IF NOT EXISTS garden_meta (
                key TEXT PRIMARY KEY,
                value TEXT,
                updated_at TEXT
            );
        `);
        // GAME-8 G-A: the old plants table grows. Older local DBs get the columns here (before sync tracking reads the column list).
        for (const col of ['kind TEXT', 'field_id TEXT', 'full_at TEXT', 'returned_at TEXT', 'essence INTEGER']) {
            try { this.db.run(`ALTER TABLE garden_plants ADD COLUMN ${col}`); } catch (e) { /* column exists */ }
        }
        // GAME-7 Step D: decor (walls, floor, ground, sky) as JSON text on room_corners. Older local DBs get the column here.
        try { this.db.run('ALTER TABLE room_corners ADD COLUMN decor TEXT'); } catch (e) { /* column exists */ }
        // reward_ledger uniqueness is per device (SYNC-1 step 4a); the indexes are created in setupSyncTracking,
        // after device_id exists and legacy rows are filled.
        // SYNC-1 Step 2: local change tracking (updated_at, outbox, triggers). Never blocks startup.
        try {
            this.setupSyncTracking();
        } catch (e) {
            console.error('Sync tracking setup failed (the app still works, sync will not):', e);
        }
    }

    /* ---------- Sync tracking (SYNC-1 Step 2) ----------
     * Brief: docs/phase-one/briefs/cloud-sync.md. Local deletes stay hard deletes; every change to a
     * synced table is recorded in sync_outbox by triggers, so no page or service changes.
     * Triggers only record when sync_state.enabled = '1' and never while sync_state.applying = '1'. */

    /** Synced tables and their natural key (cloud primary key minus user_id). Same list as BACKUP_TABLES. */
    static SYNC_TABLES = [
        { table: 'tasks', key: ['id'] }, { table: 'task_completions', key: ['id'] },
        { table: 'pomodoro_sessions', key: ['id'] },
        { table: 'goals', key: ['id'] }, { table: 'goal_phases', key: ['id'] },
        { table: 'goal_steps', key: ['id'] }, { table: 'goal_activity', key: ['id'] },
        { table: 'events', key: ['id'] }, { table: 'rest_blocks', key: ['id'] },
        { table: 'habits', key: ['id'] }, { table: 'habit_logs', key: ['id'] },
        { table: 'notes', key: ['id'] }, { table: 'labels', key: ['id'] },
        { table: 'note_labels', key: ['note_id', 'label_id'] }, { table: 'note_links', key: ['id'] },
        { table: 'stickers', key: ['id'] },
        // DIARY-8: the vault comes BEFORE the entries so a pull judges the vault against the entries this device had before the pull
        { table: 'diary_vault', key: ['id'] }, { table: 'diary_entries', key: ['id'] },
        { table: 'wellness_log', key: ['id'] }, { table: 'article_state', key: ['article_id'] },
        { table: 'reward_ledger', key: ['id'] }, { table: 'reward_badges', key: ['badge_id'] },
        { table: 'reward_meta', key: ['key'] }, { table: 'app_meta', key: ['key'] },
        { table: 'room_items', key: ['id'] },
        { table: 'room_corners', key: ['id'] }, { table: 'room_props', key: ['id'] },
        { table: 'garden_plants', key: ['id'] }, { table: 'garden_items', key: ['id'] },
        { table: 'garden_seeds', key: ['species'] }, { table: 'garden_land', key: ['patch_id'] },
        { table: 'garden_gifts', key: ['key'] },
        { table: 'garden_fields', key: ['id'] }, { table: 'garden_tiles', key: ['id'] },
        { table: 'garden_essence', key: ['id'] }, { table: 'garden_meta', key: ['key'] },
    ];

    /** app_meta keys that belong to this PC only (onboarding/tour state). Never tracked, never uploaded. */
    static LOCAL_APP_META_KEYS = ['onboarding'];
    /** Any app_meta key starting with this prefix is also device-only. */
    static LOCAL_APP_META_PREFIX = 'local_';
    /** reward_meta keys that belong to this PC only (the garden's "last visit" clock). Never tracked, never uploaded. */
    static LOCAL_REWARD_META_KEYS = ['garden_last_visit'];

    setupSyncTracking() {
        const SQLQ = (v) => `'${String(v).replace(/'/g, "''")}'`;
        const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";
        const ST = (k) => `(SELECT value FROM sync_state WHERE key = ${SQLQ(k)})`;
        const NOT_APPLYING = `COALESCE(${ST('applying')}, '0') <> '1'`;
        const ENABLED = `COALESCE(${ST('enabled')}, '0') = '1'`;
        // 4a-2: while signed out, a delete is still recorded if this PC has synced for a user (user_id set), so the
        // cloud copy gets removed at the next sign-in by that same user. Only deletes; edits are not queued.
        const HAS_USER = `COALESCE(${ST('user_id')}, '') <> ''`;
        const colsOf = (t) => (this.db.exec(`PRAGMA table_info(${t})`)[0]?.values || []).map(r => r[1]);

        // Triggers must not re-fire themselves (SQLite default; set explicitly, it is per connection).
        this.db.run('PRAGMA recursive_triggers = OFF');
        this.db.run('BEGIN');
        try {
            this.db.run(`
                CREATE TABLE IF NOT EXISTS sync_state (key TEXT PRIMARY KEY, value TEXT);
                CREATE TABLE IF NOT EXISTS sync_outbox (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    tbl TEXT NOT NULL,
                    pk TEXT NOT NULL,
                    op TEXT NOT NULL,
                    at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_sync_outbox_key ON sync_outbox(tbl, pk);
                INSERT OR IGNORE INTO sync_state (key, value) VALUES ('enabled', '0');
                UPDATE sync_state SET value = '0' WHERE key = 'applying';
                INSERT OR IGNORE INTO sync_state (key, value) VALUES ('applying', '0');
            `);
            if (!this.getSyncState('device_id')) {
                this.db.run('INSERT OR REPLACE INTO sync_state (key, value) VALUES (?, ?)', ['device_id', newId()]);
            }

            // Drop old triggers first so the backfill below is never recorded.
            for (const { table } of DatabaseManager.SYNC_TABLES) {
                for (const sfx of ['ai', 'au', 'ad']) this.db.run(`DROP TRIGGER IF EXISTS sync_${table}_${sfx}`);
            }

            // Columns and backfill.
            const stamps = ['created_at', 'completed_at', 'unlocked_at', 'bought_at', 'start_at'];
            for (const { table } of DatabaseManager.SYNC_TABLES) {
                let cols = colsOf(table);
                if (!cols.includes('updated_at')) {
                    this.db.run(`ALTER TABLE ${table} ADD COLUMN updated_at TEXT`);
                    cols = colsOf(table);
                }
                if (table === 'reward_ledger' && !cols.includes('device_id')) {
                    this.db.run('ALTER TABLE reward_ledger ADD COLUMN device_id TEXT');
                }
                const stamp = stamps.find(c => cols.includes(c));
                this.db.run(`UPDATE ${table} SET updated_at = COALESCE(${stamp || 'NULL'}, ${NOW}) WHERE updated_at IS NULL`);
            }
            this.db.run(`UPDATE reward_ledger SET device_id = ${ST('device_id')} WHERE device_id IS NULL`);
            // Ledger uniqueness is per device: two devices may reuse a seq, and each pays its own (source, source_id).
            // The cross-device "already paid" check lives in rewardService (any device). rowText/hash exclude device_id.
            this.db.run('DROP INDEX IF EXISTS idx_reward_ledger_source');
            this.db.run('DROP INDEX IF EXISTS idx_reward_ledger_seq');
            try {
                this.db.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_reward_ledger_dev_seq ON reward_ledger(device_id, seq)');
                this.db.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_reward_ledger_dev_source ON reward_ledger(device_id, source, source_id)');
            } catch (e) {
                console.error('reward_ledger per-device indexes not created (duplicate rows exist):', e.message);
            }

            // Triggers.
            const localFilter = (row, table) => {
                if (table === 'reward_meta') return ` AND ${row}.key NOT IN (${DatabaseManager.LOCAL_REWARD_META_KEYS.map(SQLQ).join(', ')})`;
                if (table !== 'app_meta') return '';
                return ` AND ${row}.key NOT IN (${DatabaseManager.LOCAL_APP_META_KEYS.map(SQLQ).join(', ')})` +
                    ` AND ${row}.key NOT LIKE '${DatabaseManager.LOCAL_APP_META_PREFIX}%'`;
            };
            for (const { table, key } of DatabaseManager.SYNC_TABLES) {
                const pk = (row) => `json_object(${key.map(k => `${SQLQ(k)}, ${row}.${k}`).join(', ')})`;
                const ledger = table === 'reward_ledger';
                const fill = ledger ? `, device_id = COALESCE(device_id, ${ST('device_id')})` : '';
                const needFill = ledger ? ' OR NEW.device_id IS NULL' : '';
                const filled = ledger ? ' AND NEW.device_id IS NOT NULL' : '';
                const enqueue = (op, row, extra = '') =>
                    `INSERT INTO sync_outbox (tbl, pk, op, at) SELECT ${SQLQ(table)}, ${pk(row)}, ${SQLQ(op)}, ${NOW} WHERE ${op === 'delete' ? `(${ENABLED} OR ${HAS_USER})` : ENABLED}${extra};`;

                // Insert: fill updated_at (and device_id) when missing. That fill is an UPDATE, whose own
                // trigger records the change, so only record here when nothing had to be filled.
                this.db.run(`
                    CREATE TRIGGER sync_${table}_ai AFTER INSERT ON ${table}
                    WHEN ${NOT_APPLYING}${localFilter('NEW', table)}
                    BEGIN
                        UPDATE ${table} SET updated_at = COALESCE(updated_at, ${NOW})${fill}
                            WHERE rowid = NEW.rowid AND (NEW.updated_at IS NULL${needFill});
                        ${enqueue('upsert', 'NEW', ` AND NEW.updated_at IS NOT NULL${filled}`)}
                    END;`);
                // Update: bump updated_at unless the statement changed it. Key change also deletes the old key.
                this.db.run(`
                    CREATE TRIGGER sync_${table}_au AFTER UPDATE ON ${table}
                    WHEN ${NOT_APPLYING}${localFilter('NEW', table)}
                    BEGIN
                        UPDATE ${table} SET updated_at = ${NOW} WHERE rowid = NEW.rowid AND NEW.updated_at IS OLD.updated_at;
                        ${enqueue('upsert', 'NEW')}
                        ${enqueue('delete', 'OLD', ` AND ${pk('OLD')} <> ${pk('NEW')}`)}
                    END;`);
                this.db.run(`
                    CREATE TRIGGER sync_${table}_ad AFTER DELETE ON ${table}
                    WHEN ${NOT_APPLYING}${localFilter('OLD', table)}
                    BEGIN
                        ${enqueue('delete', 'OLD')}
                    END;`);
            }
            this.db.run('COMMIT');
        } catch (e) {
            try { this.db.run('ROLLBACK'); } catch (e2) { /* nothing to roll back */ }
            throw e;
        }
    }

    _all(sql, params = []) {
        const stmt = this.db.prepare(sql);
        stmt.bind(params);
        const rows = [];
        while (stmt.step()) rows.push(stmt.getAsObject());
        stmt.free();
        return rows;
    }

    _syncTable(tbl) {
        const t = DatabaseManager.SYNC_TABLES.find(x => x.table === tbl);
        if (!t) throw new Error(`Not a synced table: ${tbl}`);
        return t;
    }

    isLocalAppMetaKey(k) {
        return DatabaseManager.LOCAL_APP_META_KEYS.includes(k) || String(k).startsWith(DatabaseManager.LOCAL_APP_META_PREFIX);
    }

    /** True for a row of a synced table that never leaves this PC (device-only app_meta / reward_meta keys). */
    isLocalRow(tbl, row) {
        if (tbl === 'app_meta') return this.isLocalAppMetaKey(row.key);
        if (tbl === 'reward_meta') return DatabaseManager.LOCAL_REWARD_META_KEYS.includes(row.key);
        return false;
    }

    getSyncState(key) {
        const rows = this._all('SELECT value FROM sync_state WHERE key = ?', [key]);
        return rows.length ? rows[0].value : null;
    }

    setSyncState(key, value) {
        this.db.run('INSERT OR REPLACE INTO sync_state (key, value) VALUES (?, ?)', [key, value == null ? null : String(value)]);
        this.save();
    }

    /** Oldest pending changes first: [{ id, tbl, pk (JSON text), op, at }]. */
    getOutbox(limit = 500) {
        return this._all('SELECT id, tbl, pk, op, at FROM sync_outbox ORDER BY id LIMIT ?', [limit]);
    }

    outboxCount() {
        return this._all('SELECT COUNT(*) AS n FROM sync_outbox')[0].n;
    }

    clearOutbox(ids) {
        const list = (ids || []).map(Number).filter(Number.isInteger);
        for (let i = 0; i < list.length; i += 500) {
            const chunk = list.slice(i, i + 500);
            this.db.run(`DELETE FROM sync_outbox WHERE id IN (${chunk.map(() => '?').join(',')})`, chunk);
        }
        this.save();
        return list.length;
    }

    /** Every row of a synced table, for the first full upload (device-only app_meta keys left out). */
    allRows(tbl) {
        this._syncTable(tbl);
        if (tbl === 'app_meta' || tbl === 'reward_meta') return this._all(`SELECT * FROM ${tbl}`).filter(r => !this.isLocalRow(tbl, r));
        return this._all(`SELECT * FROM ${tbl}`);
    }

    /** The current row for a natural key (object { col: value }) or null. */
    getRow(tbl, keyObj) {
        const { key } = this._syncTable(tbl);
        const rows = this._all(`SELECT * FROM ${tbl} WHERE ${key.map(k => `${k} = ?`).join(' AND ')}`, key.map(k => keyObj[k]));
        return rows[0] || null;
    }

    /**
     * Apply rows pulled from the cloud. `rows` are full rows (extra cloud columns such as user_id, synced_at,
     * deleted_at are ignored; updated_at is kept as given). `deletes` are natural-key objects.
     * Triggers are silenced (sync_state.applying) so nothing is queued and updated_at is not touched.
     * All or nothing. Returns { upserted, deleted }.
     */
    applyRemote(tbl, rows = [], deletes = []) {
        const { key } = this._syncTable(tbl);
        const allowed = new Set((this.db.exec(`PRAGMA table_info(${tbl})`)[0]?.values || []).map(r => r[1]));
        let upserted = 0, deleted = 0;
        this.db.run("INSERT OR REPLACE INTO sync_state (key, value) VALUES ('applying', '1')");
        try {
            this.db.run('BEGIN');
            try {
                for (const row of rows) {
                    if (this.isLocalRow(tbl, row)) continue;
                    const cols = Object.keys(row).filter(c => allowed.has(c) && /^[A-Za-z_][A-Za-z0-9_]*$/.test(c));
                    if (key.some(k => !cols.includes(k))) continue;
                    const rest = cols.filter(c => !key.includes(c));
                    const conflict = rest.length
                        ? `DO UPDATE SET ${rest.map(c => `${c} = excluded.${c}`).join(', ')}`
                        : 'DO NOTHING';
                    this.db.run(
                        `INSERT INTO ${tbl} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')}) ON CONFLICT(${key.join(',')}) ${conflict}`,
                        cols.map(c => (row[c] === undefined ? null : row[c]))
                    );
                    upserted += 1;
                }
                for (const k of deletes) {
                    if (key.some(c => k[c] === undefined)) continue;
                    this.db.run(`DELETE FROM ${tbl} WHERE ${key.map(c => `${c} = ?`).join(' AND ')}`, key.map(c => k[c]));
                    deleted += 1;
                }
                this.db.run('COMMIT');
            } catch (err) {
                try { this.db.run('ROLLBACK'); } catch (e) { /* nothing to roll back */ }
                throw err;
            }
        } finally {
            this.db.run("INSERT OR REPLACE INTO sync_state (key, value) VALUES ('applying', '0')");
            this.save();
        }
        return { upserted, deleted };
    }

    /** Pending outbox as { 'tbl|{pk}': { ids: [], op, at } } using the latest op per key (pk normalised). */
    pendingMap() {
        const map = new Map();
        for (const r of this._all('SELECT id, tbl, pk, op, at FROM sync_outbox ORDER BY id')) {
            let pk; try { pk = JSON.stringify(JSON.parse(r.pk)); } catch { pk = r.pk; }
            const k = `${r.tbl}|${pk}`;
            const e = map.get(k) || { tbl: r.tbl, pk: JSON.parse(r.pk), ids: [], op: r.op, at: r.at };
            e.ids.push(r.id); e.op = r.op; e.at = r.at;
            map.set(k, e);
        }
        return map;
    }

    /** Remove every synced row and the outbox (sign out > "remove from this PC"). Triggers silenced. */
    wipeSynced() {
        this.db.run("INSERT OR REPLACE INTO sync_state (key, value) VALUES ('applying', '1')");
        try {
            this.db.run('BEGIN');
            try {
                for (const { table } of DatabaseManager.SYNC_TABLES) {
                    if (table === 'app_meta') this.db.run("DELETE FROM app_meta WHERE key NOT IN ('onboarding') AND key NOT LIKE 'local_%'");
                    else if (table === 'reward_meta') this.db.run("DELETE FROM reward_meta WHERE key NOT IN ('garden_last_visit')");
                    else this.db.run(`DELETE FROM ${table}`);
                }
                this.db.run('DELETE FROM sync_outbox');
                this.db.run('COMMIT');
            } catch (e) { try { this.db.run('ROLLBACK'); } catch (e2) { /* none */ } throw e; }
        } finally {
            this.db.run("INSERT OR REPLACE INTO sync_state (key, value) VALUES ('applying', '0')");
            this.save();
        }
    }

    /** Run a data migration exactly once (recorded in app_migrations). */
    runOnce(id, fn) {
        const stmt = this.db.prepare('SELECT id FROM app_migrations WHERE id = ?');
        stmt.bind([id]);
        const done = stmt.step();
        stmt.free();
        if (done) return;
        try {
            fn();
            this.db.run('INSERT INTO app_migrations (id, ran_at) VALUES (?, ?)', [id, new Date().toISOString()]);
        } catch (e) {
            console.error(`Migration ${id} failed:`, e);
        }
    }

    query(sql, params = []) {
        return new Promise(async (resolve, reject) => {
            try {
                if (!this.db) {
                    if (this.initPromise) {
                        await this.initPromise;
                    } else {
                        // If query is called before init, verify if we should auto-init or fail.
                        // Ideally init() is called by main, but let's be safe.
                        throw new Error('Database not initialized');
                    }
                }

                if (sql.trim().toLowerCase().startsWith('select')) {
                    const stmt = this.db.prepare(sql);
                    stmt.bind(params);
                    const rows = [];
                    while (stmt.step()) {
                        rows.push(stmt.getAsObject());
                    }
                    stmt.free();
                    resolve(rows);
                } else {
                    this.db.run(sql, params);
                    this.save();
                    resolve({ success: true });
                }
            } catch (err) {
                console.error('Query error:', err);
                reject(err);
            }
        });
    }

    /* ---------- Backup / restore (Settings > Privacy & data) ---------- */

    /** Tables that belong in a backup. Anything else in a backup file is ignored (never interpolated into SQL). */
    static BACKUP_TABLES = [
        'tasks', 'task_completions', 'pomodoro_sessions', 'goals', 'goal_phases', 'goal_steps', 'goal_activity',
        'events', 'rest_blocks', 'labels', 'note_labels', 'note_links', 'stickers', 'diary_vault', 'wellness_log',
        'article_state', 'habits', 'habit_logs', 'notes', 'diary_entries',
        'reward_ledger', 'reward_badges', 'reward_meta', 'room_items', 'app_meta',
        'room_corners', 'room_props',
        'garden_plants', 'garden_items', 'garden_seeds', 'garden_land', 'garden_gifts',
        'garden_fields', 'garden_tiles', 'garden_essence', 'garden_meta',
    ];

    /** All rows of every backup table: { table: rows[] }. */
    async exportAll() {
        const tables = {};
        for (const table of DatabaseManager.BACKUP_TABLES) {
            try {
                tables[table] = await this.query(`SELECT * FROM ${table}`);
            } catch (e) {
                console.warn(`Could not export table ${table}:`, e.message);
            }
        }
        return tables;
    }

    /**
     * Replace the content of the backup tables with `tables` ({ table: rows[] }), all or nothing.
     * Unknown tables (e.g. the removed `alarms`) and unknown columns are skipped.
     * A copy of the current database is kept first ('before-restore' in the store). Returns per-table row counts.
     */
    async importAll(tables) {
        if (!tables || typeof tables !== 'object') throw new Error('This file is not a Shuuchuu backup.');
        const known = new Set(DatabaseManager.BACKUP_TABLES);
        const given = Object.keys(tables).filter(t => known.has(t));
        if (given.length === 0) throw new Error('This file is not a Shuuchuu backup (no known data found).');

        // Safety copy (async) happens before the transaction; nothing is awaited between BEGIN and COMMIT.
        await this.store.saveCopy('before-restore', this.db.export()).catch((e) => console.warn('Could not write safety copy:', e && e.message));
        const safetyCopy = 'browser';

        const counts = {};
        this.db.run('BEGIN');
        try {
            for (const table of given) {
                const rows = Array.isArray(tables[table]) ? tables[table] : [];
                // Allowed columns = the real columns of this table.
                const info = this.db.exec(`PRAGMA table_info(${table})`);
                const allowed = new Set((info[0]?.values || []).map(r => r[1]));
                this.db.run(`DELETE FROM ${table}`);
                counts[table] = 0;
                for (const row of rows) {
                    const cols = Object.keys(row).filter(c => allowed.has(c) && /^[A-Za-z_][A-Za-z0-9_]*$/.test(c));
                    if (!cols.length) continue;
                    this.db.run(
                        `INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`,
                        cols.map(c => (row[c] === undefined ? null : row[c]))
                    );
                    counts[table] += 1;
                }
            }
            this.db.run('COMMIT');
        } catch (err) {
            try { this.db.run('ROLLBACK'); } catch (e) { /* nothing to roll back */ }
            throw err;
        }
        this.save();
        return { counts, safetyCopy };
    }

    /** Size of the stored database in bytes (no file path in the browser). */
    storageInfo() {
        return { bytes: this._bytes || 0, dbPath: null, folder: null };
    }
}

export default new DatabaseManager({ store: createIdbStore() });
