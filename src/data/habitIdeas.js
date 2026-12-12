/*
 * HABIT-7: the core ideas of Atomic Habits (James Clear), told as short animated stories.
 * `beats` are the lines of the story: each is shown on the scene, spoken when sound is on, and
 * lights the next step of the drawing (scenes: components/habits/HabitScenes.jsx). `body` and `tip` sit under the scene.
 */
export const HABIT_IDEAS = [
    {
        id: 'compound',
        color: 'teal',
        title: 'Tiny changes, remarkable results',
        short: 'Get 1% better a day and you end the year 37 times better.',
        beats: [
            'Start with today. One small step.',
            'Get one percent better every day, and in a year you are thirty-seven times better.',
            'Get one percent worse every day, and you fade to almost nothing.',
            'Habits are the compound interest of self-improvement.',
        ],
        body: 'A habit looks too small to matter on any single day. But it compounds, like money in a bank. The gains, and the slips, both add up.',
        tip: 'Trust the process. The results come late, and they come big.',
    },
    {
        id: 'identity',
        color: 'violet',
        title: 'Every action is a vote for who you become',
        short: 'Build the person first. The results follow.',
        beats: [
            'Start with who you want to be, not what you want to get.',
            'Every time you read a page, that is one vote for being a reader.',
            'You do not need a perfect score. You only need the majority of the votes.',
            'Soon the habit is not something you do. It is who you are.',
        ],
        body: 'Real change is a change of identity. Each small action casts a vote for the kind of person you are becoming.',
        tip: 'In Shuuchuu, every check-in is a vote. Name the person you are growing into.',
    },
    {
        id: 'loop',
        color: 'amber',
        title: 'Every habit runs on a loop',
        short: 'Cue, craving, response, reward.',
        beats: [
            'First, a cue. Something that tells your brain to start.',
            'Then a craving. The wish for how it will feel.',
            'Then the response. The thing you actually do.',
            'And a reward, which teaches your brain to do it again.',
        ],
        body: 'Every habit, good or bad, follows the same four steps. Once you can see the loop, you can change it.',
        tip: 'Tie your new habit to a cue you already have: "After I pour my coffee, I read one page."',
    },
    {
        id: 'laws',
        color: 'coral',
        title: 'Four laws to build a habit',
        short: 'Make it obvious, attractive, easy and satisfying.',
        beats: [
            'First law. Make it obvious. Put the cue where you can see it.',
            'Second law. Make it attractive. Pair it with something you enjoy.',
            'Third law. Make it easy. Cut the steps between you and the habit.',
            'Fourth law. Make it satisfying. Celebrate right away.',
            'To break a bad habit, flip the laws. Hide it, make it dull, add friction, add a cost.',
        ],
        body: 'Each law pushes one step of the loop. Use all four to build a good habit, and invert them to let a bad one go.',
        tip: 'You do not delete a bad habit. You replace it: same urge, a better response.',
    },
    {
        id: 'tiny',
        color: 'teal',
        title: 'Start tiny. Never miss twice.',
        short: 'Two minutes a day, and bounce back after a miss.',
        beats: [
            'A big goal is easy to put off.',
            'So shrink it. Read one page, not thirty.',
            'Make it a two-minute habit. Too small to say no to.',
            'Missing once is normal. Just never miss twice.',
        ],
        body: 'Master the habit of showing up first. You can always do more, but the habit is the showing up.',
        tip: 'Missed a day? The next check-in is the only one that matters.',
    },
];
