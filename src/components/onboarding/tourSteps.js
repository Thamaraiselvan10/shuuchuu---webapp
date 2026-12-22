/*
 * The seven tour stops (SET-4). Brief: docs/phase-one/briefs/beta-release.md (Step 1)
 * `target` is a data-tour value on the real element; `route` is where the page must be first;
 * `side` is the preferred side for the card. A missing target centres the card instead.
 */
export const TOUR_STEPS = [
    {
        id: 'sidebar', route: '/', target: 'sidebar', side: 'right',
        title: 'Everything lives here',
        text: 'Grouped by your day. Hover to see names; Ctrl+1 to 9 jumps.',
    },
    {
        id: 'today', route: '/', target: 'today-now', side: 'bottom',
        title: 'Today',
        text: 'Your day at a glance and one clear next step.',
    },
    {
        id: 'tasks', route: '/tasks', target: 'today-focus', side: 'bottom',
        title: "Today's Focus",
        text: 'Pick just a few tasks for today. A short list is easier to finish.',
    },
    {
        id: 'focus', route: '/tasks', target: 'nav-focus', side: 'right',
        title: 'Focus',
        text: 'Start a session. The ring shows time left; stray thoughts go to the parking lot.',
    },
    {
        id: 'grow', route: '/goals', target: 'group-grow', side: 'right',
        title: 'Goals and habits',
        text: 'Goals plan the big things; habits make them daily.',
    },
    {
        id: 'momentum', route: '/momentum', target: 'nav-momentum', side: 'right',
        title: 'Momentum',
        text: 'Real work earns coins, up to 60 a day. Your Shuuchuu Corners and the Shuuchuu Garden are free: seeds come from focus and from the garden itself.',
    },
    {
        id: 'search', route: '/momentum', target: 'search', side: 'bottom',
        title: 'Search and jump',
        text: 'Jump anywhere or do anything from here (Ctrl+K).',
    },
];
