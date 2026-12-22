import React from 'react';
import { Lamp as OldLamp, Painting as OldPainting, Monstera as OldMonstera, Cactus as OldCactus, Vase as OldVase } from '../../room/Furniture';
import { B, Y, S, K, T, Pot, Leaf, Glow, PALETTE as P, INK } from './parts';

/* Lights, plants, wall things, rugs, little things and seasonal pieces (GAME-7). v = { a, b, c }. */

/* ---------- Lights ---------- */

export const FloorLamp = ({ glow }) => <OldLamp glow={glow} />;

export const TableLamp = ({ v, glow }) => (
    <group>
        <Y p={[0, 0.03, 0]} r={0.1} rb={0.12} h={0.06} c={v.b} />
        <Y p={[0, 0.17, 0]} r={0.02} h={0.22} c={v.b} seg={8} />
        <Y p={[0, 0.33, 0]} r={0.09} rb={0.14} h={0.2} c={v.a} e={v.c} ei={glow ? 0.9 : 0.2} seg={10} />
        <Glow on={glow} p={[0, 0.3, 0]} color={v.c} i={3.5} dist={4} />
    </group>
);

export const Lantern = ({ v, glow }) => (
    <group>
        <Y p={[0, 0.02, 0]} r={0.1} h={0.04} c={v.b} seg={6} />
        <Y p={[0, 0.17, 0]} r={0.085} h={0.24} c={v.a} e={v.c} ei={glow ? 1 : 0.35} seg={6} o={0.9} />
        {[0, 1, 2, 3, 4, 5].map(i => <B key={i} p={[Math.cos(i * 1.047) * 0.085, 0.17, Math.sin(i * 1.047) * 0.085]} s={[0.012, 0.25, 0.012]} c={v.b} />)}
        <K p={[0, 0.34, 0]} r={0.11} h={0.1} c={v.b} seg={6} />
        <T p={[0, 0.4, 0]} r={0.05} t={0.008} c={v.b} arc={Math.PI} />
        <Glow on={glow} p={[0, 0.2, 0]} color={v.c} i={3} dist={3.5} />
    </group>
);

export const WallSconce = ({ v, glow }) => (
    <group>
        <B p={[0, 0, 0.012]} s={[0.12, 0.3, 0.024]} c={v.b} />
        <B p={[0, -0.04, 0.07]} s={[0.03, 0.03, 0.12]} c={v.b} />
        <Y p={[0, 0.02, 0.14]} r={0.05} rb={0.08} h={0.16} c={v.a} e={v.c} ei={glow ? 0.9 : 0.25} seg={8} />
        <Glow on={glow} p={[0, 0.05, 0.2]} color={v.c} i={2.5} dist={3.5} />
    </group>
);

/* ---------- Plants ---------- */

export const Monstera = () => <OldMonstera />;
export const Cactus = () => <OldCactus />;

export const Fern = ({ v }) => (
    <group>
        <Pot c={v.a} r={0.2} h={0.28} />
        {Array.from({ length: 9 }).map((_, i) => {
            const a = (i / 9) * Math.PI * 2;
            return <Leaf key={i} p={[Math.cos(a) * 0.17, 0.5 + (i % 3) * 0.06, Math.sin(a) * 0.17]} rot={[-0.9 + (i % 3) * 0.15, -a + Math.PI / 2, 0]} len={0.32} wid={0.07} c={i % 2 ? v.b : v.c} />;
        })}
        <S p={[0, 0.5, 0]} r={0.1} c={v.b} sc={[1, 0.8, 1]} />
    </group>
);

export const FiddleTree = ({ v }) => (
    <group>
        <Pot c={v.a} r={0.26} h={0.38} />
        <Y p={[0, 0.95, 0]} r={0.03} rb={0.05} h={1.2} c="#7b5134" seg={6} />
        {[[0, 1.55, 0], [0.2, 1.35, 0.1], [-0.2, 1.4, -0.05], [0.1, 1.15, -0.2], [-0.15, 1.2, 0.18], [0.05, 1.7, 0.08], [-0.1, 1.62, -0.12]].map(([x, y, z], i) => (
            <S key={i} p={[x, y, z]} r={0.2} c={i % 2 ? v.b : v.c} sc={[1, 0.28, 0.8]} rot={[-0.5, i * 1.1, 0.3]} seg={7} />
        ))}
    </group>
);

export const SnakePlant = ({ v }) => (
    <group>
        <Pot c={v.a} r={0.17} h={0.24} />
        {[[0, 0.75, 0, 0.0], [0.08, 0.6, 0.05, 0.25], [-0.09, 0.62, -0.03, -0.25], [0.02, 0.55, -0.09, 0.15], [-0.05, 0.5, 0.09, -0.15]].map(([x, y, z, t], i) => (
            <S key={i} p={[x, y, z]} r={1} c={i % 2 ? v.b : v.c} sc={[0.07, 0.34 + (i % 3) * 0.06, 0.025]} rot={[t * 0.4, i, t]} seg={6} />
        ))}
    </group>
);

export const Succulents = ({ v }) => (
    <group>
        <B p={[0, 0.03, 0]} s={[0.38, 0.06, 0.26]} c={P.woodLight} />
        {[[-0.1, 0.1, 0], [0.1, 0.06, 0.03], [0.02, 0.05, -0.07]].map(([x, y, z], i) => (
            <group key={i} position={[x, 0, z]}>
                <Y p={[0, 0.09, 0]} r={0.06} rb={0.045} h={0.07} c={i % 2 ? v.a : P.cream} seg={8} />
                {[0, 1, 2, 3, 4].map(k => <S key={k} p={[Math.cos(k * 1.26) * 0.04, 0.15 + i * 0.01, Math.sin(k * 1.26) * 0.04]} r={0.045} c={k % 2 ? v.b : v.c} sc={[0.6, 1.2, 0.6]} seg={6} />)}
            </group>
        ))}
    </group>
);

export const Bonsai = ({ v }) => (
    <group>
        <B p={[0, 0.04, 0]} s={[0.34, 0.08, 0.24]} c={v.a} />
        <B p={[0, 0.085, 0]} s={[0.3, 0.02, 0.2]} c="#5b4636" />
        <Y p={[0, 0.2, 0]} r={0.018} rb={0.03} h={0.22} c="#7b5134" seg={6} rot={[0, 0, 0.18]} />
        <S p={[0.05, 0.36, 0]} r={0.13} c={v.b} sc={[1.2, 0.6, 1]} seg={7} />
        <S p={[-0.09, 0.3, 0.03]} r={0.09} c={v.c} sc={[1.2, 0.6, 1]} seg={7} />
        <S p={[0.1, 0.43, -0.02]} r={0.08} c={v.b} sc={[1.1, 0.6, 1]} seg={7} />
    </group>
);

export const Palm = ({ v }) => (
    <group>
        <Pot c={v.a} r={0.3} h={0.42} />
        {[0, 0.5].map((o, i) => <Y key={i} p={[Math.sin(o) * 0.05, 0.9 + i * 0.1, 0]} r={0.03} rb={0.045} h={1.0 + i * 0.3} c="#7b5134" seg={6} rot={[0, 0, i ? -0.1 : 0.06]} />)}
        {Array.from({ length: 8 }).map((_, i) => {
            const a = (i / 8) * Math.PI * 2;
            return <Leaf key={i} p={[Math.cos(a) * 0.3, 1.65 - (i % 2) * 0.1, Math.sin(a) * 0.3]} rot={[-0.6 + (i % 2) * 0.2, -a + Math.PI / 2, 0]} len={0.55} wid={0.1} c={i % 2 ? v.b : v.c} />;
        })}
        <S p={[0, 1.7, 0]} r={0.09} c={v.c} sc={[1, 0.8, 1]} />
    </group>
);

export const HangingPlant = ({ v }) => (
    <group>
        <B p={[0, 0.32, 0.015]} s={[0.05, 0.05, 0.03]} c="#7b5134" />
        {[-0.1, 0.1].map(x => <B key={x} p={[x * 0.5, 0.14, 0.12]} s={[0.012, 0.36, 0.012]} c="#c9b38a" rot={[-0.2, 0, x * 1.1]} />)}
        <Y p={[0, -0.06, 0.18]} r={0.15} rb={0.09} h={0.16} c={v.a} />
        <S p={[0, 0.04, 0.18]} r={0.15} c={v.b} sc={[1, 0.6, 1]} />
        {[[-0.12, -0.18, 0.2, 0.35], [0.1, -0.24, 0.22, 0.4], [0.02, -0.3, 0.17, 0.5], [-0.05, -0.15, 0.27, 0.25]].map(([x, y, z, l], i) => (
            <Leaf key={i} p={[x, y, z]} rot={[Math.PI / 2 - 0.2, i, 0]} len={l * 0.5} wid={0.05} c={i % 2 ? v.b : v.c} />
        ))}
    </group>
);

/* ---------- Wall things ---------- (origin = middle of the piece, the back against the wall at z = 0) */

export const Painting = () => <group position={[0, -1.65, 0]}><OldPainting /></group>;

export const Window = ({ v }) => (
    <group>
        <B p={[0, 0, 0.03]} s={[1.2, 1.3, 0.06]} c={v.a} />
        <B p={[0, 0, 0.062]} s={[1.0, 1.1, 0.01]} c={v.b} e={v.b} ei={0.6} />
        <B p={[0, 0, 0.075]} s={[0.04, 1.1, 0.03]} c={v.a} />
        <B p={[0, 0, 0.075]} s={[1.0, 0.04, 0.03]} c={v.a} />
        <B p={[0, -0.68, 0.1]} s={[1.3, 0.05, 0.14]} c={v.a} />
        <S p={[-0.25, -0.5, 0.11]} r={0.07} c={P.terracotta} seg={6} />
    </group>
);

export const Mirror = ({ v }) => (
    <group rotation={[Math.PI / 2, 0, 0]}>
        <T p={[0, 0.03, 0]} r={0.32} t={0.035} c={v.a} rot={[Math.PI / 2, 0, 0]} seg={18} />
        <Y p={[0, 0.02, 0]} r={0.31} h={0.02} c="#cfe0ea" seg={18} e="#9fb9c9" ei={0.25} rough={0.2} />
        <B p={[-0.1, 0.035, 0.08]} s={[0.04, 0.006, 0.22]} c="#ffffff" rot={[0, 0.6, 0]} o={0.5} />
    </group>
);

export const WallClock = ({ v }) => (
    <group rotation={[Math.PI / 2, 0, 0]}>
        <Y p={[0, 0.03, 0]} r={0.22} h={0.06} c={v.a} seg={16} />
        <Y p={[0, 0.062, 0]} r={0.19} h={0.01} c={P.white} seg={16} />
        {[0, 1, 2, 3].map(i => <B key={i} p={[Math.sin(i * 1.57) * 0.16, 0.07, Math.cos(i * 1.57) * 0.16]} s={[0.02, 0.01, 0.04]} c={INK} rot={[0, i * 1.57, 0]} />)}
        <B p={[0, 0.075, -0.04]} s={[0.02, 0.01, 0.1]} c={INK} />
        <B p={[0.04, 0.078, 0.0]} s={[0.12, 0.01, 0.02]} c={v.b} />
    </group>
);

export const Pennants = ({ v }) => (
    <group>
        <B p={[0, 0.15, 0.015]} s={[1.2, 0.012, 0.012]} c="#c9b38a" rot={[0, 0, 0.02]} />
        {[-0.5, -0.25, 0, 0.25, 0.5].map((x, i) => (
            <K key={i} p={[x, 0.0 - (Math.abs(x) < 0.3 ? 0.02 : 0), 0.02]} r={0.11} h={0.28} c={[v.a, v.b, v.c][i % 3]} seg={3} rot={[0, 0, Math.PI]} />
        ))}
    </group>
);

export const Photos = ({ v }) => (
    <group>
        {[[-0.36, 0.05, 0.3, 0.4, '#a9c4de'], [0.0, -0.1, 0.3, 0.3, '#f0b08a'], [0.36, 0.08, 0.3, 0.4, '#b7d3a4']].map(([x, y, w, h, pic], i) => (
            <group key={i} position={[x, y, 0]} rotation={[0, 0, (i - 1) * 0.05]}>
                <B p={[0, 0, 0.015]} s={[w, h, 0.03]} c={v.a} />
                <B p={[0, 0, 0.032]} s={[w - 0.06, h - 0.06, 0.006]} c={pic} />
                <S p={[0, -h * 0.1, 0.04]} r={0.04} c={P.cream} seg={6} />
            </group>
        ))}
    </group>
);

export const Tapestry = ({ v }) => (
    <group>
        <Y p={[0, 0.6, 0.03]} r={0.02} h={0.9} c={P.woodDark} rot={[0, 0, Math.PI / 2]} seg={6} />
        <B p={[0, 0.0, 0.02]} s={[0.76, 1.1, 0.02]} c={v.b} />
        {[0.38, 0.12, -0.14, -0.4].map((y, i) => <B key={i} p={[0, y, 0.032]} s={[0.76, 0.1, 0.008]} c={i % 2 ? v.c : v.a} />)}
        <S p={[0, 0.0, 0.04]} r={0.12} c={v.a} sc={[1, 1, 0.1]} seg={6} />
        {[-0.3, -0.1, 0.1, 0.3].map(x => <B key={x} p={[x, -0.59, 0.02]} s={[0.02, 0.1, 0.01]} c={v.c} />)}
    </group>
);

/* ---------- Rugs ---------- (lie flat, h 0.03) */

export const RugRound = ({ v }) => (
    <group>
        <Y p={[0, 0.012, 0]} r={1.0} h={0.024} c={v.a} seg={32} rough={1} />
        <Y p={[0, 0.02, 0]} r={0.72} h={0.024} c={v.b} seg={32} rough={1} />
        <Y p={[0, 0.028, 0]} r={0.42} h={0.024} c={v.c} seg={24} rough={1} />
    </group>
);

export const RugRect = ({ v }) => (
    <group>
        <B p={[0, 0.012, 0]} s={[2.4, 0.024, 1.6]} c={v.a} r={1} />
        <B p={[0, 0.02, 0]} s={[2.1, 0.024, 1.3]} c={v.b} r={1} />
        {[-0.45, 0, 0.45].map(z => <B key={z} p={[0, 0.03, z]} s={[2.1, 0.012, 0.14]} c={v.c} r={1} />)}
    </group>
);

export const RugRunner = ({ v }) => (
    <group>
        <B p={[0, 0.012, 0]} s={[0.8, 0.024, 2.6]} c={v.a} r={1} />
        <B p={[0, 0.02, 0]} s={[0.56, 0.024, 2.36]} c={v.b} r={1} />
        {[-0.9, -0.3, 0.3, 0.9].map(z => <B key={z} p={[0, 0.03, z]} s={[0.56, 0.012, 0.12]} c={v.c} r={1} />)}
    </group>
);

export const RugOval = ({ v }) => (
    <group>
        <Y p={[0, 0.012, 0]} r={1.1} h={0.024} c={v.a} seg={32} sc={[1, 1, 0.636]} rough={1} />
        <Y p={[0, 0.02, 0]} r={0.82} h={0.024} c={v.b} seg={32} sc={[1, 1, 0.636]} rough={1} />
        <Y p={[0, 0.028, 0]} r={0.4} h={0.024} c={v.c} seg={24} sc={[1, 1, 0.636]} rough={1} />
    </group>
);

/* ---------- Little things ---------- */

export const Books = ({ v }) => (
    <group>
        <B p={[0, 0.03, 0]} s={[0.3, 0.06, 0.22]} c={v.a} />
        <B p={[0.01, 0.09, 0.01]} s={[0.26, 0.05, 0.19]} c={v.c} rot={[0, 0.15, 0]} />
        <B p={[-0.01, 0.145, 0]} s={[0.24, 0.05, 0.17]} c={P.cream} rot={[0, -0.1, 0]} />
        <B p={[0, 0.165, 0]} s={[0.2, 0.01, 0.15]} c={v.b} rot={[0, -0.1, 0]} />
    </group>
);

export const Mug = ({ v }) => (
    <group>
        <Y p={[0, 0.055, 0]} r={0.055} h={0.11} c={v.a} seg={10} />
        <Y p={[0, 0.1, 0]} r={0.045} h={0.01} c="#6b3f22" seg={10} />
        <T p={[0.06, 0.055, 0]} r={0.03} t={0.01} c={v.a} arc={Math.PI * 1.2} rot={[0, 0, -Math.PI * 0.6]} seg={8} />
    </group>
);

export const Teapot = ({ v }) => (
    <group>
        <S p={[0, 0.1, 0]} r={0.1} c={v.a} sc={[1, 0.85, 1]} seg={9} />
        <S p={[0, 0.19, 0]} r={0.045} c={v.b} seg={6} />
        <S p={[0, 0.225, 0]} r={0.015} c={v.c} seg={5} />
        <K p={[0.14, 0.13, 0]} r={0.025} h={0.1} c={v.a} rot={[0, 0, -Math.PI / 2.4]} seg={6} />
        <T p={[-0.115, 0.11, 0]} r={0.05} t={0.014} c={v.a} arc={Math.PI * 1.3} rot={[0, 0, Math.PI * 0.35]} seg={8} />
    </group>
);

export const Candle = ({ v, glow }) => (
    <group>
        <Y p={[0, 0.07, 0]} r={0.04} h={0.14} c={v.a} seg={9} />
        <Y p={[0, 0.005, 0]} r={0.06} h={0.01} c={v.b} seg={10} />
        <B p={[0, 0.15, 0]} s={[0.006, 0.03, 0.006]} c={INK} />
        <S p={[0, 0.185, 0]} r={0.022} c={v.c} sc={[0.8, 1.5, 0.8]} e={v.c} ei={1} seg={6} />
        <Glow on={glow} p={[0, 0.22, 0]} color={v.c} i={1.8} dist={3} />
    </group>
);

export const Gifts = ({ v }) => (
    <group>
        <B p={[-0.07, 0.11, 0]} s={[0.22, 0.22, 0.22]} c={v.a} rot={[0, 0.2, 0]} />
        <B p={[-0.07, 0.11, 0]} s={[0.04, 0.23, 0.23]} c={v.c} rot={[0, 0.2, 0]} />
        <B p={[-0.07, 0.11, 0]} s={[0.23, 0.23, 0.04]} c={v.c} rot={[0, 0.2, 0]} />
        <B p={[0.12, 0.07, 0.05]} s={[0.17, 0.14, 0.14]} c={v.b} rot={[0, -0.3, 0]} />
        <B p={[0.12, 0.07, 0.05]} s={[0.03, 0.15, 0.15]} c={v.a} rot={[0, -0.3, 0]} />
        <S p={[-0.07, 0.25, 0]} r={0.04} c={v.c} sc={[1.6, 0.7, 1]} seg={6} />
    </group>
);

export const Cookies = ({ v }) => (
    <group>
        <Y p={[0, 0.01, 0]} r={0.15} rb={0.11} h={0.02} c={v.a} seg={14} />
        {[[0, 0, 0.04], [0.07, 0, -0.05], [-0.07, 0, -0.04], [0.0, 0.025, -0.01]].map(([x, y, z], i) => (
            <group key={i}>
                <Y p={[x, 0.03 + y, z]} r={0.045} h={0.025} c={v.b} seg={8} />
                <S p={[x + 0.01, 0.047 + y, z]} r={0.01} c={v.c} seg={5} />
            </group>
        ))}
    </group>
);

export const Laptop = ({ v }) => (
    <group>
        <B p={[0, 0.01, 0.02]} s={[0.38, 0.02, 0.26]} c={v.a} />
        <B p={[0, 0.022, 0.05]} s={[0.3, 0.004, 0.1]} c={v.b} />
        <group position={[0, 0.02, -0.1]} rotation={[-0.35, 0, 0]}>
            <B p={[0, 0.12, 0]} s={[0.38, 0.24, 0.015]} c={v.a} />
            <B p={[0, 0.12, 0.009]} s={[0.34, 0.2, 0.004]} c={v.c} e={v.c} ei={0.35} />
        </group>
    </group>
);

export const PhotoFrame = ({ v }) => (
    <group>
        <B p={[0, 0.115, -0.01]} s={[0.2, 0.23, 0.02]} c={v.a} rot={[-0.12, 0, 0]} />
        <B p={[0, 0.115, 0.001]} s={[0.15, 0.18, 0.006]} c="#b7d3a4" rot={[-0.12, 0, 0]} />
        <S p={[-0.02, 0.1, 0.006]} r={0.025} c="#f0b08a" seg={6} />
        <B p={[0, 0.1, -0.05]} s={[0.04, 0.2, 0.012]} c={v.a} rot={[0.4, 0, 0]} />
    </group>
);

export const Globe = ({ v }) => (
    <group>
        <Y p={[0, 0.02, 0]} r={0.09} rb={0.1} h={0.04} c={v.b} seg={10} />
        <Y p={[0, 0.08, 0]} r={0.015} h={0.1} c={v.b} seg={6} />
        <S p={[0, 0.25, 0]} r={0.13} c={v.a} seg={10} rot={[0.4, 0, 0.4]} />
        <S p={[0.03, 0.27, 0.07]} r={0.06} c={v.c} sc={[1, 0.8, 0.6]} seg={6} />
        <S p={[-0.06, 0.22, 0.06]} r={0.045} c={v.c} sc={[1, 0.8, 0.6]} seg={6} />
        <T p={[0, 0.25, 0]} r={0.155} t={0.01} c={v.b} arc={Math.PI} rot={[0, 0, 0.4]} seg={12} />
    </group>
);

export const Radio = ({ v }) => (
    <group>
        <B p={[0, 0.09, 0]} s={[0.3, 0.18, 0.13]} c={v.a} />
        <B p={[-0.06, 0.09, 0.067]} s={[0.14, 0.12, 0.006]} c={v.b} />
        <S p={[0.09, 0.12, 0.07]} r={0.025} c={v.b} seg={7} />
        <S p={[0.09, 0.06, 0.07]} r={0.02} c={P.cream} seg={7} />
        <B p={[0.08, 0.25, 0]} s={[0.006, 0.14, 0.006]} c={P.grey} rot={[0, 0, -0.3]} />
    </group>
);

/* ---------- Seasonal ---------- */

export const PineTree = ({ v, glow }) => (
    <group>
        <Y p={[0, 0.1, 0]} r={0.2} rb={0.16} h={0.2} c={P.terracotta} seg={9} />
        <Y p={[0, 0.3, 0]} r={0.05} h={0.3} c="#7b5134" seg={6} />
        {[[0.55, 0.58, 0.6], [0.45, 0.45, 1.0], [0.34, 0.38, 1.38], [0.22, 0.32, 1.72]].map(([r, h, y], i) => <K key={i} p={[0, y, 0]} r={r} h={h * 1.6} c={v.a} seg={8} rot={[0, i * 0.4, 0]} />)}
        {[[0.1, 0.5, 0.42, v.b], [-0.3, 0.7, 0.25, v.c], [0.28, 0.95, 0.15, v.c], [-0.18, 1.2, 0.22, v.b], [0.1, 1.45, 0.2, v.c], [-0.1, 1.62, 0.12, v.b]].map(([x, y, z, c], i) => (
            <S key={i} p={[x, y, z]} r={0.045} c={c} seg={6} e={glow ? c : undefined} ei={glow ? 0.9 : 0} />
        ))}
        <S p={[0, 2.0, 0]} r={0.075} c={v.b} seg={5} e={v.b} ei={0.8} />
        <T p={[0, 1.2, 0]} r={0.28} t={0.01} c={v.b} rot={[Math.PI / 2 - 0.15, 0, 0]} seg={16} />
        <Glow on={glow} p={[0, 1.2, 0.3]} color="#ffd9a0" i={3.5} dist={4} />
    </group>
);

export const Snowman = ({ v }) => (
    <group>
        <S p={[0, 0.27, 0]} r={0.3} c={v.a} seg={9} />
        <S p={[0, 0.72, 0]} r={0.22} c={v.a} seg={9} />
        <S p={[0, 1.07, 0]} r={0.16} c={v.a} seg={9} />
        <T p={[0, 0.93, 0]} r={0.15} t={0.04} c={v.b} rot={[Math.PI / 2, 0, 0]} seg={10} />
        <B p={[0.1, 0.8, 0.14]} s={[0.07, 0.2, 0.04]} c={v.b} rot={[0, 0, 0.1]} />
        <K p={[0, 1.07, 0.18]} r={0.025} h={0.14} c="#e8822a" rot={[Math.PI / 2, 0, 0]} seg={5} />
        {[-0.05, 0.05].map(x => <S key={x} p={[x, 1.12, 0.14]} r={0.014} c={v.c} seg={5} />)}
        {[0.8, 0.7, 0.6].map(y => <S key={y} p={[0, y - 0.08, 0.215]} r={0.016} c={v.c} seg={5} />)}
        <Y p={[0, 1.24, 0]} r={0.1} h={0.12} c={v.c} seg={9} />
        <Y p={[0, 1.18, 0]} r={0.17} h={0.02} c={v.c} seg={10} />
        <B p={[-0.35, 0.75, 0]} s={[0.4, 0.02, 0.02]} c="#6b4a35" rot={[0, 0, 0.5]} />
        <B p={[0.35, 0.75, 0]} s={[0.4, 0.02, 0.02]} c="#6b4a35" rot={[0, 0, -0.5]} />
    </group>
);

export const Wreath = ({ v }) => (
    <group>
        <T p={[0, 0, 0.05]} r={0.24} t={0.06} c={v.a} seg={14} />
        {Array.from({ length: 10 }).map((_, i) => {
            const a = (i / 10) * Math.PI * 2;
            return <S key={i} p={[Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0.1]} r={0.045} c={i % 2 ? '#4f8a55' : '#3c6e44'} seg={6} />;
        })}
        {[0.5, 1.9, 3.3, 4.7].map((a, i) => <S key={i} p={[Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0.14]} r={0.025} c={v.b} seg={5} />)}
        <B p={[0, -0.25, 0.12]} s={[0.12, 0.06, 0.03]} c={v.c} rot={[0, 0, 0.5]} />
        <B p={[0, -0.25, 0.12]} s={[0.12, 0.06, 0.03]} c={v.c} rot={[0, 0, -0.5]} />
    </group>
);

export const StringLights = ({ v, glow }) => (
    <group>
        {Array.from({ length: 11 }).map((_, i) => {
            const t = i / 10;
            const x = (t - 0.5) * 1.9;
            const y = 0.12 - Math.sin(t * Math.PI) * 0.22 + 0.1;
            const c = [v.a, v.c, '#8fd3a4', '#f4e1b8'][i % 4];
            return (
                <group key={i}>
                    <S p={[x, y - 0.04, 0.03]} r={0.03} c={c} e={c} ei={glow ? 1.1 : 0.7} seg={6} />
                    <B p={[x, y, 0.015]} s={[0.19, 0.012, 0.012]} c={v.b} rot={[0, 0, Math.cos(t * Math.PI) * 0.4]} />
                </group>
            );
        })}
        <Glow on={glow} p={[0, 0, 0.3]} color="#ffd9a0" i={2.2} dist={3.5} />
    </group>
);

export const SnowGlobe = ({ v }) => (
    <group>
        <Y p={[0, 0.04, 0]} r={0.1} rb={0.12} h={0.08} c={v.b} seg={10} />
        <S p={[0, 0.2, 0]} r={0.13} c={v.a} seg={10} o={0.4} rough={0.15} />
        <Y p={[0, 0.095, 0]} r={0.1} h={0.02} c={v.c} seg={10} />
        <K p={[0, 0.17, 0]} r={0.045} h={0.14} c="#3c6e44" seg={6} />
        {[[0.05, 0.22, 0.05], [-0.06, 0.18, 0.02], [0.02, 0.27, -0.05], [-0.03, 0.14, -0.07]].map(([x, y, z], i) => <S key={i} p={[x, y, z]} r={0.008} c="#ffffff" seg={4} />)}
    </group>
);

export const Pumpkin = ({ v }) => (
    <group>
        {[0, 1, 2].map(i => <S key={i} p={[0, 0.13, 0]} r={0.16} c={v.a} sc={[1 - i * 0.12, 0.8, 1 - i * 0.12 + (i === 1 ? 0.12 : 0)]} rot={[0, i * 1.05, 0]} seg={8} />)}
        <Y p={[0, 0.27, 0]} r={0.015} rb={0.025} h={0.07} c={v.b} seg={5} rot={[0, 0, 0.2]} />
        <T p={[0.04, 0.3, 0]} r={0.025} t={0.006} c={v.b} arc={Math.PI * 1.3} seg={8} />
    </group>
);

export const StarLantern = ({ v, glow }) => (
    <group>
        <Y p={[0, 0.02, 0]} r={0.08} h={0.04} c={v.b} seg={6} />
        {[0, Math.PI / 4].map((a, i) => <B key={i} p={[0, 0.2, 0]} s={[0.24, 0.24, 0.1]} c={v.a} e={v.c} ei={glow ? 1 : 0.4} rot={[0, 0, a]} />)}
        {[0, 1, 2, 3, 4, 5, 6, 7].map(i => <K key={i} p={[Math.cos(i * 0.785) * 0.17, 0.2 + Math.sin(i * 0.785) * 0.17, 0]} r={0.045} h={0.1} c={v.a} e={v.c} ei={glow ? 1 : 0.4} seg={4} rot={[0, 0, i * 0.785 - Math.PI / 2]} />)}
        <S p={[0, 0.2, 0]} r={0.05} c={v.c} e={v.c} ei={1} seg={6} />
        <Glow on={glow} p={[0, 0.2, 0.1]} color={v.c} i={2.5} dist={3.5} />
    </group>
);

export const Vase = ({ itemId }) => <OldVase itemId={itemId} />;
