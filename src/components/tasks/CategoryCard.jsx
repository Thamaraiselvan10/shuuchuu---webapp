import React from 'react';
import { Plus, MoreHorizontal } from 'lucide-react';
import { categoryHue } from '../../utils/taskInsights';
import CategoryIcon, { hueOfCategory } from '../CategoryIcon';

/**
 * Category card: replaces the desktop icon. Shows what is open, what is in
 * motion, what needs a date, and progress made this week, at a glance.
 * Click (or Enter) opens the category's kanban window.
 */
const CategoryCard = ({ category, stats, onOpen, onAddTask, onMore }) => {
    const { open, inProgress, needDate, doneThisWeek, ratio } = stats;
    const hue = hueOfCategory(category);

    const handleKey = (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpen(category);
        }
    };

    return (
        <div
            className="tk-cat"
            style={{ '--hue': hue }}
            role="button"
            tabIndex={0}
            aria-label={`${category.name}: ${open} open. Open board.`}
            onClick={() => onOpen(category)}
            onKeyDown={handleKey}
            onContextMenu={(e) => onMore(e, category)}
        >
            <div className="tk-cat-top">
                <CategoryIcon className="tk-cat-icon" value={category.icon} category={category} size={42} />
                <div className="tk-cat-actions">
                    <button
                        type="button"
                        className="tk-icon-btn"
                        onClick={(e) => { e.stopPropagation(); onAddTask(category.name); }}
                        aria-label={`Add a task to ${category.name}`}
                        title="Add task"
                    >
                        <Plus size={15} />
                    </button>
                    <button
                        type="button"
                        className="tk-icon-btn"
                        onClick={(e) => {
                            e.stopPropagation();
                            const r = e.currentTarget.getBoundingClientRect();
                            onMore({ preventDefault: () => {}, rect: r, clientX: r.left, clientY: r.bottom + 4 }, category);
                        }}
                        aria-label={`More options for ${category.name}`}
                        title="More"
                    >
                        <MoreHorizontal size={15} />
                    </button>
                </div>
            </div>

            <div className="tk-cat-name">{category.name}</div>
            <div className="tk-cat-count">
                {open > 0 ? (
                    <><strong>{open}</strong> open</>
                ) : (
                    <span className="tk-cat-clear">All clear</span>
                )}
            </div>

            <div className="tk-cat-chips">
                {inProgress > 0 && <span className="tk-chip-sm is-progress">{inProgress} in progress</span>}
                {needDate > 0 && <span className="tk-chip-sm is-date">{needDate} {needDate === 1 ? 'needs' : 'need'} a date</span>}
            </div>

            <div className="tk-cat-foot">
                <div className="tk-cat-bar" aria-hidden="true">
                    <span style={{ width: `${Math.round(ratio * 100)}%` }} />
                </div>
                <span className="tk-cat-week">{doneThisWeek} done this week</span>
            </div>
        </div>
    );
};

export default CategoryCard;
