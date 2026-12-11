import React from 'react';
import { CalendarClock, CalendarDays, Flag, ListChecks, Moon, Target } from '../icons';
import SproutIcon from '../SproutIcon';
import { Emoji } from '../icons/Emoji';

/**
 * UI-4: the small line icon in front of an all-day / month chip, by kind.
 * habits: SproutIcon (fills as the day's habits get done), due: clock, goal things: flag / target / steps.
 */
const ItemGlyph = ({ item, size = 12 }) => {
    switch (item.kind) {
        case 'habits': {
            const total = item.ref?.dots?.length || 0;
            const done = item.ref?.dots?.filter(d => d.done).length || 0;
            return <SproutIcon size={size + 1} progress={total ? (done >= total ? 1 : done / total) : 0} />;
        }
        case 'due': return <CalendarClock size={size} strokeWidth={2} aria-hidden="true" />;
        case 'milestone': return <Flag size={size} strokeWidth={2} aria-hidden="true" />;
        case 'target': return <Target size={size} strokeWidth={2} aria-hidden="true" />;
        case 'step': return <ListChecks size={size} strokeWidth={2} aria-hidden="true" />;
        case 'rest': return <Moon size={size} strokeWidth={2} aria-hidden="true" />;
        case 'event': return item.allDay ? <CalendarDays size={size} strokeWidth={2} aria-hidden="true" /> : null;
        default: return item.emoji ? <span aria-hidden="true"><Emoji e={item.emoji} /></span> : null;
    }
};

export default ItemGlyph;
