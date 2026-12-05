import React from 'react';

/*
 * Time-of-day lights shared by the games. Each game owns its look table (L) and sun position;
 * this keeps the rig (hemisphere + ambient + one shadow-casting sun) in one place.
 * L = { sun, sunI, amb, hemi: [sky, ground] }
 */
export const PhaseLights = ({ L, sunPos, shadowSize = 1024, shadowRange = 10 }) => (
    <>
        <hemisphereLight args={[L.hemi[0], L.hemi[1], L.amb]} />
        <ambientLight intensity={L.amb * 0.5} />
        <directionalLight
            position={sunPos}
            color={L.sun}
            intensity={L.sunI}
            castShadow
            shadow-mapSize={[shadowSize, shadowSize]}
            shadow-camera-left={-shadowRange}
            shadow-camera-right={shadowRange}
            shadow-camera-top={shadowRange}
            shadow-camera-bottom={-shadowRange}
            shadow-bias={-0.0005}
        />
    </>
);
