import React, { useEffect, useRef } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { RigApiContext } from './CameraRig';
import { CameraPill } from './CameraPill';

/*
 * Shared canvas for the games: render on demand (nothing is drawn while nothing changes, so an
 * idle scene costs no GPU or battery), soft shadows, and a preserved drawing buffer so the last
 * frame can be saved as the preview picture on the Momentum page.
 */

/** Registers a function that returns the current frame as a data URL. */
const Capture = ({ captureRef, mime }) => {
    const { gl, scene, camera } = useThree();
    useEffect(() => {
        if (!captureRef) return undefined;
        captureRef.current = () => {
            try {
                gl.render(scene, camera);
                return mime === 'image/png' ? gl.domElement.toDataURL('image/png') : gl.domElement.toDataURL('image/jpeg', 0.8);
            } catch { return null; }
        };
        return () => { captureRef.current = null; };
    }, [gl, scene, camera, captureRef, mime]);
    return null;
};

/** camPill: false hides the turn/zoom pill (a game with its own camera controls, GAME-8). captureMime: 'image/jpeg' (default, the Momentum preview) or 'image/png' (Shuuchuu Corners "Save picture"). */
export const GameCanvas = ({ camera, background, onPointerMissed, captureRef, captureMime = 'image/jpeg', camPill = true, children }) => {
    const rigApi = useRef(null);
    return (
        <>
            <Canvas
                shadows
                frameloop="demand"
                dpr={[1, 1.5]}
                camera={{ fov: 34, near: 0.1, far: 120, ...camera }}
                gl={{ antialias: true, preserveDrawingBuffer: true }}
                onPointerMissed={onPointerMissed}
            >
                <color attach="background" args={[background]} />
                <Capture captureRef={captureRef} mime={captureMime} />
                <RigApiContext.Provider value={rigApi}>{children}</RigApiContext.Provider>
            </Canvas>
            {camPill && <CameraPill apiRef={rigApi} />}
        </>
    );
};
