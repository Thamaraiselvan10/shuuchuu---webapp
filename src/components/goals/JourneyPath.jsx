import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { format, parseISO, isValid } from 'date-fns';
import { Check, ChevronLeft, ChevronRight, Plus } from 'lucide-react';

/**
 * Horizontal milestone track with "You are here" on the current milestone.
 * Seeing the whole road, and where you stand on it, makes a long goal feel
 * finite (goal-gradient) and keeps the next chunk in view.
 */
const JourneyPath = ({ phases, steps, currentIndex, selectedId, onSelect, onAdd }) => {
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
                {phases.map((p, i) => {
                    const done = p.status === 'completed';
                    const current = i === currentIndex && !done;
                    const own = steps.filter(s => s.phase_id === p.id);
                    const ownDone = own.filter(s => s.done).length;
                    const due = p.deadline && isValid(parseISO(p.deadline)) ? format(parseISO(p.deadline), 'MMM d') : null;
                    return (
                        <li key={p.id} className={`gl-jp-item ${done ? 'is-done' : ''} ${current ? 'is-current' : ''}`}>
                            <button
                                type="button"
                                className={`gl-jp-node ${selectedId === p.id ? 'is-selected' : ''}`}
                                onClick={() => onSelect(p.id)}
                                aria-current={current ? 'step' : undefined}
                                aria-pressed={selectedId === p.id}
                            >
                                <span className="gl-jp-dot">{done ? <Check size={14} strokeWidth={3} /> : i + 1}</span>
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
                <li className="gl-jp-item gl-jp-add-item">
                    <button type="button" className="gl-jp-node gl-jp-add" onClick={onAdd}>
                        <span className="gl-jp-dot"><Plus size={15} /></span>
                        <span className="gl-jp-title">Add milestone</span>
                    </button>
                </li>
            </ol>
            </div>
        </nav>
    );
};

export default JourneyPath;
