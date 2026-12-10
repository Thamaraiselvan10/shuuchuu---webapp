/*
 * Focus companion lines (FOCUS-5, FOCUS-6). A warm, personal, calm voice: sentence case, under 70
 * characters, no emoji, no exclamation marks, no borrowed quotes, no hustle talk. They show on the
 * card under the Focus dial. Brief: docs/phase-one/briefs/focus-words.md and delight-round.md
 *
 * `{task}` is replaced with the linked task's name; lines that use it are skipped when no task is linked.
 * Picking lives in utils/focusLines.js.
 */

export const FOCUS_LINES = {
    // Nothing running yet
    setup: [
        'Pick one thing. Give it your whole attention.',
        'Twenty-five calm minutes can move a lot.',
        'Close what you don\'t need. Keep what you do.',
        'One session, one task. That is the whole plan.',
        'Put the phone out of reach. The rest can wait.',
        'Start small if today is heavy. A short session counts.',
        'A sip of water, one deep breath, then begin.',
        'Decide what done looks like for this session.',
        'Ready when you are. There is no rush to begin.',
        'Your next session is a gift to your future self.',
        'Whatever you choose, it deserves your full attention.',
        'A quiet desk and one clear task. That is plenty.',
        'Today only needs one good session to feel different.',
        'What would make the next {task} session feel easy?',
    ],
    // The first three minutes
    start: [
        'Settling in. The first minutes are the hardest.',
        'One small step on {task}. That\'s the whole job.',
        'Breathe out. You\'re here now.',
        'Let the first few minutes be messy. That is fine.',
        'Begin with the easiest part of {task}.',
        'You don\'t have to finish. You only have to start.',
        'Shoulders down. Jaw loose. Now begin.',
        'Whatever is on your mind can wait until the end.',
        'Good. You showed up, and that is half of it.',
        'Look at {task}, pick one corner, and begin there.',
        'Slow start, strong middle. Give it a few minutes.',
        'The world can spare you for a little while.',
        'Your future self will thank you for these minutes.',
    ],
    // Most of the session
    middle: [
        'Stay with it. Nothing else needs you right now.',
        'If a thought pulls at you, park it and come back.',
        'Slow is fine. Steady is the point.',
        'One thing at a time. This is the one.',
        'Notice your breathing, then return to the work.',
        'Wandering is normal. Coming back is the skill.',
        'You are doing the quiet part that matters most.',
        'Keep {task} in front of you. Let the rest blur.',
        'No need to hurry. Keep your own pace.',
        'Each minute here is a small promise kept.',
        'You are building something, one calm minute at a time.',
        'Keep going on {task}. You are further along than it feels.',
        'Soft eyes, steady hands. You have got this.',
        'This is what showing up looks like.',
    ],
    // 25+ minutes into a long session
    deep: [
        'You\'re in it now. Let it carry you.',
        'This is the good part. Keep going gently.',
        'Deep in the work. Nothing to add, nothing to fix.',
        'Long stretches like this are rare. Enjoy it.',
        'The hard part is behind you. Stay here.',
        'Still here, still steady. That is enough.',
        'Quiet focus is building. Leave it undisturbed.',
        'This is the kind of hour you will remember well.',
        'Time has gone soft around you. Stay with {task}.',
        'You are in a rare, good rhythm. Keep it light.',
        'Deep work feels like this: calm and a little far away.',
        'Nothing to prove. Just keep going.',
    ],
    // The last three minutes
    end: [
        'Almost there. Finish the sentence, not the book.',
        'A few minutes left. Land it softly.',
        'Wrap up the thought you are on. Leave a note for later.',
        'Nearly done. Write down where you\'ll pick up.',
        'Last stretch. Leave {task} easy to resume.',
        'Almost time. You\'ve already done the hard part.',
        'A gentle finish is a good finish.',
        'Look at what you made in these minutes.',
        'Tie off the loose threads, then take a bow.',
        'You stayed. That is the whole victory.',
        'Nearly time. A short rest is coming.',
        'One last look at {task}, then let it rest.',
    ],
    // Right after a thought is parked
    parked: [
        'Parked. It\'ll be there after the session.',
        'Good catch. Back to {task}.',
        'Safe in the parking lot. Return to what you were doing.',
        'Noted and set aside. Now, back.',
        'That can wait. This is your time.',
        'Thought saved. Breathe, and carry on.',
        'Nicely done. The thought is safe, and so is your focus.',
        'Out of your head and onto the list. Back to it.',
        'Letting it go counts as focus too.',
        'Saved for later. You can return to {task} now.',
        'Thank you for catching that. Gently, back to work.',
    ],
    paused: [
        'Paused. Come back when you\'re ready.',
        'Take a breath. The timer will wait for you.',
        'No pressure. Resume when it feels right.',
        'A pause is still part of the session.',
        'Stretch if you need to. {task} isn\'t going anywhere.',
        'Whenever you\'re ready, pick it back up.',
        'Roll your shoulders. Sip some water. Then continue.',
        'Rest a moment. You have earned it.',
        'The session is still yours. Take your time.',
        'Step away if you need to. Nothing is lost.',
        'A short pause now often saves a long struggle later.',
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
        'You earned this. Let your mind wander.',
        'Open a window, or just look outside for a while.',
        'Refill your water. Roll your neck. Then you\'re done.',
        'A real break makes the next session better.',
        'Let your thoughts go quiet. You can pick them up later.',
    ],
};

/*
 * Short variant for the mini timer: at most about 30 characters, no task names.
 * Lookup falls back to `short.middle`.
 */
export const SHORT_LINES = {
    setup: ['One thing at a time', 'Pick one thing', 'Ready when you are', 'Start small', 'No rush to begin', 'One clear task'],
    start: ['Settle in', 'Just begin', 'Breathe out', 'Start gently', 'You showed up', 'Easy does it'],
    middle: ['Stay with it', 'One thing at a time', 'Steady is the point', 'Nothing else needs you', 'Slow is fine', 'Keep your pace', 'Quietly going well'],
    deep: ['You\'re in it', 'Keep going gently', 'Deep in the work', 'Stay right here', 'A rare good rhythm', 'Nothing to prove'],
    end: ['Almost there', 'Land it softly', 'Leave a note for later', 'A gentle finish', 'Nearly time', 'You stayed with it'],
    parked: ['Parked. Back to it', 'Saved for later', 'Good catch', 'Safe and set aside'],
    paused: ['Paused', 'Back when you\'re ready', 'No rush', 'Take a breath', 'Time is yours'],
    break: ['Rest your eyes', 'Stretch and sip water', 'Rest is part of it', 'Look far away', 'You earned this', 'Let your mind wander'],
};
