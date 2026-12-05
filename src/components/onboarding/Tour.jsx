import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { TOUR_STEPS } from './tourSteps';
import { peekSidebar } from './onboardingEvents';
import './onboarding.css';

/*
 * Quick tour (SET-4): a spotlight on the real element (one overlay, a cut-out made with a box-shadow),
 * a small card beside it, Back / Next, "N of 7" and Skip. Navigates between pages by itself and waits
 * for each target; a missing target centres the card instead of breaking.
 * Brief: docs/phase-one/briefs/beta-release.md (Step 1)
 */

const PAD = 6;       // space between the target and the spotlight edge
const GAP = 14;      // space between the spotlight and the card
const MARGIN = 12;   // minimum distance from the window edge
const WAIT_MS = 2000;

const sel = (name) => `[data-tour="${name}"]`;

const visibleRect = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return null;
    if (r.right <= 0 || r.bottom <= 0 || r.left >= window.innerWidth || r.top >= window.innerHeight) return null;
    return { top: r.top, left: r.left, width: r.width, height: r.height };
};

const sameRect = (a, b) => (a === b) || (a && b && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height);

/** Where the card goes: the preferred side, flipped if it does not fit, then kept inside the window. */
const placeCard = (rect, card, side) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (!rect) return { top: Math.max(MARGIN, (vh - card.h) / 2), left: Math.max(MARGIN, (vw - card.w) / 2), side: 'center' };
    const box = { top: rect.top - PAD, left: rect.left - PAD, right: rect.left + rect.width + PAD, bottom: rect.top + rect.height + PAD };
    const room = {
        right: vw - box.right - GAP - MARGIN, left: box.left - GAP - MARGIN,
        bottom: vh - box.bottom - GAP - MARGIN, top: box.top - GAP - MARGIN,
    };
    const need = { right: card.w, left: card.w, bottom: card.h, top: card.h };
    const flip = { right: 'left', left: 'right', bottom: 'top', top: 'bottom' };
    const order = [side, flip[side], side === 'right' || side === 'left' ? 'bottom' : 'right', 'top'];
    const chosen = order.find((s) => room[s] >= need[s]) || null;
    let top; let left;
    if (!chosen) {
        // Nowhere beside it fits (a very large target): sit at the bottom edge inside the window.
        left = (vw - card.w) / 2;
        top = vh - card.h - MARGIN * 2;
    } else if (chosen === 'right') { left = box.right + GAP; top = box.top + (box.bottom - box.top) / 2 - card.h / 2; }
    else if (chosen === 'left') { left = box.left - GAP - card.w; top = box.top + (box.bottom - box.top) / 2 - card.h / 2; }
    else if (chosen === 'bottom') { top = box.bottom + GAP; left = box.left + (box.right - box.left) / 2 - card.w / 2; }
    else { top = box.top - GAP - card.h; left = box.left + (box.right - box.left) / 2 - card.w / 2; }
    left = Math.min(Math.max(MARGIN, left), Math.max(MARGIN, vw - card.w - MARGIN));
    top = Math.min(Math.max(MARGIN, top), Math.max(MARGIN, vh - card.h - MARGIN));
    return { top, left, side: chosen || 'center' };
};

const Tour = ({ onClose }) => {
    const navigate = useNavigate();
    const location = useLocation();
    const startPath = useRef(location.pathname);
    const [index, setIndex] = useState(0);
    const [rect, setRect] = useState(null);
    const [ready, setReady] = useState(false);      // the target was found, or we gave up waiting
    const [pos, setPos] = useState({ top: -999, left: -999, side: 'center' });
    const cardRef = useRef(null);
    const targetRef = useRef(null);
    const nextRef = useRef(null);
    const step = TOUR_STEPS[index];
    const last = index === TOUR_STEPS.length - 1;

    const finish = useCallback((result) => {
        if (result === 'done') navigate('/');
        else if (startPath.current && startPath.current !== location.pathname) navigate(startPath.current);
        onClose(result);
    }, [navigate, onClose, location.pathname]);

    const next = useCallback(() => { if (last) finish('done'); else setIndex(i => i + 1); }, [last, finish]);
    const back = useCallback(() => setIndex(i => Math.max(0, i - 1)), []);

    // Step 1 points at the sidebar: show its names while it is the target, then restore the rail.
    useEffect(() => {
        if (step.target !== 'sidebar') return undefined;
        peekSidebar(true);
        return () => peekSidebar(false);
    }, [step.target]);

    // Go to the step's page, then wait for its target to exist.
    useEffect(() => {
        setReady(false);
        setRect(null);
        targetRef.current = null;
        if (location.pathname !== step.route) navigate(step.route);
        let alive = true;
        const started = Date.now();
        const look = () => {
            if (!alive) return;
            const el = document.querySelector(sel(step.target));
            const r = visibleRect(el);
            if (r) {
                targetRef.current = el;
                el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                setRect(visibleRect(el));
                setReady(true);
            } else if (Date.now() - started > WAIT_MS) {
                setReady(true); // no target: the card centres
            } else {
                timer = setTimeout(look, 80);
            }
        };
        let timer = setTimeout(look, location.pathname === step.route ? 0 : 160);
        return () => { alive = false; clearTimeout(timer); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [index]);

    // Keep the spotlight on the element while the window or page moves (sidebar slides, scrolling, resizing).
    useEffect(() => {
        if (!ready) return undefined;
        const measure = () => {
            const el = targetRef.current;
            if (!el) return;
            if (!el.isConnected) { targetRef.current = null; setRect(null); return; }
            const r = visibleRect(el);
            setRect(prev => (sameRect(prev, r) ? prev : r));
        };
        const t = setInterval(measure, 120);
        window.addEventListener('resize', measure);
        window.addEventListener('scroll', measure, true);
        return () => { clearInterval(t); window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
    }, [ready, index]);

    // Place the card once we know where the target is (and again when its size changes).
    useLayoutEffect(() => {
        if (!ready || !cardRef.current) return;
        const card = { w: cardRef.current.offsetWidth, h: cardRef.current.offsetHeight };
        setPos(placeCard(rect, card, step.side));
    }, [ready, rect, index, step.side]);

    // Focus the primary button on each step so Enter and Space work straight away.
    useEffect(() => { if (ready) nextRef.current?.focus({ preventScroll: true }); }, [ready, index]);

    // Keyboard: arrows move, Esc skips, Tab stays inside the card.
    useEffect(() => {
        const onKey = (e) => {
            if (e.metaKey || e.ctrlKey || e.altKey) return;
            if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish('skipped'); }
            else if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
            else if (e.key === 'ArrowLeft') { e.preventDefault(); back(); }
            else if (e.key === 'Tab') {
                const items = [...(cardRef.current?.querySelectorAll('button:not(:disabled)') || [])];
                if (!items.length) return;
                const i = items.indexOf(document.activeElement);
                e.preventDefault();
                items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length].focus();
            }
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [finish, next, back]);

    const spot = rect && ready
        ? { top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }
        : null;

    return createPortal(
        <div className="ob-tour">
            <div className="ob-block" aria-hidden="true" />
            {spot
                ? <div className="ob-spot" style={spot} aria-hidden="true" />
                : <div className="ob-dim" aria-hidden="true" />}
            <div
                ref={cardRef}
                className={`ob-card is-${pos.side}${ready ? ' is-ready' : ''}`}
                style={{ top: pos.top, left: pos.left }}
                role="dialog"
                aria-modal="true"
                aria-label="Quick tour"
                aria-describedby="ob-tour-text"
            >
                <div className="ob-card-count" aria-live="polite">{index + 1} of {TOUR_STEPS.length}</div>
                <h2 className="ob-card-title">{step.title}</h2>
                <p className="ob-card-text" id="ob-tour-text">{step.text}</p>
                <div className="ob-card-foot">
                    <button type="button" className="ob-link" onClick={() => finish('skipped')}>Skip tour</button>
                    <span className="ob-grow" />
                    {index > 0 && <button type="button" className="ob-btn ob-btn-ghost" onClick={back}>Back</button>}
                    <button type="button" className="ob-btn ob-btn-primary" onClick={next} ref={nextRef}>{last ? 'Start my day' : 'Next'}</button>
                </div>
                <div className="ob-dots" aria-hidden="true">
                    {TOUR_STEPS.map((s, i) => <span key={s.id} className={i === index ? 'is-on' : i < index ? 'is-past' : ''} />)}
                </div>
            </div>
        </div>,
        document.body,
    );
};

export default Tour;
