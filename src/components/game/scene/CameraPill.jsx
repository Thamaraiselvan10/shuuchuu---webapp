import React from 'react';
import { RotateCcw, RotateCw, LocateFixed, ZoomIn, ZoomOut } from 'lucide-react';

/*
 * On-screen camera controls (GAME-3), bottom right of a game stage. Plain DOM, outside the canvas;
 * it calls the rig through apiRef. Keys: Q / E turn, R reset, + and - zoom (handled in CameraRig).
 */
export const CameraPill = ({ apiRef }) => {
    const items = [
        { label: 'Turn left', hint: 'Q', Icon: RotateCcw, run: () => apiRef.current?.rotate(Math.PI / 2) },
        { label: 'Turn right', hint: 'E', Icon: RotateCw, run: () => apiRef.current?.rotate(-Math.PI / 2) },
        { label: 'Reset view', hint: 'R', Icon: LocateFixed, run: () => apiRef.current?.reset() },
        { label: 'Zoom in', hint: '+', Icon: ZoomIn, run: () => apiRef.current?.zoom(0.8) },
        { label: 'Zoom out', hint: '-', Icon: ZoomOut, run: () => apiRef.current?.zoom(1.25) },
    ];
    return (
        <div className="gm-cam" role="group" aria-label="Camera">
            {items.map(({ label, hint, Icon, run }) => (
                <button key={label} type="button" className="gm-cam-btn" aria-label={label} title={`${label} (${hint})`} onClick={run}>
                    <Icon size={15} />
                </button>
            ))}
        </div>
    );
};
