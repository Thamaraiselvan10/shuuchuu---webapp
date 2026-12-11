// WEB-ONLY. Goals: phone list + pushed detail (/goals, /goals/:id) and a tablet two-pane override.
import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useFrameId } from './useFrameId';
import { LayoutGrid, GanttChartSquare, Plus } from '../../../../components/icons';
import GoalTimeline from '../../../../components/goals/GoalTimeline';
import GoalWizard from '../../../../components/goals/GoalWizard';
import '../../../../components/tasks/tasks.css';
import '../../../../components/goals/goals.css';
import Screen from '../../components/Screen';
import { GoalsBody } from './GoalsBody';
import GoalDetail from './GoalDetail';
import { useGoalsData } from './useGoalsData';
import './goals.css';
import { Emoji } from '../../../../components/icons/Emoji';

function useListState() {
    const navigate = useNavigate();
    const [wizard, setWizard] = useState(false);
    // Open the new goal once the wizard has closed (its history layer is popped first), so the stack stays clean.
    const data = useGoalsData({ onCreated: (goal) => setTimeout(() => navigate(`/goals/${goal.id}`), 450) });
    const open = (goal) => navigate(`/goals/${goal.id}`);
    return { data, wizard, setWizard, open };
}

function GoalsList() {
    const { data, wizard, setWizard, open } = useListState();
    const timeline = data.view === 'timeline';
    return (
        <Screen title="Goals & projects" subtitle="Plan the big things here. Do the steps in Tasks."
            actions={[{
                id: 'view', label: timeline ? 'Show cards' : 'Show timeline',
                icon: timeline ? <LayoutGrid size={21} /> : <GanttChartSquare size={21} />,
                onClick: () => data.setView(timeline ? 'cards' : 'timeline'),
            }]}
            fab={{ label: 'New goal', icon: <Plus size={26} />, extended: !data.loading && data.goals.length === 0, onClick: () => setWizard(true) }}>
            <div className="mx-gl-page">
                <GoalsBody data={data} onOpen={open} onNew={() => setWizard(true)} />
            </div>
            <GoalWizard isOpen={wizard} onClose={() => setWizard(false)} onSave={data.create} areas={data.areas} />
        </Screen>
    );
}

export default function GoalsScreen() {
    const id = useFrameId();
    const navigate = useNavigate();
    if (id) return <GoalDetail id={id} onMissing={() => navigate('/goals', { replace: true })} onDeleted={() => navigate('/goals', { replace: true })} />;
    return <GoalsList />;
}

/* ---------- Tablet: list on the left, detail on the right ---------- */

export function Tablet() {
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const { data, wizard, setWizard, open } = useListState();
    const routeId = pathname.split('/')[2] || null;
    const selectedId = routeId || data.shown[0]?.id || data.goals[0]?.id || null;
    const timeline = data.view === 'timeline';

    return (
        <div className="mx-gl-tablet gl-page">
            <aside className="mx-gl-tablet-list">
                <div className="mx-gl-tablet-head">
                    <div>
                        <h1 className="mx-gl-tablet-title">Goals &amp; projects</h1>
                        <p className="mx-gl-tablet-sub">Plan the big things here. Do the steps in Tasks.</p>
                    </div>
                    <div className="mx-gl-tablet-tools">
                        <button type="button" className="mx-gl-iconbtn" aria-label={timeline ? 'Show cards' : 'Show timeline'} onClick={() => data.setView(timeline ? 'cards' : 'timeline')}>
                            {timeline ? <LayoutGrid size={20} /> : <GanttChartSquare size={20} />}
                        </button>
                        <button type="button" className="mx-btn mx-btn-primary mx-gl-tablet-new" onClick={() => setWizard(true)}><Plus size={18} /> New goal</button>
                    </div>
                </div>
                <div className="mx-gl-tablet-scroll">
                    <GoalsBody data={{ ...data, view: 'cards' }} onOpen={open} onNew={() => setWizard(true)} selectedId={selectedId} hideNew />
                </div>
            </aside>
            <main className="mx-gl-tablet-detail">
                {timeline ? (
                    <div className="mx-gl-tablet-tl">
                        <GoalTimeline goals={data.shown} milestones={data.milestones} onOpen={(g) => { data.setView('cards'); open(g); }} />
                        {data.shown.length === 0 && <div className="mx-gl-detail-empty"><span><Emoji e="🗓️" /></span><p>No goals in this tab yet.</p></div>}
                    </div>
                ) : selectedId ? (
                    <GoalDetail key={selectedId} id={selectedId} embedded
                        onMissing={() => { if (routeId) navigate('/goals', { replace: true }); }}
                        onDeleted={() => navigate('/goals', { replace: true })} />
                ) : (
                    <div className="mx-gl-detail-empty"><span><Emoji e="🎯" /></span><p>Pick a goal to see its road.</p></div>
                )}
            </main>
            <GoalWizard isOpen={wizard} onClose={() => setWizard(false)} onSave={data.create} areas={data.areas} />
        </div>
    );
}
