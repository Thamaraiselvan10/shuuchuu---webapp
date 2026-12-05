/*
 * Starter habits and replacement ideas (offline). Used by the habit builder.
 * Every habit has a two-minute version and a suggested cue.
 */

/*
 * Identity chips (HABIT-7): "I'm becoming someone who...". Grouped; `words` are what the habit being
 * built is matched against so the most relevant chips come first (see identitySuggestions).
 */
export const IDENTITY_CHIPS = [
    { text: 'moves every day', group: 'Body', words: 'exercise workout run walk gym stretch yoga move body sport steps outside' },
    { text: 'sleeps well', group: 'Body', words: 'sleep bed wind down night rest nap screens phone light daylight sun morning' },
    { text: 'eats real food', group: 'Body', words: 'eat food vegetable fruit meal cook snack diet sugar junk' },
    { text: 'drinks enough water', group: 'Body', words: 'water drink hydrate glass' },
    { text: 'stays calm under pressure', group: 'Mind', words: 'meditate calm breath breathe stress anxiety mindful relax pause' },
    { text: 'reads every day', group: 'Mind', words: 'read book page article' },
    { text: 'takes time to reflect', group: 'Mind', words: 'journal reflect gratitude think review diary thankful' },
    { text: 'does deep work', group: 'Work and learning', words: 'deep work focus project code write study career' },
    { text: 'learns something new', group: 'Work and learning', words: 'learn language lesson course skill study practice' },
    { text: 'finishes what they start', group: 'Work and learning', words: 'finish complete project task procrastinate habit' },
    { text: 'plans their day', group: 'Work and learning', words: 'plan tomorrow schedule list priorities' },
    { text: 'keeps a tidy space', group: 'Home and money', words: 'tidy clean declutter laundry dishes room desk' },
    { text: 'is good with money', group: 'Home and money', words: 'money spend spending save budget finance invest' },
    { text: 'stays in touch with people', group: 'People', words: 'call message friend reach out text people social' },
    { text: 'is kind to themselves', group: 'People', words: 'kind rest break self care gentle mindful forgive' },
    { text: 'shows up for family', group: 'People', words: 'family parents mom dad call kids sibling home' },
    { text: 'makes something every day', group: 'Creative', words: 'create draw paint music guitar piano art craft design build' },
    { text: 'writes regularly', group: 'Creative', words: 'write journal blog story poem words sentence' },
];

// What shows first when nothing about the habit is known yet.
const DEFAULT_CHIPS = ['reads every day', 'moves every day', 'sleeps well', 'stays calm under pressure', 'learns something new', 'does deep work', 'plans their day', 'is kind to themselves'];

// Flat list (kept for older callers)
export const IDENTITIES = IDENTITY_CHIPS.map(c => c.text);

const STOP = new Set(['the', 'and', 'for', 'one', 'get', 'step', 'with', 'minute', 'minutes', 'day', 'every', 'something', 'my', 'spend']);
const tokens = (str) => String(str || '').toLowerCase().split(/[^a-z]+/).filter(w => w.length > 2 && !STOP.has(w));
// "reading" matches "read": same word, or one starts with the other (at least 4 letters shared)
const sameStem = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)));

/**
 * The identity chips for the habit being built: { top: 6-8 best matches first, more: the rest }.
 * `context` is the habit's name and tiny version (and anything else typed). The order depends only on that,
 * so chips never jump around when one is picked.
 */
export const identitySuggestions = (context = '') => {
    const words = tokens(context);
    const scored = IDENTITY_CHIPS.map((c, i) => {
        const hay = new Set(tokens(c.words + ' ' + c.text));
        const hits = words.filter(w => [...hay].some(h => sameStem(w, h))).length;
        return { c, i, hits };
    });
    const matched = scored.filter(x => x.hits > 0).sort((a, b) => b.hits - a.hits || a.i - b.i).map(x => x.c.text);
    const top = [...matched];
    for (const d of DEFAULT_CHIPS) { if (top.length >= 8) break; if (!top.includes(d)) top.push(d); }
    const shown = top.slice(0, 8);
    return { top: shown, more: IDENTITIES.filter(t => !shown.includes(t)), matched: matched.length };
};

export const ANCHORS = [
    'wake up',
    'pour my morning coffee',
    'brush my teeth',
    'have breakfast',
    'sit down at my desk',
    'finish lunch',
    'get home',
    'finish dinner',
    'get into bed',
];

export const LIBRARY = [
    { emoji: '📚', color: 'blue', title: 'Read', tiny: 'Read 1 page', full: 'Read for 20 minutes', identity: 'reads every day', cue: 'get into bed', time: 'evening' },
    { emoji: '🧘', color: 'violet', title: 'Meditate', tiny: 'Take 3 slow breaths', full: 'Meditate for 10 minutes', identity: 'stays calm under pressure', cue: 'wake up', time: 'morning' },
    { emoji: '💧', color: 'teal', title: 'Drink water', tiny: 'Drink one glass of water', full: 'Drink 8 glasses today', identity: 'drinks enough water', cue: 'wake up', time: 'morning' },
    { emoji: '🏃', color: 'green', title: 'Exercise', tiny: 'Put on my workout clothes', full: 'Work out for 30 minutes', identity: 'moves every day', cue: 'get home', time: 'evening' },
    { emoji: '🚶', color: 'green', title: 'Walk', tiny: 'Walk to the end of the street', full: 'Walk for 20 minutes', identity: 'moves every day', cue: 'finish lunch', time: 'afternoon' },
    { emoji: '☀️', color: 'amber', title: 'Get morning light', tiny: 'Step outside for one minute', full: 'Spend 10 minutes in daylight', identity: 'sleeps well', cue: 'pour my morning coffee', time: 'morning' },
    { emoji: '🥗', color: 'green', title: 'Eat a vegetable', tiny: 'Add one vegetable to a meal', full: 'Fill half my plate with vegetables', identity: 'eats real food', cue: 'have breakfast', time: 'afternoon' },
    { emoji: '😴', color: 'violet', title: 'Wind down', tiny: 'Put my phone on the charger outside the bedroom', full: 'Screens off 1 hour before bed', identity: 'sleeps well', cue: 'brush my teeth', time: 'evening' },
    { emoji: '📵', color: 'slate', title: 'No phone for 30 minutes', tiny: 'Leave my phone in another room while I get ready', full: 'No phone for the first 30 minutes of the day', identity: 'stays calm under pressure', cue: 'wake up', time: 'morning' },
    { emoji: '🗓️', color: 'blue', title: 'Plan tomorrow', tiny: 'Write down the one thing that matters tomorrow', full: 'Plan the next day in 10 minutes', identity: 'plans their day', cue: 'finish dinner', time: 'evening' },
    { emoji: '🎯', color: 'coral', title: 'Deep work block', tiny: 'Work on one thing for 10 minutes', full: 'One 50-minute block with no interruptions', identity: 'does deep work', cue: 'sit down at my desk', time: 'morning' },
    { emoji: '🎓', color: 'rose', title: 'Learn a skill', tiny: 'Learn one new thing for 2 minutes', full: 'Practice for 20 minutes', identity: 'learns something new', cue: 'pour my morning coffee', time: 'morning' },
    { emoji: '🙏', color: 'amber', title: 'Gratitude', tiny: 'Write one thing I am grateful for', full: 'Write three things that went well today', identity: 'takes time to reflect', cue: 'get into bed', time: 'evening' },
    { emoji: '✍️', color: 'amber', title: 'Journal', tiny: 'Write one sentence', full: 'Write a page', identity: 'writes regularly', cue: 'finish dinner', time: 'evening' },
    { emoji: '🧹', color: 'slate', title: 'Tidy up', tiny: 'Put away one thing', full: 'Tidy for 10 minutes', identity: 'keeps a tidy space', cue: 'finish dinner', time: 'evening' },
    { emoji: '💰', color: 'amber', title: 'Track spending', tiny: 'Write down today’s spending', full: 'Review my budget', identity: 'is good with money', cue: 'get into bed', time: 'evening' },
    { emoji: '📞', color: 'rose', title: 'Reach out', tiny: 'Send one message to a friend', full: 'Call someone I care about', identity: 'stays in touch with people', cue: 'finish lunch', time: 'afternoon' },
    { emoji: '👨‍👩‍👧', color: 'coral', title: 'Call family', tiny: 'Send a message to someone in my family', full: 'Call a family member for 10 minutes', identity: 'shows up for family', cue: 'finish dinner', time: 'evening' },
    { emoji: '🌿', color: 'teal', title: 'Take a mindful break', tiny: 'Look out of a window for one minute', full: 'Step away for 5 minutes with no screen', identity: 'is kind to themselves', cue: 'finish lunch', time: 'afternoon' },
];

/*
 * Break-a-bad-habit (D-10): the urge becomes the cue for a good replacement.
 * Matched by keywords in what the user types; GENERIC is the fallback.
 */
export const REPLACEMENTS = [
    { match: /doom|night scroll|scroll.*(night|bed)|bed.*(scroll|phone)/i, ideas: ['Charge my phone outside the bedroom', 'Read 1 page in bed', 'Write tomorrow\'s one thing', 'Take 3 slow breaths'] },
    { match: /skip.*meal|skipping|forget.*(eat|lunch|breakfast)|no breakfast/i, ideas: ['Eat a piece of fruit', 'Set a lunch reminder', 'Drink a glass of water', 'Prepare something small to eat'] },
    { match: /overwork|work late|no break|without break|burn ?out|too long/i, ideas: ['Stand up and stretch for 2 minutes', 'Look away from the screen for a minute', 'Walk to the window and back', 'Close my laptop at the planned time'] },
    { match: /scroll|phone|instagram|reels|tiktok|youtube|social/i, ideas: ['Read 1 page of a book', 'Take 3 slow breaths', 'Write one line in my journal', 'Stand up and stretch'] },
    { match: /snack|junk|sugar|sweets|chips|eat/i, ideas: ['Drink a glass of water', 'Eat a piece of fruit', 'Go for a 2-minute walk', 'Chew gum'] },
    { match: /smok|vape|cigar/i, ideas: ['Take 10 deep breaths', 'Drink a glass of water', 'Go for a 2-minute walk', 'Chew gum'] },
    { match: /procrast|delay|put off|avoid/i, ideas: ['Work on it for 2 minutes', 'Write the very next step', 'Start a 5-minute focus timer'] },
    { match: /late|sleep|stay up|bed/i, ideas: ['Put my phone on the charger outside the bedroom', 'Read 1 page in bed', 'Dim the lights'] },
    { match: /nail|bite|pick/i, ideas: ['Squeeze a stress ball', 'Put on hand cream', 'Clasp my hands for 10 seconds'] },
    { match: /game|gaming|binge|netflix|tv|series/i, ideas: ['Go for a 2-minute walk', 'Read 1 page', 'Tidy one thing'] },
    { match: /coffee|caffeine|soda|cola/i, ideas: ['Drink a glass of water', 'Make a herbal tea'] },
];
export const GENERIC_REPLACEMENTS = ['Take 3 slow breaths', 'Drink a glass of water', 'Go for a 2-minute walk', 'Write one line about how I feel'];

export const replacementIdeas = (urge) => {
    const hit = REPLACEMENTS.find(r => r.match.test(urge || ''));
    return hit ? hit.ideas : GENERIC_REPLACEMENTS;
};
