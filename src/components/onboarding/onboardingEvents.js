/* Tiny bridge so Settings and the command palette can ask the Onboarding controller (mounted in Layout). */
export const TOUR_EVENT = 'shuuchuu:tour-start';
export const WELCOME_PREVIEW_EVENT = 'shuuchuu:welcome-preview';

const fire = (name) => { if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(name)); };

/** Replay the tour (Settings, command palette, Help). Does not change the stored welcome state. */
export const startTour = () => fire(TOUR_EVENT);

/** Settings > Preview welcome: the full first-launch screen, nothing saved. */
export const previewWelcome = () => fire(WELCOME_PREVIEW_EVENT);

/** The tour asks the sidebar to show its names while step 1 points at it (rail mode only). detail: true | false */
export const SIDEBAR_PEEK_EVENT = 'shuuchuu:sidebar-peek';
export const peekSidebar = (open) => { if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(SIDEBAR_PEEK_EVENT, { detail: Boolean(open) })); };
