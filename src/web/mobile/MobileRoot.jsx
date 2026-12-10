// WEB-ONLY. The phone shell. Rendered by Layout (src/layouts/Layout.jsx, WEB-MOBILE block) after all of Layout's hooks ran, so
// arrival, onboarding, notification filtering, session-end, chime, music and sync keep working unchanged.
// layout = { arrival, onboarding, notifications, sessionChip, appreciation: {show, message}, sessionEnd: {open, onFold}, syncVersion }
// (focus music lives in services/sound.js, driven by Layout hooks; no <audio> element).
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import MobileProviders from './components/MobileProviders';
import StackView from './components/StackView';
import TabBar from './components/TabBar';
import MiniFocusBar from './components/MiniFocusBar';
import PaletteScreen from './components/PaletteScreen';
import NotificationsBody from './components/NotificationsBody';
import SessionEnd from '../../components/focus/SessionEnd';
import { useSheet } from './components/Sheet';
import { useLayers } from './hooks/useBackStack';
import { ShellCtx, useShell } from './hooks/useShell';
import { useFrameChrome } from './lib/shellStore';
import { rememberTabUrl } from './hooks/useTabStacks';
import { tabForPath } from './lib/routes';
import { KEYBOARD_OPEN_AT } from './hooks/useKeyboardInset';

function Shell({ layout }) {
    const location = useLocation();
    const sheet = useSheet();
    const layers = useLayers();
    const [topId, setTopId] = useState(null);
    const chrome = useFrameChrome(topId);
    const [kbOpen, setKbOpen] = useState(false);

    useEffect(() => {
        const f = () => setKbOpen(document.documentElement.dataset.mxKb === '1');
        const mo = new MutationObserver(f);
        mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mx-kb'] });
        f();
        return () => mo.disconnect();
    }, []);

    useEffect(() => { rememberTabUrl(tabForPath(location.pathname, location.search), location.pathname, location.search); }, [location.pathname, location.search]);

    const openNotifications = useCallback(() => sheet.open({ title: 'Notifications', detents: ['medium', 'large'], content: () => <NotificationsBody /> }), [sheet]);
    const outer = useShell();
    const shell = useMemo(() => ({ ...outer, openNotifications }), [outer, openNotifications]);

    const tabBarVisible = chrome.tabBar !== false && !kbOpen;
    const onFocus = location.pathname === '/focus';
    const miniVisible = tabBarVisible && !onFocus;

    // CSS reads these to place toasts above the tab / mini bar.
    useEffect(() => {
        const mini = miniVisible ? 48 : 0;
        document.body.style.setProperty('--mx-bottom-ui', tabBarVisible ? `calc(var(--mx-tab-h) + ${mini}px)` : '0px');
        return () => document.body.style.removeProperty('--mx-bottom-ui');
    }, [tabBarVisible, miniVisible]);

    // Toast height -> --mx-toast-h so the FAB moves up out of its way.
    useEffect(() => {
        let ro; let obs;
        const watch = () => {
            const el = document.querySelector('.toast-container');
            if (!el) return;
            ro?.disconnect();
            ro = new ResizeObserver(() => document.body.style.setProperty('--mx-toast-h', el.offsetHeight ? `${el.offsetHeight + 12}px` : '0px'));
            ro.observe(el);
        };
        watch();
        obs = new MutationObserver(watch);
        obs.observe(document.body, { childList: true });
        return () => { ro?.disconnect(); obs.disconnect(); document.body.style.removeProperty('--mx-toast-h'); };
    }, []);

    const pill = layout.appreciation;
    return (
        <ShellCtx.Provider value={shell}>
            <div className="mx-root" data-kb={kbOpen ? '1' : '0'} data-tabbar={tabBarVisible ? '1' : '0'} data-mini={miniVisible && (layout.sessionChip || true) ? '1' : '0'}>
                <React.Fragment key={layout.syncVersion}>
                    <StackView onTopChange={setTopId} layerCount={layers.count} />
                </React.Fragment>
                {pill?.show && <div className="mx-appreciation" role="status">{pill.message}</div>}
                <MiniFocusBar visible={miniVisible} sessionChip={layout.sessionChip} />
                <TabBar visible={tabBarVisible} />
                <PaletteScreen />
                {layout.arrival}
                {layout.onboarding}
                {layout.sessionEnd?.open && <SessionEnd variant="overlay" onFold={layout.sessionEnd.onFold} />}
            </div>
        </ShellCtx.Provider>
    );
}

export { KEYBOARD_OPEN_AT };

export default function MobileRoot({ layout = {} }) {
    // Layout data sits above the sheet host so sheet content (notifications) can read it; Shell adds the actions.
    const notifications = layout.notifications || null;
    const count = notifications ? notifications.tasks.length + notifications.messages.length : 0;
    const base = useMemo(() => ({ layout, notifications, count, openNotifications: () => {} }), [layout, notifications, count]);
    return (
        <ShellCtx.Provider value={base}>
            <MobileProviders>
                <Shell layout={layout} />
            </MobileProviders>
        </ShellCtx.Provider>
    );
}
