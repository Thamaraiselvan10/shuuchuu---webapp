import React from 'react';
import { Emoji } from './icons/Emoji';

/**
 * UI-4: the habit sprout. Two leaves on a stem, monoline, currentColor (same family as BRAND-1).
 * progress: 0 = outline only, between 0 and 1 = one leaf filled, 1 = both leaves filled.
 */
const SproutIcon = ({ size = 18, progress = 0, strokeWidth = 1.75, className = '', title }) => {
    const p = Math.max(0, Math.min(1, Number(progress) || 0));
    const first = p > 0;
    const second = p >= 1;
    return (
        <svg
            className={`sprout-icon ${className}`}
            width={size} height={size} viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"
            role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true} focusable="false" style={{ verticalAlign: '-0.18em', flexShrink: 0 }}
        >
            <path d="M12 21v-9" />
            <path d="M12 15c-5.2 0-7.6-3.3-7.6-7.4 4.7 0 7.6 2.7 7.6 7.4z" fill={first ? 'currentColor' : 'none'} fillOpacity={first ? 0.9 : 0} />
            <path d="M12 12.2c0-4.9 2.9-8.2 8-8.2 0 4.7-3 8.2-8 8.2z" fill={second ? 'currentColor' : 'none'} fillOpacity={second ? 0.9 : 0} />
        </svg>
    );
};

export default SproutIcon;

/** A habit's glyph: the sprout unless the person picked their own emoji (the old default 🌱 counts as unpicked). */
export const HabitGlyph = ({ emoji, size = 18, progress = 0, emojiSize }) => (
    !emoji || emoji === '🌱'
        ? <SproutIcon size={size} progress={progress} />
        : <span className="hb-glyph-emoji" style={{ fontSize: emojiSize || size, lineHeight: 1 }}><Emoji e={emoji} /></span>
);
