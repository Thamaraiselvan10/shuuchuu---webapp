// WEB-ONLY. Phone and tablet: Shuuchuu Garden (GAME-8) is the desktop page itself, full-bleed over the layout. The old touch-only
// garden (GardenScene, Almanac, shop) is gone. Fields, tools and the essence tank come from the desktop page and services.
import React, { Suspense, lazy } from 'react';
import '../../../../components/tasks/tasks.css';
import '../../../../components/momentum/momentum.css';
import './momentum.css';

const CozyGarden = lazy(() => import('../../../../pages/CozyGarden'));

export function GardenGame() {
    return <Suspense fallback={<div className="mx-mo-tablet-wait" />}><CozyGarden /></Suspense>;
}

export default function GardenScreen() { return <div className="mx-mo-fixed"><GardenGame /></div>; }
