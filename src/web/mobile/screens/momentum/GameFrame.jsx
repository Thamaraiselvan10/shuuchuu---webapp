// WEB-ONLY. Full-screen frame for the two Momentum games on phones/tablets: the 3D stage fills the screen and every control floats
// above it (close, title + status, coins, help; contextual dock at the bottom). Replaces components/game/GameShell on touch.
// Canvas gestures never scroll the page: the stage is touch-action:none and overscroll is locked while a game is open.
import React, { useCallback, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { HelpCircle, Timer, X } from '../../../../components/icons';
import { useRewards } from '../../../../context/RewardsContext';
import { useTimerContext } from '../../../../context/TimerContext';
import Screen from '../../components/Screen';
import { Sheet } from '../../components/Sheet';
import EmptyHero from '../../components/EmptyHero';
import { Coin } from '../../../../components/momentum/MomentumParts';
import { useDeviceClass } from '../../hooks/useDeviceClass';
import '../../../../components/tasks/tasks.css';
import '../../../../components/momentum/momentum.css';
import './momentum.css';

/** Leave the game: pop when there is history, else go to Momentum (deep link / reload). */
export function useLeaveGame(onLeave) {
    const navigate = useNavigate();
    return useCallback(() => {
        try { onLeave?.(); } catch { /* snapshot is best effort */ }
        if ((window.history.state?.idx ?? 0) > 0) navigate(-1);
        else navigate('/momentum', { replace: true });
    }, [navigate, onLeave]);
}

/**
 * Touch helper for the canvas. A tap sends no pointermove, so the scene would not know where you tapped (R3F only raycasts
 * hover on move). On a touch/pen tap we dispatch one synthetic pointermove at the tap point right before the click lands.
 * Returns { stageProps, isTouch() , tapped() }: `tapped()` is true only for that synthetic move (so a drag that orbits the camera
 * does not drag the ghost around).
 */
export function useCanvasTouch() {
    const down = useRef(null);
    const kind = useRef('mouse');
    const synthetic = useRef(false);
    const stageProps = {
        onPointerDownCapture: (e) => {
            kind.current = e.pointerType || 'mouse';
            down.current = e.isPrimary ? { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId } : null;
            if (!e.isPrimary) down.current = null;
        },
        onPointerUpCapture: (e) => {
            const d = down.current;
            down.current = null;
            if (!d || e.pointerType === 'mouse' || e.pointerId !== d.id) return;
            if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8 || performance.now() - d.t > 600) return;
            const canvas = e.currentTarget.querySelector('canvas');
            if (!canvas) return;
            synthetic.current = true;
            try {
                canvas.dispatchEvent(new PointerEvent('pointermove', {
                    bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY, pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: true,
                }));
            } finally { synthetic.current = false; }
        },
    };
    return { stageProps, isTouch: () => kind.current !== 'mouse', fromTap: () => synthetic.current };
}

export default function GameFrame({ title, status, offText, pausedTitle, onLeave, onHelp, stage, stageProps, dock, hint, note, coach, fitZoom = null }) {
    const rewards = useRewards();
    const { isActive } = useTimerContext();
    const navigate = useNavigate();
    const leave = useLeaveGame(onLeave);
    const device = useDeviceClass();
    const stageRef = useRef(null);
    useFitZoom(stageRef, { ...(fitZoom || {}), ready: Boolean(fitZoom) && rewards.enabled && !isActive });

    // Lock rubber-banding / pull-to-refresh behind the canvas while a game is open.
    useEffect(() => {
        const html = document.documentElement;
        const prev = html.style.overscrollBehavior;
        html.style.overscrollBehavior = 'none';
        document.body.classList.add('mx-mo-in-game');
        return () => { html.style.overscrollBehavior = prev; document.body.classList.remove('mx-mo-in-game'); };
    }, []);

    const body = !rewards.enabled ? (
        <div className="mx-mo-center">
            <EmptyHero icon={<Timer size={28} />} title="Momentum is turned off" body={offText}
                action={{ label: 'Open Settings', onClick: () => navigate('/settings') }} secondaryAction={{ label: 'Back', onClick: leave }} />
        </div>
    ) : (
        <>
            <div className="mx-mo-stage" ref={stageRef} {...stageProps}>
                {isActive ? (
                    <div className="mx-mo-paused">
                        <Timer size={30} />
                        <strong>{pausedTitle}</strong>
                        <p>It will be right here when the session ends.</p>
                        <button type="button" className="mx-btn mx-btn-primary" onClick={() => navigate('/focus')}>Back to focus</button>
                    </div>
                ) : stage}
            </div>
            <header className="mx-mo-top">
                <button type="button" className="mx-mo-round" onClick={leave} aria-label="Close and return to Momentum"><X size={22} /></button>
                <div className="mx-mo-title" role="status">
                    <strong>{title}</strong>
                    {status && <span>{status}</span>}
                </div>
                <span className="mx-mo-wallet" aria-label={`${rewards.balance} coins`}><Coin size={18} /> {rewards.balance}</span>
                <button type="button" className="mx-mo-round" onClick={onHelp} aria-label="How this works"><HelpCircle size={22} /></button>
            </header>
            {!isActive && note}
            {!isActive && coach}
            {!isActive && (
                <div className="mx-mo-bottom">
                    {hint && <p className={`mx-mo-hint${hint.bad ? ' is-bad' : ''}`} role="status" aria-live="polite">{hint.text || hint}</p>}
                    {dock}
                </div>
            )}
        </>
    );

    if (device === 'phone') {
        return (
            <Screen appBar={false} tabBar={false} padded={false} className="mx-mo-gamescreen" back={false} large={false} search={false}>
                <div className="mx-mo-game">{body}</div>
            </Screen>
        );
    }
    return <div className="mx-mo-game">{body}</div>;
}

/** First-visit coach card (same storage key as the desktop GameShell: game_coach_<id>). */
const coachKey = (id) => `game_coach_${id}`;
export const readCoach = (id) => { try { return localStorage.getItem(coachKey(id)) === '1'; } catch { return false; } };
export const writeCoach = (id) => { try { localStorage.setItem(coachKey(id), '1'); } catch { /* storage unavailable */ } };

/** First-visit coach card; once finished (or skipped) it stays away. */
export function CoachCard({ id, steps }) {
    const [i, setI] = React.useState(0);
    const [done, setDone] = React.useState(() => readCoach(id));
    if (done || !steps?.length) return null;
    const finish = () => { writeCoach(id); setDone(true); };
    const s = steps[i];
    const last = i === steps.length - 1;
    return (
        <div className="mx-mo-coach" role="dialog" aria-label="Quick tour">
            <h3>{s.title}</h3>
            <p>{s.body}</p>
            <div className="mx-mo-coach-foot">
                <span>{i + 1} of {steps.length}</span>
                <button type="button" className="mx-mo-link" onClick={finish}>Skip</button>
                <button type="button" className="mx-btn mx-btn-primary" onClick={() => (last ? finish() : setI(i + 1))}>{last ? 'Got it' : 'Next'}</button>
            </div>
        </div>
    );
}

/** Help sheet: the same tips the desktop shows as coach marks / hints, reachable any time from the ? button. */
export function HelpSheet({ open, onClose, title, steps }) {
    return (
        <Sheet open={open} onClose={onClose} title={title} detents={['auto']}>
            <ul className="mx-mo-help">
                {steps.map((s) => <li key={s.title}><strong>{s.title}</strong><span>{s.body}</span></li>)}
            </ul>
        </Sheet>
    );
}

/**
 * The scenes frame themselves for a landscape window, so on a portrait phone the room is cropped at the sides. Once the canvas
 * exists we zoom the orbit camera out with a few synthetic wheel steps (OrbitControls dollies 5% per 100 delta), capped by the
 * rig's own max distance. Applied once per mount; the player can still pinch in.
 */
export function useFitZoom(ref, { maxScale = 1.6, baseAspect = 1.3, ready = true, camKey = null } = {}) {
    const done = useRef(false);
    useEffect(() => {
        if (!ready) { done.current = false; return undefined; }
        if (done.current) return undefined;
        // GAME-4: a saved view (game_camera_garden / game_camera_room) is restored by CameraRig; zooming on top of it would shift it.
        const saved = (k) => { try { return localStorage.getItem(`game_camera_${k}`) != null; } catch { return false; } };
        if (camKey ? saved(camKey) : (saved('garden') || saved('room'))) { done.current = true; return undefined; }
        let tries = 0;
        let t;
        const attempt = () => {
            const host = ref.current;
            const canvas = host?.querySelector('canvas');
            if (!canvas || !host.clientHeight) { if (tries++ < 40) t = setTimeout(attempt, 100); return; }
            done.current = true;
            const aspect = host.clientWidth / host.clientHeight;
            const scale = Math.min(maxScale, Math.max(1, baseAspect / aspect));
            const steps = Math.round(Math.log(scale) / Math.log(1 / 0.95));
            for (let i = 0; i < steps; i++) canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, deltaMode: 0, bubbles: true, cancelable: true }));
        };
        t = setTimeout(attempt, 350);
        return () => clearTimeout(t);
    }, [ref, ready, maxScale, baseAspect, camKey]);
}
