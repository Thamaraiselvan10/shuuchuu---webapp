/*
 * Accent themes. Each theme gives the whole app one accent color pair.
 *
 * The names describe a *mood*, not a title: "Neon Rain" evokes a rainy
 * cyberpunk city without using anyone's franchise, characters or art. That
 * keeps the catalog free of trademark trouble and lets users read their own
 * favorite into it. The registry is data only, so future theme packs (backgrounds,
 * fonts, sounds, seasonal or user-made themes) only add fields here.
 *
 * Readability rule: an accent is used as a button fill under white text AND as
 * text/links on the dark background, so its relative luminance must stay in
 * [0.14, 0.30] (>= 3:1 against both). `readable()` enforces this for custom colors.
 */

// Shuuchuu Blue is the default (D-33, revised 2026-12-22; it was Ember). Ids never change, so saved choices keep working.
export const DEFAULT_ACCENT = 'shuuchuu';

export const ACCENTS = [
    { id: 'shuuchuu', name: 'Shuuchuu Blue', vibe: 'The calm, focused original', primary: '#4988C4', secondary: '#569CD6' },
    { id: 'ember-forge', name: 'Shuuchuu Ember', vibe: 'The warm, glowing signature', primary: '#E0572F', secondary: '#F08A5D' },
    { id: 'neon-rain', name: 'Neon Rain', vibe: 'A cyberpunk city after midnight rain', primary: '#D6336C', secondary: '#22B8CF' },
    { id: 'desert-spice', name: 'Desert Spice', vibe: 'Dunes, dust and a distant sun', primary: '#C27C2A', secondary: '#E0A458' },
    { id: 'emerald-court', name: 'Emerald Court', vibe: 'A quiet heist in a green-lit room', primary: '#2F9E6B', secondary: '#4CC38A' },
    { id: 'sakura-drift', name: 'Sakura Drift', vibe: 'Spring petals on a school-day breeze', primary: '#D9628F', secondary: '#F08CB0' },
    { id: 'midnight-orbit', name: 'Midnight Orbit', vibe: 'Starships, silence and violet space', primary: '#7C6CF0', secondary: '#A29BFE' },
    { id: 'deep-current', name: 'Deep Current', vibe: 'Teal water, far below the surface', primary: '#1C9AB0', secondary: '#4FC3D9' },
    { id: 'golden-hour', name: 'Golden Hour', vibe: 'Warm light just before sunset', primary: '#BC7F0E', secondary: '#E2AC3A' },
    { id: 'noir-ink', name: 'Noir Ink', vibe: 'Black-and-white detective rain', primary: '#7C8AA0', secondary: '#A0ACBF' },
];

export const accentById = (id) => ACCENTS.find(a => a.id === id) || ACCENTS[0];

/* ---------- color math ---------- */

export const isHex = (v) => /^#[0-9a-f]{6}$/i.test(String(v || ''));
export const hexToRgb = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const rgbToHex = ([r, g, b]) => `#${[r, g, b].map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('')}`;
export const luminance = (hex) => {
    const [r, g, b] = hexToRgb(hex).map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
};

const MIN_L = 0.14;
const MAX_L = 0.30;

/** Pull a color into the readable range by mixing toward black or white. Returns { hex, adjusted }. */
export const readable = (hex) => {
    if (!isHex(hex)) return { hex: ACCENTS[0].primary, adjusted: true };
    let l = luminance(hex);
    if (l >= MIN_L && l <= MAX_L) return { hex: hex.toUpperCase(), adjusted: false };
    const target = l > MAX_L ? [0, 0, 0] : [255, 255, 255];
    const base = hexToRgb(hex);
    let out = hex;
    for (let t = 0.04; t <= 1; t += 0.04) {
        out = rgbToHex(base.map((c, i) => c + (target[i] - c) * t));
        l = luminance(out);
        if (l >= MIN_L && l <= MAX_L) break;
    }
    return { hex: out.toUpperCase(), adjusted: true };
};

/** A lighter companion for gradients and links. */
export const companion = (hex) => rgbToHex(hexToRgb(hex).map(c => c + (255 - c) * 0.22));

/** { primary, secondary, rgb } for a theme id or a custom hex. */
export const resolveAccent = (id, customHex) => {
    if (id === 'custom') {
        const { hex } = readable(customHex);
        return { primary: hex, secondary: companion(hex), rgb: hexToRgb(hex).join(', ') };
    }
    const a = accentById(id);
    return { primary: a.primary, secondary: a.secondary, rgb: hexToRgb(a.primary).join(', ') };
};
