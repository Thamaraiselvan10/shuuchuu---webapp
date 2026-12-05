import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/*
 * Shared camera rig for the games (D-24): a fixed angled view with a little rotate and zoom.
 * Limits are props so each game can pick its own. Renders on demand: controls call invalidate.
 */

export const DEFAULT_LIMITS = {
    minDistance: 9, maxDistance: 22, minPolar: 0.55, maxPolar: 1.15, azimuth: Math.PI / 4, azimuthRange: 0.65,
};

/** Camera start position for a target, distance, polar and azimuth angle. */
export const camPosition = (target, r, pol = 0.95, az = Math.PI / 4) => [
    target[0] + r * Math.sin(pol) * Math.sin(az),
    target[1] + r * Math.cos(pol),
    target[2] + r * Math.sin(pol) * Math.cos(az),
];

export const CameraRig = ({ target, limits, enabled = true }) => {
    const { camera, gl, invalidate } = useThree();
    const L = { ...DEFAULT_LIMITS, ...limits };
    useEffect(() => {
        const c = new OrbitControls(camera, gl.domElement);
        c.target.set(...target);
        c.enablePan = false;
        c.enableDamping = false;
        c.enabled = enabled;
        c.minDistance = L.minDistance;
        c.maxDistance = L.maxDistance;
        c.minPolarAngle = L.minPolar;
        c.maxPolarAngle = L.maxPolar;
        c.minAzimuthAngle = L.azimuth - L.azimuthRange;
        c.maxAzimuthAngle = L.azimuth + L.azimuthRange;
        c.update();
        c.addEventListener('change', invalidate);
        return () => { c.removeEventListener('change', invalidate); c.dispose(); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [camera, gl, invalidate, target, enabled, L.minDistance, L.maxDistance, L.minPolar, L.maxPolar, L.azimuth, L.azimuthRange]);
    return null;
};
