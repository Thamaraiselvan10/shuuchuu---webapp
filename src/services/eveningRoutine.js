import { addDays } from 'date-fns';
import { dbQuery } from '../platform';
import { syncedStore } from './syncedStore';
import { htmlToText } from './noteService';
import { TEMPLATES } from '../data/diaryData';
import { dayKey } from '../utils/taskInsights';
import { ROUTINE_KEY, routineFor, cleanTitles, isReviewed } from '../utils/eveningRoutine';

/*
 * WELL-5: the evening routine remembers where you are today (synced through syncedStore, so it follows the person).
 * Tomorrow's top 3 stay in the 'Inbox' category (decision 4); they are saved once and edited in place by id.
 */

const TEMPLATE_WORDS = (htmlToText(TEMPLATES.evening || '').match(/\S+/g) || []).length;

export const eveningRoutine = {
    load: (day = dayKey()) => routineFor(syncedStore.get(ROUTINE_KEY, null), day),
    save: (state) => syncedStore.set(ROUTINE_KEY, state),
    subscribe: (cb) => syncedStore.subscribe(ROUTINE_KEY, cb),

    /** Plain columns only, so this works with a locked diary too. */
    reviewedToday: async (day = dayKey()) => {
        const rows = await dbQuery("SELECT word_count FROM diary_entries WHERE entry_type = 'evening' AND entry_date = ? ORDER BY word_count DESC LIMIT 1", [day]);
        return isReviewed(rows?.[0], TEMPLATE_WORDS);
    },

    /**
     * Save the top 3 for tomorrow. Reuses the tasks saved earlier (same ids: rename, never duplicate); a task that is
     * gone or already done is replaced; a line you removed goes back to the list without a focus day.
     * `tasks` is the current task list; addTask / updateTask come from TasksContext.
     */
    plan: async (state, rawTitles, { tasks, addTask, updateTask }) => {
        const titles = cleanTitles(rawTitles);
        const forDay = dayKey(addDays(new Date(), 1));
        const byId = new Map((tasks || []).map(t => [t.id, t]));
        const ids = [];
        for (let i = 0; i < titles.length; i++) {
            const old = byId.get(state.taskIds[i]);
            if (old && old.status !== 'completed') {
                if (old.title !== titles[i] || old.focus_date !== forDay) await updateTask(old.id, { title: titles[i], focus_date: forDay });
                ids.push(old.id);
            } else {
                const made = await addTask({ title: titles[i], category: 'Inbox', priority: 1, focus_date: forDay });
                ids.push(made.id);
            }
        }
        for (const id of state.taskIds.slice(titles.length)) {
            const old = byId.get(id);
            if (old && old.status !== 'completed' && old.focus_date === forDay) await updateTask(id, { focus_date: null });
        }
        const next = { ...state, forDay, taskIds: ids, titles };
        eveningRoutine.save(next);
        return next;
    },
};
