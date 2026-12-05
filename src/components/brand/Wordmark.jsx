import React, { useId } from 'react';
import './wordmark.css';

/*
 * The Shuuchuu wordmark (BRAND-1, D-29). Custom monoline lettering: the name only, and the stem of the
 * first "h" bends into a leaf (what you focus on grows). Brief: docs/phase-one/briefs/header-brand.md
 * The paths are the approved drawing. Do not redraw or restyle them.
 *
 * Letters use currentColor; the leaf uses the accent. The leaf vein only shows on the large size
 * (it is noise under 120 px). Every instance gets its own mask id.
 *
 * `split` marks the "s" and "uuchuu" so a parent can fade them in beside the first "h"
 * (the sidebar rail shows the h alone, then the rest appears without the h moving).
 */

const LEAF = 'M17 12.5C17 5 21.5 0.5 29 -0.5 28.6 7.2 24 11.8 17 12.5Z';

const Wordmark = ({ size = 'lg', className = '', split = false, title = 'Shuuchuu' }) => {
    const id = useId();
    const maskId = `wm-vein-${id.replace(/:/g, '')}`;
    const vein = size === 'lg';
    const sCls = split ? 'wm-s' : undefined;
    const restCls = split ? 'wm-rest' : undefined;
    return (
        <svg
            className={`wm wm-${size} ${className}`.trim()}
            viewBox="-3 -4 178 48"
            fill="none"
            stroke="currentColor"
            strokeWidth="4.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            role="img"
            aria-label={title}
        >
            {/* s */}
            <path className={sCls} d="M10 22.6C8 20 0 19.5 0 25.2 0 30.6 11 29.6 11 35.2 11 40.6 2.2 40.8 0 37.6" />
            {/* h (growing): stem, arch, leaf */}
            <path d="M17 40V12" />
            <path d="M17 28a8 8 0 0 1 16 0V40" />
            <path className="leaf" d={LEAF} fill="var(--primary-color)" stroke="none" mask={vein ? `url(#${maskId})` : undefined} />
            {/* u u */}
            <g className={restCls}>
                <path d="M39 20v10a8 8 0 0 0 16 0M55 20V40" />
                <path d="M61 20v10a8 8 0 0 0 16 0M77 20V40" />
                {/* c */}
                <path d="M100.1 22.9A10 10 0 1 0 100.1 37.1" />
                {/* h */}
                <path d="M109 4V40M109 28a8 8 0 0 1 16 0V40" />
                {/* u u */}
                <path d="M131 20v10a8 8 0 0 0 16 0M147 20V40" />
                <path d="M153 20v10a8 8 0 0 0 16 0M169 20V40" />
            </g>
            {vein && (
                <defs>
                    <mask id={maskId} maskUnits="userSpaceOnUse" x="10" y="-6" width="26" height="24">
                        <rect x="10" y="-6" width="26" height="24" fill="#fff" />
                        <path d="M17 12.5 25 3.5" stroke="#000" strokeWidth="1.4" strokeLinecap="round" />
                    </mask>
                </defs>
            )}
        </svg>
    );
};

/** The growing "h" on its own: the same paths as the wordmark, no vein. */
export const GrowingH = ({ className = '', title = 'Shuuchuu' }) => (
    <svg
        className={`wm-h ${className}`.trim()}
        viewBox="10 -4 28 48"
        fill="none"
        stroke="currentColor"
        strokeWidth="4.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        role="img"
        aria-label={title}
    >
        <path d="M17 40V12" />
        <path d="M17 28a8 8 0 0 1 16 0V40" />
        <path className="leaf" d={LEAF} fill="var(--primary-color)" stroke="none" />
    </svg>
);

export default Wordmark;
