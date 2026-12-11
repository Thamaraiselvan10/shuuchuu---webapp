// WEB-ONLY. View, sort and filter for one category (same prefs as the desktop task window: task_window_prefs_v2).
import React from 'react';
import { ArrowDown, ArrowUp, Kanban, LayoutGrid, List } from '../../../../components/icons';
import { SORT_OPTIONS } from '../../../../utils/taskInsights';
import Segmented from '../../components/Segmented';
import { Chip } from '../../components/ChipRow';
import { FILTER_GROUPS, useTaskPrefs } from './store';

const VIEWS = [
    { value: 'board', label: 'Board' },
    { value: 'cards', label: 'Cards' },
    { value: 'list', label: 'List' },
];
export const VIEW_ICON = { board: Kanban, cards: LayoutGrid, list: List };

export function activeFilterCount(prefs) {
    return (prefs.view !== 'board' && prefs.status !== 'open' ? 1 : 0) + (prefs.priority !== 'any' ? 1 : 0) + (prefs.due !== 'any' ? 1 : 0);
}

export default function FilterSheet({ prefsId, onClearQuery }) {
    const [prefs, update] = useTaskPrefs(prefsId);
    const clear = () => { update({ status: 'open', priority: 'any', due: 'any' }); onClearQuery?.(); };
    return (
        <div className="mx-tk-filter">
            <div className="mx-tk-field-label">View</div>
            <Segmented aria-label="View" value={prefs.view} options={VIEWS} onChange={(view) => update({ view })} />
            <p className="mx-tk-hint">
                {prefs.view === 'board' ? 'One status at a time: To do, In progress, Done.' : prefs.view === 'cards' ? 'Roomy rows with notes.' : 'Compact rows, more tasks on screen.'}
            </p>

            <div className="mx-tk-field-label">Sort by</div>
            <div className="mx-tk-chips" role="radiogroup" aria-label="Sort by">
                {SORT_OPTIONS.map((o) => (
                    <Chip key={o.key} active={prefs.sort === o.key} role="radio" aria-checked={prefs.sort === o.key} onClick={() => update({ sort: o.key, reversed: false })}>{o.label}</Chip>
                ))}
            </div>
            <button type="button" className="mx-btn mx-btn-ghost mx-tk-reverse" aria-pressed={prefs.reversed} onClick={() => update({ reversed: !prefs.reversed })}>
                {prefs.reversed ? <ArrowUp size={16} /> : <ArrowDown size={16} />} {prefs.reversed ? 'Reversed order' : 'Normal order'}
            </button>

            {FILTER_GROUPS.filter((g) => !g.views || g.views.includes(prefs.view)).map((g) => (
                <React.Fragment key={g.key}>
                    <div className="mx-tk-field-label">{g.label}</div>
                    <div className="mx-tk-chips" role="radiogroup" aria-label={g.label}>
                        {g.options.map(([value, label]) => (
                            <Chip key={String(value)} active={prefs[g.key] === value} role="radio" aria-checked={prefs[g.key] === value} onClick={() => update({ [g.key]: value })}>{label}</Chip>
                        ))}
                    </div>
                </React.Fragment>
            ))}
            <div className="mx-tk-filter-foot">
                <button type="button" className="mx-btn mx-btn-ghost" onClick={clear}>Clear all</button>
            </div>
        </div>
    );
}
