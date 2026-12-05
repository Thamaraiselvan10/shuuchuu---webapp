/*
 * Focus companion lines (FOCUS-5). Quiet, kind, specific: sentence case, about 70 characters at most,
 * no emoji, no exclamation marks, no borrowed quotes, no hustle talk. Brief: docs/phase-one/briefs/focus-words.md
 *
 * `{task}` is replaced with the linked task's name; lines that use it are skipped when no task is linked.
 * Picking lives in utils/focusLines.js.
 */

export const FOCUS_LINES = {
    // Nothing running yet
    setup: [
        'Pick one thing. Give it your full attention.',
        'Twenty-five calm minutes can move a lot.',
        'Close what you don\'t need. Keep what you do.',
        'One session, one task. That is the whole plan.',
        'Put the phone out of reach. The rest can wait.',
        'Start small if today is heavy. A short session counts.',
        'A glass of water, a deep breath, then begin.',
        'Decide what done looks like for this session.',
        'Ready when you are. There is no rush to begin.',
    ],
    // The first three minutes
    start: [
        'Settling in. The first minutes are the hardest.',
        'Just the next small step of {task}.',
        'Breathe out. You\'re here now.',
        'Let the first few minutes be messy. That is fine.',
        'Begin with the easiest part of {task}.',
        'You don\'t have to finish. You only have to start.',
        'Shoulders down. Jaw loose. Now begin.',
        'Whatever is on your mind can wait until the end.',
    ],
    // Most of the session
    middle: [
        'Stay with it. Nothing else needs you right now.',
        'If a thought pulls at you, park it and come back.',
        'Slow is fine. Steady is the point.',
        'One thing at a time. This is the one.',
        'Notice your breathing, then return to the work.',
        'Wandering is normal. Coming back is the skill.',
        'You are doing the quiet, unglamorous part. It matters.',
        'Keep {task} in front of you. Let the rest blur.',
        'No need to hurry. Keep your pace.',
    ],
    // 25+ minutes into a long session
    deep: [
        'You\'re in it. Let it carry you.',
        'This is the good part. Keep going gently.',
        'Deep in the work now. Nothing to add.',
        'Long stretches like this are rare. Enjoy it.',
        'The hard part is behind you. Stay here.',
        'Still here, still steady. That is enough.',
        'Quiet focus is building. Don\'t interrupt it.',
    ],
    // The last three minutes
    end: [
        'Almost there. Finish the sentence, not the book.',
        'A few minutes left. Land it softly.',
        'Wrap up the thought you are on. Leave a note for next time.',
        'Nearly done. Write down where you\'ll pick up.',
        'Last stretch. Leave {task} in a state you can resume.',
        'Almost time. You\'ve already done the hard part.',
        'A gentle finish is a good finish.',
    ],
    // Right after a thought is parked
    parked: [
        'Parked. It\'ll be there after the session.',
        'Good catch. Back to {task}.',
        'Safe in the parking lot. Return to what you were doing.',
        'Noted and set aside. Now, back.',
        'That can wait. This is your time.',
        'Thought saved. Breathe, and carry on.',
    ],
    paused: [
        'Paused. Come back when you\'re ready.',
        'Take a breath. The timer will wait for you.',
        'No pressure. Resume when it feels right.',
        'A pause is still part of the session.',
        'Stretch if you need to. {task} isn\'t going anywhere.',
        'Whenever you\'re ready, pick it back up.',
    ],
    // A break is running (or being set up)
    break: [
        'Look away from the screen. Let your eyes rest.',
        'Stand up, stretch, drink some water.',
        'Rest is part of the work.',
        'Look at something far away for a few seconds.',
        'Let your shoulders drop. Unclench your jaw.',
        'Walk a little. No phone needed.',
        'Do nothing for a minute. It counts.',
        'Slow breaths in, longer breaths out.',
    ],
};

/*
 * Short variant for the mini timer: at most about 30 characters, no task names.
 * Lookup falls back to `short.middle`.
 */
export const SHORT_LINES = {
    setup: ['One thing at a time', 'Pick one thing', 'Ready when you are', 'Start small'],
    start: ['Settle in', 'Just begin', 'Breathe out', 'Start gently'],
    middle: ['Stay with it', 'One thing at a time', 'Steady is the point', 'Nothing else needs you', 'Slow is fine'],
    deep: ['You\'re in it', 'Keep going gently', 'Deep in the work', 'Stay right here'],
    end: ['Almost there', 'Land it softly', 'Leave a note for later', 'A gentle finish'],
    parked: ['Parked. Back to it', 'Saved for later', 'Good catch'],
    paused: ['Paused', 'Back when you\'re ready', 'No rush'],
    break: ['Rest your eyes', 'Stretch and sip water', 'Rest is part of it', 'Look far away'],
};
