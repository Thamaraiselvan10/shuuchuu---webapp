/*
 * Mock data for development. Run through Electron (it needs the app's own sql.js database layer):
 *   electron scripts/seed-dev-data.cjs <data folder>
 * Normally started by `node scripts/dev-data.mjs` (npm run dev:data:reset). It refuses to touch the
 * real data folder (%APPDATA%/focus-bro).
 */
const path = require('path');
const crypto = require('crypto');
const { app } = require('electron');

const folder = process.argv.slice(2).find(a => !a.startsWith('-') && !a.endsWith('.cjs') && a !== '.');
if (!folder) { console.error('seed: pass the data folder'); process.exit(1); }
const target = path.resolve(folder);
const real = path.join(process.env.APPDATA || '', 'focus-bro');
if (target.toLowerCase() === real.toLowerCase()) { console.error('seed: refusing to write into the real data folder'); process.exit(1); }

app.setPath('userData', target);
const db = require('../database.cjs');

const uuid = () => crypto.randomUUID();
const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const at = (dayOffset, h, m = 0) => { const d = new Date(); d.setDate(d.getDate() + dayOffset); d.setHours(h, m, 0, 0); return d; };
const iso = (d) => d.toISOString();

const failures = [];
const run = (label, sql, params) => {
    try { db.db.run(sql, params); } catch (e) { failures.push(`${label}: ${e.message}`); }
};

app.whenReady().then(async () => {
    await db.init();
    const ts = iso(new Date());
    const today = dayKey(new Date());

    // Tasks: three picked for today (one done), plus some open and overdue ones
    const task = (title, o = {}) => {
        const id = uuid();
        run('task', `INSERT INTO tasks (id, title, category, priority, is_today_focus, focus_date, status, due_at, estimated_minutes, created_at, updated_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [id, title, o.category ?? 'General', o.priority ?? 1, o.focus ? 1 : 0, o.focus ? today : null, o.status || 'pending', o.due ? iso(o.due) : null, o.est ?? null, ts, ts]);
        return id;
    };
    const t1 = task('Write the project update', { focus: true, est: 45, due: at(0, 17), category: 'Work', priority: 2 });
    task('Reply to Aiko about the meeting', { focus: true, est: 10, category: 'Work' });
    task('Book dentist appointment', { focus: true, est: 15, category: 'Personal', status: 'completed' });
    task('Plan next week', { est: 30, due: at(1, 12), category: 'Work' });
    task('Pay electricity bill', { due: at(-1, 18), category: 'Home', priority: 2 });
    task('Read chapter 4 of Atomic Habits', { est: 40, category: '' });
    task('Clean the desk', { est: 20, category: '' });
    task('Renew passport (a deliberately long task title to test wrapping in lists and cards)', { est: 60, category: 'Personal' });

    // Goals with steps
    const goal = (title, emoji, color, why, steps) => {
        const id = uuid();
        run('goal', `INSERT INTO goals (id, title, description, why, emoji, color, start_date, deadline, category, priority, status, created_at, updated_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [id, title, '', why, emoji, color, today, dayKey(at(60, 12)), 'Learning', 1, 'active', ts, ts]);
        steps.forEach(([stepTitle, done], i) => run('step', `INSERT INTO goal_steps (id, goal_id, title, done, estimate_minutes, order_index, created_at, updated_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [uuid(), id, stepTitle, done ? 1 : 0, 30, i, ts, ts]));
        return id;
    };
    goal('Learn Japanese', '📖', 'blue', 'To read manga without subtitles', [['Learn hiragana', true], ['Learn katakana', true], ['Write katakana correctly', false], ['Finish Genki 1, chapter 3', false]]);
    goal('Complete the app fully', '🚀', 'violet', 'To ship something I am proud of', []);

    // Habits (two done today, one missed yesterday)
    const habit = (title, emoji, color, tiny, doneToday) => {
        const id = uuid();
        run('habit', `INSERT INTO habits (id, title, category, emoji, color, tiny_version, schedule_type, status, created_at, updated_at)
                      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [id, title, 'Health', emoji, color, tiny, 'daily', 'active', ts, ts]);
        for (let i = 1; i <= 5; i++) {
            if (title === 'Stretch' && i === 1) continue; // missed yesterday: shows "Don't miss twice"
            const d = at(-i, 8);
            run('log', 'INSERT INTO habit_logs (id, habit_id, completed_at, kind, day) VALUES (?, ?, ?, ?, ?)', [uuid(), id, iso(d), 'done', dayKey(d)]);
        }
        if (doneToday) run('log', 'INSERT INTO habit_logs (id, habit_id, completed_at, kind, day) VALUES (?, ?, ?, ?, ?)', [uuid(), id, iso(at(0, 7, 30)), 'done', today]);
    };
    habit('Drink water', '💧', 'teal', 'One glass', true);
    habit('Stretch', '🧘', 'green', 'Touch your toes once', false);
    habit('Read 10 pages', '📚', 'blue', 'Read one page', false);
    habit('Evening walk', '🚶', 'coral', 'Walk to the corner', false);
    habit('Journal', '✍️', 'violet', 'Write one line', true);
    habit('No phone in bed', '📵', 'rose', 'Charge it in another room', false);

    // Events today and tomorrow
    const event = (title, start, end, color) => run('event', `INSERT INTO events (id, title, start_at, end_at, all_day, place, color, repeat, exdates, notes, created_at, updated_at)
                     VALUES (?, ?, ?, ?, 0, NULL, ?, NULL, NULL, NULL, ?, ?)`, [uuid(), title, iso(start), iso(end), color, ts, ts]);
    event('Team stand-up', at(0, 10), at(0, 10, 30), 'violet');
    event('Lunch with Ben', at(0, 13), at(0, 14), 'amber');
    event('Design review', at(0, 16), at(0, 17), 'blue');
    event('Gym', at(1, 7), at(1, 8), 'green');

    // Focus sessions today (shaded in the timeline)
    const session = (start, mins, taskId) => run('session', `INSERT INTO pomodoro_sessions (id, task_id, start_at, end_at, duration_minutes, interrupted, type)
                     VALUES (?, ?, ?, ?, ?, 0, 'focus')`, [uuid(), taskId, iso(start), iso(new Date(start.getTime() + mins * 60000)), mins]);
    session(at(0, 9), 25, t1);
    session(at(0, 11), 50, t1);
    session(at(0, 14, 30), 25, null);

    // Notes
    const note = (title, body) => run('note', `INSERT INTO notes (id, title, content, plain_text, color, pinned, archived, trashed_at, inbox, kind, sketch, created_at, updated_at)
                     VALUES (?, ?, ?, ?, ?, 0, 0, NULL, 0, 'text', NULL, ?, ?)`, [uuid(), title, `<p>${body}</p>`, body, 'default', ts, ts]);
    note('Meeting ideas', 'Ask about the budget, the launch date and who owns testing.');
    note('Books to read', 'Deep Work, The Pragmatic Programmer, Four Thousand Weeks.');
    note('A very long note title that should be cut off neatly in the dashboard list', 'Short body.');

    db.save();
    console.log(`Seeded mock data in ${target}`);
    if (failures.length) console.warn(`${failures.length} insert(s) failed:\n  ${failures.slice(0, 8).join('\n  ')}`);
    app.quit();
}).catch(e => { console.error(e); app.exit(1); });
