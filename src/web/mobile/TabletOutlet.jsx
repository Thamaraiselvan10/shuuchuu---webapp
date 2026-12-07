// WEB-ONLY. Tablet: keeps the desktop Layout (sidebar rail + header) and swaps the page for a tablet override when the area's
// screen module exports `Tablet` (see lib/tabletRoutes.js); otherwise renders `fallback` (the desktop page via <Outlet/>).
// Wraps everything in MobileProviders so tablet screens can use useSheet / useActionSheet / SwipeRow etc.
import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import MobileProviders from './components/MobileProviders';
import { TABLET_AREAS } from './lib/tabletRoutes';
import './css/tablet.css';

const cache = new Map(); // area -> component | null (no override)

export default function TabletOutlet({ fallback }) {
    const { pathname } = useLocation();
    const area = pathname.split('/')[1] || '';
    const [, force] = useState(0);
    useEffect(() => {
        if (cache.has(area) || !TABLET_AREAS[area]) return undefined;
        let alive = true;
        TABLET_AREAS[area]().then((m) => { cache.set(area, m.Tablet || null); }).catch(() => { cache.set(area, null); }).then(() => { if (alive) force((n) => n + 1); });
        return () => { alive = false; };
    }, [area]);
    const known = cache.has(area) || !TABLET_AREAS[area];
    const Tablet = cache.get(area);
    return (
        <MobileProviders>
            {!known ? null : Tablet ? <Tablet /> : fallback}
        </MobileProviders>
    );
}
