// WEB-ONLY. Phone route table. Owned by WP-0: WPs only fill screens/<area>/index.jsx (and the extra screen files named below).
// Each screen module: `export default function XScreen()` (phone) and an optional `export function Tablet()` (tablet override,
// wired through lib/tabletRoutes.js). Screens are lazy, so each area's code and CSS are split out and never reach desktop.
import React, { lazy } from 'react';
import { Navigate, useLocation, useRoutes } from 'react-router-dom';
import { CheckSquare, Clock, Calendar, Menu, Sun } from '../../../components/icons';

const Today = lazy(() => import('../screens/today/index.jsx'));
const Tasks = lazy(() => import('../screens/tasks/index.jsx'));
const Focus = lazy(() => import('../screens/focus/index.jsx'));
const CalendarScreen = lazy(() => import('../screens/calendar/index.jsx'));
const Goals = lazy(() => import('../screens/goals/index.jsx'));
const Habits = lazy(() => import('../screens/habits/index.jsx'));
const Notes = lazy(() => import('../screens/notes/index.jsx'));
const Diary = lazy(() => import('../screens/diary/index.jsx'));
const Wellness = lazy(() => import('../screens/wellness/index.jsx'));
const Momentum = lazy(() => import('../screens/momentum/index.jsx'));
const Room = lazy(() => import('../screens/momentum/Room.jsx'));
const Garden = lazy(() => import('../screens/momentum/Garden.jsx'));
const Profile = lazy(() => import('../screens/profile/index.jsx'));
const Settings = lazy(() => import('../screens/settings/index.jsx'));
const Extensions = lazy(() => import('../screens/extensions/index.jsx'));
const More = lazy(() => import('../components/MoreScreen.jsx'));

/* The More screen is `/?more=1`: App.jsx has no /more route (and must not be edited), and an unmatched path would unmount Layout. */
export const MORE_URL = '/?more=1';
export const isMoreSearch = (search = '') => /(^|[?&])more(=|&|$)/.test(search);
function RootRoute() {
    const { search } = useLocation();
    return isMoreSearch(search) ? <More /> : <Today />;
}

/** Bottom tabs, in order. `to` is the tab root. Everything else belongs to More. */
export const TABS = [
    { id: 'today', label: 'Today', to: '/', icon: Sun },
    { id: 'tasks', label: 'Tasks', to: '/tasks', icon: CheckSquare },
    { id: 'focus', label: 'Focus', to: '/focus', icon: Clock },
    { id: 'calendar', label: 'Calendar', to: '/calendar', icon: Calendar },
    { id: 'more', label: 'More', to: MORE_URL, icon: Menu },
];

/** Which tab owns a pathname. */
export function tabForPath(pathname = '/', search = '') {
    if (pathname === '/' || pathname === '') return isMoreSearch(search) ? 'more' : 'today';
    const seg = pathname.split('/')[1];
    if (seg === 'tasks') return 'tasks';
    if (seg === 'focus') return 'focus';
    if (seg === 'calendar') return 'calendar';
    return 'more';
}

/** Is this the root screen of its tab? (Tab roots: no back arrow, large title.) */
export function isTabRoot(pathname = '/', search = '') {
    if (pathname === '/') return true; // Today and More
    return TABS.some((t) => t.to === pathname) && !search.replace('?', '').split('&').some((p) => p);
}

/** URL a "back" falls back to when there is nothing to pop: query params drop first, then the last path segment,
 *  then an area under More goes to /more, and a tab screen goes to its tab root. */
export function parentOf(pathname = '/', search = '') {
    if (pathname === '/') return '/';
    if (search && search !== '?') return pathname;
    const parts = pathname.split('/').filter(Boolean);
    if (parts.length >= 2) return `/${parts.slice(0, -1).join('/')}`;
    return tabForPath(pathname) === 'more' ? MORE_URL : '/' + (parts[0] || '');
}

/** Route table. Param routes (:id) are listed before the splat so useParams().id works in goals/habits. */
export const ROUTES = [
    { path: '/', element: <RootRoute /> },
    { path: '/tasks/*', element: <Tasks /> },
    { path: '/focus', element: <Focus /> },
    { path: '/calendar/*', element: <CalendarScreen /> },
    { path: '/goals', element: <Goals /> },
    { path: '/goals/:id', element: <Goals /> },
    { path: '/goals/*', element: <Goals /> },
    { path: '/habits', element: <Habits /> },
    { path: '/habits/:id', element: <Habits /> },
    { path: '/habits/*', element: <Habits /> },
    { path: '/notes/*', element: <Notes /> },
    { path: '/diary/*', element: <Diary /> },
    { path: '/wellness/*', element: <Wellness /> },
    { path: '/momentum', element: <Momentum /> },
    { path: '/momentum/room', element: <Room /> },
    { path: '/momentum/garden', element: <Garden /> },
    { path: '/profile', element: <Profile /> },
    { path: '/settings/*', element: <Settings /> },
    { path: '/extensions', element: <Extensions /> },
    { path: '*', element: <Navigate to="/" replace /> },
];

/** Render the screen for a location (a frozen one for frames that are not on top). */
export function useMobileRoutes(location) {
    return useRoutes(ROUTES, location);
}
