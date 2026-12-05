import React, { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import Modal from '../Modal';
import HabitIdeaArt from './HabitIdeaArt';
import { HABIT_IDEAS } from '../../data/habitIdeas';

/*
 * HABIT-6: "How habits work" as four idea cards (row, same look as the Wellness Calm toolkit)
 * and a reader (Modal v2) with Back / Next. Brief: docs/phase-one/briefs/celebrations.md (Part 2).
 */

const Cover = ({ idea }) => (
    <span className="wl-tool-cover hb-idea-cover">
        <HabitIdeaArt id={idea.id} />
        <span className="wl-tool-time">1 min read</span>
    </span>
);

export const HabitIdeasRow = ({ collapsed, onToggle, onOpen }) => (
    <section className="hb-ideas" aria-label="How habits work">
        <button type="button" className="hb-ideas-head" onClick={onToggle} aria-expanded={!collapsed}>
            <span className="tk-eyebrow">How habits work</span>
            <ChevronDown size={15} className={`hb-ideas-chev ${collapsed ? '' : 'is-open'}`} />
        </button>
        {!collapsed && (
            <div className="hb-idea-grid">
                {HABIT_IDEAS.map((idea, i) => (
                    <button key={idea.id} type="button" className={`wl-tool hb-idea gl-c-${idea.color}`} onClick={() => onOpen(i)}>
                        <Cover idea={idea} />
                        <span className="wl-tool-body">
                            <strong>{idea.title}</strong>
                            <em>{idea.short}</em>
                        </span>
                    </button>
                ))}
            </div>
        )}
    </section>
);

export const HabitIdeaReader = ({ isOpen, start = 0, onClose, onBuild }) => {
    const [i, setI] = useState(0);
    useEffect(() => { if (isOpen) setI(start); }, [isOpen, start]);
    const idea = HABIT_IDEAS[i];
    const last = i === HABIT_IDEAS.length - 1;

    return (
        <Modal isOpen={isOpen} onClose={onClose} size="md" hideHeader ariaLabel="How habits work">
            <div
                className={`hb-idea-reader gl-c-${idea.color}`}
                tabIndex={-1}
                onKeyDown={(e) => {
                    if (e.key === 'ArrowRight' && !last) setI(i + 1);
                    if (e.key === 'ArrowLeft' && i > 0) setI(i - 1);
                }}
            >
                <div className="wl-tool-cover hb-idea-bigcover"><HabitIdeaArt id={idea.id} fit="meet" /></div>
                <div className="hb-idea-text" key={idea.id}>
                    <span className="tk-eyebrow">Idea {i + 1} of {HABIT_IDEAS.length}</span>
                    <h2>{idea.title}</h2>
                    <p>{idea.body}</p>
                    <p className="hb-idea-note">{idea.tip}</p>
                </div>
                <div className="hb-idea-dots" role="tablist" aria-label="Ideas">
                    {HABIT_IDEAS.map((d, j) => (
                        <button key={d.id} type="button" role="tab" aria-selected={i === j} aria-label={`Idea ${j + 1}`} className={i === j ? 'is-on' : ''} onClick={() => setI(j)} />
                    ))}
                </div>
                <div className="gl-wiz-foot">
                    <button type="button" className="tk-btn tk-btn-quiet" onClick={onClose}>Close</button>
                    <div className="gl-wiz-foot-right">
                        {i > 0 && <button type="button" className="tk-btn tk-btn-ghost" onClick={() => setI(i - 1)}>Back</button>}
                        <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" onClick={() => (last ? (onBuild || onClose)() : setI(i + 1))} autoFocus>
                            {last ? 'Build a habit' : 'Next'}
                        </button>
                    </div>
                </div>
            </div>
        </Modal>
    );
};
