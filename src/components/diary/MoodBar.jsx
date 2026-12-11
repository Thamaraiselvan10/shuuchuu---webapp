import React, { useState } from 'react';
import { Plus } from '../icons';
import { MOODS, EMOTIONS, TAGS } from '../../data/diaryData';
import { Emoji } from '../icons/Emoji';

/**
 * Mood (1–5) + emotion words + "what shaped today?" tags.
 * Emotions open after a mood is picked, to keep the first step tiny.
 */
const MoodBar = ({ mood, emotions, tags, onChange, customTags = [] }) => {
    const [showAll, setShowAll] = useState(false);
    const [allTagsOpen, setAllTagsOpen] = useState(false);
    const [newTag, setNewTag] = useState('');
    const pleasantFirst = (mood || 3) >= 3;
    const groups = pleasantFirst ? [EMOTIONS.pleasant, EMOTIONS.unpleasant] : [EMOTIONS.unpleasant, EMOTIONS.pleasant];
    const emotionList = showAll ? [...groups[0], ...groups[1]] : groups[0].slice(0, 8);
    // Keep it short: 8 common tags + whatever is picked; the rest behind "More tags".
    const allTags = allTagsOpen ? [...new Set([...TAGS, ...customTags, ...tags])] : [...new Set([...TAGS.slice(0, 8), ...tags])];

    const toggle = (list, v) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v]);
    const addTag = () => {
        const t = newTag.trim().toLowerCase();
        if (!t) return;
        onChange({ tags: [...new Set([...tags, t])] });
        setNewTag('');
    };

    return (
        <div className="dy-moodbar">
            <div className="dy-moods" role="radiogroup" aria-label="Mood">
                <span className="dy-moods-q">How was it?</span>
                {MOODS.map(m => (
                    <button
                        key={m.score}
                        type="button"
                        role="radio"
                        aria-checked={mood === m.score}
                        className={`dy-mood ${mood === m.score ? 'is-on' : ''}`}
                        style={{ '--dy-m': m.color }}
                        onClick={() => onChange({ mood_score: mood === m.score ? null : m.score })}
                        title={m.label}
                    >
                        <span className="dy-mood-face"><Emoji e={m.emoji} /></span>
                        <span className="dy-mood-label">{m.label}</span>
                    </button>
                ))}
            </div>

            {mood && (
                <div className="dy-feel">
                    <span className="dy-feel-q">Name the feeling</span>
                    <div className="dy-chips">
                        {emotionList.map(e => (
                            <button key={e} type="button" className={`dy-chip ${emotions.includes(e) ? 'is-on' : ''}`} onClick={() => onChange({ emotions: toggle(emotions, e) })}>{e}</button>
                        ))}
                        {emotions.filter(e => !emotionList.includes(e)).map(e => (
                            <button key={e} type="button" className="dy-chip is-on" onClick={() => onChange({ emotions: toggle(emotions, e) })}>{e}</button>
                        ))}
                        <button type="button" className="dy-chip is-more" onClick={() => setShowAll(s => !s)}>{showAll ? 'Fewer' : 'More feelings'}</button>
                    </div>
                </div>
            )}

            <div className="dy-feel">
                <span className="dy-feel-q">What shaped today?</span>
                <div className="dy-chips">
                    {allTags.map(t => (
                        <button key={t} type="button" className={`dy-chip is-tag ${tags.includes(t) ? 'is-on' : ''}`} onClick={() => onChange({ tags: toggle(tags, t) })}>#{t}</button>
                    ))}
                    {allTagsOpen ? (
                        <span className="dy-newtag">
                            <input value={newTag} onChange={(e) => setNewTag(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } }} placeholder="own tag" maxLength={20} aria-label="Add your own tag" autoFocus />
                            <button type="button" onClick={addTag} aria-label="Add tag"><Plus size={12} /></button>
                        </span>
                    ) : (
                        <button type="button" className="dy-chip is-more" onClick={() => setAllTagsOpen(true)}>More tags</button>
                    )}
                </div>
            </div>
        </div>
    );
};

export default MoodBar;
