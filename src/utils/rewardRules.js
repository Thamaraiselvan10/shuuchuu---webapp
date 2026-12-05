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
 * stats (from rewardService.collectStats):
 * tasksDone, focusSessions, focusMinutes, longestSession, bestHabitStreak, showUpStreak, bestShowUpStreak,
 * planDays, closedDays, goalsAchieved, stepsDone, diaryDays, wellnessCount, comebacks, earlyTasks
 */
const B = (id, name, desc, rarity, art, stat, target) => ({ id, name, desc, rarity, art, stat, target });
export const BADGES = [
    B('first-step', 'First Step', 'Finish your first task.', 'common', '👣', 'tasksDone', 1),
    B('ten-tasks', 'Getting Things Done', 'Finish 10 tasks.', 'common', '✅', 'tasksDone', 10),
    B('hundred-tasks', 'Centurion', 'Finish 100 tasks.', 'rare', '🏛️', 'tasksDone', 100),
    B('five-hundred-tasks', 'Unstoppable', 'Finish 500 tasks.', 'epic', '🚂', 'tasksDone', 500),
    B('first-focus', 'Into the Zone', 'Complete a focus session of 10 minutes or more.', 'common', '🎧', 'focusSessions', 1),
    B('deep-dive', 'Deep Dive', 'Stay in one focus session for 90 minutes.', 'rare', '🤿', 'longestSession', 90),
    B('focus-10h', 'Ten Quiet Hours', 'Focus for 10 hours in total.', 'rare', '⏳', 'focusMinutes', 600),
    B('focus-50h', 'Fifty Hours Deep', 'Focus for 50 hours in total.', 'epic', '🌊', 'focusMinutes', 3000),
    B('focus-100h', 'The Hundred', 'Focus for 100 hours in total.', 'legendary', '🗻', 'focusMinutes', 6000),
    B('habit-7', 'One Good Week', 'Keep any habit going for 7 in a row.', 'common', '🌱', 'bestHabitStreak', 7),
    B('habit-21', 'Taking Root', 'Keep any habit going for 21 in a row.', 'rare', '🌿', 'bestHabitStreak', 21),
    B('habit-66', 'Automatic', 'Keep a habit going for 66 in a row: it runs itself now.', 'epic', '🌳', 'bestHabitStreak', 66),
    B('show-7', 'Showing Up', 'Show up 7 days in a row.', 'rare', '🔥', 'bestShowUpStreak', 7),
    B('show-30', 'A Month of Momentum', 'Show up 30 days in a row.', 'epic', '🌙', 'bestShowUpStreak', 30),
    B('show-100', 'Hundred Days', 'Show up 100 days in a row.', 'legendary', '☀️', 'bestShowUpStreak', 100),
    B('planner', 'The Planner', 'Pick Today\'s Focus and finish from it on 5 days.', 'common', '🗺️', 'planDays', 5),
    B('closer', 'Clean Close', 'Close your day 5 times.', 'common', '🌇', 'closedDays', 5),
    B('early-bird', 'Early Bird', 'Finish a task before 9 in the morning.', 'common', '🐦', 'earlyTasks', 1),
    B('step-taker', 'Step by Step', 'Finish 10 goal steps.', 'common', '🪜', 'stepsDone', 10),
    B('goal-achieved', 'Summit', 'Achieve a goal.', 'rare', '🏔️', 'goalsAchieved', 1),
    B('writer', 'Dear Diary', 'Write in your diary on 7 days.', 'common', '📖', 'diaryDays', 7),
    B('caretaker', 'Kind to Yourself', 'Do 10 wellness practices.', 'common', '🫖', 'wellnessCount', 10),
    B('comeback', 'Welcome Back', 'Come back after a break. Starting again is a skill.', 'rare', '🌅', 'comebacks', 1),
];

export const RARITY = {
    common: { label: 'Common', order: 0 },
    rare: { label: 'Rare', order: 1 },
    epic: { label: 'Epic', order: 2 },
    legendary: { label: 'Legendary', order: 3 },
};

export const badgeProgress = (badge, stats) => {
    const v = Number(stats?.[badge.stat]) || 0;
    return { value: Math.min(v, badge.target), target: badge.target, done: v >= badge.target, ratio: Math.min(1, v / badge.target) };
};

/* ---------- Quests ---------- */

/*
 * today stats: tasksDone, focusMinutes, longestSession, habitsChecked, focusTaskDone, wellness, diary, planned
 * week stats: focusMinutes, showUpDays, tasksDone, habitsChecked
 */
const DAILY_POOL = [
    { id: 'tasks3', title: 'Finish 3 tasks', stat: 'tasksDone', target: 3 },
    { id: 'focus50', title: 'Focus for 50 minutes', stat: 'focusMinutes', target: 50 },
    { id: 'habits2', title: 'Check in 2 habits', stat: 'habitsChecked', target: 2, needs: 'habits2' },
    { id: 'focustask', title: 'Finish a task from Today\'s Focus', stat: 'focusTaskDone', target: 1 },
    { id: 'session25', title: 'Do one 25-minute focus session', stat: 'longestSession', target: 25 },
    { id: 'wellness1', title: 'Do one wellness practice', stat: 'wellness', target: 1 },
    { id: 'diary1', title: 'Write in your diary', stat: 'diary', target: 1 },
    { id: 'plan3', title: 'Pick 3 things for today', stat: 'planned', target: 3 },
];
const WEEKLY_POOL = [
    { id: 'w-focus5h', title: 'Focus for 5 hours this week', stat: 'focusMinutes', target: 300 },
    { id: 'w-show5', title: 'Show up on 5 days this week', stat: 'showUpDays', target: 5 },
    { id: 'w-tasks15', title: 'Finish 15 tasks this week', stat: 'tasksDone', target: 15 },
    { id: 'w-habits12', title: 'Make 12 habit check-ins this week', stat: 'habitsChecked', target: 12, needs: 'habits2' },
];

/** Three daily quests, the same all day (seeded by the date). caps: { habits2: bool } */
export const dailyQuests = (date, caps = {}) => {
    const pool = DAILY_POOL.filter(q => !q.needs || caps[q.needs]);
    const seed = hashStr(dayKey(date));
    const picked = [];
    const list = [...pool];
    for (let i = 0; i < 3 && list.length; i++) picked.push(list.splice((seed >>> (i * 5)) % list.length, 1)[0]);
    return picked.map(q => ({ ...q, kind: 'daily', key: `${q.id}@${dayKey(date)}`, ...ECONOMY.quest.daily }));
};

export const weeklyQuest = (date, caps = {}) => {
    const pool = WEEKLY_POOL.filter(q => !q.needs || caps[q.needs]);
    const q = pool[hashStr(weekKey(date)) % pool.length];
    return { ...q, kind: 'weekly', key: `${q.id}@${weekKey(date)}`, ...ECONOMY.quest.weekly };
};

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
