import React, { useState } from 'react';
import { CalendarClock, BellOff } from 'lucide-react';
import ActionMenu from '../ActionMenu';

/*
 * TASK-6: the small round calendar badge that floats above the top-right corner of the
 * "N tasks need a new date" button. Click does the same as the button; right-click offers "Not now".
 * Sits in a `position: relative` wrapper; styles in tasks.css (tk-attn- prefix).
 */
const AttentionBadge = ({ onReschedule, onSnooze, label }) => {
    const [anchor, setAnchor] = useState(null);
    return (
        <>
            <button
                type="button"
                className="tk-attn-badge"
                title="Pick new dates (right-click for Not now)"
                aria-label={label}
                onClick={() => onReschedule?.()}
                onContextMenu={(e) => {
                    e.preventDefault();
                    setAnchor({ rect: e.currentTarget.getBoundingClientRect() });
                }}
            >
                <CalendarClock size={12} strokeWidth={2.4} />
            </button>
            {anchor && (
                <ActionMenu
                    anchor={anchor}
                    onClose={() => setAnchor(null)}
                    label="Date reminder"
                    items={[
                        { label: 'Pick new dates', icon: <CalendarClock size={15} />, onSelect: () => onReschedule?.() },
                        { label: 'Not now (until tomorrow)', icon: <BellOff size={15} />, onSelect: () => onSnooze?.() },
                    ]}
                />
            )}
        </>
    );
};

export default AttentionBadge;
