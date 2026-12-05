import React, { useEffect, useRef } from 'react';
import { format, parseISO, isValid } from 'date-fns';
import { Check, Plus } from 'lucide-react';

/**
 * Horizontal milestone track with "You are here" on the current milestone.
 * Seeing the whole road, and where you stand on it, makes a long goal feel
 * finite (goal-gradient) and keeps the next chunk in view.
 */
const JourneyPath = ({ phases, steps, currentIndex, selectedId, onSelect, onAdd }) => {
    const scrollRef = useRef(null);

    // Keep the selected milestone in view.
    useEffect(() => {
        const el = scrollRef.current?.querySelector('.gl-jp-node.is-selected');
        el?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    }, [selectedId]);

    return (
        <nav className="gl-jp" aria-label="Milestones">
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
        </nav>
    );
};

export default JourneyPath;
