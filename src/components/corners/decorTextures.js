import * as THREE from 'three';
import { mixHex } from '../../data/cornerDecor';

/*
 * Shuuchuu Corners wall and floor patterns (GAME-7 Step D), drawn on a canvas in code (no image files). Every pattern tiles.
 * One drawing function per pattern works in a 256 x 256 space, so the same code makes the room textures and the small
 * swatches in the Decorate panel. Textures and swatch pictures are cached by pattern and colours.
 * A wall tile is 1 m across, a floor tile 2 m (see WALL_TILE and FLOOR_TILE).
 */

export const WALL_TILE = 1;
export const FLOOR_TILE = 2;

const mulberry32 = (seed) => () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

const speckle = (g, rnd, n, a = 0.05) => {
    for (let i = 0; i < n; i++) {
        g.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(40,25,10,${a})`;
        g.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 2, 1 + rnd() * 2);
    }
};

const star = (g, x, y, r) => {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
        g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    g.closePath();
    g.fill();
};

/** Pieces of a row that add up to 256 (for flagstones). */
const split256 = (rnd, min, max) => {
    const out = [];
    let left = 256;
    while (left > 0) {
        let w = min + rnd() * (max - min);
        if (left - w < min) w = left;
        out.push(w);
        left -= w;
    }
    return out;
};

const WALL = {
    plain: (g, c1, c2, rnd) => {
        g.fillStyle = c1; g.fillRect(0, 0, 256, 256);
        speckle(g, rnd, 260, 0.035);
    },
    wainscot: (g, c1, c2, rnd) => { // used for the lower panel only: tall boards with a groove
        g.fillStyle = c2; g.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 4; i++) {
            g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(i * 64, 0, 2, 256);
            g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(i * 64 + 2, 0, 2, 256);
        }
        speckle(g, rnd, 120, 0.03);
    },
    stripes: (g, c1) => {
        g.fillStyle = c1; g.fillRect(0, 0, 256, 256);
        g.fillStyle = mixHex(c1, '#ffffff', 0.5);
        for (let i = 0; i < 4; i++) g.fillRect(i * 64, 0, 32, 256);
        g.fillStyle = 'rgba(0,0,0,0.04)';
        for (let i = 0; i < 4; i++) g.fillRect(i * 64 + 32, 0, 2, 256);
    },
    panels: (g, c1, c2, rnd) => { // vertical wood panels with grain
        const base = c1;
        for (let i = 0; i < 4; i++) {
            g.fillStyle = mixHex(base, i % 2 ? '#2a1a10' : '#ffffff', 0.06 + rnd() * 0.05);
            g.fillRect(i * 64, 0, 64, 256);
            g.fillStyle = 'rgba(60,35,20,0.10)';
            for (let k = 0; k < 5; k++) g.fillRect(i * 64 + 6 + rnd() * 50, 0, 1, 256);
            g.fillStyle = 'rgba(30,18,8,0.35)'; g.fillRect(i * 64, 0, 3, 256);
            g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(i * 64 + 3, 0, 2, 256);
        }
    },
    dots: (g, c1) => {
        g.fillStyle = c1; g.fillRect(0, 0, 256, 256);
        g.fillStyle = mixHex(c1, '#ffffff', 0.55);
        for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
            const x = i * 64 + (j % 2 ? 32 : 0) + 16, y = j * 64 + 16;
            for (const dx of [0, -256, 256]) { g.beginPath(); g.arc(x + dx, y, 10, 0, Math.PI * 2); g.fill(); }
        }
    },
    stars: (g, c1) => {
        g.fillStyle = c1; g.fillRect(0, 0, 256, 256);
        g.fillStyle = mixHex(c1, '#fff6d0', 0.7);
        const spots = [[40, 36, 11], [150, 20, 7], [220, 84, 12], [96, 112, 8], [30, 170, 9], [180, 168, 11], [112, 226, 12], [236, 236, 7], [70, 70, 4], [200, 130, 4], [140, 80, 4], [20, 240, 5]];
        for (const [x, y, r] of spots) for (const dx of [0, -256]) for (const dy of [0, -256]) star(g, x - dx, y - dy, r);
    },
    brick: (g, c1, c2, rnd) => {
        const brick = mixHex(c1, '#5a2a1a', 0.22), mortar = mixHex(c1, '#ffffff', 0.55);
        g.fillStyle = mortar; g.fillRect(0, 0, 256, 256);
        for (let r = 0; r < 8; r++) {
            for (let k = -1; k < 3; k++) {
                const x = k * 128 + (r % 2 ? 64 : 0);
                g.fillStyle = mixHex(brick, rnd() > 0.5 ? '#ffffff' : '#2a1a10', 0.04 + rnd() * 0.1);
                g.fillRect(x + 3, r * 32 + 3, 122, 26);
                g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x + 3, r * 32 + 3, 122, 3);
            }
        }
    },
    tiles: (g, c1) => {
        g.fillStyle = mixHex(c1, '#8d8a84', 0.35); g.fillRect(0, 0, 256, 256);
        for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
            g.fillStyle = mixHex(c1, '#ffffff', (i + j) % 2 ? 0.14 : 0.05);
            g.fillRect(i * 128 + 4, j * 128 + 4, 120, 120);
            g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(i * 128 + 8, j * 128 + 8, 100, 6);
            g.fillStyle = 'rgba(0,0,0,0.07)'; g.fillRect(i * 128 + 8, j * 128 + 112, 112, 6);
        }
    },
};

const FLOOR = {
    planks: (g, c1, c2, rnd) => {
        const rows = 8;
        for (let i = 0; i < rows; i++) {
            const h = 256 / rows;
            let x = -rnd() * 128;
            while (x < 256) {
                const w = 96 + rnd() * 96;
                g.fillStyle = mixHex(c1, c2, rnd());
                g.fillRect(x, i * h, w, h);
                g.fillStyle = 'rgba(60,35,20,0.4)'; g.fillRect(x, i * h, 2, h);
                x += w;
            }
            g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, i * h + 2, 256, 2);
            g.fillStyle = 'rgba(60,35,20,0.45)'; g.fillRect(0, i * h, 256, 2);
        }
    },
    herringbone: (g, c1, c2, rnd) => {
        g.fillStyle = mixHex(c2, '#000000', 0.25); g.fillRect(0, 0, 256, 256);
        const cell = 32;
        for (let j = -1; j <= 8; j++) for (let i = -1; i <= 8; i++) {
            g.save();
            g.translate(i * cell + cell / 2, j * cell + cell / 2);
            g.rotate(((i + j) % 2 ? 1 : -1) * Math.PI / 4);
            g.fillStyle = mixHex(c1, c2, ((i * 7 + j * 13) % 5) / 5);
            g.fillRect(-23, -6.5, 46, 13);
            g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(-23, -6.5, 46, 2);
            g.restore();
        }
    },
    tiles: (g, c1, c2, rnd) => {
        g.fillStyle = mixHex(c2, '#000000', 0.35); g.fillRect(0, 0, 256, 256);
        for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
            g.fillStyle = mixHex(c1, c2, rnd() * 0.8);
            g.fillRect(i * 64 + 2, j * 64 + 2, 60, 60);
            g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(i * 64 + 4, j * 64 + 4, 56, 3);
        }
    },
    checker: (g, c1) => {
        const light = mixHex(c1, '#f6f0e4', 0.75);
        for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
            g.fillStyle = (i + j) % 2 ? light : c1;
            g.fillRect(i * 64, j * 64, 64, 64);
        }
        g.fillStyle = 'rgba(0,0,0,0.08)';
        for (let k = 0; k < 4; k++) { g.fillRect(k * 64, 0, 1, 256); g.fillRect(0, k * 64, 256, 1); }
    },
    carpet: (g, c1, c2, rnd) => {
        g.fillStyle = c1; g.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 1800; i++) {
            g.fillStyle = rnd() > 0.5 ? mixHex(c1, '#ffffff', 0.16) : mixHex(c1, '#000000', 0.14);
            g.fillRect(rnd() * 256, rnd() * 256, 2, 2);
        }
        g.strokeStyle = mixHex(c1, '#ffffff', 0.28); g.lineWidth = 3;
        g.strokeRect(14, 14, 228, 228);
    },
    stone: (g, c1, c2, rnd) => {
        g.fillStyle = mixHex(c2, '#000000', 0.4); g.fillRect(0, 0, 256, 256);
        let y = 0;
        const heights = split256(rnd, 40, 80);
        for (const h of heights) {
            let x = 0;
            for (const w of split256(rnd, 60, 120)) {
                g.fillStyle = mixHex(c1, c2, rnd());
                g.fillRect(x + 2, y + 2, w - 4, h - 4);
                g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(x + 2, y + 2, w - 4, 3);
                x += w;
            }
            y += h;
        }
        speckle(g, rnd, 220, 0.06);
    },
};

export const drawPattern = (kind, pattern, c1, c2, size = 256, canvas = null) => {
    const c = canvas || document.createElement('canvas');
    c.width = size; c.height = size;
    const g = c.getContext('2d');
    g.save();
    g.scale(size / 256, size / 256);
    const set = kind === 'floor' ? FLOOR : WALL;
    (set[pattern] || set[kind === 'floor' ? 'planks' : 'plain'])(g, c1, c2, mulberry32(hashStr(`${kind}:${pattern}`)));
    g.restore();
    return c;
};

const texCache = new Map();
/** A cached repeating texture (shared: clone it to give a surface its own repeat). */
export const patternTexture = (kind, pattern, c1, c2) => {
    const key = `${kind}:${pattern}:${c1}:${c2}`;
    let t = texCache.get(key);
    if (!t) {
        t = new THREE.CanvasTexture(drawPattern(kind, pattern, c1, c2, 256));
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        texCache.set(key, t);
    }
    return t;
};

const swatchCache = new Map();
/** A small square picture (data URL) of a pattern in a colour, for the Decorate swatches. */
export const swatchUrl = (kind, pattern, c1, c2, size = 72) => {
    const key = `${kind}:${pattern}:${c1}:${c2}:${size}`;
    let u = swatchCache.get(key);
    if (!u) {
        // The wainscot swatch shows the whole look: plain upper wall over the boards.
        const cv = drawPattern(kind, pattern === 'wainscot' && kind === 'wall' ? 'plain' : pattern, c1, c2, size);
        if (kind === 'wall' && pattern === 'wainscot') {
            const low = drawPattern('wall', 'wainscot', c1, c2, size);
            const g = cv.getContext('2d');
            g.drawImage(low, 0, 0, size, size, 0, size * 0.58, size, size * 0.42);
            g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(0, size * 0.56, size, size * 0.04);
        }
        u = cv.toDataURL('image/png');
        swatchCache.set(key, u);
    }
    return u;
};
