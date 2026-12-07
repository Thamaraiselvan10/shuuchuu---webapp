// WEB-ONLY. Navigation for phone screens. URL stays the truth; the stack is derived from history.
//   const nav = useMobileNav();
//   nav.push('/tasks?cat=Work')   new page on this tab's stack (slide in, back pops it)
//   nav.replace('/calendar?day=2026-12-08')   update the current page in place (no animation, no new back step)
//   nav.pop()      back one page (falls back to the parent URL when this page was reached by a tab switch / reload)
//   nav.popToRoot()   to the tab root (used by re-tapping the active tab)
//   nav.toTab('tasks'|'today'|'focus'|'calendar'|'more')   switch tab, restoring that tab's last URL
//   nav.openPalette()  the search screen
import { useCallback, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { TABS, parentOf, tabForPath } from '../lib/routes';
import { lastTabUrl } from './useTabStacks';
import { useStack } from './useStack';
import { usePaletteControl } from './usePaletteControl';

export function useMobileNav() {
    const navigate = useNavigate();
    const location = useLocation();
    const { depth } = useStack();
    const palette = usePaletteControl();

    const push = useCallback((url, state) => navigate(url, state ? { state } : undefined), [navigate]);
    const replace = useCallback((url, state) => navigate(url, { replace: true, ...(state ? { state } : {}) }), [navigate]);
    const pop = useCallback((fallback) => {
        if (depth > 1) navigate(-1);
        else navigate(typeof fallback === 'string' ? fallback : parentOf(location.pathname, location.search), { replace: true });
    }, [navigate, depth, location.pathname, location.search]);
    const popToRoot = useCallback(() => {
        if (depth > 1) navigate(-(depth - 1));
        else {
            const tab = TABS.find((t) => t.id === tabForPath(location.pathname, location.search));
            navigate(tab?.to || '/', { replace: true });
        }
    }, [navigate, depth, location.pathname, location.search]);
    const toTab = useCallback((id) => {
        const tab = TABS.find((t) => t.id === id);
        if (!tab) return;
        const current = tabForPath(location.pathname, location.search);
        if (id === current) { popToRoot(); return; }
        const target = lastTabUrl(id) || tab.to;
        // From Today the entry is pushed (so Back returns to Today); from any other tab it replaces (no pile of tab hops).
        navigate(target, { replace: current !== 'today' });
    }, [navigate, location.pathname, location.search, popToRoot]);

    return useMemo(() => ({ push, replace, pop, popToRoot, toTab, openPalette: palette.open, depth }), [push, replace, pop, popToRoot, toTab, palette.open, depth]);
}
