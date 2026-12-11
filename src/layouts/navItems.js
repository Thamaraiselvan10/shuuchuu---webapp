import {
    CheckSquare, Clock, Calendar, Target, Repeat, FileText, BookOpen, Heart, Trophy, Puzzle, Sun, Sunrise, Sunset, Moon, Settings, User, Trees,
} from '../components/icons';

/*
 * Sidebar structure (NAV-1): the single source for groups, items, icons, routes and
 * the Ctrl+number order. Brief: docs/phase-one/briefs/sidebar.md
 *
 * Labels here are sidebar labels only; page titles are unchanged.
 */

export const TODAY_GLYPHS = { sunrise: Sunrise, sun: Sun, sunset: Sunset, moon: Moon };

export const GROUPS = [
    { id: 'today', label: null, items: [{ id: 'today', label: 'Today', to: '/', end: true, icon: Sun, live: 'glyph' }] },
    {
        id: 'do', label: 'Do', items: [
            { id: 'tasks', label: 'Tasks', to: '/tasks', icon: CheckSquare },
            { id: 'focus', label: 'Focus', to: '/focus', icon: Clock, live: 'ring' },
            { id: 'calendar', label: 'Calendar', to: '/calendar', icon: Calendar },
        ],
    },
    {
        id: 'grow', label: 'Grow', items: [
            { id: 'goals', label: 'Goals', to: '/goals', icon: Target },
            { id: 'habits', label: 'Habits', to: '/habits', icon: Repeat },
        ],
    },
    {
        id: 'reflect', label: 'Reflect', items: [
            { id: 'notes', label: 'Notes', to: '/notes', icon: FileText },
            { id: 'diary', label: 'Diary', to: '/diary', icon: BookOpen },
        ],
    },
    {
        id: 'recharge', label: 'Recharge', items: [
            { id: 'wellness', label: 'Wellness', to: '/wellness', icon: Heart },
            { id: 'momentum', label: 'Momentum', to: '/momentum', icon: Trophy, needs: 'rewards' },
        ],
    },
    {
        id: 'tools', label: 'Your tools', items: [
            { id: 'extensions', label: 'Extensions', to: '/extensions', icon: Puzzle, soon: true, needs: 'extensions' },
        ],
    },
];

export const FOOTER_ITEMS = {
    profile: { id: 'profile', label: 'Profile', to: '/profile', icon: User },
    grove: { id: 'grove', label: 'Grove', to: '/grove', icon: Trees },
    settings: { id: 'settings', label: 'Settings', to: '/settings', icon: Settings },
    momentum: { id: 'momentum-footer', label: 'Momentum', to: '/momentum' },
};

/**
 * The groups that apply right now. Momentum drops out when rewards are off, Extensions when it is
 * hidden in Settings. Each item gets `shortcut` (1 to 9, in order) so hidden items leave no gap.
 */
export const visibleGroups = ({ rewardsEnabled = true, showExtensions = true } = {}) => {
    let n = 0;
    return GROUPS
        .map(g => ({
            ...g,
            items: g.items
                .filter(it => (it.needs === 'rewards' ? rewardsEnabled : it.needs === 'extensions' ? showExtensions : true))
                .map(it => ({ ...it, shortcut: ++n <= 9 ? n : null })),
        }))
        .filter(g => g.items.length > 0);
};

/** Flat list of the visible items, in shortcut order. */
export const flatItems = (opts) => visibleGroups(opts).flatMap(g => g.items);

/** Is this route inside the item? ('/' only matches itself, '/momentum/room' belongs to Momentum.) */
export const isRouteActive = (item, pathname) => (item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`));
