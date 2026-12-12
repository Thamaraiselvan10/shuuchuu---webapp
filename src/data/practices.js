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
        phases: [{ label: 'Inhale through your nose', cue: 'In', s: 2, scale: 0.85 }, { label: 'Top up: one more short inhale', cue: 'A little more', s: 1, scale: 1 }, { label: 'Long, slow exhale through your mouth', cue: 'Out, slowly', s: 6, scale: 0.35 }],
    },
    box: {
        id: 'box', emoji: '🟦', title: 'Box breathing', minutes: 2, color: 'blue', group: 'Steady yourself',
        why: 'Equal counts in, hold, out, hold. Used by pilots and athletes to stay steady under pressure.',
        type: 'breath', cycles: 6,
        phases: [{ label: 'Breathe in', cue: 'In', s: 4, scale: 1 }, { label: 'Hold', cue: 'Hold', s: 4, scale: 1 }, { label: 'Breathe out', cue: 'Out', s: 4, scale: 0.35 }, { label: 'Hold', cue: 'Hold', s: 4, scale: 0.35 }],
    },
    478: {
        id: '478', emoji: '🌙', title: '4-7-8 breathing', say: 'Four, seven, eight breathing', minutes: 2, color: 'violet', group: 'Wind down',
        why: 'A long exhale slows the heart. Good before sleep or after a hard moment.',
        type: 'breath', cycles: 4,
        phases: [{ label: 'Breathe in through your nose', cue: 'In', s: 4, scale: 1 }, { label: 'Hold', cue: 'Hold', s: 7, scale: 1 }, { label: 'Breathe out slowly through your mouth', cue: 'Out, slowly', s: 8, scale: 0.35 }],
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
        id: 'ground', emoji: '🖐️', title: '5-4-3-2-1 grounding', say: 'Five, four, three, two, one grounding', minutes: 2, color: 'rose', group: 'When anxious',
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
    coherent: {
        id: 'coherent', emoji: '🌊', title: 'Slow breathing', minutes: 1, color: 'teal', group: 'Steady yourself',
        why: 'Five seconds in, five seconds out is about six breaths a minute, a rhythm that settles the heart and the mind.',
        type: 'breath', cycles: 6,
        phases: [{ label: 'Breathe in, slowly', cue: 'In', s: 5, scale: 1 }, { label: 'Breathe out, slowly', cue: 'Out', s: 5, scale: 0.35 }],
    },
    bodyscan: {
        id: 'bodyscan', emoji: '🧘', title: 'Body scan', minutes: 2, color: 'violet', group: 'Release tension',
        why: 'Moving your attention slowly through the body shows you where you are holding tension, and lets it go.',
        type: 'steps',
        steps: [
            { emoji: '🦶', text: 'Close your eyes if you like. Feel your feet on the floor, and let them be heavy.', s: 20 },
            { emoji: '🦵', text: 'Move your attention up to your legs. Notice any tightness, and let it soften.', s: 20 },
            { emoji: '🫁', text: 'Feel your belly rise and fall with each breath. There is nothing to change.', s: 20 },
            { emoji: '🤲', text: 'Notice your hands and arms. Let your fingers open, and your arms feel loose.', s: 20 },
            { emoji: '🙆', text: 'Drop your shoulders away from your ears. Unclench your jaw.', s: 20 },
            { emoji: '😌', text: 'Relax your face, your eyes, your forehead. Let your whole body rest.', s: 25 },
        ],
    },
    tension: {
        id: 'tension', emoji: '✊', title: 'Tense and release', minutes: 2, color: 'coral', group: 'Release tension',
        why: 'Tightening a muscle on purpose, then letting go, teaches the body how relaxed actually feels.',
        type: 'steps',
        steps: [
            { emoji: '✊', text: 'Make tight fists. Squeeze for five seconds. Now let go, and feel the difference.', s: 18 },
            { emoji: '💪', text: 'Tense your arms and shoulders, pulling them up toward your ears. Hold. Now drop them.', s: 20 },
            { emoji: '😬', text: 'Scrunch up your whole face. Hold it. Now release, and let your jaw hang loose.', s: 18 },
            { emoji: '🦵', text: 'Press your feet into the floor and tighten your legs. Hold. Now let them go heavy.', s: 20 },
            { emoji: '🌬️', text: 'Take one slow breath in, and as you breathe out, let everything soften.', s: 18 },
        ],
    },
    mindful: {
        id: 'mindful', emoji: '🍃', title: 'Mindful minute', minutes: 1, color: 'green', group: 'Steady yourself',
        why: 'One minute of simply noticing your breath trains attention, and gives a busy mind somewhere calm to land.',
        type: 'steps',
        steps: [
            { emoji: '🪑', text: 'Sit comfortably. Let your hands rest, and let your eyes soften or close.', s: 12 },
            { emoji: '🌬️', text: 'Notice your breath, wherever you feel it most. The nose, the chest, the belly.', s: 20 },
            { emoji: '💭', text: 'When your mind wanders, which it will, gently bring it back to the breath.', s: 20 },
            { emoji: '🌤️', text: 'Take one last slow breath, and open your eyes when you are ready.', s: 12 },
        ],
    },
    kindness: {
        id: 'kindness', emoji: '💛', title: 'Kind words to yourself', minutes: 2, color: 'amber', group: 'Lift your mood',
        why: 'Speaking to yourself the way you would to a friend lowers self-criticism and makes hard days lighter.',
        type: 'paced',
        steps: [
            { emoji: '🫶', text: 'Place a hand on your chest. Notice what you are feeling right now, without judging it.' },
            { emoji: '🤝', text: 'Remind yourself: feeling this way is part of being human. You are not alone in it.' },
            { emoji: '💛', text: 'Think of what a good friend would say to you. Say that to yourself, quietly.' },
            { emoji: '🌱', text: 'Finish with this: I am doing my best, and my best is enough for today.' },
        ],
    },
    safeplace: {
        id: 'safeplace', emoji: '🏞️', title: 'Safe place', minutes: 2, color: 'blue', group: 'Wind down',
        why: 'Picturing a calm place in detail gives your body a real signal of safety, in just a couple of minutes.',
        type: 'steps',
        steps: [
            { emoji: '🌄', text: 'Close your eyes. Picture a place where you feel calm and safe. Real or imagined.', s: 20 },
            { emoji: '👀', text: 'Look around it. Notice the colours, the light, the shapes.', s: 20 },
            { emoji: '👂', text: 'Listen. What sounds are there? Water, wind, birds, or perfect quiet.', s: 20 },
            { emoji: '🌿', text: 'Feel it. The air on your skin, the ground beneath you, the temperature.', s: 20 },
            { emoji: '🌬️', text: 'Breathe it in. Stay here a moment. You can return any time you need.', s: 25 },
        ],
    },
    worry: {
        id: 'worry', emoji: '📝', title: 'Worry sorter', minutes: 2, color: 'slate', group: 'When anxious',
        why: 'Naming a worry and sorting what you can act on shrinks it, and lets the rest wait.',
        type: 'paced',
        steps: [
            { emoji: '💭', text: 'What is the one worry taking up the most space right now? Say it plainly.' },
            { emoji: '🔍', text: 'Is it something you can act on today? If yes, what is the smallest first step?' },
            { emoji: '🕊️', text: 'If it is not in your control, name that. Let it sit outside you for now.' },
            { emoji: '🌬️', text: 'Take one slow breath. You have done what you can for the moment.' },
        ],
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

export const TOOLKIT = ['sigh', 'box', '478', 'coherent', 'eyes', 'stretch', 'bodyscan', 'tension', 'mindful', 'ground', 'worry', 'safeplace', 'kindness', 'gratitude'];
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

/**
 * WELL-8: a smarter suggestion that explains itself. Same base idea as suggestFor, but it also looks at the day so far
 * (minutes focused, breaks taken, practices already done, the hour) and returns:
 *   id, why (what the practice does), because (a sentence: what the suggestion is based on), alts (two other fitting ids).
 * ctx: { focusMinutes, breaks, by: { [practiceId]: count }, hour }
 */
export const suggestWithContext = (energy, stress, ctx = {}) => {
    const { focusMinutes = 0, breaks = 0, by = {}, hour = 12 } = ctx;
    const night = hour >= 21 || hour < 5;
    const longFocus = focusMinutes >= 45 && breaks === 0;
    const reasons = [];
    let order;
    if (stress === 'over') order = ['sigh', 'worry', 'ground'];
    else if (stress === 'tense' && energy === 'low') order = ['ground', 'bodyscan', 'sigh'];
    else if (stress === 'tense') { order = night ? ['478', 'coherent', 'safeplace'] : ['box', 'coherent', 'tension']; if (night) reasons.push('it is late, and a slow breath helps you wind down'); }
    else if (energy === 'low') {
        if (night) { order = ['478', 'bodyscan', 'safeplace']; reasons.push('it is late, so rest comes before more effort'); }
        else if (longFocus) { order = ['stretch', 'eyes', 'water']; reasons.push(`you have focused ${focusMinutes} minutes without a break`); }
        else order = ['stretch', 'eyes', 'gratitude'];
    } else if (energy === 'high') order = ['gratitude', 'mindful', 'kindness'];
    else if (longFocus) { order = ['eyes', 'stretch', 'water']; reasons.push(`you have focused ${focusMinutes} minutes without a break`); }
    else order = night ? ['478', 'gratitude', 'safeplace'] : ['eyes', 'mindful', 'gratitude'];

    // Prefer something not done yet today; if everything fitting is done, repeat the best one.
    const fresh = order.filter((id) => !by[id]);
    const pickOrder = fresh.length ? [...fresh, ...order.filter((id) => by[id])] : order;
    const id = pickOrder[0];
    if (by[order[0]] && id !== order[0]) reasons.push(`you already did ${PRACTICES[order[0]].title.toLowerCase()} today, so here is a fresh one`);

    const e = { low: 'low on energy', ok: 'okay', high: 'full of energy' }[energy] || 'okay';
    const st = { calm: 'calm', tense: 'tense', over: 'overwhelmed' }[stress] || 'calm';
    const because = `You said you feel ${e} and ${st}${reasons.length ? `, and ${reasons.join(', and ')}` : ''}.`;
    return { id, why: PRACTICES[id].why, because, alts: pickOrder.filter((x) => x !== id).slice(0, 2) };
};
