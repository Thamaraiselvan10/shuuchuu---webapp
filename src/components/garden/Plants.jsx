import React from 'react';

/*
 * The small flower shapes the Shuuchuu Corners vases use (Flower, Cyl). The garden itself draws its plants in models/PlantModels.jsx
 * (GAME-8); the old garden scene, Almanac and picking were removed in G-C (Q-4).
 */

const Mat = ({ c, o = 1, e, ei = 0, r = 0.85 }) => (
    <meshStandardMaterial color={c} roughness={r} transparent={o < 1} opacity={o} emissive={e || '#000000'} emissiveIntensity={ei} />
);
const Ball = ({ p, rad, c, sc, o, seg = 10, e, ei }) => (
    <mesh position={p} scale={sc}>
        <sphereGeometry args={[rad, seg, Math.max(6, seg - 3)]} />
        <Mat c={c} o={o} e={e} ei={ei} />
    </mesh>
);
export const Cyl = ({ p, rt, rb, h, c, o, seg = 6, rot }) => (
    <mesh position={p} rotation={rot}>
        <cylinderGeometry args={[rt, rb ?? rt, h, seg]} />
        <Mat c={c} o={o} />
    </mesh>
);

const Petals = ({ n, r, len, wid, c, tilt = 0, o, y = 0 }) => Array.from({ length: n }).map((_, i) => {
    const a = (i / n) * Math.PI * 2;
    return (
        <mesh key={i} position={[Math.sin(a) * r, y, Math.cos(a) * r]} rotation={[tilt, a, 0]} scale={[wid, 0.02, len]}>
            <sphereGeometry args={[1, 8, 5]} />
            <Mat c={c} o={o} />
        </mesh>
    );
});

export const Flower = ({ sp, h, o }) => {
    const top = h;
    switch (sp.bloom) {
        case 'disc': // sunflower: big face tilted a little toward the camera
            return (
                <group position={[0, top, 0]} rotation={[-0.55, 0, 0]}>
                    <Cyl p={[0, 0, 0]} rt={0.17} h={0.05} c={sp.center} seg={14} rot={[Math.PI / 2, 0, 0]} o={o} />
                    <group position={[0, 0, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
                        <Petals n={12} r={0.2} len={0.09} wid={0.045} c={sp.petal} o={o} />
                    </group>
                </group>
            );
        case 'daisy':
            return (
                <group position={[0, top, 0]} rotation={[-0.35, 0, 0]}>
                    <group rotation={[Math.PI / 2, 0, 0]}>
                        <Petals n={9} r={0.1} len={0.08} wid={0.035} c={sp.petal} o={o} />
                    </group>
                    <Ball p={[0, 0, 0.02]} rad={0.055} c={sp.center} sc={[1, 1, 0.6]} o={o} />
                </group>
            );
        case 'cup':
            return (
                <group position={[0, top, 0]}>
                    <Ball p={[0, 0, 0]} rad={0.12} c={sp.petal} sc={[1, 1.2, 1]} o={o} />
                    <Ball p={[0.05, 0.03, 0]} rad={0.1} c={sp.petal} sc={[0.8, 1.2, 1]} o={o} />
                    <Ball p={[-0.05, 0.03, 0.02]} rad={0.1} c={sp.petal} sc={[0.8, 1.2, 1]} o={o} />
                    <Ball p={[0, 0.07, 0]} rad={0.04} c={sp.center} o={o} />
                </group>
            );
        case 'ball':
            return (
                <group position={[0, top, 0]}>
                    <Ball p={[0, 0, 0]} rad={0.15} c={sp.petal} sc={[1, 0.8, 1]} o={o} seg={12} />
                    <Ball p={[0, 0.06, 0]} rad={0.1} c={sp.center} o={o} />
                    <Ball p={[0, 0.1, 0]} rad={0.06} c={sp.petal} o={o} />
                </group>
            );
        case 'spike': // lavender: a few stems with stacked purple buds
            return (
                <group>
                    {[[0, 0, 1], [-0.08, 0.02, 0.8], [0.08, -0.02, 0.85]].map(([dx, dz, k], i) => (
                        <group key={i} position={[dx, 0, dz]}>
                            <Cyl p={[0, top * 0.5 * (1 - k) + 0.02, 0]} rt={0.012} h={top * k} c={sp.stem} o={o} />
                            {Array.from({ length: 5 }).map((__, j) => (
                                <Ball key={j} p={[(j % 2 ? 0.025 : -0.025), top * k * 0.55 + j * 0.055 * k, 0]} rad={0.04 * (1 - j * 0.1)} c={j % 2 ? sp.petal : sp.center} o={o} seg={8} />
                            ))}
                        </group>
                    ))}
                </group>
            );
        case 'cluster': // hydrangea: a rounded head of small blossoms
            return (
                <group position={[0, top, 0]}>
                    {Array.from({ length: 11 }).map((_, i) => {
                        const a = i * 2.4;
                        const rr = 0.04 + (i % 3) * 0.05;
                        return <Ball key={i} p={[Math.sin(a) * rr * 1.6, 0.05 + (i % 4) * 0.035 - rr * 0.4, Math.cos(a) * rr * 1.6]} rad={0.075} c={i % 2 ? sp.petal : sp.center} o={o} seg={8} />;
                    })}
                </group>
            );
        default:
            return null;
    }
};
