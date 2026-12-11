// WEB-ONLY. Today (the Dashboard) for phones: a vertical card stack built from the desktop DashboardParts.
// State and handlers: useTodayData.js (mirror of src/pages/Dashboard.jsx). Customize replaces the desktop edit mode.
import React, { useMemo } from 'react';
import { CheckCircle, Leaf, Repeat, Settings2, StickyNote, Target, Timer } from '../../../../components/icons';
import Screen from '../../components/Screen';
import CoinChip from '../../components/CoinChip';
import { useBellAction } from '../../hooks/useShell';
import { useSheet } from '../../components/Sheet';
import { useLayer } from '../../hooks/useBackStack';
import {
    Card, CloseDay, DayStrip, FocusProgress, GoalSteps, HabitsToday, NowCard, QuickCapture, SoonRow, WellnessCorner,
} from '../../../../components/dashboard/DashboardParts';
import '../../../../components/tasks/tasks.css';
import '../../../../components/goals/goals.css';
import '../../../../components/dashboard/dashboard.css';
import '../tasks/tasks.css';
import './today.css';
import useTodayData, { CARDS } from './useTodayData';
import TodayThree from './TodayThree';
import CustomizeSheet from './CustomizeSheet';
import { useTaskHub } from '../tasks/useTaskHub';
import TaskDialogs from '../tasks/TaskDialogs';

export default function TodayScreen() {
    const d = useTodayData();
    const hub = useTaskHub(); // task sheet, reschedule and new-task dialogs, shared with the Tasks screen
    const sheet = useSheet();
    const bell = useBellAction();
    const { navigate, widgets, phase } = d;
    useLayer(d.closing, { kind: 'sheet', onClose: () => d.setClosing(false), isOpen: () => d.closing });

    const name = d.profile.name?.trim().split(/\s+/)[0];
    const title = name ? `${d.greeting}, ${name}` : d.greeting;
    const visible = useMemo(() => d.order.filter((id) => widgets[id] !== false), [d.order, widgets]);
    const openCustomize = () => sheet.open({ title: 'Customize Today', detents: ['large'], content: () => <CustomizeSheet /> });

    const renderCard = (id) => {
        const common = { id, editing: false, hidden: false, first: false, last: false, onMove: () => {}, onToggle: () => {} };
        const label = CARDS.find((c) => c.id === id)?.label;
        switch (id) {
            case 'tasks':
                return (
                    <Card key={id} {...common} title={label} icon={CheckCircle} className="is-tasks"
                        action={<button type="button" className="db-link" onClick={() => navigate('/tasks?focus=true')}>Tasks</button>}>
                        <TodayThree progress={d.focus} suggestions={d.suggestions} onComplete={d.completeTask} onFocus={d.startFocus} onPick={d.pick}
                            onRemove={d.removeFromToday} onOpenTask={hub.openTask} onOpenTasks={() => navigate('/tasks')} pickerOpen={d.pickerOpen} setPickerOpen={d.setPickerOpen} />
                    </Card>
                );
            case 'habits':
                return (
                    <Card key={id} {...common} title={label} icon={Repeat}
                        action={<button type="button" className="db-link" onClick={() => navigate('/habits')}>Habits</button>}>
                        <HabitsToday habits={d.todaysHabits} onCheck={d.checkHabit} onOpen={() => navigate('/habits')} />
                    </Card>
                );
            case 'dailyProgress':
                return (
                    <Card key={id} {...common} title={label} icon={Timer}>
                        <FocusProgress minutes={d.minutes} goalHours={d.dailyGoalHours} onSetGoal={d.setDailyGoalHours} week={d.week} />
                    </Card>
                );
            case 'goals':
                return (
                    <Card key={id} {...common} title={label} icon={Target}
                        action={<button type="button" className="db-link" onClick={() => navigate('/goals')}>Goals</button>}>
                        <GoalSteps goals={d.goalRows} busyId={d.busyStep} onDoToday={d.doStepToday} onOpen={(g) => navigate(`/goals/${g.id}`)} onOpenAll={() => navigate('/goals')} />
                    </Card>
                );
            case 'dailyArticle':
                return (
                    <Card key={id} {...common} title={label} icon={Leaf}
                        action={<button type="button" className="db-link" onClick={() => navigate('/wellness')}>Wellness</button>}>
                        <WellnessCorner checkin={d.checkin} onCheckin={d.setCheckin} article={d.article}
                            onOpenArticle={() => navigate(`/wellness?articleId=${d.article.id}`)}
                            onOpenWellness={(q) => navigate(`/wellness${q ? `?${q}` : ''}`)} />
                    </Card>
                );
            case 'notes':
                return (
                    <Card key={id} {...common} title={label} icon={StickyNote}>
                        <QuickCapture notes={d.notes} onAddTask={d.addFromCapture} onAddNote={async (t) => { await d.addNote(t); }}
                            onOpenNotes={(n) => navigate(n?.id ? `/notes?note=${n.id}` : '/notes')} />
                    </Card>
                );
            default:
                return null;
        }
    };

    return (
        <Screen title={title} large subtitle={d.date} actions={[bell]} largeTrailing={<CoinChip />} onRefresh={d.refresh}>
            <div className={`db-page mx-today is-${phase}`}>
                <NowCard phase={phase} greeting={d.greeting} name={name} mission={d.profile.mission} date={d.date}
                    candidates={d.candidates} index={d.nowIndex} onNext={() => d.setNowIndex((i) => i + 1)} onAction={d.onNowAction}
                    strip={d.strip} editing={false}>
                    {widgets.dayStrip !== false && (
                        <DayStrip strip={d.strip} allDay={d.todayEvents.filter((e) => e.allDay)} dueToday={d.dueToday}
                            onFree={() => d.startFocus(null)} onOpenCalendar={() => navigate(`/calendar?day=${d.today}`)} />
                    )}
                </NowCard>

                <div className="mx-td-stack">
                    {visible.map((id) => <div key={id} className="db-slot">{renderCard(id)}</div>)}
                </div>

                <button type="button" className="mx-td-customize" onClick={openCustomize}><Settings2 size={18} /> Customize Today</button>
                <SoonRow />

                {d.closing && (
                    <CloseDay doneTasks={d.doneToday} habitsDone={d.habits.filter((h) => h.completedToday)} minutes={d.minutes}
                        openFocus={d.focus.open} onMove={d.moveToTomorrow} onFinish={d.finishDay}
                        onDiary={() => { d.finishDay(); navigate('/diary?new=evening'); }} onClose={() => d.setClosing(false)} />
                )}
            </div>
            <TaskDialogs hub={hub} />
        </Screen>
    );
}
