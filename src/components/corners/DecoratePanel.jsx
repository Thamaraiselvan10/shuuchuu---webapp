import React, { useMemo } from 'react';
import { LayoutGrid } from '../icons';
import {
    FLOOR_COLORS, FLOOR_PATTERNS, GROUNDS, SKIES, WALL_COLORS, WALL_PATTERNS, parseDecor, resolveDecor,
} from '../../data/cornerDecor';
import { cornerShape } from '../../data/cornerShapes';
import { cornerWorld } from '../../data/cornerWorlds';
import { swatchUrl } from './decorTextures';

/*
 * Decorate (GAME-7 Step D): the walls, the floor, the ground and sky outside, and the room shape. Self-contained so the item
 * sheet can show it as its fifth tab: <DecoratePanel world="winter-cabin" shape="loft" decor={stored text or object}
 * onChange={(patch) => ...} onShape={() => open the shape picker} />. onChange gets a patch for utils mergeDecor:
 * { wall: { pattern?, color? }, floor: { pattern?, color? }, ground?, sky? } (a color of null goes back to the world's own).
 * Square swatches are drawn by the same canvas code as the room itself (components/corners/decorTextures.js).
 */

const Dots = ({ label, colors, value, worldHex, onPick }) => (
    <div className="cc-dots" role="radiogroup" aria-label={label}>
        <button type="button" role="radio" aria-checked={!value} className={`cc-dot cc-dot-world ${!value ? 'is-on' : ''}`} style={{ '--dot': worldHex }}
            title="The world's own colour" aria-label="The world's own colour" onClick={() => onPick(null)} />
        {colors.map(c => (
            <button key={c.id} type="button" role="radio" aria-checked={value === c.hex} className={`cc-dot ${value === c.hex ? 'is-on' : ''}`} style={{ '--dot': c.hex }}
                title={c.name} aria-label={c.name} onClick={() => onPick(c.hex)} />
        ))}
    </div>
);

const Swatches = ({ label, kind, patterns, current, color, color2, onPick }) => (
    <div className="cc-swatches" role="radiogroup" aria-label={label}>
        {patterns.map(p => (
            <button key={p.id} type="button" role="radio" aria-checked={current === p.id} className={`cc-swatch ${current === p.id ? 'is-on' : ''}`}
                title={p.name} aria-label={p.name} onClick={() => onPick(p.id)}>
                <img src={swatchUrl(kind, p.id, color, color2)} alt="" draggable={false} />
                <span>{p.name}</span>
            </button>
        ))}
    </div>
);

const groundBg = (g) => `linear-gradient(160deg, ${g.patch} 0 28%, ${g.color} 28% 64%, ${g.color2} 64% 100%)`;
const skyBg = (s) => `linear-gradient(180deg, ${s.top} 0%, ${s.mid} 55%, ${s.horizon} 100%)`;

export const DecoratePanel = ({ world: worldIn, shape: shapeIn, decor: decorIn, onChange, onShape }) => {
    const world = typeof worldIn === 'string' ? cornerWorld(worldIn) : worldIn;
    const shape = typeof shapeIn === 'string' ? cornerShape(shapeIn) : shapeIn;
    const stored = useMemo(() => parseDecor(decorIn), [decorIn]);
    const d = useMemo(() => resolveDecor(world, decorIn), [world, decorIn]);
    return (
        <div className="cc-decorate">
            <section className="cc-dec-sec" aria-labelledby="cc-dec-walls">
                <h3 id="cc-dec-walls">Walls</h3>
                <Swatches label="Wall pattern" kind="wall" patterns={WALL_PATTERNS} current={d.wall.pattern} color={d.wall.color} color2={d.wall.color2} onPick={(id) => onChange({ wall: { pattern: id } })} />
                <Dots label="Wall colour" colors={WALL_COLORS} value={stored.wall?.color || null} worldHex={world.wall} onPick={(hex) => onChange({ wall: { color: hex } })} />
            </section>
            <section className="cc-dec-sec" aria-labelledby="cc-dec-floors">
                <h3 id="cc-dec-floors">Floors</h3>
                <Swatches label="Floor pattern" kind="floor" patterns={FLOOR_PATTERNS} current={d.floor.pattern} color={d.floor.color} color2={d.floor.color2} onPick={(id) => onChange({ floor: { pattern: id } })} />
                <Dots label="Floor colour" colors={FLOOR_COLORS} value={stored.floor?.color || null} worldHex={world.floor} onPick={(hex) => onChange({ floor: { color: hex } })} />
            </section>
            <section className="cc-dec-sec" aria-labelledby="cc-dec-outside">
                <h3 id="cc-dec-outside">Outside</h3>
                <div className="cc-tiles" role="radiogroup" aria-label="Ground outside">
                    {GROUNDS.map(g => (
                        <button key={g.id} type="button" role="radio" aria-checked={d.ground === g.id} className={`cc-tile ${d.ground === g.id ? 'is-on' : ''}`} onClick={() => onChange({ ground: g.id })}>
                            <i style={{ background: groundBg(g) }} />
                            <span>{g.name}</span>
                        </button>
                    ))}
                </div>
            </section>
            <section className="cc-dec-sec" aria-labelledby="cc-dec-skies">
                <h3 id="cc-dec-skies">Skies</h3>
                <div className="cc-tiles" role="radiogroup" aria-label="Sky outside">
                    {SKIES.map(s => (
                        <button key={s.id} type="button" role="radio" aria-checked={d.sky === s.id} className={`cc-tile ${d.sky === s.id ? 'is-on' : ''}`} onClick={() => onChange({ sky: s.id })}>
                            <i style={{ background: skyBg(s) }}>{s.moon && <b className="cc-moon" />}{s.sun && <b className="cc-sun" style={{ background: s.sun.color }} />}</i>
                            <span>{s.name}</span>
                        </button>
                    ))}
                </div>
            </section>
            <section className="cc-dec-sec" aria-labelledby="cc-dec-shape">
                <h3 id="cc-dec-shape">The shape</h3>
                <button type="button" className="cc-shape-btn" onClick={onShape}>
                    <LayoutGrid size={16} />
                    <span><strong>{shape.name}</strong><em>Change the room shape. Your things move to fit, and Undo puts them back.</em></span>
                </button>
            </section>
        </div>
    );
};
