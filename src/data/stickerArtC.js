/* DIARY-6: original sticker drawings, part C (nature, little doodles). */
const star = (cx, cy, r, fill) => {
    let d = '';
    for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rad = i % 2 === 0 ? r : r * 0.45;
        d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * rad).toFixed(1)} ${(cy + Math.sin(a) * rad).toFixed(1)}`;
    }
    return `<path d="${d}z" fill="${fill}"/>`;
};

export const NATURE_ART = [
    { id: 'flower', name: 'Flower', tags: ['flower', 'daisy', 'spring', 'bloom'], svg: `<path d="M32 36v22" fill="none" stroke="#4b9a63" stroke-width="3.4"/><path d="M32 50q-10 -2 -12 -10q8 0 12 10z" fill="#7cc27a"/><g fill="#fff"><circle cx="32" cy="14" r="7"/><circle cx="43" cy="22" r="7"/><circle cx="40" cy="34" r="7"/><circle cx="24" cy="34" r="7"/><circle cx="21" cy="22" r="7"/></g><circle cx="32" cy="26" r="7" fill="#ffd54a"/>` },
    { id: 'tulip', name: 'Tulip', tags: ['tulip', 'flower', 'pink', 'garden'], svg: `<path d="M32 30v28" fill="none" stroke="#4b9a63" stroke-width="3.4"/><path d="M32 50q12 -2 14 -14q-10 2 -14 14z" fill="#7cc27a"/><path d="M18 14q0 22 14 22t14 -22l-7 6l-7 -9l-7 9z" fill="#ff8fa8"/>` },
    { id: 'sprout', name: 'Sprout', tags: ['sprout', 'grow', 'seed', 'plant', 'habit'], svg: `<path d="M32 56v-24" fill="none" stroke-width="3.4"/><path d="M32 36q-18 2 -20 -16q16 -2 20 16z" fill="#8bd18a"/><path d="M32 30q16 0 20 -14q-16 -2 -20 14z" fill="#6cc58a"/><path d="M18 56q14 -6 28 0z" fill="#b98a5e"/>` },
    { id: 'pine', name: 'Pine tree', tags: ['tree', 'forest', 'pine', 'walk'], svg: `<rect x="28" y="46" width="8" height="12" rx="2" fill="#a5703f"/><path d="M32 6l14 18h-8l12 16h-36l12 -16h-8z" fill="#5fb87a"/><path d="M32 34v8" fill="none" stroke-width="0"/>` },
    { id: 'cactus', name: 'Cactus', tags: ['cactus', 'desert', 'plant', 'prickly'], svg: `<rect x="23" y="48" width="18" height="10" rx="2" fill="#e08a5c"/><rect x="24" y="10" width="16" height="42" rx="8" fill="#7cc27a"/><path d="M24 30h-6q-6 0 -6 -6v-4q0 -3 3 -3t3 3v4h6zM40 36h6q6 0 6 -6v-6q0 -3 -3 -3t-3 3v6h-6z" fill="#7cc27a"/><path d="M32 16v30" fill="none" stroke="#5aa66a" stroke-width="1.6"/>` },
    { id: 'mushroom', name: 'Mushroom', tags: ['mushroom', 'forest', 'cosy'], svg: `<path d="M24 34h16q2 14 4 18h-24q2 -4 4 -18z" fill="#fff1dc"/><path d="M6 34q0 -24 26 -26q26 2 26 26z" fill="#ef6b6b"/><circle cx="20" cy="24" r="4" fill="#fff" stroke="none"/><circle cx="34" cy="18" r="4.6" fill="#fff" stroke="none"/><circle cx="46" cy="27" r="3.6" fill="#fff" stroke="none"/>` },
    { id: 'mountain', name: 'Mountains', tags: ['mountain', 'hike', 'view', 'outdoors'], svg: `<path d="M4 54l20 -34l12 18l8 -10l16 26z" fill="#9fb4d4"/><path d="M24 20l-6 10l4 -2l3 4l3 -4l4 3z" fill="#fff"/><path d="M44 28l-4 6l3 -1l2 3l2 -3l3 1z" fill="#fff"/><circle cx="50" cy="12" r="5" fill="#ffd54a"/>` },
    { id: 'wave', name: 'Waves', tags: ['sea', 'wave', 'beach', 'water', 'ocean'], svg: `<path d="M6 30q8 -8 14 0t14 0t14 0t10 -2v26h-52z" fill="#7ec4f0"/><path d="M6 42q8 -8 14 0t14 0t14 0t10 -2" fill="none" stroke="#fff" stroke-width="2.6"/><path d="M6 24q8 -8 14 0t14 0t14 0t10 -2" fill="none" stroke="#bfe3fa" stroke-width="2.6"/>` },
];

export const DOODLE_ART = [
    { id: 'heart', name: 'Heart', tags: ['heart', 'love', 'care'], svg: `<path d="M32 54q-24 -16 -24 -30q0 -12 11 -12q9 0 13 8q4 -8 13 -8q11 0 11 12q0 14 -24 30z" fill="#f0627f"/><path d="M17 22q1 -4 5 -4" fill="none" stroke="#fff" stroke-width="2.6"/>` },
    { id: 'star', name: 'Star', tags: ['star', 'win', 'favourite'], svg: star(32, 33, 25, '#ffd54a') },
    { id: 'sparkles', name: 'Sparkles', tags: ['sparkle', 'magic', 'shine', 'new'], svg: `<path d="M26 8l5 15l15 5l-15 5l-5 15l-5 -15l-15 -5l15 -5z" fill="#ffd54a"/><path d="M48 34l3 8l8 3l-8 3l-3 8l-3 -8l-8 -3l8 -3z" fill="#ffb3d1"/><path d="M50 8l2 5l5 2l-5 2l-2 5l-2 -5l-5 -2l5 -2z" fill="#a8d8ff"/>` },
    { id: 'crown', name: 'Crown', tags: ['crown', 'queen', 'king', 'best', 'achievement'], svg: `<path d="M8 20l12 12l12 -18l12 18l12 -12l-4 30h-40z" fill="#ffd54a"/><circle cx="8" cy="19" r="3.4" fill="#ef6b6b"/><circle cx="32" cy="12" r="3.4" fill="#5aa6e0"/><circle cx="56" cy="19" r="3.4" fill="#6cc58a"/><path d="M14 44h36" fill="none" stroke-width="1.6"/>` },
    { id: 'idea', name: 'Idea', tags: ['idea', 'bulb', 'think', 'insight'], svg: `<path d="M32 6q-16 0 -16 16q0 8 7 14q2 3 2 6h14q0 -3 2 -6q7 -6 7 -14q0 -16 -16 -16z" fill="#ffe27a"/><rect x="24" y="42" width="16" height="9" rx="3" fill="#c8ccd4"/><path d="M27 56h10" fill="none"/><path d="M28 30l4 -8l4 8" fill="none" stroke="#e0a800"/>` },
    { id: 'balloon', name: 'Balloon', tags: ['balloon', 'party', 'celebrate', 'birthday'], svg: `<path d="M32 6q-18 0 -18 18q0 14 18 22q18 -8 18 -22q0 -18 -18 -18z" fill="#ef6b8a"/><path d="M32 46l-3 5h6z" fill="#ef6b8a"/><path d="M32 51q-6 4 0 8" fill="none"/><path d="M22 16q2 -5 8 -6" fill="none" stroke="#fff" stroke-width="2.6"/>` },
    { id: 'cat', name: 'Cat', tags: ['cat', 'pet', 'cute', 'animal'], svg: `<path d="M12 26l-2 -18l14 8q8 -3 16 0l14 -8l-2 18q4 6 0 14q-6 14 -20 14t-20 -14q-4 -8 0 -14z" fill="#ffc98a"/>${'<circle cx="24" cy="32" r="2.4" fill="#4b3a33" stroke="none"/><circle cx="40" cy="32" r="2.4" fill="#4b3a33" stroke="none"/>'}<path d="M29 38h6l-3 3z" fill="#f0627f"/><path d="M32 41q-3 4 -6 2M32 41q3 4 6 2" fill="none" stroke-width="1.6"/><path d="M10 38l-6 1M10 42l-6 3M54 38l6 1M54 42l6 3" fill="none" stroke-width="1.4"/>` },
    { id: 'gift', name: 'Gift', tags: ['gift', 'present', 'surprise', 'kind'], svg: `<rect x="10" y="26" width="44" height="30" rx="3" fill="#a8d8ff"/><rect x="8" y="18" width="48" height="12" rx="3" fill="#7ab8ef"/><path d="M32 18v38" fill="none" stroke="#ef6b8a" stroke-width="6"/><path d="M32 18q-10 -12 -16 -6t16 6q10 -12 16 -6t-16 6z" fill="#ef6b8a"/>` },
];
