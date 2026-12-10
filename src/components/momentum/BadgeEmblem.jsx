import React from 'react';
import { ART_A } from './badgeArtA';
import { ART_B } from './badgeArtB';
import { ART_C } from './badgeArtC';

/*
 * Code-drawn badge emblem (MOM-7): monoline SVG on a 48 grid in currentColor, so it takes the rarity colour
 * from the card (.mo-badge-art). Paths live in badgeArtA/B/C by badge id. No images, no emoji.
 */
const ART = { ...ART_A, ...ART_B, ...ART_C };

export const hasEmblem = (id) => Boolean(ART[id]);

export const BadgeEmblem = ({ id, size = 34 }) => (
    <svg viewBox="0 0 48 48" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        {(ART[id] || []).map((d, i) => <path key={i} d={d} />)}
    </svg>
);
