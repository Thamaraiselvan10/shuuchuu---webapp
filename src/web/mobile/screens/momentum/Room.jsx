// WEB-ONLY. Phone and tablet: Shuuchuu Corners (GAME-7) is the desktop page itself, full-bleed over the layout. The old touch-only
// room (grid, GameFrame) is gone with the Cozy Room. The 3D editor already handles touch (pointer events, orbit camera).
import React, { Suspense, lazy } from 'react';
import '../../../../components/tasks/tasks.css';
import '../../../../components/momentum/momentum.css';
import './momentum.css';

const CozyRoom = lazy(() => import('../../../../pages/CozyRoom'));

export function RoomGame() {
    return <Suspense fallback={<div className="mx-mo-tablet-wait" />}><CozyRoom /></Suspense>;
}

export default function RoomScreen() { return <div className="mx-mo-fixed"><RoomGame /></div>; }
