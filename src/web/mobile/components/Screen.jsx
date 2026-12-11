// WEB-ONLY. The page frame of every phone screen: AppBar + one scroller + optional FAB / bottom bar / pull to refresh.
//   <Screen title="Tasks" large subtitle back actions fab={{icon,label,onClick,extended?,longPressActions?}}
//           tabBar={true|false} onRefresh={async()=>{}} search bottomBar={node} largeTrailing={node} padded className>
//     {children}
//   </Screen>
// - back: set automatically (true) on any screen that is not a tab root, so More areas return to More; pass back to also get a compact bar
// - large (default when you do not pass `back`): 28px title scrolling with the content, collapsing into the bar; also adds the Search
//   action (data-tour="search") unless search={false}.
// - tabBar={false}: this screen hides the tab bar (and mini focus bar) while it is on top. Use for editors, details, games, running focus.
// - bottomBar: sticky buttons above the keyboard; the scroller gets matching padding.
// - Re-tapping the active tab scrolls the top screen to the top.
import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { Search } from '../../../components/icons';
import { isTabRoot } from '../lib/routes';
import AppBar, { LargeTitle } from './AppBar';
import FAB from './FAB';
import PullToRefresh from './PullToRefresh';
import BottomActionBar from './BottomActionBar';
import { useScrollCollapse } from '../hooks/useScrollCollapse';
import { useFrame } from '../hooks/useStack';
import { setFrameChrome } from '../lib/shellStore';
import { usePaletteControl } from '../hooks/usePaletteControl';

export const SCROLL_TOP_EVENT = 'shuuchuu:mx-scroll-top';

export default function Screen({
    title, subtitle, large, back, actions = [], leading, trailing, largeTrailing, fab, tabBar = true, onRefresh, search,
    bottomBar, className = '', padded = true, appBar = true, scrollRef: extRef, children,
}) {
    const { pathname, search: urlSearch } = useLocation();
    // Areas under More (and any non-tab-root path) get a back arrow automatically; a large title is the default unless `back` is passed.
    const effBack = back ?? (isTabRoot(pathname, urlSearch) ? undefined : true);
    const isLarge = large ?? back === undefined;
    const showSearch = search ?? isLarge;
    const frame = useFrame();
    const palette = usePaletteControl();
    const ownRef = useRef(null);
    const scrollRef = extRef || ownRef;
    const largeRef = useRef(null);
    const innerRef = useRef(null);
    const { scrolled, collapsed, direction } = useScrollCollapse(scrollRef, { largeRef: isLarge ? largeRef : null });

    useLayoutEffect(() => { setFrameChrome(frame.id, { tabBar: !!tabBar }); }, [frame.id, tabBar]);

    useEffect(() => {
        if (!frame.isTop) return undefined;
        const f = () => scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        window.addEventListener(SCROLL_TOP_EVENT, f);
        return () => window.removeEventListener(SCROLL_TOP_EVENT, f);
    }, [frame.isTop, scrollRef]);

    const allActions = useMemo(() => [
        ...(showSearch ? [{ id: 'search', icon: <Search size={22} />, label: 'Search or jump to', onClick: palette.open, 'data-tour': 'search' }] : []),
        ...actions,
    ], [showSearch, actions, palette.open]);

    return (
        <div className={`mx-screen ${className}`.trim()} data-tabbar={tabBar ? 'true' : 'false'} data-bottom-bar={bottomBar ? 'true' : undefined} data-appbar={appBar ? 'true' : 'false'}>
            {appBar && (
                <AppBar title={title} large={isLarge} inScroller collapsed={isLarge ? collapsed : false} scrolled={scrolled}
                    back={effBack} actions={allActions} leading={leading} trailing={trailing} />
            )}
            <div className="mx-scroll" ref={scrollRef}>
                {onRefresh && <PullToRefresh scrollRef={scrollRef} contentRef={innerRef} onRefresh={onRefresh} />}
                <div className="mx-scroll-inner" ref={innerRef}>
                    {isLarge && appBar && <LargeTitle ref={largeRef} title={title} subtitle={subtitle} trailing={largeTrailing} />}
                    <div className={`mx-content${padded ? ' is-padded' : ''}`}>{children}</div>
                </div>
            </div>
            {fab && <FAB {...fab} hidden={direction === 'down'} />}
            {bottomBar && <BottomActionBar>{bottomBar}</BottomActionBar>}
        </div>
    );
}
