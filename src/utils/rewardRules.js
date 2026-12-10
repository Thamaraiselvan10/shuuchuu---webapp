import { format, startOfWeek } from 'date-fns';
import { SHOP_ITEMS } from '../data/roomItems';
import { GARDEN_BUYABLES, SEED_PACK } from '../data/gardenItems';

/*
 * Momentum reward rules (MOM-1..4, ANTI-1..4, STREAK-1/2). Pure: no React, no database.
 * Every number here is documented in docs/phase-one/ECONOMY.md. Change both together.
 *
 * Core promise (CLAUDE.md rule 5): every coin passes the daily cap. Badges and levels
 * give XP only, never coins, so there is no reward path around the cap.
 */

export const dayKey = (d = new Date()) => format(d, 'yyyy-MM-dd');
export const weekKey = (d = new Date()) => format(startOfWeek(d, { weekStartsOn: 1 }), "yyyy-'W'MM-dd");

/* ---------- Economy ---------- */

export const ECONOMY = {
    dailyCoinCap: 60,           // ANTI-2
    task: { coins: 4, focusBonus: 2, priorityBonus: 2, xp: 10, focusXp: 5 },
    taskFullUntil: 6,           // ANTI-4: tasks 1-6 of a day pay in full
    taskHalfUntil: 12,          // 7-12 pay half; 13+ pay XP only
    taskMinAgeMinutes: 3,       // ANTI-3: created and finished within 3 minutes = quick task
    quickTaskCoins: 1,
    focus: { minMinutes: 10, perFiveMinutes: 1, maxCoins: 12, fullSessionBonus: 2, fullSessionMinutes: 25, maxXp: 60 },
    focusFullSessionsPerDay: 6, // later sessions pay half
    habit: { done: 3, more: 4, xpDone: 8, xpMore: 10 },
    quest: { daily: { coins: 6, xp: 20 }, weekly: { coins: 20, xp: 80 } },
    surprise: { oneIn: 12, coins: 3 },
    restart: { coins: 8, afterDaysAway: 3 },
    freeze: { price: 45, maxHeld: 2, earnEveryStreakDays: 7 },
    badgeXp: { common: 30, rare: 80, epic: 200, legendary: 500 },
};

/** Stable small hash of a string (for deterministic "random" picks). */
export const hashStr = (s) => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
};

/** Quality check for a finished task (ANTI-3). Returns { ok, reason }. */
export const taskQuality = (completion, task) => {
    const title = String(completion?.title || task?.title || '').trim();
    if (title.length < 3 || !/\p{L}/u.test(title)) return { ok: false, reason: 'Very short task title' };
    const created = task?.created_at ? new Date(task.created_at) : null;
    const done = new Date(completion.completed_at);
    if (created && (done - created) / 60000 < ECONOMY.taskMinAgeMinutes) return { ok: false, reason: 'Added and finished within 3 minutes' };
    return { ok: true, reason: '' };
};

/**
 * Reward for a finished task, before the daily cap.
 * nth = how many task rewards that day came before this one.
 */
export const rewardForTask = (completion, task, nth) => {
    const E = ECONOMY.task;
    const q = taskQuality(completion, task);
    const wasFocus = Number(completion.was_focus) === 1;
    const priority = Number(completion.priority ?? task?.priority) || 0;
    let coins = E.coins + (wasFocus ? E.focusBonus : 0) + (priority >= 2 ? E.priorityBonus : 0);
    let xp = E.xp + (wasFocus ? E.focusXp : 0);
    const notes = [];
    if (!q.ok) { coins = ECONOMY.quickTaskCoins; xp = 2; notes.push(`${q.reason}: small reward`); }
    if (nth >= ECONOMY.taskHalfUntil) { coins = 0; xp = 2; notes.push('Lots of tasks today: XP only'); }
    else if (nth >= ECONOMY.taskFullUntil) { coins = Math.floor(coins / 2); xp = Math.round(xp / 2); notes.push('Half reward after 6 tasks'); }
    const surprise = q.ok && nth < ECONOMY.taskFullUntil && hashStr(`lucky:${completion.task_id || completion.id}`) % ECONOMY.surprise.oneIn === 0;
    return { coins, xp, note: notes.join('. '), surprise, wasFocus };
};

/** Reward for a focus session (ANTI-1 minimum, ANTI-4 diminishing). nth = sessions rewarded before it that day. */
export const rewardForFocus = (session, nth) => {
    const F = ECONOMY.focus;
    const minutes = Math.round(Number(session.duration_minutes) || 0);
    if (minutes < F.minMinutes) return null;
    let coins = Math.min(F.maxCoins, Math.floor(minutes / 5) * F.perFiveMinutes);
    if (!Number(session.interrupted) && minutes >= F.fullSessionMinutes) coins += F.fullSessionBonus;
    let xp = Math.min(F.maxXp, minutes);
    let note = '';
    if (nth >= ECONOMY.focusFullSessionsPerDay) { coins = Math.floor(coins / 2); xp = Math.round(xp / 2); note = 'Half reward after 6 sessions'; }
    return { coins, xp, note, minutes };
};

export const rewardForHabit = (kind) => (kind === 'more'
    ? { coins: ECONOMY.habit.more, xp: ECONOMY.habit.xpMore }
    : { coins: ECONOMY.habit.done, xp: ECONOMY.habit.xpDone });

/** Clamp to what is left of the day's cap. */
export const applyCap = (coins, earnedToday) => {
    const left = Math.max(0, ECONOMY.dailyCoinCap - earnedToday);
    const paid = Math.max(0, Math.min(coins, left));
    return { paid, capped: paid < coins };
};

/* ---------- Levels (XP) ---------- */

const LEVEL_XP = [0, 150, 400, 750, 1200, 1800, 2600, 3600, 4800, 6200];
const TITLES = ['Fresh Start', 'Spark', 'Steady Hand', 'Habit Builder', 'Deep Diver', 'Flow Finder', 'Craftsperson', 'Lighthouse', 'North Star', 'Quiet Master'];

export const xpForLevel = (level) => (level <= LEVEL_XP.length ? LEVEL_XP[level - 1] : LEVEL_XP[LEVEL_XP.length - 1] + (level - LEVEL_XP.length) * 1600);
export const titleForLevel = (level) => (level <= TITLES.length ? TITLES[level - 1] : `${TITLES[TITLES.length - 1]} ${toRoman(level - TITLES.length + 1)}`);
const toRoman = (n) => ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n - 1] || String(n);

/** { level, title, xp, into, need, nextTitle, progress } */
export const levelFor = (xp) => {
    let level = 1;
    while (xp >= xpForLevel(level + 1)) level++;
    const base = xpForLevel(level);
    const next = xpForLevel(level + 1);
    return { level, title: titleForLevel(level), xp, into: xp - base, need: next - base, nextTitle: titleForLevel(level + 1), progress: (xp - base) / (next - base) };
};

/* ---------- Badges (collectible cards) ---------- */

/*
 * stats come from utils/rewardStats.js (one pass over real activity, all history, D-25). Each badge is
 * B(id, group, name, how, rarity, stat, target). The emblem is code-drawn: components/momentum/badgeArt*.js,
 * looked up by id. XP only, never coins. Existing ids and stats must never change (unlocked rows reference them).
 */
export const BADGE_GROUPS = ['Focus', 'Tasks', 'Habits', 'Goals', 'Notes and Diary', 'Wellness', 'Consistency', 'Explorer', 'Seasonal'];
const B = (id, group, name, desc, rarity, stat, target) => ({ id, group, name, desc, rarity, stat, target });
export const BADGES = [
    // Focus
    B('first-focus', 'Focus', 'Into the Zone', 'Complete a focus session of 10 minutes or more.', 'common', 'focusSessions', 1),
    B('focus-sessions-10', 'Focus', 'Ten Sittings', 'Complete 10 focus sessions of 10 minutes or more.', 'common', 'focusSessions', 10),
    B('full-pomodoro', 'Focus', 'Full Pomodoro', 'Finish a 25-minute session without stopping early.', 'common', 'fullSessions', 1),
    B('deep-dive', 'Focus', 'Deep Dive', 'Stay in one focus session for 90 minutes.', 'rare', 'longestSession', 90),
    B('long-day', 'Focus', 'Long Afternoon', 'Focus for 3 hours in a single day.', 'rare', 'bestDayFocus', 180),
    B('focus-10h', 'Focus', 'Ten Quiet Hours', 'Focus for 10 hours in total.', 'rare', 'focusMinutes', 600),
    B('focus-50h', 'Focus', 'Fifty Hours Deep', 'Focus for 50 hours in total.', 'epic', 'focusMinutes', 3000),
    B('focus-100h', 'Focus', 'The Hundred', 'Focus for 100 hours in total.', 'legendary', 'focusMinutes', 6000),
    // Tasks
    B('first-step', 'Tasks', 'First Step', 'Finish your first task.', 'common', 'tasksDone', 1),
    B('ten-tasks', 'Tasks', 'Getting Things Done', 'Finish 10 tasks.', 'common', 'tasksDone', 10),
    B('hundred-tasks', 'Tasks', 'Centurion', 'Finish 100 tasks.', 'rare', 'tasksDone', 100),
    B('five-hundred-tasks', 'Tasks', 'Unstoppable', 'Finish 500 tasks.', 'epic', 'tasksDone', 500),
    B('early-bird', 'Tasks', 'Early Bird', 'Finish a task before 9 in the morning.', 'common', 'earlyTasks', 1),
    B('planner', 'Tasks', 'The Planner', 'Pick Today\'s Focus and finish from it on 5 days.', 'common', 'planDays', 5),
    B('big-day', 'Tasks', 'Big Day', 'Finish 8 tasks in a single day.', 'rare', 'bestDayTasks', 8),
    B('time-blocker', 'Tasks', 'Time Blocker', 'Plan 10 tasks onto your calendar.', 'common', 'plannedTasks', 10),
    // Habits
    B('first-habit', 'Habits', 'First Seed', 'Check in a habit for the first time.', 'common', 'habitCheckins', 1),
    B('habit-7', 'Habits', 'One Good Week', 'Keep any habit going for 7 in a row.', 'common', 'bestHabitStreak', 7),
    B('habit-21', 'Habits', 'Taking Root', 'Keep any habit going for 21 in a row.', 'rare', 'bestHabitStreak', 21),
    B('habit-50', 'Habits', 'Fifty Check-ins', 'Check in your habits 50 times.', 'common', 'habitCheckins', 50),
    B('perfect-day', 'Habits', 'Perfect Day', 'Check in every habit due on a day (you need two or more).', 'rare', 'perfectDays', 1),
    B('habit-66', 'Habits', 'Automatic', 'Keep a habit going for 66 in a row: it runs itself now.', 'epic', 'bestHabitStreak', 66),
    // Goals
    B('first-goal', 'Goals', 'Aim Set', 'Set your first goal.', 'common', 'goalsCreated', 1),
    B('step-taker', 'Goals', 'Step by Step', 'Finish 10 goal steps.', 'common', 'stepsDone', 10),
    B('step-day', 'Goals', 'Quick Climb', 'Finish 3 goal steps in a single day.', 'rare', 'bestDaySteps', 3),
    B('steps-50', 'Goals', 'Staircase', 'Finish 50 goal steps.', 'rare', 'stepsDone', 50),
    B('goal-achieved', 'Goals', 'Summit', 'Achieve a goal.', 'rare', 'goalsAchieved', 1),
    B('goals-3', 'Goals', 'Trophy Shelf', 'Achieve 3 goals.', 'epic', 'goalsAchieved', 3),
    // Notes and Diary
    B('first-note', 'Notes and Diary', 'First Note', 'Capture your first note.', 'common', 'notesCount', 1),
    B('notes-25', 'Notes and Diary', 'A Stack of Thoughts', 'Keep 25 notes.', 'common', 'notesCount', 25),
    B('notes-100', 'Notes and Diary', 'Little Library', 'Keep 100 notes.', 'rare', 'notesCount', 100),
    B('sketcher', 'Notes and Diary', 'Doodler', 'Draw a sketch inside a note.', 'common', 'sketches', 1),
    B('diary-first', 'Notes and Diary', 'Open Page', 'Write your first diary entry.', 'common', 'diaryDays', 1),
    B('writer', 'Notes and Diary', 'Dear Diary', 'Write in your diary on 7 days.', 'common', 'diaryDays', 7),
    B('diary-30', 'Notes and Diary', 'Month of Pages', 'Write in your diary on 30 days.', 'rare', 'diaryDays', 30),
    // Wellness
    B('first-breath', 'Wellness', 'First Breath', 'Do your first wellness practice.', 'common', 'wellnessCount', 1),
    B('caretaker', 'Wellness', 'Kind to Yourself', 'Do 10 wellness practices.', 'common', 'wellnessCount', 10),
    B('practice-kinds', 'Wellness', 'Toolkit', 'Try 5 different practices.', 'rare', 'wellnessKinds', 5),
    B('calm-minutes', 'Wellness', 'An Hour of Calm', 'Spend 60 minutes in wellness practices.', 'rare', 'wellnessMinutes', 60),
    B('practice-50', 'Wellness', 'Warm Heart', 'Do 50 wellness practices.', 'epic', 'wellnessCount', 50),
    // Consistency
    B('show-7', 'Consistency', 'Showing Up', 'Show up 7 days in a row.', 'rare', 'bestShowUpStreak', 7),
    B('closer', 'Consistency', 'Clean Close', 'Close your day 5 times.', 'common', 'closedDays', 5),
    B('active-30', 'Consistency', 'Thirty Days In', 'Show up on 30 days, in any order.', 'common', 'activeDayCount', 30),
    B('full-week', 'Consistency', 'Full Week', 'Show up on all 7 days of one week.', 'rare', 'fullWeeks', 1),
    B('comeback', 'Consistency', 'Welcome Back', 'Come back after a break. Starting again is a skill.', 'rare', 'comebacks', 1),
    B('show-30', 'Consistency', 'A Month of Momentum', 'Show up 30 days in a row.', 'epic', 'bestShowUpStreak', 30),
    B('show-100', 'Consistency', 'Hundred Days', 'Show up 100 days in a row.', 'legendary', 'bestShowUpStreak', 100),
    // Explorer
    B('explorer-3', 'Explorer', 'Curious', 'Try 3 sections of the app.', 'common', 'sectionsTried', 3),
    B('green-thumb', 'Explorer', 'Green Thumb', 'Plant a seed in your garden.', 'common', 'plantsPlanted', 1),
    B('explorer-6', 'Explorer', 'Wayfinder', 'Try 6 sections of the app.', 'rare', 'sectionsTried', 6),
    B('explorer-all', 'Explorer', 'Whole World', 'Try all 9 sections: tasks, focus, habits, goals, notes, diary, wellness, calendar and your cozy places.', 'epic', 'sectionsTried', 9),
    // Seasonal
    B('strong-start', 'Seasonal', 'Strong Start', 'Show up on 5 of your first 7 days.', 'common', 'firstWeekDays', 5),
    B('december-show', 'Seasonal', 'Winter Glow', 'Show up on 10 days in December.', 'rare', 'decemberDays', 10),
    B('december-focus', 'Seasonal', 'Fireside Focus', 'Focus for 5 hours in December.', 'rare', 'decemberFocus', 300),
    B('new-year', 'Seasonal', 'Fresh Page', 'Show up on New Year\'s Day.', 'rare', 'newYearDay', 1),
];

export const RARITY = {
    common: { label: 'Common', order: 0 },
    rare: { label: 'Rare', order: 1 },
    epic: { label: 'Epic', order: 2 },
    legendary: { label: 'Legendary', order: 3 },
};

export const BADGE_BY_ID = Object.fromEntries(BADGES.map(b => [b.id, b]));

export const badgeProgress = (badge, stats) => {
    const v = Number(stats?.[badge.stat]) || 0;
    return { value: Math.min(v, badge.target), target: badge.target, done: v >= badge.target, ratio: Math.min(1, v / badge.target) };
};

/** Locked badges closest to done, nearest first: [{ badge, p }]. Skips collected ones. */
export const nextUp = (collected, stats, n = 3) => BADGES
    .filter(b => !collected[b.id])
    .map(b => ({ badge: b, p: badgeProgress(b, stats) }))
    .sort((a, b) => b.p.ratio - a.p.ratio || RARITY[a.badge.rarity].order - RARITY[b.badge.rarity].order)
    .slice(0, n);

/* ---------- Quests ---------- */

/*
 * today / week stats come from utils/rewardStats.js (real activity tables only). Quest keys are `${id}@${date}`
 * and `${id}@${week}`; never rename an id, claimed quests in the ledger point at it.
 * theme: one quest per theme in a day, so the three are never all about the same thing. icon: a lucide name for the card.
 * needs: a cap flag that must be true or the quest can't be done (e.g. no habits yet).
 */
const Q = (id, theme, icon, title, stat, target, needs) => ({ id, theme, icon, title, stat, target, ...(needs ? { needs } : {}) });
export const DAILY_POOL = [
    Q('tasks3', 'tasks', 'CheckCircle', 'Finish 3 tasks', 'tasksDone', 3),
    Q('tasks5', 'tasks', 'ListChecks', 'Finish 5 tasks', 'tasksDone', 5),
    Q('hightask', 'tasks', 'Flag', 'Finish a high-priority task', 'highTasksDone', 1),
    Q('focustask', 'tasks', 'Target', 'Finish a task from Today\'s Focus', 'focusTaskDone', 1),
    Q('focus25', 'focus', 'Timer', 'Focus for 25 minutes', 'focusMinutes', 25),
    Q('focus50', 'focus', 'Hourglass', 'Focus for 50 minutes', 'focusMinutes', 50),
    Q('session25', 'focus', 'Timer', 'Do one 25-minute focus session', 'longestSession', 25),
    Q('sessions2', 'focus', 'Repeat', 'Do two focus sessions of 25+ minutes', 'fullSessions', 2),
    Q('earlyfocus', 'focus', 'Sunrise', 'Start a focus session before 10 am', 'earlySessions', 1),
    Q('habits2', 'habits', 'Repeat', 'Check in 2 habits', 'habitsChecked', 2, 'habits2'),
    Q('allhabits', 'habits', 'Sprout', 'Check in every habit due today', 'habitsAllDone', 1, 'habits1'),
    Q('wellness1', 'calm', 'Leaf', 'Do one wellness practice', 'wellness', 1),
    Q('wellness2', 'calm', 'Flower2', 'Do two wellness practices', 'wellness', 2),
    Q('breakafter', 'calm', 'Coffee', 'Take a real break after a focus session', 'breakAfter', 1),
    Q('diary1', 'reflect', 'BookOpen', 'Write in your diary', 'diary', 1),
    Q('notes3', 'reflect', 'StickyNote', 'Capture three notes', 'notesToday', 3),
    Q('plan3', 'plan', 'ListTodo', 'Pick 3 things for today', 'planned', 3),
    Q('closeday', 'plan', 'Moon', 'Close your day: plan tomorrow', 'closedToday', 1),
    Q('calendar1', 'plan', 'CalendarPlus', 'Add something to your calendar', 'eventsToday', 1),
    Q('step1', 'goals', 'Mountain', 'Move a goal step to done', 'stepsToday', 1, 'goalsOpen'),
];
export const WEEKLY_POOL = [
    Q('w-focus5h', 'focus', 'Timer', 'Focus for 5 hours this week', 'focusMinutes', 300),
    Q('w-focus10h', 'focus', 'Hourglass', 'Focus for 10 hours this week', 'focusMinutes', 600),
    Q('w-show5', 'consistency', 'Flame', 'Show up on 5 days this week', 'showUpDays', 5),
    Q('w-tasks15', 'tasks', 'CheckCircle', 'Finish 15 tasks this week', 'tasksDone', 15),
    Q('w-habits12', 'habits', 'Repeat', 'Make 12 habit check-ins this week', 'habitsChecked', 12, 'habits2'),
    Q('w-perfect3', 'habits', 'Sprout', 'Have 3 perfect habit days this week', 'perfectDays', 3, 'habits2'),
    Q('w-steps3', 'goals', 'Mountain', 'Finish 3 goal steps this week', 'stepsDone', 3, 'goalsOpen'),
    Q('w-calm5', 'calm', 'Leaf', 'Do 5 wellness practices this week', 'wellness', 5),
    Q('w-diary4', 'reflect', 'BookOpen', 'Write in your diary on 4 days this week', 'diaryDays', 4),
];

/** Shuffle by a seed (stable: the same date always gives the same order). */
const seeded = (list, seed) => list.map(q => ({ q, k: hashStr(`${seed}:${q.id}`) })).sort((a, b) => a.k - b.k || (a.q.id < b.q.id ? -1 : 1)).map(x => x.q);
/** First n of an already shuffled list, one per theme while there are enough themes. */
const takeByTheme = (list, n) => {
    const out = [];
    for (const q of list) if (out.length < n && !out.some(x => x.theme === q.theme)) out.push(q);
    for (const q of list) if (out.length < n && !out.includes(q)) out.push(q);
    return out;
};
const prevDate = (date) => { const d = new Date(date); d.setDate(d.getDate() - 1); return d; };
const pickDaily = (pool, date, avoid = []) => {
    const rest = pool.filter(q => !avoid.includes(q.id));
    return takeByTheme(seeded(rest.length >= 8 ? rest : pool, dayKey(date)), 3);
};

/**
 * Three daily quests, the same all day (seeded by the date). caps: { habits1, habits2, goalsOpen }.
 * Yesterday's three are left out, and the set is never the same as yesterday's shown set.
 */
export const dailyQuests = (date, caps = {}) => {
    const pool = DAILY_POOL.filter(q => !q.needs || caps[q.needs]);
    const yesterday = prevDate(date);
    const lastRaw = pickDaily(pool, yesterday).map(q => q.id);
    let picked = pickDaily(pool, date, lastRaw);
    const shown = pickDaily(pool, yesterday, pickDaily(pool, prevDate(yesterday)).map(q => q.id)).map(q => q.id);
    const same = (a, b) => a.length === b.length && a.every(id => b.includes(id));
    if (same(picked.map(q => q.id), shown)) picked = pickDaily(pool, date, [...lastRaw, picked[0].id]);
    return picked.map(q => ({ ...q, kind: 'daily', key: `${q.id}@${dayKey(date)}`, ...ECONOMY.quest.daily }));
};

/** The week's missions: one or two (decided by the week), never two of the same theme. */
export const weeklyQuests = (date, caps = {}) => {
    const pool = WEEKLY_POOL.filter(q => !q.needs || caps[q.needs]);
    const wk = weekKey(date);
    const n = hashStr(`count:${wk}`) % 2 === 0 ? 1 : 2;
    return takeByTheme(seeded(pool, wk), n).map(q => ({ ...q, kind: 'weekly', key: `${q.id}@${wk}`, ...ECONOMY.quest.weekly }));
};
/** The first mission (kept for callers that want just one). */
export const weeklyQuest = (date, caps = {}) => weeklyQuests(date, caps)[0];

/* ---------- Show-up streak with freezes (STREAK-1/2) ---------- */

/**
 * Walk back from today. A day counts if active, or if frozen. Today never breaks the streak.
 * Returns { streak, gapDays (missed days right before the latest active day), lastActive }.
 */
export const showUpStreak = (activeDays, frozenDays, today = new Date()) => {
    const active = new Set(activeDays);
    const frozen = new Set(frozenDays);
    let streak = 0;
    const d = new Date(today);
    d.setHours(12, 0, 0, 0);
    if (!active.has(dayKey(d))) d.setDate(d.getDate() - 1); // today still open
    for (let i = 0; i < 2000; i++) {
        const k = dayKey(d);
        if (active.has(k)) streak++;
        else if (!frozen.has(k)) break;
        d.setDate(d.getDate() - 1);
    }
    return streak;
};

/** Longest run ever (frozen days bridge but do not count). */
export const bestStreak = (activeDays, frozenDays) => {
    const days = [...new Set([...activeDays, ...frozenDays])].sort();
    const active = new Set(activeDays);
    let best = 0;
    let run = 0;
    let prev = null;
    for (const k of days) {
        const cur = new Date(`${k}T12:00:00`);
        if (prev && Math.round((cur - prev) / 86400000) === 1) run += active.has(k) ? 1 : 0;
        else run = active.has(k) ? 1 : 0;
        best = Math.max(best, run);
        prev = cur;
    }
    return best;
};

/* ---------- Reward timeline catalog (MOM-1, MOM-4) ---------- */

export const CATALOG = [
    { id: 'streak-freeze', name: 'Streak freeze', price: ECONOMY.freeze.price, emoji: '🧊', where: 'Momentum', available: true, desc: 'Covers one missed day so your show-up streak survives.' },
    { id: 'garden-sunflower', name: 'Sunflower seeds', price: 30, emoji: '🌻', where: 'Cozy garden', available: true, garden: true, kind: 'seed', species: 'sunflower', desc: `A pack of ${SEED_PACK} seeds. Your first flowers.` },
    { id: 'room-plant', name: 'Potted monstera', price: 40, emoji: '🪴', where: 'Cozy room', available: true, room: true, desc: 'A plant for the corner.' },
    { id: 'stickers-cats', name: 'Cozy cats stickers', price: 60, emoji: '🐱', where: 'Diary stickers', desc: '12 stickers for your diary.' },
    { id: 'room-lamp', name: 'Reading lamp', price: 70, emoji: '💡', where: 'Cozy room', available: true, room: true, desc: 'Warm light for evenings.' },
    { id: 'garden-lavender', name: 'Lavender patch', price: 80, emoji: '💜', where: 'Cozy garden', available: true, garden: true, kind: 'seed', species: 'lavender', desc: `A pack of ${SEED_PACK} seeds. Calm purple rows.` },
    { id: 'stickers-space', name: 'Night sky stickers', price: 90, emoji: '🌌', where: 'Diary stickers', desc: 'Stars, moons and planets.' },
    { id: 'room-bookshelf', name: 'Bookshelf', price: 150, emoji: '📚', where: 'Cozy room', available: true, room: true, desc: 'Room for the books you finish.' },
    { id: 'room-window', name: 'Window seat', price: 260, emoji: '🪟', where: 'Cozy room', available: true, room: true, desc: 'A spot to sit and think.' },
    { id: 'garden-fence', name: 'Wooden fence', price: 300, emoji: '🪵', where: 'Virtual garden', desc: 'Frames your field.' },
    { id: 'garden-sprinkler', name: 'Automatic watering', price: 450, emoji: '💦', where: 'Virtual garden', desc: 'Your plants water themselves.' },
    { id: 'room-second', name: 'A second room', price: 900, emoji: '🚪', where: 'Cozy room', available: true, room: true, desc: 'Your room grows into a house.' },
    { id: 'garden-farmhouse', name: 'Farmhouse', price: 1200, emoji: '🏡', where: 'Virtual garden', desc: 'The heart of your garden.' },
];

/** Any buyable thing: the timeline catalog, every cozy room item and every garden seed or land patch. */
export const findItem = (id) => CATALOG.find(i => i.id === id)
    || (() => { const r = SHOP_ITEMS.find(i => i.id === id); return r ? { id: r.id, name: r.name, price: r.price, emoji: r.emoji, where: 'Cozy room', available: true, room: true, desc: r.desc } : null; })()
    || (() => { const g = GARDEN_BUYABLES.find(i => i.id === id); return g ? { ...g, where: 'Cozy garden', garden: true } : null; })();

/** Days to afford at a daily pace (null when pace is 0). */
export const daysToAfford = (price, balance, pacePerDay) => {
    const left = price - balance;
    if (left <= 0) return 0;
    if (!pacePerDay) return null;
    return Math.ceil(left / pacePerDay);
};

/**
 * Goal-gradient chip for a place: the cheapest item you can't afford yet.
 * Returns { item, ratio (0..1 of its price in your pocket), days } or null when everything is in reach.
 */
export const nextGoal = (items, balance, pace) => {
    const next = items.filter(i => i.price > balance).sort((a, b) => a.price - b.price)[0];
    if (!next) return null;
    return { item: next, ratio: Math.max(0, Math.min(1, balance / next.price)), days: daysToAfford(next.price, balance, pace) };
};
