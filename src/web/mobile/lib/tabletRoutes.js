// WEB-ONLY. Tablet overrides. TabletOutlet looks the first path segment up here, imports the area's screen module and renders its
// named export `Tablet` if there is one; otherwise it renders the desktop page (the Outlet). WPs only add `export function Tablet()`.
// A Tablet component handles list + detail itself (read the URL with useLocation(), it is not inside a <Route>).
export const TABLET_AREAS = {
    '': () => import('../screens/today/index.jsx'),
    tasks: () => import('../screens/tasks/index.jsx'),
    focus: () => import('../screens/focus/index.jsx'),
    calendar: () => import('../screens/calendar/index.jsx'),
    goals: () => import('../screens/goals/index.jsx'),
    habits: () => import('../screens/habits/index.jsx'),
    notes: () => import('../screens/notes/index.jsx'),
    diary: () => import('../screens/diary/index.jsx'),
    wellness: () => import('../screens/wellness/index.jsx'),
    momentum: () => import('../screens/momentum/index.jsx'),
    profile: () => import('../screens/profile/index.jsx'),
    settings: () => import('../screens/settings/index.jsx'),
    extensions: () => import('../screens/extensions/index.jsx'),
};
