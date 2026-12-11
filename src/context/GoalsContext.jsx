import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { goalService } from '../services/goalService';
import { onSocialApplied } from '../platform';

const GoalsContext = createContext();

export const useGoals = () => useContext(GoalsContext);

/*
 * Goals & Projects state. Goals are kept here; milestones, steps and the
 * logbook are loaded per goal by the detail page (they can be long).
 * Every change that matters writes a logbook entry, which also drives
 * "last activity" and stall detection on the home page.
 */
export const GoalsProvider = ({ children }) => {
    const [goals, setGoals] = useState([]);
    const [loading, setLoading] = useState(true);
    // SOC-10: goes up each time Grove wrote partners' changes into the goal tables, so an open goal reloads its milestones, steps and logbook.
    const [dataVersion, setDataVersion] = useState(0);

    const loadGoals = useCallback(async () => {
        try {
            const data = await goalService.getAllGoals();
            setGoals(data);
        } catch (error) {
            console.error('Failed to load goals:', error);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadGoals();
    }, [loadGoals]);

    useEffect(() => onSocialApplied((tables) => {
        if (!Array.isArray(tables) || !tables.some(t => String(t).startsWith('goal'))) return;
        loadGoals();
        setDataVersion(v => v + 1);
    }), [loadGoals]);

    const log = async (goalId, type, payload) => {
        try {
            await goalService.logActivity(goalId, type, payload);
        } catch (error) {
            console.error('Failed to log goal activity:', error);
        }
    };

    // ---------- Goals ----------

    const addGoal = async (goalData) => {
        const newGoal = await goalService.createGoal(goalData);
        await log(newGoal.id, 'goal_created', { title: newGoal.title });
        await loadGoals();
        return newGoal;
    };

    const updateGoal = async (id, updates, activity) => {
        await goalService.updateGoal(id, updates);
        if (activity) await log(id, activity.type, activity.payload);
        await loadGoals();
    };

    const deleteGoal = async (id) => {
        await goalService.deleteGoal(id);
        setGoals(prev => prev.filter(g => g.id !== id));
    };

    // ---------- Milestones ----------

    const getGoalPhases = async (goalId) => {
        try {
            return await goalService.getPhasesByGoalId(goalId);
        } catch (error) {
            console.error('Failed to load milestones:', error);
            return [];
        }
    };

    const getAllMilestones = async () => {
        try {
            return await goalService.getAllPhases();
        } catch (error) {
            console.error('Failed to load milestones:', error);
            return [];
        }
    };

    const addPhase = async (phaseData) => {
        const phase = await goalService.createPhase(phaseData);
        await log(phaseData.goal_id, 'milestone_added', { title: phase.title });
        return phase;
    };

    const updatePhase = async (id, updates, activity) => {
        const result = await goalService.updatePhase(id, updates);
        if (activity) await log(activity.goalId, activity.type, activity.payload);
        return result;
    };

    const deletePhase = async (id) => {
        await goalService.deletePhase(id);
    };

    const reorderPhases = async (phasesWithNewOrder) => {
        await Promise.all(
            phasesWithNewOrder.map((phase, index) => goalService.updatePhase(phase.id, { order_index: index }))
        );
    };

    // ---------- Steps ----------

    const getGoalSteps = async (goalId) => {
        try {
            return await goalService.getStepsByGoalId(goalId);
        } catch (error) {
            console.error('Failed to load steps:', error);
            return [];
        }
    };

    const addStep = async (stepData) => goalService.createStep(stepData);

    const updateStep = async (id, updates) => goalService.updateStep(id, updates);

    /** Tick or untick a step; ticking writes a logbook entry. */
    const setStepDone = async (step, done) => {
        // done_by NULL = me: a step I tick or untick is mine (a partner's tick keeps their id and never pays me).
        await goalService.updateStep(step.id, { done: done ? 1 : 0, done_at: done ? new Date().toISOString() : null, done_by: null });
        if (done) await log(step.goal_id, 'step_done', { title: step.title });
    };

    const deleteStep = async (id) => goalService.deleteStep(id);

    const reorderSteps = async (stepsWithNewOrder) => {
        await Promise.all(
            stepsWithNewOrder.map((step, index) => goalService.updateStep(step.id, { order_index: index }))
        );
    };

    const getOpenSteps = async () => {
        try {
            return await goalService.getOpenSteps();
        } catch (error) {
            console.error('Failed to load open steps:', error);
            return [];
        }
    };

    const getStepsDoneSince = async (sinceIso) => {
        try {
            return await goalService.getStepsDoneSince(sinceIso);
        } catch (error) {
            console.error('Failed to load finished steps:', error);
            return [];
        }
    };

    // ---------- Logbook ----------

    const getActivity = async (goalId) => {
        try {
            return await goalService.getActivity(goalId);
        } catch (error) {
            console.error('Failed to load logbook:', error);
            return [];
        }
    };

    return (
        <GoalsContext.Provider value={{
            goals,
            loading,
            dataVersion,
            addGoal,
            updateGoal,
            deleteGoal,
            getGoalPhases,
            getAllMilestones,
            addPhase,
            updatePhase,
            deletePhase,
            reorderPhases,
            getGoalSteps,
            addStep,
            updateStep,
            setStepDone,
            deleteStep,
            reorderSteps,
            getOpenSteps,
            getStepsDoneSince,
            getActivity,
            logActivity: log,
            refreshGoals: loadGoals
        }}>
            {children}
        </GoalsContext.Provider>
    );
};
