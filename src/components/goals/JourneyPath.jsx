import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { format, parseISO, isValid } from 'date-fns';
import { Check, ChevronLeft, ChevronRight, Flag, Plus } from '../icons';
import { VEHICLES, VehicleArt } from './Vehicles';
import ActionMenu from '../ActionMenu';

/**
 * Horizontal milestone track with "You are here" on the current milestone.
 * Seeing the whole road, and where you stand on it, makes a long goal feel
 * finite (goal-gradient) and keeps the next chunk in view.
 */
const SAYS = {
    car: { reach: 'Vroom! Milestone reached.', end: 'We made it. Every milestone done!' },
    bike: { reach: 'Ding ding! Milestone reached.', end: 'We made it. Every milestone done!' },
    walk: { reach: 'One more milestone, step by step.', end: 'We walked all the way. Done!' },
    plane: { reach: 'Touchdown! Milestone reached.', end: 'Final landing. Every milestone done!' },
    rocket: { reach: 'Milestone reached. On to the next!', end: 'Mission complete. Every milestone done!' },
};
const bez = (a, b, c, d, u) => (1 - u) ** 3 * a + 3 * (1 - u) ** 2 * u * b + 3 * (1 - u) * u ** 2 * c + u ** 3 * d;

const JourneyPath = ({ phases, steps, currentIndex, selectedId, onSelect, onAdd, vehicle = 'car', onVehicle }) => {
    const [vehMenu, setVehMenu] = useState(null);
    const [bubble, setBubble] = useState(null); // what the vehicle says when it reaches a milestone
    const [pos, setPos] = useState(null); // { x, y } of the vehicle inside the list
    const [road, setRoad] = useState(null); // { pts: [{x,y}], w, h } measured pin tips, one continuous road through them
    // Item position along the road: start = 0, milestone i = i + 1. Done milestones plus the share of steps done in the current one.
    const doneCount = phases.filter(p => p.status === 'completed').length;
    const cur = phases[currentIndex];
    const curOwn = cur && cur.status !== 'completed' ? steps.filter(x => x.phase_id === cur.id) : [];
    const frac = curOwn.length ? curOwn.filter(x => x.done).length / curOwn.length : 0;
    const itemPos = Math.min(phases.length, doneCount + frac);
    // Reaching a milestone (every step of it done, or it finished): the vehicle says a short line for a few seconds.
    const allDone = phases.length > 0 && doneCount === phases.length;
    useEffect(() => {
        if (!(Number.isInteger(itemPos) && itemPos >= 1)) { setBubble(null); return undefined; }
        const lines = SAYS[vehicle] || SAYS.car;
        setBubble(allDone ? lines.end : lines.reach);
        const t = setTimeout(() => setBubble(null), 6000);
        return () => clearTimeout(t);
    }, [itemPos, vehicle, allDone]);

    const scrollRef = useRef(null);
    const didInit = useRef(false);
    const [canL, setCanL] = useState(false);
    const [canR, setCanR] = useState(false);

    const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    // Centre one element in the strip without touching the page's vertical scroll.
    const centerIn = (list, el, smooth) => {
        if (!list || !el) return;
        const left = el.getBoundingClientRect().left - list.getBoundingClientRect().left + list.scrollLeft
            - (list.clientWidth - el.offsetWidth) / 2;
        list.scrollTo({ left: Math.max(0, left), behavior: smooth && !reduced() ? 'smooth' : 'auto' });
    };

    const update = useCallback(() => {
        const list = scrollRef.current;
        if (!list) return;
        setCanL(list.scrollLeft > 1);
        setCanR(list.scrollLeft + list.clientWidth < list.scrollWidth - 1);
    }, []);

    const page = (dir) => {
        const list = scrollRef.current;
        list?.scrollBy({ left: dir * list.clientWidth * 0.8, behavior: reduced() ? 'auto' : 'smooth' });
    };

    // Scroll and resize keep the fades and arrows honest.
    useEffect(() => {
        const list = scrollRef.current;
        if (!list) return undefined;
        let raf = 0;
        const onScroll = () => {
            if (raf) return;
            raf = requestAnimationFrame(() => { raf = 0; update(); });
        };
        list.addEventListener('scroll', onScroll, { passive: true });
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
        ro?.observe(list);
        return () => {
            list.removeEventListener('scroll', onScroll);
            ro?.disconnect();
            if (raf) cancelAnimationFrame(raf);
        };
    }, [update]);

    useEffect(() => { update(); }, [phases.length, update]);

    // First paint: centre "You are here" (else the selected node, else the last done one).
    useLayoutEffect(() => {
        const list = scrollRef.current;
        if (!list || didInit.current || phases.length === 0) return;
        didInit.current = true;
        const el = list.querySelector('.gl-jp-item.is-current')
            || list.querySelector('.gl-jp-node.is-selected')
            || Array.from(list.querySelectorAll('.gl-jp-item.is-done')).pop();
        if (el) centerIn(list, el, false);
        update();
    }, [phases.length, update]);

    // Keep a newly selected milestone in view.
    const lastSel = useRef(selectedId);
    useEffect(() => {
        if (!didInit.current || lastSel.current === selectedId) { lastSel.current = selectedId; return; }
        lastSel.current = selectedId;
        const list = scrollRef.current;
        centerIn(list, list?.querySelector('.gl-jp-node.is-selected'), true);
    }, [selectedId]);

    useLayoutEffect(() => {
        const list = scrollRef.current;
        if (!list) return undefined;
        const place = () => {
            const els = Array.from(list.querySelectorAll('.gl-jp-item'));
            if (els.length < 2) return;
            const pin = (k) => {
                const el = els[Math.max(0, Math.min(els.length - 1, k))];
                return { x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop + 32 + (el.classList.contains('is-low') ? 30 : 0) };
            };
            setRoad({ pts: els.map((_, k) => pin(k)), w: list.scrollWidth, h: list.scrollHeight });
            // The vehicle rides the road but never parks on a pin (it would hide the number): at a pin it stops just short of it,
            // at the start it sits a little way down the road.
            let f = Math.min(Math.floor(itemPos), phases.length);
            let u = itemPos - f;
            if (u === 0 && f > 0) { f -= 1; u = 1; }
            u = Math.max(0.27, Math.min(0.73, u));
            const a = pin(f);
            const b = pin(f + 1);
            const mx = (a.x + b.x) / 2;
            setPos({ x: bez(a.x, mx, mx, b.x, u), y: bez(a.y, a.y, b.y, b.y, u) });
        };
        place();
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(place) : null;
        ro?.observe(list);
        return () => ro?.disconnect();
    }, [itemPos, phases.length, steps.length, selectedId]);

    return (
        <nav className="gl-jp" aria-label="Milestones">
            <div className={`gl-jp-scroller ${canL ? 'has-left' : ''} ${canR ? 'has-right' : ''}`}>
            {canL && (
                <button type="button" className="gl-jp-arrow is-left" onClick={() => page(-1)} aria-label="Scroll milestones left">
                    <ChevronLeft size={16} />
                </button>
            )}
            {canR && (
                <button type="button" className="gl-jp-arrow is-right" onClick={() => page(1)} aria-label="Scroll milestones right">
                    <ChevronRight size={16} />
                </button>
            )}
            <ol className="gl-jp-list" ref={scrollRef}>
                {road && road.pts.length > 1 && (
                    <li className="gl-jp-roadli" aria-hidden="true">
                        <svg width={road.w} height={road.h} viewBox={`0 0 ${road.w} ${road.h}`}>
                            {[0, 1, 2].map((layer) => road.pts.slice(0, -1).map((a, k) => {
                                const b = road.pts[k + 1];
                                const mx = (a.x + b.x) / 2;
                                const d = `M${a.x} ${a.y} C${mx} ${a.y} ${mx} ${b.y} ${b.x} ${b.y}`;
                                const done = k < doneCount;
                                if (layer === 0) return <path key={`bed${k}`} d={d} className={`gl-jp-road-bed ${done ? 'is-done' : ''}`} />;
                                if (layer === 1) return <path key={`line${k}`} d={d} className={`gl-jp-road-line ${done ? 'is-done' : ''}`} />;
                                return null;
                            }))}
                        </svg>
                    </li>
                )}
                <li className="gl-jp-item gl-jp-start-item">
                    <span className="gl-jp-node gl-jp-start">
                        <span className="gl-jp-flag"><Flag size={14} /></span>
                        <span className="gl-jp-title">Start</span>
                    </span>
                </li>
                {phases.map((p, i) => {
                    const done = p.status === 'completed';
                    const current = i === currentIndex && !done;
                    const own = steps.filter(s => s.phase_id === p.id);
                    const ownDone = own.filter(s => s.done).length;
                    const due = p.deadline && isValid(parseISO(p.deadline)) ? format(parseISO(p.deadline), 'MMM d') : null;
                    return (
                        <li key={p.id} className={`gl-jp-item ${i % 2 === 0 ? 'is-low' : ''} ${done ? 'is-done' : ''} ${current ? 'is-current' : ''}`}>
                            <button
                                type="button"
                                className={`gl-jp-node ${selectedId === p.id ? 'is-selected' : ''}`}
                                onClick={() => onSelect(p.id)}
                                aria-current={current ? 'step' : undefined}
                                aria-pressed={selectedId === p.id}
                            >
                                <span className="gl-jp-dot"><span className="gl-jp-pin-in">{done ? <Check size={14} strokeWidth={3} /> : i + 1}</span></span>
                                <span className="gl-jp-title" title={p.title}>{p.title}</span>
                                <span className="gl-jp-meta">
                                    {own.length > 0 ? `${ownDone}/${own.length} steps` : done ? 'Done' : 'No steps yet'}
                                    {due && !done ? ` · ${due}` : ''}
                                </span>
                                {current && <span className="gl-jp-here">You are here</span>}
                            </button>
                        </li>
                    );
                })}
                <li className={`gl-jp-item gl-jp-add-item ${phases.length % 2 === 0 ? 'is-low' : ''}`}>
                    <button type="button" className="gl-jp-node gl-jp-add" onClick={onAdd}>
                        <span className="gl-jp-dot"><span className="gl-jp-pin-in"><Plus size={15} /></span></span>
                        <span className="gl-jp-title">Add milestone</span>
                    </button>
                </li>
                {pos && (
                    <li className="gl-jp-veh" aria-hidden="true" style={{ left: pos.x, top: pos.y }}>
                        {bubble && <span className="gl-jp-bubble" role="status">{bubble}</span>}
                        <VehicleArt id={vehicle} size={56} />
                    </li>
                )}
            </ol>
            {onVehicle && (
                <button type="button" className="gl-jp-vehbtn" onClick={(e) => setVehMenu({ rect: e.currentTarget.getBoundingClientRect() })} aria-haspopup="menu" title="Choose your vehicle" aria-label="Choose your vehicle">
                    <VehicleArt id={vehicle} size={26} /> Vehicle
                </button>
            )}
            {vehMenu && (
                <ActionMenu
                    anchor={{ rect: vehMenu.rect }} onClose={() => setVehMenu(null)} caption="Ride the road with"
                    items={VEHICLES.map(v => ({ label: v.label, icon: <VehicleArt id={v.id} size={26} />, checked: v.id === vehicle, onSelect: () => onVehicle(v.id) }))}
                />
            )}
            </div>
        </nav>
    );
};

export default JourneyPath;
