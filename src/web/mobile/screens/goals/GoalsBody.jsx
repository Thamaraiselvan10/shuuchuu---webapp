// WEB-ONLY. The goals list content shared by the phone screen and the tablet left pane.
import React from 'react';
import { Check, MoreHorizontal, Moon, Sun, Trophy, RotateCcw, Trash2, ArrowRight, X, Sparkles, Plus } from '../../../../components/icons';
import MilestoneTrack from '../../../../components/goals/MilestoneTrack';
import GoalTimeline from '../../../../components/goals/GoalTimeline';
import GoalCover from '../../../../components/goals/GoalCover';
import { AvatarStack, useGoalMembers } from '../../../../components/goals/people';
import { colorOf, goalStatus, gradientCopy, horizonOf, isQuiet, daysSinceActivity, timeAgo } from '../../../../utils/goalInsights';
import Segmented from '../../components/Segmented';
import ChipRow from '../../components/ChipRow';
import EmptyHero from '../../components/EmptyHero';
import SwipeRow from '../../components/SwipeRow';
import { useActionSheet } from '../../components/ActionSheet';
import { GOAL_TABS, goalMenuActions } from './useGoalsData';
import { Emoji } from '../../../../components/icons/Emoji';

const noTap = (e) => e.target.closest?.('[data-mx-no-tap]');

export function GoalCard({ goal, nextStep, selected, onOpen, onCompleteStep, data }) {
    const { choose } = useActionSheet();
    const members = useGoalMembers(goal);
    const status = goalStatus(goal);
    const horizon = horizonOf(goal);
    const totalM = goal.total_phases || 0;
    const doneM = goal.completed_phases || 0;
    const last = goal.last_activity_at || goal.updated_at;
    const actions = goalMenuActions(goal, data);
    const menu = () => choose({ title: goal.title, actions });

    const trailing = [
        { id: 'delete', label: 'Delete', icon: <Trash2 size={20} />, color: 'var(--danger)', onCommit: () => data.askDelete(goal) },
        status === 'active' && { id: 'someday', label: 'Someday', icon: <Moon size={20} />, color: '#6b7a99', onCommit: () => data.setStatus(goal, 'someday') },
        status === 'someday' && { id: 'active', label: 'Activate', icon: <Sun size={20} />, color: '#d99a2b', onCommit: () => data.setStatus(goal, 'active') },
        status === 'achieved' && { id: 'reopen', label: 'Reopen', icon: <RotateCcw size={20} />, color: '#6b7a99', onCommit: () => data.setStatus(goal, 'active') },
    ].filter(Boolean);
    const leading = status !== 'achieved' && nextStep
        ? [{ id: 'step', label: 'Step done', icon: <Check size={20} />, color: 'var(--mx-success, #2fa66a)', onCommit: () => onCompleteStep(nextStep) }]
        : [];

    return (
        <article className={`mx-gl-card gl-c-${colorOf(goal)} is-${status}${selected ? ' is-selected' : ''}`} aria-label={goal.title}>
            <SwipeRow leading={leading} trailing={trailing} fullSwipeCommits={leading.length ? 'leading' : 'none'}
                onTap={(e) => { if (!noTap(e)) onOpen(goal); }} onLongPress={menu}>
                <div className="mx-gl-card-in">
                    <div className="mx-gl-card-band" aria-hidden="true"><GoalCover goal={goal} /></div>
                    <div className="mx-gl-card-top">
                        <span className="mx-gl-emoji" aria-hidden="true"><Emoji e={status === 'achieved' ? '🏆' : (goal.emoji || '🎯')} /></span>
                        <div className="mx-gl-card-head">
                            <h3 className="mx-gl-card-title">{goal.title}</h3>
                            {(goal.why || goal.description) && <p className="mx-gl-card-why">{goal.why || goal.description}</p>}
                        </div>
                        <button type="button" data-mx-no-tap className="mx-gl-more" aria-label={`Actions for ${goal.title}`} onClick={menu}>
                            <MoreHorizontal size={20} />
                        </button>
                    </div>

                    <div className="mx-gl-card-progress">
                        <MilestoneTrack total={totalM} done={doneM} achieved={status === 'achieved'} />
                        <span className="mx-gl-gradient">{gradientCopy(doneM, totalM)}</span>
                    </div>

                    {status !== 'achieved' && (nextStep ? (
                        <div className="mx-gl-next">
                            <button type="button" data-mx-no-tap className="mx-gl-check" aria-label={`Mark "${nextStep.title}" done`} onClick={() => onCompleteStep(nextStep)}>
                                <span><Check size={14} strokeWidth={3} /></span>
                            </button>
                            <span className="mx-gl-next-label">Next</span>
                            <span className="mx-gl-next-title">{nextStep.title}</span>
                        </div>
                    ) : (
                        <div className="mx-gl-next is-empty">
                            <ArrowRight size={15} />
                            <span>{totalM ? 'Add the next small step' : 'Break it into milestones'}</span>
                        </div>
                    ))}

                    {isQuiet(goal) && <div className="mx-gl-quiet">Quiet for {daysSinceActivity(goal)} days. One small step is enough.</div>}

                    <footer className="mx-gl-foot">
                        <span className={`gl-horizon tone-${horizon.tone}`}>{horizon.text}</span>
                        <span className="mx-gl-foot-r">
                            {last && status !== 'achieved' && <span className="mx-gl-last">{timeAgo(last)}</span>}
                            <AvatarStack people={members} size={22} />
                        </span>
                    </footer>
                </div>
            </SwipeRow>
        </article>
    );
}

export function WeekStrip({ data, onOpenGoal }) {
    if (data.byStatus.active.length === 0) return null;
    const { weekDone, weekGoals, nextChips } = data;
    return (
        <section className="mx-gl-week gl-c-blue" aria-label="This week">
            <span className="mx-gl-eyebrow">This week</span>
            <strong className="mx-gl-week-line">
                {weekDone.length === 0
                    ? 'A fresh week. One step starts it.'
                    : `${weekDone.length} step${weekDone.length === 1 ? '' : 's'} done across ${weekGoals} goal${weekGoals === 1 ? '' : 's'}`}
            </strong>
            {nextChips.length > 0 && (
                <>
                    <span className="mx-gl-eyebrow mx-gl-eyebrow-2">Next small steps</span>
                    <ul className="mx-gl-nextlist">
                        {nextChips.map(s => (
                            <li key={s.id} className={`gl-c-${s.goal_color || 'blue'}`}>
                                <button type="button" className="mx-gl-check" aria-label={`Mark "${s.title}" done`} onClick={() => data.completeStep(s)}>
                                    <span><Check size={14} strokeWidth={3} /></span>
                                </button>
                                <button type="button" className="mx-gl-nextlist-text" onClick={() => onOpenGoal({ id: s.goal_id })}>
                                    <span className="mx-gl-nextlist-title">{s.title}</span>
                                    <span className="mx-gl-nextlist-goal"><Emoji e={s.goal_emoji || '🎯'} /> {s.goal_title}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </section>
    );
}

export function GoalsEmpty({ tab, hasAny, onNew }) {
    if (tab === 'someday') return <EmptyHero icon={<span style={{ fontSize: 30 }}><Emoji e="🌙" /></span>} title="Nothing parked" body={'Goals you want "one day" can wait here, out of the way, without being forgotten.'} />;
    if (tab === 'achieved') return <EmptyHero icon={<span style={{ fontSize: 30 }}><Emoji e="🏆" /></span>} title="Your trophy shelf" body="Every goal you finish lands here, with the date you did it." />;
    return (
        <>
            <EmptyHero icon={<span style={{ fontSize: 30 }}><Emoji e="🎯" /></span>}
                title={hasAny ? 'No active goals' : 'What do you want to finish this year?'}
                body="Pick one thing that matters. Shuuchuu will help you break it down and keep moving."
                action={{ label: 'New goal', icon: <Plus size={18} />, onClick: onNew }} />
            <div className="mx-gl-soon-wrap">
                <button type="button" className="mx-btn mx-btn-ghost" disabled title="The AI planner arrives with GOAL-1">
                    <Sparkles size={16} /> Plan with AI <span className="mx-gl-soon">Soon</span>
                </button>
            </div>
        </>
    );
}

export function GoalsBody({ data, onOpen, onNew, selectedId, hideNew = false }) {
    const { tab, setTab, byStatus, areas, area, setArea, shown, view, loading, goals } = data;
    return (
        <div className="mx-gl-body">
            <WeekStrip data={data} onOpenGoal={onOpen} />

            <Segmented aria-label="Goal status" value={tab} onChange={setTab}
                options={GOAL_TABS.map(t => ({ ...t, count: byStatus[t.value].length }))} />

            {areas.length > 1 && (
                <ChipRow aria-label="Areas" className="mx-gl-areas" value={area} onChange={setArea}
                    chips={['All', ...areas].map(a => ({ id: a, label: a }))} />
            )}

            {data.showNudge && (
                <div className="mx-gl-nudge" role="status">
                    <span>
                        You have {byStatus.active.length} active goals. People make more progress on fewer.
                        Move one to <strong>Someday</strong> from its menu or swipe?
                    </span>
                    <button type="button" className="mx-gl-nudge-x" onClick={data.hideNudge} aria-label="Hide for today"><X size={16} /></button>
                </div>
            )}

            {!loading && shown.length === 0 ? (
                <GoalsEmpty tab={tab} hasAny={goals.length > 0} onNew={onNew} />
            ) : view === 'timeline' ? (
                <div className="mx-gl-tl" tabIndex={0} aria-label="Goals timeline, scroll sideways">
                    <div className="mx-gl-tl-in"><GoalTimeline goals={shown} milestones={data.milestones} onOpen={onOpen} /></div>
                </div>
            ) : (
                <div className="mx-gl-list">
                    {shown.map(g => (
                        <GoalCard key={g.id} goal={g} nextStep={data.nextSteps[g.id]} selected={selectedId === g.id}
                            onOpen={onOpen} onCompleteStep={data.completeStep} data={data} />
                    ))}
                    {tab === 'active' && !hideNew && shown.length > 0 && (
                        <button type="button" className="mx-gl-new" onClick={onNew}><Plus size={20} /> New goal</button>
                    )}
                </div>
            )}
        </div>
    );
}
