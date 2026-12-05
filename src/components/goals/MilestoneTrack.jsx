import React from 'react';

/**
 * Segmented progress: one segment per milestone. Done segments are filled,
 * the current one pulses (goal-gradient: you can see the next chunk).
 */
const MilestoneTrack = ({ total, done, achieved = false }) => {
    if (!total) {
        return <div className="gl-track gl-track-empty" aria-hidden="true"><span /></div>;
    }
    const segments = Array.from({ length: Math.min(total, 12) });
    const scale = total > 12 ? 12 / total : 1;
    const doneShown = Math.round(done * scale);
    return (
        <div className="gl-track" role="img" aria-label={`${done} of ${total} milestones done`}>
            {segments.map((_, i) => (
                <span
                    key={i}
                    className={
                        achieved || i < doneShown ? 'is-done'
                            : i === doneShown ? 'is-current'
                                : ''
                    }
                />
            ))}
        </div>
    );
};

export default MilestoneTrack;
