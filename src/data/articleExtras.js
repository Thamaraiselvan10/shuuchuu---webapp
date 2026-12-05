/*
 * Wellness articles: offline covers, one key takeaway, and one small
 * "Try this today" action (becomes a task or a habit). Keyed by article id.
 */
export const ARTICLE_EXTRAS = {
    1: { emoji: '🎯', colors: ['#4988c4', '#2b5f8f'], takeaway: 'Depth beats busyness: one undistracted block does more than a day of half-attention.', action: { kind: 'task', title: 'Block 60 minutes of deep work, phone in another room' } },
    2: { emoji: '🧘', colors: ['#8b72e8', '#5b47b0'], takeaway: 'A few conscious breaths reset a scattered mind faster than pushing through.', action: { kind: 'habit', title: 'Take 3 slow breaths before opening email', tiny: 'Take 3 slow breaths', cue: 'sit down at my desk' } },
    3: { emoji: '😴', colors: ['#3d4f8f', '#1f2a55'], takeaway: 'Sleep is when the brain files the day. Cutting it costs more focus than it buys time.', action: { kind: 'habit', title: 'Screens off 30 minutes before bed', tiny: 'Put my phone on the charger outside the bedroom', cue: 'brush my teeth' } },
    4: { emoji: '📵', colors: ['#2bb3a8', '#1a7a72'], takeaway: 'Every app you remove from your phone gives back attention you didn\'t know you were spending.', action: { kind: 'task', title: 'Delete or hide one app that steals my attention' } },
    5: { emoji: '🍅', colors: ['#e77b5c', '#b0492f'], takeaway: 'Short focus sprints with real breaks keep energy steady through the day.', action: { kind: 'task', title: 'Do two 25-minute focus sessions with breaks today' } },
    6: { emoji: '🏡', colors: ['#43b86b', '#2a7a46'], takeaway: 'At home, boundaries must be built on purpose: a start ritual and a clear finish line.', action: { kind: 'habit', title: 'End-of-work shutdown ritual', tiny: 'Close the laptop and say "done for today"', cue: 'finish my last task' } },
    7: { emoji: '🥗', colors: ['#e0a23a', '#a6701c'], takeaway: 'Steady energy comes from steady fuel: protein and fiber beat sugar spikes.', action: { kind: 'task', title: 'Prepare a healthy snack for tomorrow' } },
    8: { emoji: '🙅', colors: ['#d9628f', '#9c3d62'], takeaway: 'Every yes is a no to something else. Saying no protects what matters.', action: { kind: 'task', title: 'Decline or postpone one thing that isn\'t a priority' } },
    9: { emoji: '🌅', colors: ['#f2a65a', '#c0663a'], takeaway: 'The first hour sets the tone. Make it yours before the world gets it.', action: { kind: 'habit', title: 'No phone for the first 30 minutes', tiny: 'Leave the phone on the charger until after breakfast', cue: 'wake up' } },
    10: { emoji: '🔋', colors: ['#7d8a9c', '#4c5768'], takeaway: 'Burnout is a signal, not a weakness. Rest is part of the work.', action: { kind: 'task', title: 'Schedule one fully free evening this week' } },
    11: { emoji: '⏱️', colors: ['#4988c4', '#3a6fa3'], takeaway: 'If it takes under two minutes, doing it now is cheaper than remembering it.', action: { kind: 'task', title: 'Clear five tiny tasks that take under 2 minutes' } },
    12: { emoji: '💧', colors: ['#5ea6dd', '#2f6f9f'], takeaway: 'Even mild dehydration dulls focus. Water is the cheapest brain booster.', action: { kind: 'habit', title: 'Drink water', tiny: 'Drink one glass of water', cue: 'wake up' } },
    13: { emoji: '✍️', colors: ['#b7773a', '#7d4d22'], takeaway: 'Writing a worry down moves it from your head to the page, where you can deal with it.', action: { kind: 'task', title: 'Write three lines in my Diary tonight' } },
    14: { emoji: '🏃', colors: ['#43b86b', '#25784a'], takeaway: 'Movement is a focus tool: even a 10-minute walk sharpens the next hour.', action: { kind: 'habit', title: 'Walk after lunch', tiny: 'Walk to the end of the street', cue: 'finish lunch' } },
    15: { emoji: '🪴', colors: ['#2bb3a8', '#1b7d75'], takeaway: 'Your space nudges your behavior. Make the right thing the easy thing.', action: { kind: 'task', title: 'Clear my desk of everything I don\'t need today' } },
    16: { emoji: '☕', colors: ['#c58b5a', '#8a5a34'], takeaway: 'Breaks aren\'t lost time. They\'re how attention refills.', action: { kind: 'task', title: 'Take a real 10-minute break away from screens' } },
    17: { emoji: '📚', colors: ['#8b72e8', '#6550c0'], takeaway: 'Reading a little every day trains the long attention span the internet wears down.', action: { kind: 'habit', title: 'Read', tiny: 'Read 1 page', cue: 'get into bed' } },
    18: { emoji: '🎧', colors: ['#e77b5c', '#a44f36'], takeaway: 'The right sound can block distraction. Familiar, wordless music works best.', action: { kind: 'task', title: 'Make a 1-hour focus playlist without lyrics' } },
    19: { emoji: '🗺️', colors: ['#4988c4', '#6a8fd0'], takeaway: 'A goal without a first step is a wish. Make the next action small and scheduled.', action: { kind: 'task', title: 'Write the very next step for my biggest goal' } },
    20: { emoji: '🙏', colors: ['#e0a23a', '#c97a3a'], takeaway: 'Noticing three good things trains your attention toward what is working.', action: { kind: 'habit', title: 'Three good things', tiny: 'Write one good thing from today', cue: 'get into bed' } },
};

export const extrasFor = (id) => ARTICLE_EXTRAS[id] || { emoji: '📖', colors: ['#4988c4', '#2b5f8f'], takeaway: '', action: null };

/** Minutes from "8 min read". */
export const readMinutes = (a) => parseInt(String(a?.readTime || '5'), 10) || 5;
