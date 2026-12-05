/*
 * Calm toolkit (Wellness). Short, guided, offline.
 * type 'breath': cycles of timed phases (animated circle).
 * type 'steps': timed steps with an emoji and an instruction.
 * type 'paced': self-paced prompts with a Next button.
 * type 'gratitude': one line, optionally saved to the Diary.
 */
export const PRACTICES = {
    sigh: {
        id: 'sigh', emoji: '😮‍💨', title: 'Physiological sigh', minutes: 1, color: 'teal', group: 'Calm down fast',
        why: 'Two inhales, one long exhale. The quickest known way to lower stress in real time.',
        type: 'breath', cycles: 6,
        phases: [{ label: 'Inhale through your nose', s: 2, scale: 0.85 }, { label: 'Top up: one more short inhale', s: 1, scale: 1 }, { label: 'Long, slow exhale through your mouth', s: 6, scale: 0.35 }],
    },
    box: {
        id: 'box', emoji: '🟦', title: 'Box breathing', minutes: 2, color: 'blue', group: 'Steady yourself',
        why: 'Equal counts in, hold, out, hold. Used by pilots and athletes to stay steady under pressure.',
        type: 'breath', cycles: 6,
        phases: [{ label: 'Breathe in', s: 4, scale: 1 }, { label: 'Hold', s: 4, scale: 1 }, { label: 'Breathe out', s: 4, scale: 0.35 }, { label: 'Hold', s: 4, scale: 0.35 }],
    },
    478: {
        id: '478', emoji: '🌙', title: '4-7-8 breathing', minutes: 2, color: 'violet', group: 'Wind down',
        why: 'A long exhale slows the heart. Good before sleep or after a hard moment.',
        type: 'breath', cycles: 4,
        phases: [{ label: 'Breathe in through your nose', s: 4, scale: 1 }, { label: 'Hold', s: 7, scale: 1 }, { label: 'Breathe out slowly through your mouth', s: 8, scale: 0.35 }],
    },
    eyes: {
        id: 'eyes', emoji: '👀', title: 'Eye rest', minutes: 2, color: 'green', group: 'Screen break',
        why: 'The 20-20-20 rule: looking far away relaxes the focusing muscles that screens keep tense.',
        type: 'steps',
        steps: [
            { emoji: '🔭', text: 'Look at something far away, 6 meters or more. Out of a window is perfect.', s: 20 },
            { emoji: '😌', text: 'Blink slowly, ten times. Let your eyes get wet again.', s: 15 },
            { emoji: '🔄', text: 'Roll your eyes in slow circles. Then the other way.', s: 20 },
            { emoji: '🤲', text: 'Rub your palms warm and cup them over your closed eyes. Rest in the dark.', s: 30 },
            { emoji: '🌳', text: 'Look far away once more, and notice the details.', s: 20 },
        ],
    },
    stretch: {
        id: 'stretch', emoji: '🙆', title: 'Desk stretch', minutes: 2, color: 'amber', group: 'Move a little',
        why: 'Sitting still tightens the neck, shoulders and wrists. Two minutes of movement undoes a lot.',
        type: 'steps',
        steps: [
            { emoji: '↙️', text: 'Tilt your head gently toward your left shoulder. Breathe.', s: 15 },
            { emoji: '↘️', text: 'Now toward your right shoulder.', s: 15 },
            { emoji: '🔁', text: 'Roll your shoulders backwards, slowly, five times.', s: 20 },
            { emoji: '✋', text: 'Arm straight, palm out, gently pull your fingers back. Then the other hand.', s: 25 },
            { emoji: '🌀', text: 'Sit tall and twist to the left, hand on the chair. Then to the right.', s: 25 },
            { emoji: '🙌', text: 'Stand up and reach for the ceiling. Long and tall.', s: 15 },
        ],
    },
    ground: {
        id: 'ground', emoji: '🖐️', title: '5-4-3-2-1 grounding', minutes: 2, color: 'rose', group: 'When anxious',
        why: 'Naming what your senses notice pulls attention out of worry and into the present.',
        type: 'paced',
        steps: [
            { emoji: '👁️', text: 'Name 5 things you can see.' },
            { emoji: '✋', text: 'Name 4 things you can feel: your feet, the chair, the air…' },
            { emoji: '👂', text: 'Name 3 things you can hear.' },
            { emoji: '👃', text: 'Name 2 things you can smell.' },
            { emoji: '👅', text: 'Name 1 thing you can taste.' },
        ],
    },
    gratitude: {
        id: 'gratitude', emoji: '🙏', title: 'One good thing', minutes: 1, color: 'coral', group: 'Lift your mood',
        why: 'Noticing one good thing trains your attention toward what is working.',
        type: 'gratitude',
    },
    water: {
        id: 'water', emoji: '💧', title: 'Water break', minutes: 1, color: 'blue', group: 'Screen break',
        why: 'Even mild dehydration dulls focus.', type: 'steps',
        steps: [{ emoji: '🚰', text: 'Get up and drink a full glass of water. Slowly.', s: 45 }],
    },
    walk: {
        id: 'walk', emoji: '🚶', title: 'Short walk', minutes: 2, color: 'green', group: 'Screen break',
        why: 'A short walk restores attention better than scrolling.', type: 'steps',
        steps: [{ emoji: '🚶', text: 'Stand up and walk around for two minutes. Look out of a window if you can.', s: 120 }],
    },
};

export const TOOLKIT = ['sigh', 'box', '478', 'eyes', 'stretch', 'ground', 'gratitude'];
export const BREAK_KINDS = ['eyes', 'stretch', 'water', 'walk'];

export const practiceSeconds = (p) => {
    if (p.type === 'breath') return p.cycles * p.phases.reduce((s, x) => s + x.s, 0);
    if (p.type === 'steps') return p.steps.reduce((s, x) => s + x.s, 0);
    return p.minutes * 60;
};

/** Check-in -> one suggestion. energy: low|ok|high, stress: calm|tense|over */
export const suggestFor = (energy, stress) => {
    if (stress === 'over') return { id: 'sigh', why: 'When it feels like too much, the fastest reset is a long exhale.' };
    if (stress === 'tense' && energy === 'low') return { id: 'ground', why: 'Tense and tired: come back to the present first.' };
    if (stress === 'tense') return { id: 'box', why: 'Even breathing steadies a busy mind.' };
    if (energy === 'low') return { id: 'stretch', why: 'Low energy often means you\'ve been still too long. Move a little.' };
    if (energy === 'high') return { id: 'gratitude', why: 'You\'re doing well. Notice what\'s working, so it lasts.' };
    return { id: 'eyes', why: 'A quick screen break keeps your eyes and attention fresh.' };
};
