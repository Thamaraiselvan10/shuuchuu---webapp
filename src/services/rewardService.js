import { v4 as uuidv4 } from 'uuid';
import { addDays, differenceInCalendarDays, parseISO } from 'date-fns';
import { dbQuery, deviceId } from '../platform';
import { habitStats } from '../utils/habitInsights';
import { roomService } from './roomService';
import { gardenService } from './gardenService';
import {
    BADGES, ECONOMY, findItem, applyCap, badgeProgress, bestStreak, dayKey, rewardForFocus, rewardForHabit,
    rewardForTask, showUpStreak, weekKey,
} from '../utils/rewardRules';
import { cappedByRow, dupedIds, planDuplicates, planCapReversals, verifyChains } from '../utils/rewardChain';

/*
 * Momentum reward engine (MOM-1..3, ANTI-1..5, STREAK-1/2).
 * Brief: docs/phase-one/briefs/momentum.md. Numbers: docs/phase-one/ECONOMY.md.
 *
 * How it works: `sync()` reads what you actually did (task_completions, pomodoro_sessions,
 * habit_logs) and writes any missing rewards to reward_ledger. It is idempotent: one ledger
 * row per (source, source_id), so re-running, toggling a task or re-checking a habit can
 * never pay twice. Every coin goes through the daily cap.
 *
 * Several devices (SYNC-1 4a-2): every device keeps its own hash chain (rows with its device_id; old rows with no
 * device_id are this device's). (source, source_id) already present from ANY device means already paid. After a
 * pull, sync() cancels this device's own duplicate payouts ('dup' rows) and its own rows that pushed a day over the
 * cap across all devices ('cap' rows), using one shared order so two devices never reverse the same row.
 * Rules: utils/rewardChain.js. Numbers: docs/phase-one/ECONOMY.md.
 *
 * ANTI-5: the ledger is append-only and hash-chained. This makes edits made outside the app
 * detectable (tamper-evident), not impossible. True protection arrives with the backend (REL-1).
 */

const EARN_SOURCES = new Set(['task', 'lucky', 'focus', 'habit', 'quest', 'restart', 'restore']);
const nowIso = () => new Date().toISOString();
const parseJSON = (s, f) => { try { return s ? JSON.parse(s) : f; } catch { return f; } };

/* ---------- Meta ---------- */

const getMeta = async (key, fallback = null) => {
    const rows = await dbQuery('SELECT value FROM reward_meta WHERE key = ?', [key]);
    return rows?.[0] ? parseJSON(rows[0].value, fallback) : fallback;
};
const setMeta = (key, value) => dbQuery('INSERT OR REPLACE INTO reward_meta (key, value) VALUES (?, ?)', [key, JSON.stringify(value)]);

/* ---------- Hash chain ---------- */

const sha256 = async (text) => {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
};
const rowText = (r, prev) => [prev || '', r.seq, r.day, r.source, r.source_id, r.coins, r.xp, r.created_at].join('|');

/* ---------- Ledger ---------- */

const readLedger = async () => (await dbQuery('SELECT * FROM reward_ledger ORDER BY seq ASC, created_at ASC')) || [];

/** This PC's sync device id (null on the web: one device, rows have no device_id). */
const myDevice = async () => (await deviceId()) || '';
/** SQL that selects this device's own rows: its device_id, or legacy rows without one. */
const OWN_ROWS = '(device_id = ? OR device_id IS NULL)';

let chain = Promise.resolve();
/** Serialize all writes (sync, claims, purchases) so the hash chain stays linear. */
const locked = (fn) => {
    const run = chain.then(fn, fn);
    chain = run.catch(() => {});
    return run;
};

const makeAppender = async () => {
    const dev = await myDevice();
    const tipOf = async () => (dev
        ? (await dbQuery(`SELECT seq, hash FROM reward_ledger WHERE ${OWN_ROWS} ORDER BY seq DESC LIMIT 1`, [dev]))?.[0]
        : (await dbQuery('SELECT seq, hash FROM reward_ledger ORDER BY seq DESC LIMIT 1'))?.[0]);
    const last = await tipOf();
    let seq = last ? Number(last.seq) : 0;
    let prev = last?.hash || '';
    const added = [];
    /*
     * Insert-or-skip. (device, source, source_id) and (device, seq) are UNIQUE, so even if a second writer
     * (another window) appends at the same moment, nothing is paid twice and the chain can't fork:
     * a lost race on seq re-reads this device's chain tip and tries again. A (source, source_id) that any
     * device already has counts as paid.
     */
    const append = async ({ day, source, source_id, coins = 0, xp = 0, note = '', meta = null, at = nowIso() }) => {
        for (let attempt = 0; attempt < 4; attempt++) {
            const exists = await dbQuery('SELECT id FROM reward_ledger WHERE source = ? AND source_id = ?', [source, String(source_id)]);
            if (exists?.length) return null;
            if (attempt > 0) {
                const tip = await tipOf();
                seq = tip ? Number(tip.seq) : 0;
                prev = tip?.hash || '';
            }
            const row = { id: uuidv4(), seq: seq + 1, day, source, source_id: String(source_id), coins: Math.round(coins), xp: Math.round(xp), note, meta: meta ? JSON.stringify(meta) : null, created_at: at };
            row.prev_hash = prev;
            row.hash = await sha256(rowText(row, prev));
            await dbQuery(
                `INSERT OR IGNORE INTO reward_ledger (id, seq, day, source, source_id, coins, xp, note, meta, created_at, prev_hash, hash, device_id)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [row.id, row.seq, row.day, row.source, row.source_id, row.coins, row.xp, row.note, row.meta, row.created_at, row.prev_hash, row.hash, dev || null]
            );
            const ok = await dbQuery('SELECT id FROM reward_ledger WHERE id = ?', [row.id]);
            if (ok?.length) {
                seq = row.seq;
                prev = row.hash;
                added.push(row);
                return row;
            }
        }
        return null;
    };
    return { append, added };
};

/** Positive coins earned on a day (what the cap counts). */
// "restore" is left out: it gives back coins that were already counted once.
// A row cancelled by a 'dup' row (same thing paid on two devices) is not counted.
const earnedOn = (ledger, day) => {
    const dup = dupedIds(ledger);
    return ledger
        .filter(r => r.day === day && EARN_SOURCES.has(r.source) && r.source !== 'restore' && r.coins > 0 && !dup.has(String(r.id)))
        .reduce((s, r) => s + r.coins, 0);
};

/* ---------- Activity data ---------- */

const loadActivity = async () => {
    const [completions, tasks, sessions, logs] = await Promise.all([
        dbQuery('SELECT * FROM task_completions ORDER BY completed_at ASC'),
        dbQuery('SELECT id, title, priority, status, created_at FROM tasks'),
        dbQuery("SELECT * FROM pomodoro_sessions WHERE type = 'focus' OR type IS NULL ORDER BY start_at ASC"),
        dbQuery('SELECT * FROM habit_logs ORDER BY completed_at ASC'),
    ]);
    const habitLogs = (logs || []).map(l => ({ ...l, day: l.day || (l.completed_at ? dayKey(parseISO(l.completed_at)) : null), kind: l.kind || 'done' }))
        .filter(l => l.day);
    return { completions: completions || [], tasks: tasks || [], sessions: sessions || [], habitLogs };
};

/** Days you showed up: a focus session (5+ min), a finished task, or a habit check-in. */
const activeDaysFrom = ({ completions, sessions, habitLogs }) => {
    const s = new Set();
    for (const c of completions) s.add(dayKey(new Date(c.completed_at)));
    for (const x of sessions) if ((Number(x.duration_minutes) || 0) >= 5 && x.start_at) s.add(dayKey(new Date(x.start_at)));
    for (const l of habitLogs) if (l.kind !== 'skip') s.add(l.day);
    return [...s].sort();
};

/* ---------- Stats for badges ---------- */

export const collectStats = async (activity, freezes, closedDays) => {
    const a = activity || await loadActivity();
    const [habits, goals, steps, diary, wellness, restarts] = await Promise.all([
        dbQuery('SELECT * FROM habits'),
        dbQuery('SELECT status FROM goals'),
        dbQuery('SELECT COUNT(*) AS n FROM goal_steps WHERE done = 1'),
        dbQuery('SELECT DISTINCT entry_date FROM diary_entries WHERE entry_date IS NOT NULL'),
        dbQuery('SELECT COUNT(*) AS n FROM wellness_log'),
        dbQuery("SELECT COUNT(*) AS n FROM reward_ledger WHERE source = 'restart'"),
    ]);
    const byHabit = {};
    for (const l of a.habitLogs) (byHabit[l.habit_id] ||= []).push(l);
    const bestHabitStreak = (habits || []).reduce((m, h) => Math.max(m, habitStats({ ...h, logs: byHabit[h.id] || [] }).best || 0), 0);
    const focus = a.sessions.filter(s => (Number(s.duration_minutes) || 0) >= ECONOMY.focus.minMinutes);
    const active = activeDaysFrom(a);
    const frozen = freezes?.frozenDays || [];
    return {
        tasksDone: new Set(a.completions.map(c => c.task_id || c.id)).size,
        focusSessions: focus.length,
        focusMinutes: a.sessions.reduce((s, x) => s + (Number(x.duration_minutes) || 0), 0),
        longestSession: a.sessions.reduce((m, x) => Math.max(m, Number(x.duration_minutes) || 0), 0),
        bestHabitStreak,
        showUpStreak: showUpStreak(active, frozen),
        bestShowUpStreak: bestStreak(active, frozen),
        planDays: new Set(a.completions.filter(c => Number(c.was_focus) === 1).map(c => dayKey(new Date(c.completed_at)))).size,
        closedDays: (closedDays || []).length,
        goalsAchieved: (goals || []).filter(g => g.status === 'achieved' || g.status === 'completed').length,
        stepsDone: Number(steps?.[0]?.n) || 0,
        diaryDays: (diary || []).length,
        wellnessCount: Number(wellness?.[0]?.n) || 0,
        comebacks: Number(restarts?.[0]?.n) || 0,
        earlyTasks: a.completions.filter(c => { const h = new Date(c.completed_at).getHours(); return h >= 4 && h < 9; }).length,
        activeDays: active,
    };
};

/* ---------- Freezes (STREAK-1) ---------- */

const DEFAULT_FREEZES = { held: 1, frozenDays: [], earned: [] }; // one free freeze to start

/**
 * Close finished gaps: a run of missed days that ended with an active day. If you hold
 * enough freezes for the whole gap, they cover it; otherwise the streak broke and freezes stay.
 */
const applyFreezes = (freezes, activeDays, startedDay) => {
    const f = { ...DEFAULT_FREEZES, ...freezes, frozenDays: [...(freezes?.frozenDays || [])], earned: [...(freezes?.earned || [])] };
    const active = new Set(activeDays);
    const frozen = new Set(f.frozenDays);
    const sorted = [...activeDays].sort();
    const checked = f.checkedThrough || sorted[sorted.length - 1] || dayKey();
    const used = [];
    for (let i = 1; i < sorted.length; i++) {
        const prev = sorted[i - 1];
        const cur = sorted[i];
        if (cur <= checked) continue;
        const gap = differenceInCalendarDays(parseISO(cur), parseISO(prev)) - 1;
        if (gap <= 0) continue;
        const missing = [];
        for (let d = 1; d <= gap; d++) { const k = dayKey(addDays(parseISO(prev), d)); if (!active.has(k) && !frozen.has(k)) missing.push(k); }
        if (missing.length && missing.length <= f.held) {
            missing.forEach(k => { frozen.add(k); used.push(k); });
            f.held -= missing.length;
        }
    }
    f.frozenDays = [...frozen].sort();
    f.checkedThrough = sorted[sorted.length - 1] || checked;
    // Earn one freeze for every 7 days of streak (STREAK-1), up to the max held.
    const streak = showUpStreak(activeDays, f.frozenDays);
    const earnedNow = [];
    if (streak >= ECONOMY.freeze.earnEveryStreakDays) {
        const lastActive = sorted[sorted.length - 1];
        for (let m = ECONOMY.freeze.earnEveryStreakDays; m <= streak; m += ECONOMY.freeze.earnEveryStreakDays) {
            const mark = dayKey(addDays(parseISO(lastActive), -(streak - m)));
            if (mark < startedDay) continue; // streaks before Momentum started don't pay out freezes
            if (!f.earned.includes(mark)) {
                f.earned.push(mark);
                if (f.held < ECONOMY.freeze.maxHeld) { f.held++; earnedNow.push(mark); }
            }
        }
    }
    return { freezes: f, used, earnedNow };
};

/* ---------- Sync ---------- */

const sync = () => locked(async () => {
    let started = await getMeta('started_at');
    if (!started) { started = nowIso(); await setMeta('started_at', started); }
    const startedAt = new Date(started);

    const activity = await loadActivity();
    const ledger = await readLedger();
    const has = new Set(ledger.map(r => `${r.source}:${r.source_id}`));
    const { append, added } = await makeAppender();
    const live = [...ledger];
    const push = async (entry) => { const row = await append(entry); if (row) { live.push(row); has.add(`${row.source}:${row.source_id}`); } return row; };
    const countOn = (day, source) => live.filter(r => r.day === day && r.source === source).length;
    const dev = await myDevice();

    // 0. Several devices: this device cancels its own payouts that another device paid first (same source + id).
    for (const d of planDuplicates(live, dev)) {
        await push({ day: d.row.day, source: 'dup', source_id: String(d.row.id), coins: d.coins, xp: d.xp,
            note: 'Same reward on two devices', meta: { of: `${d.row.source}:${d.row.source_id}` } });
    }

    // 1. New earnings, in time order, so the cap and diminishing returns apply in sequence.
    const taskById = Object.fromEntries(activity.tasks.map(t => [t.id, t]));
    const events = [];
    for (const c of activity.completions) {
        const at = new Date(c.completed_at);
        if (at < startedAt) continue;
        events.push({ at, kind: 'task', key: c.task_id || c.id, c });
    }
    for (const s of activity.sessions) {
        const at = new Date(s.end_at || s.start_at);
        if (!s.start_at || at < startedAt) continue;
        events.push({ at, kind: 'focus', key: s.id, s });
    }
    for (const l of activity.habitLogs) {
        const at = new Date(l.completed_at || `${l.day}T12:00:00`);
        if (l.kind === 'skip' || at < startedAt) continue;
        events.push({ at, kind: 'habit', key: `${l.habit_id}@${l.day}`, l });
    }
    events.sort((a, b) => a.at - b.at);

    for (const e of events) {
        if (has.has(`${e.kind}:${e.key}`)) continue;
        const day = dayKey(e.at);
        const at = e.at.toISOString();
        if (e.kind === 'task') {
            const r = rewardForTask(e.c, taskById[e.c.task_id], countOn(day, 'task'));
            const cap = applyCap(r.coins, earnedOn(live, day));
            await push({ day, source: 'task', source_id: e.key, coins: cap.paid, xp: r.xp, at,
                note: [r.note, cap.capped ? 'Daily limit reached' : ''].filter(Boolean).join('. '),
                meta: { title: e.c.title, focus: r.wasFocus } });
            if (r.surprise) {
                const c2 = applyCap(ECONOMY.surprise.coins, earnedOn(live, day));
                if (c2.paid > 0) await push({ day, source: 'lucky', source_id: e.key, coins: c2.paid, xp: 0, at, note: 'Lucky find', meta: { title: e.c.title } });
            }
        } else if (e.kind === 'focus') {
            const r = rewardForFocus(e.s, countOn(day, 'focus'));
            if (!r) continue; // ANTI-1: under 10 minutes earns nothing (and is not recorded, so nothing to farm)
            const cap = applyCap(r.coins, earnedOn(live, day));
            await push({ day, source: 'focus', source_id: e.key, coins: cap.paid, xp: r.xp, at,
                note: [r.note, cap.capped ? 'Daily limit reached' : ''].filter(Boolean).join('. '),
                meta: { minutes: r.minutes } });
        } else {
            const r = rewardForHabit(e.l.kind);
            const cap = applyCap(r.coins, earnedOn(live, day));
            await push({ day, source: 'habit', source_id: e.key, coins: cap.paid, xp: r.xp, at,
                note: cap.capped ? 'Daily limit reached' : '', meta: { habitId: e.l.habit_id, kind: e.l.kind } });
        }
    }

    // 2. Undo: a task marked not-done or a habit check-in removed takes its reward back, and doing
    //    it again restores it. Reverse and restore rows alternate, so the coins always follow whether
    //    the thing is done now, and the net payout never exceeds the original one. Toggling can't farm.
    //    The first reverse/restore keeps the plain key (older ledgers); later ones add "#n".
    const doneTasks = new Set(activity.completions.map(c => c.task_id || c.id));
    const doneHabits = new Set(activity.habitLogs.filter(l => l.kind !== 'skip').map(l => `${l.habit_id}@${l.day}`));
    const toggles = {};
    const cancelled = dupedIds(live); // rows cancelled as duplicates do not count
    const capped = cappedByRow(live);
    for (const x of live) {
        if (x.source !== 'reverse' && x.source !== 'restore') continue;
        if (cancelled.has(String(x.id))) continue;
        const base = String(x.source_id).replace(/#\d+$/, '');
        (toggles[base] ||= { reverse: 0, restore: 0 })[x.source]++;
    }
    const nthKey = (key, n) => (n === 0 ? key : `${key}#${n}`);
    for (const r of live.filter(x => (x.source === 'task' || x.source === 'habit') && !cancelled.has(String(x.id)))) {
        const key = `${r.source}:${r.source_id}`;
        const net = (Number(r.coins) || 0) - (capped.get(String(r.id)) || 0); // what the row really holds after cap rows
        const isDone = r.source === 'task' ? doneTasks.has(r.source_id) : doneHabits.has(r.source_id);
        const t = toggles[key] || { reverse: 0, restore: 0 };
        const paidNow = t.reverse === t.restore;
        const meta = parseJSON(r.meta, {});
        if (!isDone && paidNow) {
            await push({ day: r.day, source: 'reverse', source_id: nthKey(key, t.reverse), coins: -net, xp: -r.xp, note: 'Undone', meta });
        } else if (isDone && !paidNow) {
            await push({ day: r.day, source: 'restore', source_id: nthKey(key, t.restore), coins: net, xp: r.xp, note: 'Done again', meta });
        }
    }

    // 3. Streak freezes and the welcome-back bonus.
    const active = activeDaysFrom(activity);
    const { freezes, used, earnedNow } = applyFreezes(await getMeta('freezes', DEFAULT_FREEZES), active, dayKey(startedAt));
    await setMeta('freezes', freezes);
    const today = dayKey();
    const events2 = { freezesUsed: used, freezesEarned: earnedNow, welcomeBack: null, badges: [] };
    if (active.includes(today)) {
        const before = active.filter(d => d < today);
        const last = before[before.length - 1];
        if (last) {
            const away = differenceInCalendarDays(parseISO(today), parseISO(last)) - 1;
            const covered = freezes.frozenDays.filter(d => d > last && d < today).length;
            if (away - covered >= ECONOMY.restart.afterDaysAway) {
                const cap = applyCap(ECONOMY.restart.coins, earnedOn(live, today));
                const row = await push({ day: today, source: 'restart', source_id: today, coins: cap.paid, xp: 20, note: `Welcome back after ${away} days`, meta: { away } });
                if (row) events2.welcomeBack = { away, coins: cap.paid };
            }
        }
    }

    // 3b. Several devices: this device reverses its own rows that pushed a day over the cap across all devices.
    for (const c of planCapReversals(live, dev, ECONOMY.dailyCoinCap, EARN_SOURCES)) {
        const n = live.filter(x => x.source === 'cap' && String(x.source_id).replace(/#\d+$/, '') === String(c.row.id)).length;
        await push({ day: c.row.day, source: 'cap', source_id: n ? `${c.row.id}#${n}` : String(c.row.id), coins: -c.amount, xp: 0,
            note: 'Daily limit reached on another device', meta: { of: c.row.id } });
    }

    // 4. Badges (XP only).
    const closed = await getMeta('closed_days', []);
    const stats = await collectStats(activity, freezes, closed);
    const unlocked = new Set(((await dbQuery('SELECT badge_id FROM reward_badges')) || []).map(r => r.badge_id));
    for (const b of BADGES) {
        if (unlocked.has(b.id) || !badgeProgress(b, stats).done) continue;
        await dbQuery('INSERT OR IGNORE INTO reward_badges (badge_id, unlocked_at, seen) VALUES (?, ?, 0)', [b.id, nowIso()]);
        await push({ day: today, source: 'badge', source_id: b.id, coins: 0, xp: ECONOMY.badgeXp[b.rarity], note: `Badge: ${b.name}`, meta: { badge: b.id } });
        events2.badges.push(b);
    }

    return { added, ...events2 };
});

/* ---------- Today / week stats (quests) ---------- */

const todayAndWeek = async () => {
    const now = new Date();
    const today = dayKey(now);
    const wk = weekKey(now);
    const a = await loadActivity();
    const [planned, wellness, diary, habitsCount] = await Promise.all([
        dbQuery('SELECT COUNT(*) AS n FROM tasks WHERE focus_date = ?', [today]),
        dbQuery('SELECT COUNT(*) AS n FROM wellness_log WHERE created_at >= ?', [new Date(new Date().setHours(0, 0, 0, 0)).toISOString()]),
        dbQuery('SELECT COUNT(*) AS n FROM diary_entries WHERE entry_date = ?', [today]),
        dbQuery("SELECT COUNT(*) AS n FROM habits WHERE status IS NULL OR status = 'active'"),
    ]);
    const inWeek = (d) => weekKey(d) === wk;
    const sessionsToday = a.sessions.filter(s => s.start_at && dayKey(new Date(s.start_at)) === today);
    const completionsToday = a.completions.filter(c => dayKey(new Date(c.completed_at)) === today);
    const habitsToday = a.habitLogs.filter(l => l.day === today && l.kind !== 'skip');
    const active = activeDaysFrom(a);
    return {
        caps: { habits2: Number(habitsCount?.[0]?.n) >= 2 },
        today: {
            tasksDone: new Set(completionsToday.map(c => c.task_id || c.id)).size,
            focusMinutes: sessionsToday.reduce((s, x) => s + (Number(x.duration_minutes) || 0), 0),
            longestSession: sessionsToday.reduce((m, x) => Math.max(m, Number(x.duration_minutes) || 0), 0),
            habitsChecked: habitsToday.length,
            focusTaskDone: completionsToday.filter(c => Number(c.was_focus) === 1).length,
            wellness: Number(wellness?.[0]?.n) || 0,
            diary: Number(diary?.[0]?.n) || 0,
            planned: Number(planned?.[0]?.n) || 0,
        },
        week: {
            focusMinutes: a.sessions.filter(s => s.start_at && inWeek(new Date(s.start_at))).reduce((s, x) => s + (Number(x.duration_minutes) || 0), 0),
            showUpDays: active.filter(d => inWeek(parseISO(d))).length,
            tasksDone: new Set(a.completions.filter(c => inWeek(new Date(c.completed_at))).map(c => c.task_id || c.id)).size,
            habitsChecked: a.habitLogs.filter(l => l.kind !== 'skip' && inWeek(parseISO(l.day))).length,
        },
    };
};

/* ---------- Public API ---------- */

export const rewardService = {
    sync,
    getMeta,

    /** The ledger row paid for one focus session (or null). Read-only: Session End shows it, never creates it. */
    forFocusSession: async (sessionId) => {
        if (!sessionId) return null;
        const r = await dbQuery("SELECT coins, xp, note FROM reward_ledger WHERE source = 'focus' AND source_id = ?", [String(sessionId)]);
        return r?.[0] || null;
    },

    /** Everything the Momentum page needs. */
    getState: async () => {
        const [ledger, badgeRows, freezes, started, closed] = await Promise.all([
            readLedger(),
            dbQuery('SELECT * FROM reward_badges'),
            getMeta('freezes', DEFAULT_FREEZES),
            getMeta('started_at'),
            getMeta('closed_days', []),
        ]);
        const activity = await loadActivity();
        const stats = await collectStats(activity, freezes, closed);
        const qs = await todayAndWeek();
        const today = dayKey();
        const balance = ledger.reduce((s, r) => s + (Number(r.coins) || 0), 0);
        const xp = ledger.reduce((s, r) => s + (Number(r.xp) || 0), 0);
        // Pace: average coins earned per day over the last 7 days that had any earning.
        const since = dayKey(addDays(new Date(), -7));
        const recent = ledger.filter(r => r.day > since && r.day < today && EARN_SOURCES.has(r.source) && r.coins > 0);
        const byDay = {};
        recent.forEach(r => { byDay[r.day] = (byDay[r.day] || 0) + r.coins; });
        const days = Object.keys(byDay).length;
        const pace = days ? Math.round(Object.values(byDay).reduce((a, b) => a + b, 0) / days) : Math.round(earnedOn(ledger, today)) || 0;
        // Yesterday missed and today not active yet: a freeze will cover it once you show up.
        const yesterday = dayKey(addDays(new Date(), -1));
        const pendingFreeze = !stats.activeDays.includes(today) && !stats.activeDays.includes(yesterday)
            && !freezes.frozenDays.includes(yesterday) && stats.activeDays.length > 0;
        return {
            ledger, balance, xp, stats, freezes, startedAt: started, pace, pendingFreeze,
            earnedToday: earnedOn(ledger, today),
            badges: Object.fromEntries((badgeRows || []).map(b => [b.badge_id, b])),
            quests: qs,
        };
    },

    /** Claim a finished quest (coins through the cap). */
    claimQuest: (quest, value) => locked(async () => {
        if (value < quest.target) return null;
        const ledger = await readLedger();
        const today = dayKey();
        const { append } = await makeAppender();
        const cap = applyCap(quest.coins, earnedOn(ledger, today));
        return append({ day: today, source: 'quest', source_id: quest.key, coins: cap.paid, xp: quest.xp,
            note: [quest.title, cap.capped ? 'Daily limit reached' : ''].filter(Boolean).join('. '), meta: { quest: quest.id, kind: quest.kind } });
    }),

    /** Spend coins on a catalog item. Only items marked available can be bought now. */
    buy: (itemId, opts = {}) => locked(async () => {
        const item = findItem(itemId);
        if (!item?.available) throw new Error('This reward is not available yet.');
        if (item.garden) await gardenService.validatePurchase(item, opts); // fail before any coins move
        if (item.id === 'room-second' && await roomService.owns('room-second')) throw new Error('You already have a second room.');
        const ledger = await readLedger();
        const balance = ledger.reduce((s, r) => s + (Number(r.coins) || 0), 0);
        if (balance < item.price) throw new Error('Not enough coins yet.');
        if (item.id === 'streak-freeze') {
            const f = await getMeta('freezes', DEFAULT_FREEZES);
            if (f.held >= ECONOMY.freeze.maxHeld) throw new Error(`You can hold up to ${ECONOMY.freeze.maxHeld} freezes.`);
            await setMeta('freezes', { ...DEFAULT_FREEZES, ...f, held: f.held + 1 });
        }
        const { append } = await makeAppender();
        const row = await append({ day: dayKey(), source: 'spend', source_id: `${item.id}:${uuidv4()}`, coins: -item.price, xp: 0, note: `Bought: ${item.name}`, meta: { item: item.id } });
        if (row && item.room) await roomService.addOwned(item.id); // lands in the room's storage
        if (row && item.garden) await gardenService.addOwned(item, opts); // seeds go in the pouch, land becomes soil
        return row;
    }),

    /** Did you show up today? (finished task, focus 5+ min, or habit check-in.) Used by the garden's daily gift. */
    hasShownUpToday: async () => activeDaysFrom(await loadActivity()).includes(dayKey()),

    /** Dashboard "Close your day" counts toward the Clean Close badge. */
    markDayClosed: async (day = dayKey()) => {
        const days = await getMeta('closed_days', []);
        if (!days.includes(day)) await setMeta('closed_days', [...days, day].slice(-400));
    },

    /** Collected badges, newest first: [{ ...badge, unlocked_at }]. */
    listBadges: async () => {
        const rows = (await dbQuery('SELECT * FROM reward_badges ORDER BY unlocked_at DESC')) || [];
        return rows.map(r => ({ ...BADGES.find(b => b.id === r.badge_id), unlocked_at: r.unlocked_at })).filter(b => b.id);
    },

    markBadgesSeen: () => dbQuery('UPDATE reward_badges SET seen = 1 WHERE seen = 0'),

    /** ANTI-5: recompute every device's chain. Returns { ok, rows, brokenAt }. */
    verify: async () => {
        const res = await verifyChains(await readLedger(), await myDevice(), sha256, rowText); // one chain per device
        return { ok: res.ok, rows: res.rows, brokenAt: res.brokenAt };
    },
};
