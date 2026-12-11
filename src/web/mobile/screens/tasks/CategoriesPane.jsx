// WEB-ONLY. "Categories" pane: a two-column grid of category tiles (the desktop CategoryCard), plus "New category".
import React from 'react';
import { MoreHorizontal, Plus } from '../../../../components/icons';
import CategoryIcon, { hueOfCategory } from '../../../../components/CategoryIcon';
import EmptyHero from '../../components/EmptyHero';
import { useLongPress } from '../../hooks/useLongPress';
import { useActionSheet } from '../../components/ActionSheet';
import { CATEGORY_LIMIT } from './useTaskHub';

function Tile({ category, stats, hub, selected, onOpen }) {
    const { choose } = useActionSheet();
    const menu = () => choose({ title: category.name, actions: hub.categoryActions(category, { open: onOpen }) });
    const lp = useLongPress(menu);
    const { open, inProgress, needDate, doneThisWeek, ratio } = stats;
    const hue = hueOfCategory(category);
    return (
        <div className={`mx-tk-tile-wrap${selected ? ' is-selected' : ''}`}>
            <button type="button" className="mx-tk-tile" style={{ '--hue': hue }} onClick={() => onOpen(category)}
                aria-label={`${category.name}: ${open} open. Open category.`} {...lp}>
                <CategoryIcon value={category.icon} category={category} size={44} />
                <span className="mx-tk-tile-name">{category.name}</span>
                <span className="mx-tk-tile-count">{open > 0 ? <><strong>{open}</strong> open</> : <em>All clear</em>}</span>
                <span className="mx-tk-tile-chips">
                    {inProgress > 0 && <span className="mx-tk-chip is-progress">{inProgress} in progress</span>}
                    {needDate > 0 && <span className="mx-tk-chip is-due-past">{needDate} {needDate === 1 ? 'needs' : 'need'} a date</span>}
                </span>
                <span className="mx-tk-tile-bar" aria-hidden="true"><i style={{ width: `${Math.round(ratio * 100)}%` }} /></span>
                <span className="mx-tk-tile-week">{doneThisWeek} done this week</span>
            </button>
            <button type="button" className="mx-tk-tile-more" onClick={menu} aria-label={`More options for ${category.name}`}><MoreHorizontal size={20} /></button>
        </div>
    );
}

export default function CategoriesPane({ hub, statsFor, onOpen, selected }) {
    const { categories, atLimit } = hub;
    if (categories.length === 0) {
        return (
            <EmptyHero icon={<Plus size={26} />} title="Make this space yours"
                body="Categories are your own lists: a class, a project, home, a side hustle. Create your first one, then add tasks to it."
                action={{ label: 'Create a category', icon: <Plus size={18} />, onClick: hub.openNewCategory }} />
        );
    }
    return (
        <div className="mx-tk-cats-wrap">
            <div className="mx-tk-cats">
                {categories.map((c) => <Tile key={c.name} category={c} stats={statsFor(c.name)} hub={hub} selected={selected === c.name} onOpen={onOpen} />)}
                <button type="button" className={`mx-tk-newtile${atLimit ? ' is-limit' : ''}`} onClick={hub.openNewCategory} aria-disabled={atLimit}
                    aria-describedby={atLimit ? 'mx-tk-limit' : undefined}>
                    <span className="mx-tk-newtile-icon"><Plus size={22} /></span>New category
                </button>
            </div>
            {atLimit && <p id="mx-tk-limit" className="mx-tk-hint" role="note">You have {CATEGORY_LIMIT} categories, the most Shuuchuu keeps. Merge or delete one to add another.</p>}
        </div>
    );
}
