import { BookOpen, Dumbbell, GraduationCap, HeartPulse, Home, Plane, Utensils, Wallet } from '../components/icons';

/*
 * Extensions catalog (EXT-1). Static: nothing here installs or runs anything.
 * `plugsInto` names where each extension would show up, so the chips stay truthful
 * (see the manifest contract in docs/phase-one/briefs/extensions.md, EXT-2).
 * `hue` is the tile colour on the page (EXT-3). `mock` drives the simple preview in the detail sheet: a title and a few sample rows.
 */

export const SHELVES = [
    { id: 'body', label: 'Body', blurb: 'Move, rest and eat well.' },
    { id: 'mind', label: 'Mind', blurb: 'Learn and keep what you learn.' },
    { id: 'life', label: 'Life', blurb: 'Money, home and the road ahead.' },
];

export const EXTENSIONS = [
    {
        id: 'gym', hue: '#e8735a', shelf: 'body', icon: Dumbbell, name: 'Gym & Fitness',
        promise: 'Plan workouts and watch your strength grow, without a separate app.',
        plugsInto: ['Habits', 'Calendar', 'Momentum'],
        features: ['Log sets, reps and weights in seconds', 'Gym blocks appear in your Calendar', 'A workout badge set in Momentum'],
        detail: 'Adds a Workouts tab to Habits and gym blocks to Calendar. Build a routine once, then tick it off. Your history stays on this computer.',
        mock: { title: 'Workouts', rows: [['Push day', '5 exercises'], ['Bench press', '3 x 8, 60 kg'], ['This week', '3 of 4 done']] },
    },
    {
        id: 'health', hue: '#e0628f', shelf: 'body', icon: HeartPulse, name: 'Health',
        promise: 'Water, sleep and medicines in one gentle daily check.',
        plugsInto: ['Habits', 'Wellness', 'Calendar'],
        features: ['Water and sleep, tracked with a tap', 'Medicine reminders that respect quiet hours', 'A weekly look at how you slept'],
        detail: 'Adds a Health card to Wellness and reminders that follow your quiet hours. It never gives medical advice; it only helps you remember.',
        mock: { title: 'Today', rows: [['Water', '5 of 8 glasses'], ['Sleep last night', '7h 20m'], ['Evening medicine', 'at 9:00 pm']] },
    },
    {
        id: 'meals', hue: '#e3a33b', shelf: 'body', icon: Utensils, name: 'Meals & Nutrition',
        promise: 'Plan what you eat this week and shop for it once.',
        plugsInto: ['Calendar', 'Tasks', 'Notes'],
        features: ['A simple weekly meal plan', 'A shopping list that becomes a task', 'Recipes saved as notes'],
        detail: 'Adds a meal plan to Calendar and turns your shopping list into a Task. Recipes live in Notes, so you can search them like anything else.',
        mock: { title: 'This week', rows: [['Mon dinner', 'Lentil soup'], ['Tue lunch', 'Veg wrap'], ['Shopping list', '12 items']] },
    },
    {
        id: 'study', hue: '#8b74ec', shelf: 'mind', icon: GraduationCap, name: 'Study',
        promise: 'A timetable, exam dates and revision that comes back at the right time.',
        plugsInto: ['Calendar', 'Tasks', 'Goals', 'Momentum'],
        features: ['Timetable and exam countdowns', 'Spaced revision reminders', 'Study sessions that feed your focus time'],
        detail: 'Adds your timetable to Calendar and schedules short revision tasks over the days before an exam, using spaced repetition.',
        mock: { title: 'Revision', rows: [['Biology, chapter 4', 'due today'], ['Maths past paper', 'in 3 days'], ['Exam: Chemistry', '12 days left']] },
    },
    {
        id: 'reading', hue: '#2fa7a0', shelf: 'mind', icon: BookOpen, name: 'Reading',
        promise: 'Keep your books, pages and the lines worth remembering.',
        plugsInto: ['Habits', 'Notes', 'Wellness'],
        features: ['A shelf of books with page progress', 'Save quotes straight into Notes', 'A daily reading habit with a tiny version'],
        detail: 'Adds a bookshelf, sends your favorite quotes into Notes and ties reading to a Habit so it becomes part of your evening.',
        mock: { title: 'Reading now', rows: [['Deep Work', 'page 112 of 296'], ['Saved quote', '"Clarity comes from action."'], ['Streak', '9 days']] },
    },
    {
        id: 'finance', hue: '#3fae6f', shelf: 'life', icon: Wallet, name: 'Finance',
        promise: 'A budget, your expenses and savings goals, kept private.',
        plugsInto: ['Goals', 'Tasks', 'Calendar'],
        features: ['Quick expense entry, no bank link needed', 'Monthly budget with a calm summary', 'Savings goals that live next to your other goals'],
        detail: 'Adds an expense log and a monthly budget. Savings goals appear in Goals; bills become Calendar reminders. Nothing leaves your computer.',
        mock: { title: 'This month', rows: [['Budget left', '240 of 600'], ['Groceries', '86 so far'], ['Savings: new laptop', '45% there']] },
    },
    {
        id: 'home', hue: '#4f8fdc', shelf: 'life', icon: Home, name: 'Home & Chores',
        promise: 'Share the chores out and keep the house in a steady rhythm.',
        plugsInto: ['Tasks', 'Habits', 'Calendar'],
        features: ['Repeating chores with a gentle schedule', 'A weekly reset checklist', 'Bills and renewals as reminders'],
        detail: 'Adds repeating chores to Tasks, a weekly reset to Habits, and renewal dates to Calendar. Small, regular and never a wall of to-dos.',
        mock: { title: 'This week', rows: [['Laundry', 'Saturday'], ['Water the plants', 'every 3 days'], ['Internet bill', 'due the 15th']] },
    },
    {
        id: 'travel', hue: '#38a9d6', shelf: 'life', icon: Plane, name: 'Travel planner',
        promise: 'Plan a trip from the first idea to the packing list.',
        plugsInto: ['Calendar', 'Notes', 'Goals', 'Tasks'],
        features: ['Day-by-day plans in Calendar', 'Packing lists that tick off', 'Tickets and bookings kept in Notes'],
        detail: 'Adds a trip view with a day-by-day plan, a packing list that becomes Tasks, and a place in Notes for tickets. Works fully offline while you travel.',
        mock: { title: 'Trip: Coorg', rows: [['Day 1', 'Drive and check in'], ['Packing', '14 of 22 packed'], ['Booking notes', '3 saved']] },
    },
];

export const EXTENSIONS_BY_ID = Object.fromEntries(EXTENSIONS.map(e => [e.id, e]));
