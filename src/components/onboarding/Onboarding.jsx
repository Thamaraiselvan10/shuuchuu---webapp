import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useProfile } from '../../context/ProfileContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { isCaptureWindow, isDevBuild, isMiniTimerWindow } from '../../platform';
import { onboardingService } from '../../services/onboardingService';
import { dayKey, isExistingUser, shouldMarkExisting, shouldShowWelcome } from '../../utils/onboardingRules';
import { setOnboardingOpen } from '../../hooks/useOnboardingOpen';
import { TOUR_EVENT, WELCOME_PREVIEW_EVENT } from './onboardingEvents';
import Welcome from './Welcome';
import Tour from './Tour';

/*
 * Onboarding controller (SET-4), mounted once in Layout. Decides whether to show the Welcome (first launch
 * only), runs the Tour, and answers the replay buttons (Settings, command palette).
 * Existing users (any data already there) are marked welcomed silently and get a one-line toast.
 * In development nothing starts by itself; use Settings > Preview welcome.
 * Brief: docs/phase-one/briefs/beta-release.md (Step 1)
 */

const Onboarding = () => {
    const { updateProfile } = useProfile();
    const { setTheme } = useTheme();
    const toast = useToast();
    const [view, setView] = useState(null); // { kind: 'welcome' | 'tour', preview }
    const special = isCaptureWindow() || isMiniTimerWindow();
    const viewRef = useRef(null);
    viewRef.current = view;

    useEffect(() => { setOnboardingOpen(Boolean(view)); }, [view]);
    useEffect(() => () => setOnboardingOpen(false), []);

    // First launch: decide once, after the stored state is known.
    useEffect(() => {
        if (special) return undefined;
        const dev = isDevBuild();
        let alive = true;
        (async () => {
            const meta = await onboardingService.load();
            if (!alive || dev || meta?.welcomed) return;
            let existing = false;
            try {
                existing = isExistingUser(await onboardingService.countUsage());
            } catch (err) {
                // Cannot tell: assume someone who has used the app, so nobody gets a Welcome by mistake.
                console.error('Onboarding: could not check existing data', err);
                existing = true;
            }
            if (!alive) return;
            if (shouldMarkExisting({ meta, existing })) {
                await onboardingService.update({ welcomed: dayKey(), existing: true, tour: null });
                toast?.showToast?.('New: take a 2-minute tour', 'info', {
                    action: { label: 'Take the tour', onClick: () => setView({ kind: 'tour', preview: false, replay: true }) },
                    duration: 12000,
                });
            } else if (shouldShowWelcome({ meta, existing })) {
                setView({ kind: 'welcome', preview: false });
            }
        })();
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [special]);

    // Replays from Settings and the command palette.
    useEffect(() => {
        if (special) return undefined;
        const onTour = () => { if (!viewRef.current) setView({ kind: 'tour', preview: false, replay: true }); };
        const onPreview = () => { if (!viewRef.current) setView({ kind: 'welcome', preview: true }); };
        window.addEventListener(TOUR_EVENT, onTour);
        window.addEventListener(WELCOME_PREVIEW_EVENT, onPreview);
        return () => { window.removeEventListener(TOUR_EVENT, onTour); window.removeEventListener(WELCOME_PREVIEW_EVENT, onPreview); };
    }, [special]);

    const onWelcome = useCallback(async (choice, name, originalTheme) => {
        const { preview } = viewRef.current || {};
        if (preview) {
            setTheme(originalTheme); // a preview changes nothing
        } else {
            if (name) updateProfile({ name });
            await onboardingService.update({ welcomed: dayKey(), tour: choice === 'tour' ? null : 'skipped' });
        }
        setView(choice === 'tour' ? { kind: 'tour', preview } : null);
    }, [setTheme, updateProfile]);

    const onTour = useCallback(async (result) => {
        const { preview, replay } = viewRef.current || {};
        setView(null);
        // The first run records how it ended. A replay or preview leaves the stored state alone.
        if (!preview && !replay) await onboardingService.update({ tour: result });
    }, []);

    if (!view) return null;
    return view.kind === 'welcome'
        ? <Welcome preview={view.preview} onFinish={onWelcome} />
        : <Tour onClose={onTour} />;
};

export default Onboarding;
