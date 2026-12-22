import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import Modal from '../components/Modal';
import { useToast } from './ToastContext';
import { play as playSound } from '../services/sound';
import { useTimerContext } from './TimerContext';
import { useArrivalOpen } from '../hooks/useArrivalOpen';
import { useOnboardingOpen } from '../hooks/useOnboardingOpen';
import '../components/tasks/tasks.css';
import '../components/celebrate/celebrate.css';

/*
 * UI-3: quiet celebrations (brief: docs/phase-one/briefs/celebrations.md).
 * Small wins are a toast. Big wins (goal achieved, habit milestone) are one small moment card.
 * The card waits while Arrival, Welcome/Tour or Session End is up, and a second big win
 * replaces the text of the first instead of stacking. API unchanged: triggerCelebration(type, data).
 */

const CelebrationContext = createContext({ triggerCelebration: () => {} });

export const useCelebration = () => useContext(CelebrationContext);

const MomentArt = () => (
    <svg className="ce-art" viewBox="0 0 120 120" aria-hidden="true">
        <circle className="ce-ring-bg" cx="60" cy="60" r="52" />
        <circle className="ce-ring" cx="60" cy="60" r="52" />
        <path className="ce-leaf" d="M60 84 C 42 72 40 48 60 30 C 80 48 78 72 60 84 Z" />
        <path className="ce-vein" d="M60 80 L60 44" />
    </svg>
);

export const CelebrationProvider = ({ children }) => {
    const { showToast } = useToast() || {};
    const { mode } = useTimerContext() || {};
    const arrivalOpen = useArrivalOpen();
    const onboardingOpen = useOnboardingOpen();
    const [moment, setMoment] = useState(null); // { title, line } waiting or showing
    const buttonRef = useRef(null);

    const triggerCelebration = useCallback((type, customData = '') => {
        switch (type) {
            case 'habits':
                playSound('habitsAllDone'); // UI-5
                showToast?.("All habits done today. That's a full day.", 'success');
                break;
            case 'goals':
                playSound('goalStep');
                showToast?.(customData ? `Step done. One closer to ${customData}.` : 'Step done.', 'success');
                break;
            case 'tasks_category':
                showToast?.(`${customData || 'Your list'} is clear.`, 'success');
                break;
            case 'habit_milestone':
                playSound('goalAchieved');
                setMoment({ title: 'Habit milestone', line: customData || 'You kept showing up.' });
                break;
            case 'goal_achieved':
                playSound('goalAchieved');
                setMoment({ title: 'Goal achieved', line: customData ? `You finished "${customData}".` : 'You did what you set out to do.' });
                break;
            case 'garden_level': // GAME-8 G-D: the tank was poured into the Garden Shrine. customData = { title, line } from utils/gardenTank levelMoment()
                playSound('gardenLevel');
                setMoment({ title: customData?.title || 'Garden level up', line: customData?.line || 'Your garden grew.' });
                break;
            default:
                break;
        }
    }, [showToast]);

    const close = useCallback(() => setMoment(null), []);
    const blocked = arrivalOpen || onboardingOpen || mode === 'completed';
    const isOpen = Boolean(moment) && !blocked;

    return (
        <CelebrationContext.Provider value={{ triggerCelebration }}>
            {children}
            <Modal isOpen={isOpen} onClose={close} size="sm" hideHeader ariaLabel={moment?.title || 'Celebration'} initialFocus={buttonRef}>
                <div className="ce-card">
                    <MomentArt />
                    <h2 className="ce-title">{moment?.title}</h2>
                    <p className="ce-line">{moment?.line}</p>
                    <button ref={buttonRef} type="button" className="tk-btn tk-btn-primary tk-btn-lg ce-btn" onClick={close}>Keep going</button>
                </div>
            </Modal>
        </CelebrationContext.Provider>
    );
};
