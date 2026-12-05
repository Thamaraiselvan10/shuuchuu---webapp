/**
 * AI tool registry (F-2).
 *
 * Every action the AI can take in the app is listed here. The AI calls a tool
 * by name; it never writes to the database directly (see CLAUDE.md, rule 4).
 *
 * This file is the SKELETON: names and parameter shapes only.
 * Handlers are added in M1 (AI-2). Until then `handler` is null and the
 * dispatcher refuses to run the tool.
 *
 * Tools that change data must set `confirm: true`, so the UI asks the user
 * before the action runs (the action confirmation pattern, M1).
 */

export const TOOL_GROUPS = [
    'tasks', 'focus', 'goals', 'habits', 'calendar', 'notes', 'diary', 'wellness',
];

/** @typedef {{ name: string, group: string, description: string, params: Record<string, string>, confirm: boolean, handler: null }} AiTool */

/** @type {AiTool[]} */
export const AI_TOOLS = [
    // Tasks
    { name: 'tasks.list', group: 'tasks', description: 'List tasks, optionally filtered by status.', params: { status: 'string?' }, confirm: false, handler: null },
    { name: 'tasks.create', group: 'tasks', description: 'Create a task.', params: { title: 'string', description: 'string?', due_at: 'iso-date?', estimated_minutes: 'number?' }, confirm: true, handler: null },
    { name: 'tasks.update_status', group: 'tasks', description: 'Set a task status.', params: { id: 'string', status: 'pending|progress|completed' }, confirm: true, handler: null },

    // Focus
    { name: 'focus.start', group: 'focus', description: 'Start a focus session, optionally linked to a task.', params: { task_id: 'string?', minutes: 'number?' }, confirm: true, handler: null },
    { name: 'focus.today_total', group: 'focus', description: 'Total focus minutes today.', params: {}, confirm: false, handler: null },

    // Goals
    { name: 'goals.list', group: 'goals', description: 'List goals with phase progress.', params: {}, confirm: false, handler: null },
    { name: 'goals.create', group: 'goals', description: 'Create a goal.', params: { title: 'string', deadline: 'iso-date?', description: 'string?' }, confirm: true, handler: null },

    // Habits
    { name: 'habits.list', group: 'habits', description: 'List habits with current streaks.', params: {}, confirm: false, handler: null },
    { name: 'habits.log', group: 'habits', description: 'Mark a habit done for a day.', params: { habit_id: 'string', date: 'iso-date?' }, confirm: true, handler: null },

    // Calendar
    { name: 'calendar.events', group: 'calendar', description: 'List calendar items between two dates.', params: { from: 'iso-date', to: 'iso-date' }, confirm: false, handler: null },
    { name: 'calendar.add_event', group: 'calendar', description: 'Add a calendar item.', params: { title: 'string', at: 'iso-datetime', minutes: 'number?' }, confirm: true, handler: null },

    // Notes
    { name: 'notes.search', group: 'notes', description: 'Search notes by text.', params: { query: 'string' }, confirm: false, handler: null },
    { name: 'notes.create', group: 'notes', description: 'Create a note (or inbox capture).', params: { title: 'string?', content: 'string' }, confirm: true, handler: null },

    // Diary
    { name: 'diary.list', group: 'diary', description: 'List recent diary entries.', params: { limit: 'number?' }, confirm: false, handler: null },
    { name: 'diary.create', group: 'diary', description: 'Write a diary entry.', params: { title: 'string?', content: 'string', mood: 'string?' }, confirm: true, handler: null },

    // Wellness
    { name: 'wellness.list_articles', group: 'wellness', description: 'List wellness articles.', params: {}, confirm: false, handler: null },
];

/** Look up a tool by name. Returns undefined if unknown. */
export const findTool = (name) => AI_TOOLS.find((t) => t.name === name);
