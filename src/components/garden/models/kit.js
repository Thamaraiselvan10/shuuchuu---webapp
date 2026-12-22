import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/*
 * Small geometry kit for the Shuuchuu Garden land (GAME-8, G-B): vertex-coloured parts merged into one geometry, so a whole
 * field (furrows, grass, stones, stumps, hedges) is one draw call. Same idea as the Shuuchuu Corners outside (corners/Outside.jsx).
 */

const V3 = THREE.Vector3, Q = THREE.Quaternion, E = THREE.Euler, M4 = THREE.Matrix4;
const tmp = new THREE.Color();

/** A geometry with a flat colour baked in and a transform applied. */
export const part = (geo, color, m = {}) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    g.applyMatrix4(new M4().compose(
        new V3(m.x || 0, m.y || 0, m.z || 0),
        new Q().setFromEuler(new E(m.rx || 0, m.ry || 0, m.rz || 0)),
        new V3(m.sx ?? 1, m.sy ?? 1, m.sz ?? 1),
    ));
    const n = g.attributes.position.count;
    const c = new Float32Array(n * 3);
    tmp.set(color);
    for (let i = 0; i < n; i++) { c[i * 3] = tmp.r; c[i * 3 + 1] = tmp.g; c[i * 3 + 2] = tmp.b; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return g;
};

/** Merge parts (call with at least one part). Returns null for an empty list. */
export const join = (list) => (list.length ? mergeGeometries(list, false) : null);

export const cyl = (r, rb, h, seg = 6) => new THREE.CylinderGeometry(r, rb, h, seg);
export const cone = (r, h, seg = 5) => new THREE.ConeGeometry(r, h, seg);
export const blob = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/** Shade a hex colour (k < 1 darker, k > 1 lighter). */
export const shade = (hex, k) => `#${tmp.set(hex).multiplyScalar(k).getHexString()}`;
/** Mix two hex colours (t = 0 gives a, 1 gives b). */
export const mix = (a, b, t) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;
