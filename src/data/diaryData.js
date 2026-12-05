/* Diary content: moods, feelings, tags, prompts, starter stickers, formats. */

export const MOODS = [
    { score: 1, emoji: '😞', label: 'Awful', color: '#7b83d9' },
    { score: 2, emoji: '🙁', label: 'Low', color: '#5ea6dd' },
    { score: 3, emoji: '😐', label: 'Okay', color: '#9aa3b2' },
    { score: 4, emoji: '🙂', label: 'Good', color: '#6cc98a' },
    { score: 5, emoji: '😄', label: 'Great', color: '#f2bf4b' },
];
export const moodOf = (score) => MOODS.find(m => m.score === Math.round(score)) || null;

// Naming the exact feeling (affect labeling) helps more than "good/bad".
export const EMOTIONS = {
    pleasant: ['grateful', 'calm', 'content', 'proud', 'excited', 'hopeful', 'loved', 'inspired', 'relieved', 'playful', 'confident', 'peaceful'],
    unpleasant: ['anxious', 'stressed', 'sad', 'lonely', 'angry', 'tired', 'overwhelmed', 'frustrated', 'bored', 'guilty', 'jealous', 'insecure'],
};

export const TAGS = ['sleep', 'work', 'study', 'exercise', 'friends', 'family', 'partner', 'health', 'weather', 'food', 'hobby', 'rest', 'nature', 'money'];

export const FORMATS = [
    { id: 'free', emoji: '✍️', label: 'Free write', hint: 'Whatever is on your mind' },
    { id: 'prompt', emoji: '💭', label: 'Daily prompt', hint: 'One question to start you off' },
    { id: 'gratitude', emoji: '🙏', label: 'Gratitude', hint: 'Three good things, and why' },
    { id: 'evening', emoji: '🌙', label: 'Evening review', hint: 'Went well · learned · tomorrow' },
    { id: 'checkin', emoji: '⚡', label: 'Quick check-in', hint: '10 seconds: mood and a few words' },
];

export const TEMPLATES = {
    free: '',
    prompt: '',
    gratitude: '<h3>Three good things</h3><p><strong>1.</strong>&nbsp;</p><p><em>Why it happened:</em>&nbsp;</p><p><strong>2.</strong>&nbsp;</p><p><em>Why it happened:</em>&nbsp;</p><p><strong>3.</strong>&nbsp;</p><p><em>Why it happened:</em>&nbsp;</p>',
    evening: '<h3>What went well</h3><p></p><h3>What I learned</h3><p></p><h3>One thing for tomorrow</h3><p></p>',
    checkin: '',
};

export const PROMPTS = [
    'What surprised you today?',
    'What is one thing you want to remember about today?',
    'What gave you energy today, and what drained it?',
    'Who made your day a little better, and how?',
    'What are you looking forward to this week?',
    'What did you handle better than you expected?',
    'What is something you are worried about? What is one small thing you can do about it?',
    'Describe a moment today when you felt calm.',
    'What would make tomorrow a good day?',
    'What did you learn about yourself recently?',
    'What is a small win from today?',
    'What are you avoiding right now? Why?',
    'If today had a title, what would it be?',
    'What is something kind you did for someone, or someone did for you?',
    'What is taking up most of your head space lately?',
    'What would you tell a friend who had the day you had?',
    'What made you laugh recently?',
    'What do you need more of right now? Less of?',
    'What is one habit that is helping you? One that is not?',
    'Describe a place where you feel most like yourself.',
    'What are you proud of this month?',
    'What is a decision you are glad you made?',
    'What is something you are curious about lately?',
    'Write about a challenge you are facing as if you were advising yourself.',
    'What does a good evening look like for you?',
    'What did you notice today that you usually miss?',
    'Which feeling showed up most today? Where did you feel it in your body?',
    'What is something you would like to let go of?',
    'What is one thing you can forgive yourself for?',
    'What made today different from yesterday?',
    'What are three things you can see, hear, and feel right now?',
    'What is one thing you would like to try before the year ends?',
    'Who do you want to spend more time with? What stops you?',
    'What did your body need today? Did it get it?',
    'What is a memory that always makes you smile?',
    'What would you do this weekend if nothing was required of you?',
    'Which of your values showed up in what you did today?',
    'What is the kindest thing you could do for yourself tomorrow?',
    'What is something that went wrong, and what did it teach you?',
    'What are you grateful for that you usually take for granted?',
];

/** Prompt for a date, shifted by `shuffle` presses. */
export const promptFor = (day, shuffle = 0) => {
    const seed = String(day).split('-').reduce((s, x) => s * 31 + Number(x), 17);
    return PROMPTS[(seed + shuffle * 7) % PROMPTS.length];
};

// Free starter pack (DIARY-4). Emoji rendered as die-cut stickers.
export const STARTER_STICKERS = ['🌸', '🌈', '⭐', '☕', '📚', '🎧', '🌙', '☀️', '🍀', '💖', '🔥', '🎉', '🐱', '🐶', '🍰', '🌊', '🏔️', '✈️', '🎨', '💪'];
