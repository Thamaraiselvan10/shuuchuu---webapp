import React from 'react';
import { Check, ArrowRight, Moon, Sun, Trash2, Trophy, RotateCcw, Users } from '../icons';
import GoalCover from './GoalCover';
import Menu from './Menu';
import { AvatarStack, useGoalMembers, useSharingReady } from './people';
import { colorOf, goalStatus, horizonOf, isQuiet, daysSinceActivity } from '../../utils/goalInsights';
import { Emoji } from '../icons/Emoji';

/**
 * One goal on the home page. Shows identity (emoji, color), purpose (why),
 * shape (milestone track), the next step, time horizon and who is in it.
 */
const GoalCard = ({ goal, nextStep, onOpen, onCompleteStep, onSetStatus, onDelete }) => {
    const members = useGoalMembers(goal);
    const sharingReady = useSharingReady();
    const sharedBadge = Boolean(goal.shared_id) && sharingReady;
    const status = goalStatus(goal);
    const horizon = horizonOf(goal);
    const quiet = isQuiet(goal);
    const totalM = goal.total_phases || 0;
    const doneM = goal.completed_phases || 0;
    const pct = totalM ? Math.round((doneM / totalM) * 100) : 0;

    const menuItems = [
        { label: 'Move to someday', icon: <Moon size={15} />, onClick: () => onSetStatus(goal, 'someday'), hidden: status !== 'active' },
        { label: 'Make active', icon: <Sun size={15} />, onClick: () => onSetStatus(goal, 'active'), hidden: status !== 'someday' },
        { label: 'Mark achieved', icon: <Trophy size={15} />, onClick: () => onSetStatus(goal, 'achieved'), hidden: status === 'achieved' },
        { label: 'Reopen', icon: <RotateCcw size={15} />, onClick: () => onSetStatus(goal, 'active'), hidden: status !== 'achieved' },
        // A shared goal is left or stopped from its own page (it is not just mine to delete).
        { label: 'Delete', icon: <Trash2 size={15} />, onClick: () => onDelete(goal), danger: true, hidden: Boolean(goal.shared_id) },
    ];

    return (
        <article
            className={`gl-card gl-c-${colorOf(goal)} is-${status}`}
            onClick={() => onOpen(goal)}
            onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onOpen(goal); }}
            tabIndex={0}
            aria-label={goal.title}
        >
            <div className="gl-card-band">
                <GoalCover goal={goal} />
                {sharedBadge && <span className="gl-shared-badge" data-testid="shared-badge"><Users size={11} /> Shared</span>}
                <span className="gl-card-menu"><Menu items={menuItems} label={`Actions for ${goal.title}`} /></span>
            </div>

            <div className="gl-card-body">
                <div className="gl-card-head">
                    <span className="gl-card-emoji" aria-hidden="true"><Emoji e={status === 'achieved' ? '🏆' : (goal.emoji || '🎯')} /></span>
                    <h3 className="gl-card-title">{goal.title}</h3>
                </div>
                {goal.why ? (
                    <p className="gl-card-why">{goal.why}</p>
                ) : goal.description ? (
                    <p className="gl-card-why is-desc">{goal.description}</p>
                ) : null}

                <div className="gl-gp" role="img" aria-label={totalM ? `${doneM} of ${totalM} milestones done` : 'No milestones yet'}>
                    <span className="gl-gp-bar"><span style={{ width: `${status === 'achieved' ? 100 : pct}%` }} /></span>
                    <span className="gl-gp-row">
                        <span>{status === 'achieved' ? 'Achieved' : totalM ? <><strong>{doneM}</strong> of {totalM} milestones</> : 'No milestones yet'}</span>
                        {totalM > 0 && status !== 'achieved' && <span>{pct}%</span>}
                    </span>
                </div>

                {status !== 'achieved' && (
                    nextStep ? (
                        <div className="gl-nx" onClick={(e) => e.stopPropagation()}>
                            <button
                                type="button"
                                className="gl-check"
                                aria-label={`Mark "${nextStep.title}" done`}
                                title="Mark done"
                                onClick={() => onCompleteStep(nextStep)}
                            >
                                <Check size={12} strokeWidth={3} />
                            </button>
                            <span className="gl-nx-text">
                                <span className="gl-nx-label">Next up</span>
                                <span className="gl-nx-title" title={nextStep.title}>{nextStep.title}</span>
                            </span>
                        </div>
                    ) : (
                        <div className="gl-nx is-empty">
                            <ArrowRight size={14} />
                            <span>{totalM ? 'Add the next small step' : 'Add the first milestone'}</span>
                        </div>
                    )
                )}

                {quiet && (
                    <div className="gl-quiet">Quiet for {daysSinceActivity(goal)} days. One small step is enough.</div>
                )}
            </div>

            <footer className="gl-card-foot">
                <span className={`gl-horizon tone-${horizon.tone}`}>{horizon.text}</span>
                <AvatarStack people={members} size={22} />
            </footer>
        </article>
    );
};

export default GoalCard;
