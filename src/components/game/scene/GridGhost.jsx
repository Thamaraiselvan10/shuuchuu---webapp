import React from 'react';

/** A flat translucent tile marker on the ground (placement preview, selection). x, z = top-left cell. */
export const GridGhost = ({ x, z, w = 1, d = 1, color, opacity = 0.35, y = 0.03, inset = 0.06 }) => (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[x + w / 2, y, z + d / 2]}>
        <planeGeometry args={[w - inset, d - inset]} />
        <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} />
    </mesh>
);
