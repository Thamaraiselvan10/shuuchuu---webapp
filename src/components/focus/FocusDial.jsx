import React, { useId, useRef } from 'react';
import {
    DIAL_MAX, DIAL_MIN, DIAL_STEP, angleToMinutes, clamp, minutesToFraction, pointToAngle, sandLevels,
} from '../../utils/focusMath';

/*
 * Focus dial with an hourglass inside.
 *
 * setup     The ring is a dial: drag (or use the arrow keys) to pick 5 to 120 minutes.
 *           The top bulb is full of sand, whatever the length.
 * running   The ring and the top sand drain; a thin stream falls; the bottom fills up.
 * paused    Same picture, frozen, with a slow pulse.
 * completed The bottom bulb is full; the ring glows.
 *
 * All drawing is SVG + CSS (see focus.css, prefix fx-). Geometry below is in a
 * 340 x 340 view box; the hourglass is drawn in its own 200 x 260 box and scaled in.
 */

const VB = 340;
const C = VB / 2;
const R = 150; // ring radius
const CIRC = 2 * Math.PI * R;

// Hourglass geometry (local 200 x 260 box)
const NECK_TOP = 126;
const NECK_BOTTOM = 134;
const TOP_SAND_TOP = 34; // highest sand line in the top bulb
const TOP_SAND_H = NECK_TOP + 2 - TOP_SAND_TOP; // 94
const BOTTOM_FLOOR = 238;
const BOTTOM_SAND_H = 92;
const GLASS_PATH =
    'M 46 20 C 46 74, 92 102, 95 126 L 95 134 C 92 158, 46 186, 46 240 ' +
    'L 154 240 C 154 186, 108 158, 105 134 L 105 126 C 108 102, 154 74, 154 20 Z';
const HG_SCALE = 0.74;
const HG_X = C - 100 * HG_SCALE;
const HG_Y = C - 130 * HG_SCALE;

const FocusDial = ({
    mode = 'setup',
    durationMinutes = 25,
    remaining = 1, // fraction of the session still to go (running/paused)
    onChangeMinutes,
    label = 'Session length',
}) => {
    const uid = useId().replace(/:/g, '');
    const svgRef = useRef(null);
    const dragging = useRef(false);
    const setup = mode === 'setup';

    // What the ring shows
    const ringFraction = setup ? minutesToFraction(durationMinutes)
        : mode === 'completed' ? 1
            : clamp(remaining, 0, 1);

    // The glass always holds one full session of sand, whatever the length:
    // the top bulb is full at the start, the sand flows down as time passes,
    // and the bottom bulb is full when the session ends. The ring shows the length.
    const sandRemaining = setup ? 1 : mode === 'completed' ? 0 : clamp(remaining, 0, 1);
    const fallen = 1 - sandRemaining;
    const top = sandLevels(sandRemaining).top;
    // The bottom bulb narrows toward the neck, so a pile of volume v reaches height 1 - sqrt(1 - v).
    const bottom = 1 - Math.sqrt(1 - clamp(fallen, 0, 1));
    const bottomH = BOTTOM_SAND_H * clamp(bottom, 0, 1);
    const pileY = BOTTOM_FLOOR - bottomH;
    const streaming = mode === 'running' && sandRemaining > 0.001;

    // Knob position (setup)
    const knobAngle = (ringFraction * 360 - 90) * (Math.PI / 180);
    const knobX = C + R * Math.cos(knobAngle);
    const knobY = C + R * Math.sin(knobAngle);

    const updateFromPointer = (e) => {
        const svg = svgRef.current;
        if (!svg || !onChangeMinutes) return;
        const rect = svg.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * VB;
        const y = ((e.clientY - rect.top) / rect.height) * VB;
        const angle = pointToAngle(x, y, C, C);
        // Near the top, keep whichever end the user is coming from (no 120 -> 5 jump).
        const nearTopIsMax = durationMinutes > DIAL_MAX / 2;
        onChangeMinutes(angleToMinutes(angle, { nearTopIsMax }));
    };

    const onPointerDown = (e) => {
        if (!setup) return;
        dragging.current = true;
        try {
            e.currentTarget.setPointerCapture?.(e.pointerId);
        } catch {
            // pointer already released; dragging still works while over the dial
        }
        updateFromPointer(e);
    };
    const onPointerMove = (e) => {
        if (setup && dragging.current) updateFromPointer(e);
    };
    const onPointerUp = () => { dragging.current = false; };

    // Latest value, so fast key repeats each count before React re-renders.
    const latestMinutes = useRef(durationMinutes);
    latestMinutes.current = durationMinutes;
    const emit = (m) => {
        latestMinutes.current = m;
        onChangeMinutes(m);
    };

    const onKeyDown = (e) => {
        if (!setup || !onChangeMinutes) return;
        const step = { ArrowUp: DIAL_STEP, ArrowRight: DIAL_STEP, ArrowDown: -DIAL_STEP, ArrowLeft: -DIAL_STEP, PageUp: 15, PageDown: -15 }[e.key];
        if (step) {
            e.preventDefault();
            emit(clamp(latestMinutes.current + step, DIAL_MIN, DIAL_MAX));
        } else if (e.key === 'Home') {
            e.preventDefault();
            emit(DIAL_MIN);
        } else if (e.key === 'End') {
            e.preventDefault();
            emit(DIAL_MAX);
        }
    };

    const ticks = Array.from({ length: DIAL_MAX / DIAL_STEP }, (_, i) => i * DIAL_STEP);

    return (
        <div className={`fx-dial is-${mode}`}>
            <svg
                ref={svgRef}
                viewBox={`0 0 ${VB} ${VB}`}
                className="fx-dial-svg"
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                onKeyDown={onKeyDown}
                tabIndex={setup ? 0 : -1}
                role={setup ? 'slider' : 'img'}
                aria-label={setup ? label : `Focus timer, ${Math.round(ringFraction * 100)} percent left`}
                aria-valuemin={setup ? DIAL_MIN : undefined}
                aria-valuemax={setup ? DIAL_MAX : undefined}
                aria-valuenow={setup ? durationMinutes : undefined}
                aria-valuetext={setup ? `${durationMinutes} minutes` : undefined}
            >
                <defs>
                    <linearGradient id={`sand-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" className="fx-sand-stop-1" />
                        <stop offset="100%" className="fx-sand-stop-2" />
                    </linearGradient>
                    <linearGradient id={`ring-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" className="fx-ring-stop-1" />
                        <stop offset="100%" className="fx-ring-stop-2" />
                    </linearGradient>
                    <linearGradient id={`glass-${uid}`} x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.10" />
                        <stop offset="45%" stopColor="#ffffff" stopOpacity="0.02" />
                        <stop offset="100%" stopColor="#ffffff" stopOpacity="0.07" />
                    </linearGradient>
                    <clipPath id={`clip-${uid}`}>
                        <path d={GLASS_PATH} />
                    </clipPath>
                    <radialGradient id={`halo-${uid}`} cx="50%" cy="50%" r="50%">
                        <stop offset="60%" className="fx-halo-stop-1" />
                        <stop offset="100%" className="fx-halo-stop-2" />
                    </radialGradient>
                </defs>

                {/* Soft halo behind everything */}
                <circle cx={C} cy={C} r={R + 14} fill={`url(#halo-${uid})`} className="fx-halo" />

                {/* Minute ticks: one per 5 minutes, longer every 30 */}
                <g className="fx-ticks" aria-hidden="true">
                    {ticks.map((m) => {
                        const a = ((m / DIAL_MAX) * 360 - 90) * (Math.PI / 180);
                        const major = m % 30 === 0;
                        const r1 = R - 18;
                        const r2 = R - (major ? 30 : 24);
                        const lit = setup ? m < durationMinutes : false;
                        return (
                            <line
                                key={m}
                                x1={C + r1 * Math.cos(a)} y1={C + r1 * Math.sin(a)}
                                x2={C + r2 * Math.cos(a)} y2={C + r2 * Math.sin(a)}
                                className={`fx-tick ${major ? 'is-major' : ''} ${lit ? 'is-lit' : ''}`}
                            />
                        );
                    })}
                </g>

                {/* Ring: track + progress */}
                <circle cx={C} cy={C} r={R} className="fx-ring-track" />
                <circle
                    cx={C} cy={C} r={R}
                    className="fx-ring-progress"
                    stroke={`url(#ring-${uid})`}
                    style={{
                        strokeDasharray: CIRC,
                        strokeDashoffset: CIRC * (1 - ringFraction),
                    }}
                    transform={`rotate(-90 ${C} ${C})`}
                />

                {/* Hourglass */}
                <g transform={`translate(${HG_X} ${HG_Y}) scale(${HG_SCALE})`} className="fx-hourglass" aria-hidden="true">
                    {/* posts */}
                    <rect x="30" y="16" width="5" height="228" rx="2.5" className="fx-post" />
                    <rect x="165" y="16" width="5" height="228" rx="2.5" className="fx-post" />

                    {/* glass body */}
                    <path d={GLASS_PATH} className="fx-glass" fill={`url(#glass-${uid})`} />

                    <g clipPath={`url(#clip-${uid})`}>
                        {/* top sand: scales from the neck upward */}
                        <rect
                            x="40" y={TOP_SAND_TOP} width="120" height={TOP_SAND_H}
                            fill={`url(#sand-${uid})`}
                            className="fx-sand fx-sand-top"
                            style={{ transform: `scaleY(${top})`, transformBox: 'fill-box', transformOrigin: '50% 100%' }}
                        />
                        {/* bottom sand: scales from the floor upward */}
                        <rect
                            x="40" y={BOTTOM_FLOOR - BOTTOM_SAND_H} width="120" height={BOTTOM_SAND_H}
                            fill={`url(#sand-${uid})`}
                            className="fx-sand fx-sand-bottom"
                            style={{ transform: `scaleY(${clamp(bottom, 0, 1)})`, transformBox: 'fill-box', transformOrigin: '50% 100%' }}
                        />
                        {/* little mound where the stream lands */}
                        {bottom > 0.02 && (
                            <path
                                d="M -40 1 Q 0 -13 40 1 Z"
                                fill={`url(#sand-${uid})`}
                                className="fx-sand fx-mound"
                                style={{ transform: `translate(100px, ${pileY}px)` }}
                            />
                        )}
                        {/* falling stream */}
                        {streaming && (
                            <line x1="100" y1={NECK_TOP} x2="100" y2={pileY - 4} className="fx-stream" />
                        )}
                    </g>

                    {/* glass outline + shine */}
                    <path d={GLASS_PATH} className="fx-glass-edge" fill="none" />
                    <path d="M 56 34 C 58 68, 82 96, 90 116" className="fx-shine" fill="none" />
                    <path d="M 58 226 C 60 196, 80 170, 88 154" className="fx-shine fx-shine-dim" fill="none" />

                    {/* caps */}
                    <rect x="22" y="6" width="156" height="14" rx="7" className="fx-cap" />
                    <rect x="22" y="240" width="156" height="14" rx="7" className="fx-cap" />
                </g>

                {/* Dial knob (setup only) */}
                {setup && (
                    <g className="fx-knob" style={{ transform: `translate(${knobX}px, ${knobY}px)` }}>
                        <circle r="15" className="fx-knob-halo" />
                        <circle r="10" className="fx-knob-dot" />
                    </g>
                )}
            </svg>
        </div>
    );
};

export default FocusDial;
