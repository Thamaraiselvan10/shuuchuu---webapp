// WEB-ONLY. Route stack with native-feeling transitions. Driven by history:
//   PUSH to a page of the same tab        -> new frame slides in from the right, the page below parallaxes -22% (280 ms)
//   POP to a frame already on the stack  -> top frame slides out to the right, the page below returns (state kept)
//   REPLACE (same tab)                    -> top frame updates in place, no animation (use for ?day= / ?view= style changes)
//   anything crossing tabs / unknown pop -> 120 ms crossfade, stack resets to the new page
// Frames underneath stay mounted (scroll and state survive) with a frozen location. Same-URL pushes (history layers
// for sheets/modals) never create frames. Reduced motion: fades only. Edge swipe back is handled here too.
import React, { Component, Suspense, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { useMobileRoutes, tabForPath } from '../lib/routes';
import { FrameCtx, StackCtx } from '../hooks/useStack';
import { useEdgeSwipeBack } from '../hooks/useEdgeSwipeBack';
import { clearFrameChrome } from '../lib/shellStore';

const MAX_FRAMES = 5;
const ANIM_MS = 300;
let seq = 0;
const mk = (loc) => ({ id: ++seq, loc, keys: [loc.key], anim: null });
const sameUrl = (a, b) => a.pathname === b.pathname && a.search === b.search;

export class ScreenBoundary extends Component {
    constructor(props) { super(props); this.state = { error: null }; }
    static getDerivedStateFromError(error) { return { error }; }
    componentDidCatch(error) { console.error('Screen crashed', error); }
    render() {
        if (!this.state.error) return this.props.children;
        return (
            <div className="mx-crash" role="alert">
                <h2>Something went wrong</h2>
                <p>This screen hit a problem. Your data is safe.</p>
                <button type="button" className="mx-btn mx-btn-primary" onClick={() => this.setState({ error: null })}>Try again</button>
                <button type="button" className="mx-btn mx-btn-ghost" onClick={() => { window.location.hash = '#/'; this.setState({ error: null }); }}>Go to Today</button>
            </div>
        );
    }
}

export function ScreenSkeleton() {
    return (
        <div className="mx-skel" aria-hidden="true">
            <div className="mx-skel-bar" />
            <div className="mx-skel-title" />
            <div className="mx-skel-card" />
            <div className="mx-skel-card" />
            <div className="mx-skel-card short" />
        </div>
    );
}

const Frame = memo(function Frame({ frame, isTop, cls }) {
    const element = useMobileRoutes(frame.loc);
    useEffect(() => () => clearFrameChrome(frame.id), [frame.id]);
    const ctx = useMemo(() => ({ id: frame.id, isTop }), [frame.id, isTop]);
    return (
        <FrameCtx.Provider value={ctx}>
            <div className={`mx-frame ${isTop ? 'is-top' : 'is-under'} ${cls}`} data-frame={frame.id} aria-hidden={isTop ? undefined : 'true'}>
                <ScreenBoundary key={frame.loc.pathname}>
                    <Suspense fallback={<ScreenSkeleton />}>{element}</Suspense>
                </ScreenBoundary>
            </div>
        </FrameCtx.Provider>
    );
});

export default function StackView({ onTopChange, layerCount = 0 }) {
    const location = useLocation();
    const navType = useNavigationType();
    const navigate = useNavigate();
    const stackRef = useRef(null);
    const [state, setState] = useState(() => ({ frames: [mk(location)], leaving: [] }));
    const framesRef = useRef(state.frames);
    framesRef.current = state.frames;
    // Key alone is not enough: hash changes made outside the router (typed URL, shared link, location.hash = ...)
    // all arrive with key 'default', so the URL is part of the signature too.
    const sig = (l) => `${l.key}|${l.pathname}|${l.search}`;
    const lastKey = useRef(sig(location));
    const skipNext = useRef(false);
    const cleanup = useRef(null);
    const timer = useRef(null);

    const skip = useCallback(() => { skipNext.current = true; }, []);

    useLayoutEffect(() => {
        if (lastKey.current === sig(location)) return;
        lastKey.current = sig(location);
        const frames = framesRef.current;
        const top = frames[frames.length - 1];
        const loc = location;
        const noAnim = skipNext.current;
        skipNext.current = false;
        let next = null;

        const reset = (kind) => {
            const f = mk(loc);
            f.anim = noAnim ? null : 'fade-in';
            return { frames: [f], leaving: noAnim ? [] : frames.map((fr) => ({ ...fr, anim: 'fade-out' })), kind };
        };

        if (navType === 'POP') {
            const idx = frames.findIndex((f) => f.keys.includes(loc.key) && (loc.key !== 'default' || sameUrl(f.loc, loc)));
            if (idx === frames.length - 1) {
                next = { frames: frames.map((f, i) => (i === idx ? { ...f, loc: f.loc } : f)), leaving: [] };
            } else if (idx >= 0) {
                const kept = frames.slice(0, idx + 1).map((f, i) => (i === idx ? { ...f, anim: noAnim ? null : 'pop-in' } : f));
                next = { frames: kept, leaving: noAnim ? [] : frames.slice(idx + 1).map((f) => ({ ...f, anim: 'pop-out' })) };
            } else {
                next = reset('fade');
            }
        } else if (tabForPath(loc.pathname, loc.search) !== tabForPath(top.loc.pathname, top.loc.search)) {
            next = reset('fade');
        } else if (navType === 'REPLACE') {
            const replaced = { ...top, loc, keys: [...top.keys, loc.key] };
            next = { frames: [...frames.slice(0, -1), replaced], leaving: [] };
        } else if (sameUrl(top.loc, loc)) {
            // A history layer (sheet/modal) or a repeated push of the same page: no new page, but remember the entry.
            next = { frames: [...frames.slice(0, -1), { ...top, keys: [...top.keys, loc.key] }], leaving: [] };
        } else {
            const f = mk(loc);
            f.anim = noAnim ? null : 'push-in';
            let kept = frames.map((fr, i) => (i === frames.length - 1 && !noAnim ? { ...fr, anim: 'push-under' } : fr));
            if (kept.length >= MAX_FRAMES) kept = kept.slice(kept.length - MAX_FRAMES + 1);
            next = { frames: [...kept, f], leaving: [] };
        }

        setState({ frames: next.frames, leaving: next.leaving });
        clearTimeout(timer.current);
        const animating = next.leaving.length > 0 || next.frames.some((f) => f.anim);
        if (animating) {
            timer.current = setTimeout(() => {
                setState((s) => ({ frames: s.frames.map((f) => (f.anim ? { ...f, anim: null } : f)), leaving: [] }));
            }, ANIM_MS + 20);
        }
        if (cleanup.current) { const c = cleanup.current; cleanup.current = null; requestAnimationFrame(() => requestAnimationFrame(c)); }
    }, [location, navType]);

    useEffect(() => () => clearTimeout(timer.current), []);

    const topId = state.frames[state.frames.length - 1].id;
    useEffect(() => { onTopChange?.(topId); }, [topId, onTopChange]);

    const getFrames = useCallback(() => {
        const nodes = stackRef.current ? [...stackRef.current.querySelectorAll(':scope > .mx-frame')] : [];
        const live = nodes.filter((n) => !n.classList.contains('is-leaving'));
        return { top: live[live.length - 1] || null, under: live[live.length - 2] || null };
    }, []);
    const depth = state.frames.length;
    const edge = useEdgeSwipeBack({
        enabled: depth > 1 && layerCount === 0,
        getFrames,
        onCommit: (done) => {
            skipNext.current = true;
            cleanup.current = done;
            setTimeout(() => { if (cleanup.current === done) { cleanup.current = null; done(); } }, 900);
            navigate(-1);
        },
    });

    const stackCtx = useMemo(() => ({ depth, skipNext: skip }), [depth, skip]);
    const lastIdx = state.frames.length - 1;
    // One keyed list: a frame that moves from `frames` to `leaving` keeps its instance (no remount, no flash).
    const items = [
        ...state.frames.map((f, i) => <Frame key={f.id} frame={f} isTop={i === lastIdx} cls={f.anim ? `is-anim a-${f.anim}` : ''} />),
        ...state.leaving.map((f) => <Frame key={f.id} frame={f} isTop={false} cls={`is-leaving is-anim a-${f.anim}`} />),
    ];

    return (
        <StackCtx.Provider value={stackCtx}>
            <div className="mx-stack" ref={stackRef} data-depth={depth}>
                {items}
                {depth > 1 && layerCount === 0 && <div className="mx-edge" {...edge} />}
            </div>
        </StackCtx.Provider>
    );
}
