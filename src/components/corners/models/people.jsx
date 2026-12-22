import React from 'react';
import { B, Y, S, K, T, Mat, PALETTE as P, INK } from './parts';

/*
 * People (GAME-7 Step D2): twelve original low-poly cozy figures. Rounded capsule bodies, round heads, small hands, a soft
 * face (two dots, rosy cheeks, a tiny smile). v = { a: top, b: trousers, c: skin }; hair follows the skin tone.
 * Adults are about 1.7 m, the child 1.1 m. Standing figures stand on the floor; sitting and lying figures are drawn on the
 * ground with their legs forward, so they can sit on a sofa, a bed or the floor. Facing +z, origin in the middle of the footprint.
 *
 * Figure is the one body: the root sits at the hip; torso, head, arms and legs hang from it. Angles are Euler radians:
 * an arm [rx, rz, elbowX, elbowZ] (rx negative swings it forward), a leg [rx, rz] with a knee bend.
 */

const Cap = ({ p = [0, 0, 0], r, len, c, rot, sc }) => (
    <mesh position={p} rotation={rot} scale={sc} castShadow receiveShadow>
        <capsuleGeometry args={[r, Math.max(0.001, len), 3, 8]} />
        <Mat c={c} />
    </mesh>
);

const HAIR = { '#f1c9a5': '#7a4a2a', '#c68e66': '#2f2019', '#8d5a3b': '#1f1612', '#e8b890': '#c98f4a', '#a8704a': '#4a2f22' };
const hairOf = (skin) => HAIR[skin] || '#4a3426';

const Arm = ({ s, a = [0, 0, 0, 0], c, skin, r = 0.045, children }) => (
    <group position={[s * 0.2, 0.56, 0]} rotation={[a[0], 0, a[1]]}>
        <Cap p={[0, -0.14, 0]} r={r} len={0.28 - 2 * r} c={c} />
        <group position={[0, -0.28, 0]} rotation={[a[2], 0, a[3]]}>
            <Cap p={[0, -0.13, 0]} r={r * 0.9} len={0.26 - 1.8 * r} c={skin} />
            <S p={[0, -0.275, 0]} r={0.05} c={skin} seg={6} />
            {children}
        </group>
    </group>
);

const Leg = ({ s, a = [0, 0], knee = 0, c, shoe = '#5b4636' }) => (
    <group position={[s * 0.085, 0, 0]} rotation={[a[0], 0, a[1]]}>
        <Cap p={[0, -0.2, 0]} r={0.075} len={0.25} c={c} />
        <group position={[0, -0.4, 0]} rotation={[knee, 0, 0]}>
            <Cap p={[0, -0.19, 0]} r={0.065} len={0.25} c={c} />
            <B p={[0, -0.37, 0.05]} s={[0.1, 0.07, 0.22]} c={shoe} />
        </group>
    </group>
);

const Head = ({ skin, hair = 'short', eyes = 'open', hs = 1, mouth = true, hat }) => {
    const hc = hairOf(skin);
    return (
        <group scale={hs}>
            <S p={[0, 0, 0]} r={0.12} c={skin} seg={10} />
            {[-0.045, 0.045].map(x => (eyes === 'open'
                ? <S key={x} p={[x, 0.01, 0.108]} r={0.014} c={INK} seg={5} />
                : <B key={x} p={[x, 0.008, 0.113]} s={[0.036, 0.008, 0.006]} c={INK} rot={[0, 0, x * 3]} />))}
            {[-0.075, 0.075].map(x => <S key={x} p={[x, -0.03, 0.095]} r={0.02} c="#f0a4a0" sc={[1, 0.7, 0.4]} seg={5} />)}
            {mouth && <T p={[0, -0.035, 0.116]} r={0.026} t={0.005} c="#b5574f" arc={Math.PI} rot={[0, 0, Math.PI]} seg={8} />}
            {hair !== 'none' && <S p={[0, 0.03, -0.02]} r={0.128} c={hc} sc={[1, 0.88, 1]} seg={9} />}
            {hair === 'short' && <B p={[0, 0.085, 0.085]} s={[0.17, 0.035, 0.05]} c={hc} rot={[0.35, 0, 0]} />}
            {hair === 'bun' && <S p={[0, 0.15, -0.02]} r={0.06} c={hc} seg={7} />}
            {hair === 'long' && <Cap p={[0, -0.1, -0.075]} r={0.1} len={0.14} c={hc} sc={[1, 1, 0.7]} />}
            {hair === 'curly' && [[-0.09, 0.07], [0.09, 0.07], [0, 0.12], [-0.11, -0.02], [0.11, -0.02]].map(([x, y], i) => <S key={i} p={[x, y, -0.02]} r={0.05} c={hc} seg={6} />)}
            {hat}
        </group>
    );
};

/** One person. hip = hip height (0.8 standing, 0.14 sitting on the ground). lie lays them on their back. */
const Figure = ({
    v, hip = 0.8, la, ra, ll, rl, lk = 0, rk = 0, head = [0, 0, 0], hair = 'short', eyes = 'open', hs = 1.1, k = 1, pos = [0, 0, 0], rotY = 0, lie = false,
    lean = 0, apron, hat, lHand, rHand, children,
}) => (
    <group position={pos} rotation={[0, rotY, 0]} scale={k}>
        <group position={[0, hip, 0]} rotation={lie ? [-Math.PI / 2, 0, 0] : [lean, 0, 0]}>
            <S p={[0, 0, 0]} r={0.15} c={v.b} sc={[1, 0.62, 0.74]} seg={9} />
            <Cap p={[0, 0.34, 0]} r={0.15} len={0.3} c={v.a} sc={[1, 1, 0.74]} />
            {apron && <B p={[0, 0.3, 0.1]} s={[0.26, 0.4, 0.02]} c={apron} />}
            <Y p={[0, 0.67, 0]} r={0.042} h={0.1} c={v.c} seg={8} />
            <group position={[0, 0.79, 0]} rotation={head}><Head skin={v.c} hair={hair} eyes={eyes} hs={hs} hat={hat} /></group>
            <Arm s={1} a={ra} c={v.a} skin={v.c}>{rHand}</Arm>
            <Arm s={-1} a={la} c={v.a} skin={v.c}>{lHand}</Arm>
            <Leg s={1} a={rl} knee={rk} c={v.b} />
            <Leg s={-1} a={ll} knee={lk} c={v.b} />
            {children}
        </group>
    </group>
);

const SIT = { l: [-1.5, 0.12], r: [-1.5, -0.12] };

/* ---------- Sitting and lying ---------- */

export const Reading = ({ v }) => (
    <Figure v={v} hip={0.13} hair="long" head={[0.4, 0, 0]} la={[-1.05, -0.2, -1.0, 0]} ra={[-1.05, 0.2, -1.0, 0]} ll={SIT.l} rl={SIT.r} lk={-0.2} rk={-0.2} lean={0.06}>
        <group position={[0, 0.42, 0.26]} rotation={[-0.35, 0, 0]}>
            <B p={[-0.1, 0, 0]} s={[0.2, 0.03, 0.26]} c={P.cream} rot={[0, 0, 0.12]} />
            <B p={[0.1, 0, 0]} s={[0.2, 0.03, 0.26]} c={P.cream} rot={[0, 0, -0.12]} />
            <B p={[0, -0.012, 0]} s={[0.42, 0.014, 0.28]} c={v.a === P.sage ? P.terracotta : '#8a3b34'} />
        </group>
    </Figure>
);

export const TeaBreak = ({ v }) => (
    <Figure v={v} hip={0.13} hair="bun" head={[0.1, 0.15, 0.05]} la={[-0.5, -0.3, -1.0, 0]} ll={SIT.l} rl={SIT.r} lk={0.1} rk={0.1}
        ra={[-0.7, 0.1, -1.55, 0.2]}
        rHand={(
            <group position={[0, -0.02, 0.05]}>
                <Y p={[0, 0.02, 0.03]} r={0.04} h={0.09} c={P.cream} seg={9} />
                <Y p={[0, 0.062, 0.03]} r={0.032} h={0.006} c="#6b3f22" seg={9} />
                <T p={[0.045, 0.02, 0.03]} r={0.02} t={0.007} c={P.cream} arc={Math.PI * 1.2} rot={[0, 0, -Math.PI * 0.6]} seg={7} />
            </group>
        )} />
);

export const Knitting = ({ v }) => (
    <Figure v={v} hip={0.13} hair="bun" head={[0.45, 0, 0]} la={[-1.0, -0.15, -1.05, 0]} ra={[-1.0, 0.15, -1.05, 0]} ll={SIT.l} rl={SIT.r} lk={-0.15} rk={-0.15} lean={0.05}>
        {[-1, 1].map(s => <Y key={s} p={[s * 0.07, 0.44, 0.3]} r={0.008} h={0.28} c={P.wood} seg={5} rot={[0.5, 0, s * 0.55]} />)}
        <B p={[0, 0.34, 0.3]} s={[0.2, 0.2, 0.025]} c={v.b === '#2d3142' ? P.terracotta : v.a} rot={[0.1, 0, 0]} />
        <S p={[0.22, 0.04, 0.34]} r={0.09} c="#e8647c" seg={8} />
        <T p={[0.22, 0.04, 0.34]} r={0.092} t={0.006} c="#f6a5b3" rot={[0.4, 0.2, 0]} seg={10} />
        <T p={[0.22, 0.04, 0.34]} r={0.092} t={0.006} c="#f6a5b3" rot={[1.2, 0.8, 0]} seg={10} />
    </Figure>
);

export const Sleeping = ({ v }) => (
    <group>
        <B p={[0, 0.06, -0.8]} s={[0.5, 0.12, 0.34]} c={P.cream} rot={[-0.1, 0, 0]} />
        <Figure v={v} hip={0.2} pos={[0, 0, 0.1]} lie eyes="closed" hair="long" head={[0, 0, 0.18]} la={[0.1, -0.25, 0, 0]} ra={[0.1, 0.25, 0, 0]} ll={[0, 0.04]} rl={[0, -0.04]} />
        <B p={[0, 0.19, 0.38]} s={[0.62, 0.17, 1.0]} c={v.a === '#6c8fba' ? P.sage : P.blue} />
        <B p={[0, 0.275, 0.38]} s={[0.64, 0.02, 0.2]} c={P.cream} />
        <B p={[0, 0.286, 0.1]} s={[0.64, 0.012, 0.05]} c={P.cream} />
    </group>
);

/* ---------- Standing ---------- */

export const Baking = ({ v }) => (
    <Figure v={v} hair="none" eyes="open" apron={P.cream} head={[0.12, 0, 0]} la={[-0.55, -0.1, -1.1, 0]} ra={[-0.5, 0.15, -1.35, 0.1]}
        hat={(
            <group>
                <Y p={[0, 0.14, 0]} r={0.105} h={0.1} c={P.white} seg={10} />
                <S p={[0, 0.22, 0]} r={0.13} c={P.white} sc={[1, 0.7, 1]} seg={9} />
            </group>
        )}
        rHand={<Y p={[0.03, 0.07, 0.08]} r={0.01} h={0.3} c={P.wood} seg={5} rot={[-0.6, 0, 0.4]} />}>
        <group position={[-0.02, 0.28, 0.3]}>
            <Y p={[0, 0.02, 0]} r={0.15} rb={0.1} h={0.15} c={v.a === '#e8a24c' ? P.blue : '#e8a24c'} seg={11} />
            <Y p={[0, 0.085, 0]} r={0.13} h={0.01} c="#f3e4c2" seg={11} />
            <S p={[0.04, 0.1, 0.02]} r={0.03} c="#f3e4c2" seg={5} />
        </group>
    </Figure>
);

export const Painting = ({ v }) => (
    <group>
        <Figure v={v} pos={[-0.22, 0, -0.18]} hair="curly" head={[0, -0.25, 0]} la={[-0.7, -0.2, -1.45, 0]} ra={[-1.0, 0.35, -0.55, 0.3]} apron="#efe4d0"
            rHand={<Y p={[0, 0.0, 0.05]} r={0.008} h={0.2} c={P.woodDark} seg={5} rot={[-1.4, 0, 0]} />}
            lHand={(
                <group position={[0, -0.0, 0.07]}>
                    <S p={[0, 0, 0]} r={0.1} c={P.cream} sc={[1, 0.12, 0.8]} seg={8} />
                    {[[-0.04, '#e8647c'], [0.0, '#dba543'], [0.04, '#6c8fba']].map(([x, c]) => <S key={c} p={[x, 0.015, 0.0]} r={0.016} c={c} seg={5} />)}
                </group>
            )} />
        <group position={[0.2, 0, 0.36]} rotation={[0, Math.PI, 0]}>
            {[[-0.2, 0.2], [0.2, 0.2]].map(([x, z], i) => <B key={i} p={[x, 0.7, -0.1]} s={[0.04, 1.4, 0.04]} c={P.wood} rot={[0.12, 0, x * 0.25]} />)}
            <B p={[0, 0.65, 0.2]} s={[0.04, 1.3, 0.04]} c={P.wood} rot={[-0.22, 0, 0]} />
            <B p={[0, 0.62, -0.1]} s={[0.56, 0.03, 0.06]} c={P.wood} />
            <B p={[0, 1.0, -0.09]} s={[0.5, 0.4, 0.025]} c={P.cream} />
            <B p={[0, 1.0, -0.075]} s={[0.46, 0.36, 0.006]} c="#f7d7a8" />
            <S p={[-0.1, 1.04, -0.07]} r={0.07} c="#e8925a" sc={[1, 1, 0.1]} seg={7} />
            <B p={[0.05, 0.9, -0.07]} s={[0.34, 0.12, 0.006]} c="#8fb08a" />
            <B p={[0.08, 1.1, -0.07]} s={[0.2, 0.1, 0.006]} c="#9ec4e8" />
        </group>
    </group>
);

export const Violin = ({ v }) => (
    <Figure v={v} hair="short" head={[0.1, 0.3, -0.22]} la={[-0.9, 0.3, -1.4, 0]} ra={[-0.9, -0.15, -1.1, 0]} ll={[0, 0.07]} rl={[0.1, -0.07]}
        rHand={<B p={[-0.2, 0.02, 0]} s={[0.56, 0.012, 0.012]} c="#efe4d0" rot={[0, 0.2, 0.1]} />}>
        <group position={[-0.03, 0.68, 0.14]} rotation={[0.4, -0.55, 0]}>
            <S p={[0, 0, 0.08]} r={0.1} c="#b86a3c" sc={[0.9, 0.3, 1.25]} seg={9} />
            <B p={[0, 0.012, 0.08]} s={[0.05, 0.012, 0.2]} c={P.woodDark} />
            <B p={[0, 0.0, 0.3]} s={[0.035, 0.02, 0.3]} c={P.woodDark} />
            <S p={[0, 0.0, 0.46]} r={0.024} c={P.woodDark} seg={5} />
        </group>
    </Figure>
);

export const GiftCarrier = ({ v }) => (
    <Figure v={v} hair="long" head={[0.05, 0, 0.06]} la={[-1.05, -0.28, -0.4, 0]} ra={[-1.05, 0.28, -0.4, 0]} ll={[0, 0.03]} rl={[0, -0.03]}>
        <group position={[0, 0.4, 0.33]}>
            <B p={[0, 0, 0]} s={[0.3, 0.26, 0.3]} c="#c4483f" />
            <B p={[0, 0.001, 0]} s={[0.05, 0.27, 0.31]} c="#f0c068" />
            <B p={[0, 0.001, 0]} s={[0.31, 0.27, 0.05]} c="#f0c068" />
            <S p={[-0.04, 0.15, 0]} r={0.045} c="#f0c068" sc={[1.2, 0.8, 0.8]} seg={6} />
            <S p={[0.04, 0.15, 0]} r={0.045} c="#f0c068" sc={[1.2, 0.8, 0.8]} seg={6} />
        </group>
    </Figure>
);

export const Gardening = ({ v }) => (
    <group>
        <Figure v={v} pos={[-0.1, 0, -0.1]} hair="none" hat={(
            <group>
                <Y p={[0, 0.1, 0]} r={0.2} h={0.015} c="#e6c77a" seg={12} />
                <Y p={[0, 0.14, 0]} r={0.11} rb={0.12} h={0.09} c="#e6c77a" seg={10} />
                <Y p={[0, 0.115, 0]} r={0.116} h={0.025} c={v.a} seg={10} />
            </group>
        )} lean={0.1} head={[0.15, 0, 0]} la={[0.2, -0.45, -0.2, 0]} ra={[-0.9, 0.3, -0.45, 0]} ll={[0, 0.05]} rl={[0, -0.05]}
            rHand={(
                <group position={[0, -0.04, 0.05]} rotation={[0.3, 0, 0]}>
                    <Y p={[0, 0, 0.0]} r={0.075} h={0.13} c="#6c8fba" seg={9} />
                    <Y p={[0, 0.067, 0]} r={0.06} h={0.006} c="#2d3142" seg={9} />
                    <K p={[0, 0.05, 0.14]} r={0.018} h={0.2} c="#6c8fba" rot={[Math.PI / 2 + 0.6, 0, 0]} seg={6} />
                    <T p={[0, 0.0, -0.075]} r={0.06} t={0.01} c="#5b7ea8" arc={Math.PI} rot={[0, Math.PI / 2, 0]} seg={8} />
                    {[[0.0, -0.05, 0.28], [0.02, -0.12, 0.3], [-0.02, -0.2, 0.31]].map(([x, y, z], i) => <S key={i} p={[x, y, z]} r={0.012} c="#9ec4e8" seg={5} />)}
                </group>
            )} />
        <group position={[0.15, 0, 0.3]}>
            <Y p={[0, 0.06, 0]} r={0.1} rb={0.075} h={0.12} c={P.terracotta} seg={9} />
            <Y p={[0, 0.115, 0]} r={0.09} h={0.01} c="#6b4a35" seg={9} />
            <Y p={[0, 0.17, 0]} r={0.008} h={0.1} c={P.leaf} seg={5} />
            {[-1, 1].map(s => <S key={s} p={[s * 0.04, 0.2, 0]} r={0.04} c={P.leaf} sc={[1, 0.3, 0.6]} rot={[0, 0, s * 0.5]} seg={6} />)}
        </group>
    </group>
);

export const Child = ({ v }) => (
    <Figure v={v} k={0.65} hs={1.28} hair="curly" head={[0.1, 0, 0.05]} la={[-0.95, -0.3, -0.9, 0]} ra={[-0.95, 0.3, -0.9, 0]} ll={[0, 0.04]} rl={[0, -0.04]} apron={undefined}>
        <group position={[0, 0.34, 0.27]}>
            <S p={[0, 0, 0]} r={0.1} c="#b9875a" sc={[1, 1.15, 0.8]} seg={8} />
            <S p={[0, 0.14, 0]} r={0.075} c="#b9875a" seg={8} />
            {[-0.06, 0.06].map(x => <S key={x} p={[x, 0.2, 0]} r={0.03} c="#b9875a" seg={6} />)}
            <S p={[0, 0.13, 0.065]} r={0.03} c="#e0c39a" seg={6} />
            {[-0.025, 0.025].map(x => <S key={x} p={[x, 0.16, 0.065]} r={0.008} c={INK} seg={4} />)}
            {[-0.08, 0.08].map(x => <S key={x} p={[x, -0.1, 0.02]} r={0.04} c="#b9875a" seg={6} />)}
        </group>
    </Figure>
);

export const Hug = ({ v }) => (
    <group>
        <Figure v={v} pos={[-0.17, 0, 0.05]} rotY={Math.PI / 2} hair="long" eyes="closed" head={[0.05, 0.1, 0.3]} la={[-1.1, 0.5, -0.6, 0]} ra={[-1.2, -0.45, -0.7, 0]} ll={[0, 0.03]} rl={[0, -0.03]} lean={0.04} />
        <Figure v={{ a: v.b === '#2d3142' ? '#8fb08a' : v.b, b: '#4a5c80', c: v.c === '#f1c9a5' ? '#a8704a' : '#f1c9a5' }} k={1.03} pos={[0.17, 0, -0.05]} rotY={-Math.PI / 2} hair="short" eyes="closed"
            head={[0.05, -0.1, -0.3]} la={[-1.2, 0.45, -0.7, 0]} ra={[-1.1, -0.5, -0.6, 0]} ll={[0, 0.03]} rl={[0, -0.03]} lean={0.04} />
    </group>
);

export const Waving = ({ v }) => (
    <Figure v={v} hair="curly" head={[0, 0, -0.1]} la={[0, -0.12, 0, 0]} ra={[0, 1.95, 0, 0.95]} ll={[0, 0.04]} rl={[0, -0.04]}
        rHand={(
            <group position={[0.0, -0.1, 0]}>
                <T p={[0.09, 0.0, 0]} r={0.06} t={0.006} c="#f0c068" arc={Math.PI * 0.7} rot={[0, 0, -0.4]} seg={8} />
                <T p={[0.12, 0.02, 0]} r={0.09} t={0.006} c="#f0c068" arc={Math.PI * 0.6} rot={[0, 0, -0.35]} seg={8} />
            </group>
        )} />
);
