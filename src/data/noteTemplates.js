/*
 * Note templates (against blank-page paralysis). HTML for the TipTap editor.
 * {date} is replaced with today's date when the note is created.
 */
export const NOTE_TEMPLATES = [
    {
        id: 'meeting',
        emoji: '🗣️',
        name: 'Meeting notes',
        title: 'Meeting · {date}',
        html: `<h2>Who</h2><p></p><h2>Agenda</h2><ul><li><p></p></li></ul><h2>Notes</h2><p></p><h2>Decisions</h2><ul><li><p></p></li></ul><h2>Action items</h2><ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p></p></li></ul>`,
    },
    {
        id: 'lecture',
        emoji: '🎓',
        name: 'Lecture notes',
        title: 'Lecture · {date}',
        html: `<h2>Topic</h2><p></p><h2>Key ideas</h2><ul><li><p></p></li></ul><h2>Questions I still have</h2><ul><li><p></p></li></ul><h2>Summary in my own words</h2><p></p>`,
    },
    {
        id: 'idea',
        emoji: '💡',
        name: 'Idea',
        title: 'Idea: ',
        html: `<h2>The idea</h2><p></p><h2>Why it matters</h2><p></p><h2>First small step</h2><ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p></p></li></ul>`,
    },
    {
        id: 'weekly',
        emoji: '🔁',
        name: 'Weekly review',
        title: 'Weekly review · {date}',
        html: `<h2>What went well</h2><ul><li><p></p></li></ul><h2>What was hard</h2><ul><li><p></p></li></ul><h2>What I learned</h2><p></p><h2>Next week's 3 big things</h2><ol><li><p></p></li><li><p></p></li><li><p></p></li></ol>`,
    },
    {
        id: 'project',
        emoji: '📋',
        name: 'Project brief',
        title: 'Project: ',
        html: `<h2>Goal</h2><p></p><h2>Why</h2><p></p><h2>Scope</h2><ul><li><p></p></li></ul><h2>Not in scope</h2><ul><li><p></p></li></ul><h2>Milestones</h2><ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p></p></li></ul><h2>Risks</h2><p></p>`,
    },
    {
        id: 'blank',
        emoji: '📄',
        name: 'Blank page',
        title: '',
        html: '',
    },
];

export const fillTemplate = (tpl, date = new Date()) => {
    const d = date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    return { title: tpl.title.replace('{date}', d), html: tpl.html };
};
