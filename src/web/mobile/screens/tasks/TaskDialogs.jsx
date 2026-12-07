// WEB-ONLY. The leaf dialogs of the Tasks page (new task, today's picker, reschedule). They are the desktop components;
// on phones Modal.jsx is restyled as a bottom sheet by css/modal-as-sheet.css.
import React, { useMemo } from 'react';
import NewTaskModal from '../../../../components/tasks/NewTaskModal';
import FocusPicker from '../../../../components/tasks/FocusPicker';
import RescheduleModal from '../../../../components/tasks/RescheduleModal';
import { computeProgress, getCarryOverCandidates, getFocusProgress } from '../../../../utils/taskInsights';

export default function TaskDialogs({ hub }) {
    const { tasks, completions, now, categories, categoriesByName, newTask, setNewTask, pickerOpen, setPickerOpen, reschedule, setReschedule } = hub;
    const stats = useMemo(() => computeProgress({ completions, tasks, now }), [completions, tasks, now]);
    const openFocusCount = useMemo(() => getFocusProgress({ tasks, completions, now }).open.length, [tasks, completions, now]);
    const carryOverIds = useMemo(() => new Set(getCarryOverCandidates(tasks, now).map((t) => t.id)), [tasks, now]);

    return (
        <>
            <FocusPicker
                isOpen={pickerOpen}
                onClose={() => setPickerOpen(false)}
                tasks={tasks}
                categories={categories}
                carryOverIds={carryOverIds}
                openFocusCount={openFocusCount}
                now={now}
                onConfirm={async (ids) => {
                    await hub.setTodayFocus(ids, true);
                    setPickerOpen(false);
                    hub.showToast(ids.length === 1 ? 'Added 1 task to today' : `Added ${ids.length} tasks to today`, 'success');
                }}
                onCreateTask={() => { setPickerOpen(false); hub.openNewTask(undefined, { toToday: true }); }}
            />
            <RescheduleModal
                isOpen={reschedule.open}
                onClose={() => setReschedule({ open: false, one: null })}
                tasks={reschedule.one ? [tasks.find((t) => t.id === reschedule.one.id) || reschedule.one] : stats.needNewDate}
                categoriesByName={categoriesByName}
                now={now}
                onSetDue={async (task, iso) => {
                    await hub.setDue(task, iso);
                    if (reschedule.one) setReschedule({ open: false, one: null });
                }}
            />
            <NewTaskModal
                isOpen={newTask.open}
                onClose={() => setNewTask((p) => ({ ...p, open: false }))}
                categories={categories}
                initialCategory={newTask.category}
                initialToToday={newTask.toToday}
                onCreate={hub.handleCreateTask}
                onNewCategory={hub.atLimit ? undefined : hub.openNewCategory}
            />
        </>
    );
}
