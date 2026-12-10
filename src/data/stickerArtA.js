/* DIARY-6: original sticker drawings, part A (moods, weather). 64x64 viewBox, flat colour, thin brown line.
   Each is the inside of an <svg>; stickerArt.js wraps them and adds the white die-cut edge. */
const INK = '#4b3a33';
const dot = (x, y, r = 2.3) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${INK}" stroke="none"/>`;
const face = (fill, inner) => `<circle cx="32" cy="32" r="24" fill="${fill}"/>${inner}`;
const blush = (c = '#ff9fa8') => `<ellipse cx="19" cy="38" rx="4" ry="2.6" fill="${c}" stroke="none" opacity=".75"/><ellipse cx="45" cy="38" rx="4" ry="2.6" fill="${c}" stroke="none" opacity=".75"/>`;

export const MOODS_ART = [
    { id: 'happy', name: 'Happy', tags: ['joy', 'smile', 'good'], svg: face('#ffd45a', `${dot(23, 27)}${dot(41, 27)}<path d="M20 36q12 14 24 0z" fill="#fff" />${blush()}`) },
    { id: 'calm', name: 'Calm', tags: ['peace', 'relaxed', 'content'], svg: face('#b9e3c6', `<path d="M18 28q5 -5 10 0M36 28q5 -5 10 0" fill="none"/><path d="M25 38q7 6 14 0" fill="none"/>${blush('#f6a8b0')}`) },
    { id: 'sad', name: 'Sad', tags: ['low', 'down', 'cry'], svg: face('#9cc9f0', `${dot(23, 28)}${dot(41, 28)}<path d="M24 43q8 -7 16 0" fill="none"/><path d="M44 34q3 5 0 8q-3 -3 0 -8z" fill="#e8f5ff"/>`) },
    { id: 'sleepy', name: 'Sleepy', tags: ['tired', 'rest', 'zzz'], svg: face('#cdbdf3', `<path d="M18 29h9M37 29h9" fill="none"/><ellipse cx="32" cy="42" rx="4" ry="3" fill="#fff"/><path d="M46 12h8l-8 8h8" fill="none" stroke-width="2.4"/>`) },
    { id: 'excited', name: 'Excited', tags: ['wow', 'energy', 'thrilled'], svg: face('#ffb866', `<path d="M17 24l6 6M29 24l-6 6M35 24l6 6M47 24l-6 6" fill="none"/><path d="M21 36h22q-2 13 -11 13t-11 -13z" fill="#fff"/><path d="M26 46q6 -4 12 0" fill="#ff8f8f" stroke="none"/>`) },
    { id: 'loved', name: 'Loved', tags: ['love', 'heart', 'adore'], svg: face('#ffc9da', `<path d="M23 31l-5 -5q-2 -4 2 -5q3 0 3 3q0 -3 3 -3q4 1 2 5z" fill="#ec5a7a"/><path d="M42 31l-5 -5q-2 -4 2 -5q3 0 3 3q0 -3 3 -3q4 1 2 5z" fill="#ec5a7a"/><path d="M24 39q8 8 16 0" fill="none"/>${blush('#f58aa0')}`) },
    { id: 'proud', name: 'Proud', tags: ['confident', 'win', 'cool'], svg: face('#a9dca0', `<path d="M15 25h14v6q0 4 -7 4t-7 -4zM35 25h14v6q0 4 -7 4t-7 -4zM29 27h6" fill="${INK}"/><path d="M24 42q8 5 16 -1" fill="none"/><path d="M50 10l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z" fill="#ffd45a"/>`) },
    { id: 'overwhelmed', name: 'Overwhelmed', tags: ['stress', 'anxious', 'worried'], svg: face('#f5aaa6', `<circle cx="23" cy="28" r="4.5" fill="#fff"/><circle cx="41" cy="28" r="4.5" fill="#fff"/>${dot(24, 29, 1.8)}${dot(40, 29, 1.8)}<path d="M21 43q3 -4 6 0t6 0t6 0t4 0" fill="none"/><path d="M48 16q3 5 0 8q-3 -3 0 -8z" fill="#d8efff"/>`) },
];

const cloudPath = 'M19 44q-9 0 -9 -8t9 -8q2 -9 12 -9q9 0 11 8q11 0 11 9t-10 8z';
export const WEATHER_ART = [
    { id: 'sun', name: 'Sunny', tags: ['sun', 'warm', 'day'], svg: `<g stroke="#f0a000" stroke-width="3.2" fill="none"><path d="M32 6v7M32 51v7M6 32h7M51 32h7M13.6 13.6l5 5M45.4 45.4l5 5M13.6 50.4l5-5M45.4 18.6l5-5"/></g><circle cx="32" cy="32" r="14" fill="#ffd54a"/>` },
    { id: 'cloud', name: 'Cloudy', tags: ['cloud', 'grey', 'overcast'], svg: `<path d="${cloudPath}" fill="#e9eef5"/><path d="M24 34q4 -4 9 -2" fill="none" stroke="#fff" stroke-width="2.4"/>` },
    { id: 'rain', name: 'Rainy', tags: ['rain', 'wet', 'drizzle'], svg: `<path d="${cloudPath}" transform="translate(0 -6)" fill="#cfd9e6"/><path d="M22 42l-3 8M33 42l-3 8M44 42l-3 8" stroke="#3d8fd9" stroke-width="3.2" fill="none"/>` },
    { id: 'snow', name: 'Snowy', tags: ['snow', 'cold', 'winter'], svg: `<g stroke="#5aa6e0" stroke-width="3" fill="none"><path d="M32 8v48M11 20l42 24M11 44l42 -24"/><path d="M27 11l5 4 5-4M27 53l5-4 5 4"/></g><circle cx="32" cy="32" r="4" fill="#fff"/>` },
    { id: 'storm', name: 'Stormy', tags: ['storm', 'thunder', 'lightning'], svg: `<path d="${cloudPath}" transform="translate(0 -6)" fill="#9aa6bd"/><path d="M34 30l-9 14h7l-3 12 12 -17h-7z" fill="#ffd54a"/>` },
    { id: 'rainbow', name: 'Rainbow', tags: ['rainbow', 'hope', 'colour'], svg: `<path d="M8 46a24 24 0 0 1 48 0" fill="none" stroke="#ef6b6b" stroke-width="5"/><path d="M13 46a19 19 0 0 1 38 0" fill="none" stroke="#ffc65a" stroke-width="5"/><path d="M18 46a14 14 0 0 1 28 0" fill="none" stroke="#6cc58a" stroke-width="5"/><path d="M23 46a9 9 0 0 1 18 0" fill="none" stroke="#5aa6e0" stroke-width="5"/><path d="M4 50q4 -6 9 -2q4 4 8 -1" fill="#fff" stroke="none"/>` },
    { id: 'moon', name: 'Night', tags: ['moon', 'stars', 'night'], svg: `<path d="M40 8a22 22 0 1 0 16 36a18 18 0 0 1 -16 -36z" fill="#ffe08a"/><path d="M50 12l1.4 3.6 3.6 1.4-3.6 1.4-1.4 3.6-1.4-3.6-3.6-1.4 3.6-1.4z" fill="#ffd54a"/><circle cx="54" cy="30" r="2" fill="#ffd54a" stroke="none"/>` },
    { id: 'wind', name: 'Windy', tags: ['wind', 'breeze', 'air'], svg: `<g fill="none" stroke="#6aa9d8" stroke-width="3.4"><path d="M8 24h28q9 0 9 -7t-8 -6"/><path d="M8 34h38q9 0 9 7t-9 6"/><path d="M8 44h20q6 0 6 5t-6 5"/></g>` },
];
