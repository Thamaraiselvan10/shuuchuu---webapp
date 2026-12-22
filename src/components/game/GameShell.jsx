import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Timer } from '../icons';
import { useRewards } from '../../context/RewardsContext';
import { useTimerContext } from '../../context/TimerContext';
import '../tasks/tasks.css';
import '../momentum/momentum.css';
import './game.css';

/*
 * Shared frame for the Momentum games (Shuuchuu Corners, Shuuchuu Garden). It owns the parts every game
 * needs: the rewards-off card, the header (back to Momentum, title, wallet), the stage with the
 * focus-pause card, a slot for the contextual toolbar, a tabbed side panel, and first-visit
 * coach marks. Games only supply their own stage, toolbar and tab content.
 */

const coachKey = (id) => `game_coach_${id}`;
const readCoach = (id) => { try { return localStorage.getItem(coachKey(id)) === '1'; } catch { return false; } };

/** GAME-3: shown once per game, after the game's own tour (or at once when it has none). */
const CAMERA_COACH = [{ title: 'Look around', body: 'Drag to turn, right-drag to move. Scroll to zoom. The buttons at the bottom right turn the view in steps, or press Q, E and R.' }];

const CoachMarks = ({ id, steps, onFinish }) => {
    const [i, setI] = useState(0);
    const [done, setDone] = useState(() => readCoach(id));
    if (done || !steps?.length) return null;
    const finish = () => { try { localStorage.setItem(coachKey(id), '1'); } catch { /* storage unavailable */ } setDone(true); onFinish?.(); };
    const s = steps[i];
    const last = i === steps.length - 1;
    return (
        <div className="gm-coach" role="dialog" aria-label="Quick tour">
            <h3>{s.title}</h3>
            <p>{s.body}</p>
            <div className="gm-coach-foot">
                <span className="gm-coach-step">{i + 1} of {steps.length}</span>
                <button type="button" className="gm-coach-skip" onClick={finish}>Skip</button>
                <button type="button" className="tk-btn tk-btn-primary" onClick={() => (last ? finish() : setI(i + 1))}>{last ? 'Got it' : 'Next'}</button>
            </div>
        </div>
    );
};

/**
 * Props: title, status (one line), pausedTitle (e.g. "Your room waits while you focus."), offText,
 * stage (the 3D scene), toolbar (node), tabs [{ id, label, icon, badge }], tab, onTab, side (node),
 * coachId + coach [{ title, body }], note (node over the stage), onLeave (called before going back).
 * GAME-8: `cameraCoach` false skips the shared "Look around" card (a game with its own camera help). `calm` (G-E, Sit and watch) hides the header,
 * toolbar and side panel and lets the stage fill the page (the game hides its own overlays).
 * GAME-7: `plain` (node) replaces stage + side with one full-width scrolling page (Shuuchuu Corners lists and pickers).
 */
export const GameShell = ({ title, status, pausedTitle, offText, stage, toolbar, tabs, tab, onTab, side, coachId, coach, note, onLeave, plain, cameraCoach = true, calm = false }) => {
    const navigate = useNavigate();
    const [tourDone, setTourDone] = useState(() => !coachId || readCoach(coachId));
    const rewards = useRewards();
    const { isActive } = useTimerContext();

    if (!rewards.enabled) {
        return (
            <div className="gm-page"><section className="mo-card mo-off"><h1>Momentum is turned off</h1>
                <p className="mo-muted">{offText}</p>
                <button type="button" className="tk-btn tk-btn-primary" onClick={() => navigate('/settings')}>Open Settings</button></section></div>
        );
    }

    const back = () => { onLeave?.(); navigate('/momentum'); };

    return (
        <div className={`gm-page ${calm ? 'is-calm' : ''}`}>
            <header className="gm-head">
                <button type="button" className="gm-back" onClick={back}><ArrowLeft size={16} /> Momentum</button>
                <div className="gm-title">
                    <h1>{title}</h1>
                    <p>{status}</p>
                </div>
                <span className="gm-wallet" title="Coins to spend"><span className="mo-coin" style={{ width: 20, height: 20 }} /> {rewards.balance}</span>
            </header>

            {plain ? (
                <div className="gm-plain">
                    {isActive ? (
                        <div className="gm-paused">
                            <Timer size={28} />
                            <strong>{pausedTitle}</strong>
                            <p>It'll be right here when the session ends.</p>
                            <button type="button" className="tk-btn tk-btn-ghost" onClick={() => navigate('/focus')}>Back to focus</button>
                        </div>
                    ) : plain}
                </div>
            ) : (
            <div className="gm-body">
                <div className="gm-stage">
                    {isActive ? (
                        <div className="gm-paused">
                            <Timer size={28} />
                            <strong>{pausedTitle}</strong>
                            <p>It'll be right here when the session ends.</p>
                            <button type="button" className="tk-btn tk-btn-ghost" onClick={() => navigate('/focus')}>Back to focus</button>
                        </div>
                    ) : (
                        <>
                            {stage}
                            {note}
                            {coachId && <CoachMarks id={coachId} steps={coach} onFinish={() => setTourDone(true)} />}
                            {tourDone && cameraCoach && <CoachMarks id={`camera:${title}`} steps={CAMERA_COACH} />}
                        </>
                    )}
                    {!isActive && toolbar}
                </div>

                <aside className="gm-side">
                    {tabs && tabs.length > 0 && <div className="mo-seg gm-tabs" role="tablist">
                        {tabs.map(t => {
                            const Icon = t.icon;
                            return (
                                <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'is-on' : ''} title={t.label} onClick={() => onTab(t.id)}>
                                    {Icon && <Icon size={14} className="gm-tab-ico" />}<span className="gm-tab-label">{t.label}</span>{t.badge ? <span className="gm-dot">{t.badge}</span> : null}
                                </button>
                            );
                        })}
                    </div>}
                    {side}
                </aside>
            </div>
            )}
        </div>
    );
};

/** Is the user on the reduced-motion setting? */
export const prefersReducedMotion = () => {
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

/** Tab visible right now (animation loops pause when it isn't). */
export const useTabVisible = () => {
    const [v, setV] = useState(() => typeof document === 'undefined' || !document.hidden);
    useEffect(() => {
        const on = () => setV(!document.hidden);
        document.addEventListener('visibilitychange', on);
        return () => document.removeEventListener('visibilitychange', on);
    }, []);
    return v;
};
