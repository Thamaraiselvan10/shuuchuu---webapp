// WEB-ONLY. Habits: phone list + pushed detail (/habits, /habits/:id) and a tablet two-pane override.
import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useFrameId } from '../goals/useFrameId';
import { BookOpen, Plus } from '../../../../components/icons';
import HabitBuilder from '../../../../components/habits/HabitBuilder';
import { HabitIdeaReader } from '../../../../components/habits/HabitIdeas';
import '../../../../components/tasks/tasks.css';
import '../../../../components/goals/goals.css';
import '../../../../components/wellness/wellness.css';
import '../../../../components/habits/habits.css';
import Screen from '../../components/Screen';
import { HabitsBody, freshStartLine } from './HabitsBody';
import HabitDetail from './HabitDetail';
import { useHabitsData } from './useHabitsData';
import './habits.css';
import { Emoji } from '../../../../components/icons/Emoji';

function Overlays({ d }) {
    return (
        <>
            <HabitBuilder isOpen={d.builder.open} initialData={d.builder.data} otherHabits={d.allHabits}
                onClose={() => d.setBuilder({ open: false, data: null })} onSave={d.saveHabit} onOpenIntro={() => d.openIntro(0)} />
            <HabitIdeaReader isOpen={d.introOpen} start={d.introStart} onClose={d.closeIntro}
                onBuild={() => { d.closeIntro(); if (!d.builder.open) d.setBuilder({ open: true, data: null }); }} />
        </>
    );
}

function HabitsList() {
    const navigate = useNavigate();
    const d = useHabitsData();
    const empty = !d.loading && d.habits.length === 0 && d.paused.length === 0;
    return (
        <Screen title="Habits" subtitle={freshStartLine()}
            actions={[{ id: 'intro', icon: <BookOpen size={21} />, label: 'How habits work', onClick: () => d.openIntro(0) }]}
            fab={{ label: 'New habit', icon: <Plus size={26} />, extended: empty, onClick: () => d.setBuilder({ open: true, data: null }) }}>
            <div className="mx-hb-page gl-page-vars">
                <HabitsBody d={d} onOpen={(h) => navigate(`/habits/${h.id}`)} />
            </div>
            <Overlays d={d} />
        </Screen>
    );
}

export default function HabitsScreen() {
    const id = useFrameId();
    const navigate = useNavigate();
    if (id) return <HabitDetail id={id} onMissing={() => navigate('/habits', { replace: true })} onDeleted={() => navigate('/habits', { replace: true })} />;
    return <HabitsList />;
}

/* ---------- Tablet: list on the left, detail on the right ---------- */

export function Tablet() {
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const d = useHabitsData();
    const routeId = pathname.split('/')[2] || null;
    const selectedId = routeId || d.due[0]?.id || d.allHabits[0]?.id || null;

    return (
        <div className="mx-hb-tablet mx-hb-page">
            <aside className="mx-hb-tablet-list">
                <div className="mx-hb-tablet-head">
                    <div>
                        <h1 className="mx-hb-tablet-title">Habits</h1>
                        <p className="mx-hb-tablet-sub">{freshStartLine()}</p>
                    </div>
                    <div className="mx-hb-tablet-tools">
                        <button type="button" className="mx-hb-iconbtn" aria-label="How habits work" onClick={() => d.openIntro(0)}><BookOpen size={20} /></button>
                        <button type="button" className="mx-btn mx-btn-primary mx-hb-tablet-new" onClick={() => d.setBuilder({ open: true, data: null })}><Plus size={18} /> New habit</button>
                    </div>
                </div>
                <div className="mx-hb-tablet-scroll">
                    <HabitsBody d={d} onOpen={(h) => navigate(`/habits/${h.id}`, { replace: true })} selectedId={selectedId} />
                </div>
            </aside>
            <main className="mx-hb-tablet-detail">
                {selectedId ? (
                    <HabitDetail key={selectedId} id={selectedId} embedded
                        onMissing={() => { if (routeId) navigate('/habits', { replace: true }); }}
                        onDeleted={() => navigate('/habits', { replace: true })} />
                ) : (
                    <div className="mx-hb-detail-empty"><span><Emoji e="🌱" /></span><p>Pick a habit to see its history.</p></div>
                )}
            </main>
            <Overlays d={d} />
        </div>
    );
}
