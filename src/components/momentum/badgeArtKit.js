/* Tiny helpers for the badge emblems (MOM-7). Everything returns an SVG path "d" string. */

/** A circle as a path. */
export const C = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

/** A five-point star around (x, y) with outer radius r. */
export const STAR = (x, y, r) => {
    const pts = [];
    for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 ? r * 0.45 : r;
        pts.push(`${(x + rr * Math.cos(a)).toFixed(1)} ${(y + rr * Math.sin(a)).toFixed(1)}`);
    }
    return `M${pts.join('L')}z`;
};

/** n short lines pointing out from (x, y), from radius r1 to r2. Returns an array of paths. */
export const burst = (x, y, r1, r2, n) => Array.from({ length: n }, (_, i) => {
    const a = (i * 2 * Math.PI) / n;
    const f = (r) => `${(x + r * Math.cos(a)).toFixed(1)} ${(y + r * Math.sin(a)).toFixed(1)}`;
    return `M${f(r1)}L${f(r2)}`;
});
