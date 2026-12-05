import React from 'react';
import { BookOpen } from 'lucide-react';
import { SPECIES, TIER_LABEL } from '../../data/gardenItems';
import { view } from '../../utils/gardenGrowth';

/*
 * Flower almanac (GAME-2). One page per species: found once you have seen it bloom, "growing"
 * while it is in the soil, and a quiet "?" until you meet it. Calm, never a chore.
 */
export const Almanac = ({ plants, now }) => {
    const state = (id) => {
        const mine = plants.filter(p => p.species === id);
        if (mine.some(p => view(p, now).bloomed)) return 'found';
        return mine.length ? 'growing' : 'unknown';
    };
    const found = SPECIES.filter(s => state(s.id) === 'found').length;
    return (
        <div className="gm-list">
            <div className="gd-almanac-head"><BookOpen size={16} /> <strong>{found} of {SPECIES.length} found</strong></div>
            {SPECIES.map(s => {
                const st = state(s.id);
                return (
                    <div key={s.id} className={`gd-page gd-page-${st}`}>
                        <span className="gd-page-art" aria-hidden="true" style={st === 'found' ? { '--gd-tint': s.petal } : undefined}>{st === 'unknown' ? '?' : s.emoji}</span>
                        <span className="gd-page-text">
                            {st === 'unknown' ? (
                                <><strong>Not found yet</strong><em>{TIER_LABEL[s.tier]}. Grow one to learn its story.</em></>
                            ) : (
                                <><strong>{s.name}</strong>
                                    <em>{st === 'found' ? s.fact : 'Growing now. Its page fills in when it blooms.'}</em></>
                            )}
                        </span>
                        <span className="gd-tier">{TIER_LABEL[s.tier]}</span>
                    </div>
                );
            })}
            <p className="gm-tip">More flowers arrive in later updates.</p>
        </div>
    );
};
