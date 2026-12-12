import React, { useEffect, useMemo, useRef, useState } from 'react';

/*
 * FOCUS-16: a quiet meteor shower behind the Focus page, a theme, never a distraction.
 * A few thin streaks fall now and then; most of the time nothing moves. Pure CSS (fx-meteor in focus.css),
 * hidden for reduced motion, switched off by Settings > Focus > Meteor shower.
 * The whole sky drifts: for 20-45 seconds every streak falls the same way, then the wind turns and the next
 * streaks fall a new way. A streak never changes direction mid-flight; it picks up the current wind when it starts again.
 */
const COUNT = 9;
const FALL = 120; // vh travelled
const rand = (a, b) => a + Math.random() * (b - a);
const newAngle = (prev) => {
    let a = rand(-55, 55);
    while (Math.abs(a - prev) < 25) a = rand(-55, 55); // a real change, not a wobble
    return Math.round(a);
};
const styleFor = (angle, m) => ({
    left: `${m.left}%`, animationDelay: m.delay, animationDuration: m.dur, '--len': m.len, '--a': m.alpha,
    '--rot': `${angle}deg`, '--dx': `${(-Math.tan((angle * Math.PI) / 180) * FALL).toFixed(1)}vh`, '--dy': `${FALL}vh`,
});

const Meteor = ({ seed, windRef }) => {
    const [state, setState] = useState(() => ({ angle: windRef.current, m: seed }));
    const reroll = () => setState({
        angle: windRef.current,
        m: { ...seed, left: Math.round(rand(-15, 115)), len: `${Math.round(rand(70, 160))}px`, alpha: rand(0.35, 0.75).toFixed(2), delay: '0s' },
    });
    return <span className="fx-meteor" style={styleFor(state.angle, state.m)} onAnimationIteration={reroll} />;
};

const FocusMeteors = () => {
    const windRef = useRef(Math.round(rand(-30, 30)));
    const seeds = useMemo(() => Array.from({ length: COUNT }, (_, i) => ({
        id: i, left: Math.round(rand(-15, 115)), delay: `${rand(0, 14).toFixed(1)}s`, dur: `${rand(11, 20).toFixed(1)}s`,
        len: `${Math.round(rand(70, 160))}px`, alpha: rand(0.35, 0.75).toFixed(2),
    })), []);

    useEffect(() => {
        let t;
        const turn = () => {
            windRef.current = newAngle(windRef.current);
            t = setTimeout(turn, rand(20000, 45000));
        };
        t = setTimeout(turn, rand(20000, 45000));
        return () => clearTimeout(t);
    }, []);

    return (
        <div className="fx-meteors" aria-hidden="true">
            {seeds.map((m) => <Meteor key={m.id} seed={m} windRef={windRef} />)}
        </div>
    );
};

export default FocusMeteors;
