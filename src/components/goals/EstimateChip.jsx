import React, { useState } from 'react';
import ActionMenu from '../ActionMenu';
import { ESTIMATE_PRESETS, formatEstimate } from '../tasks/EstimatePicker';

/**
 * GOAL-4: compact estimate control for a goal step. A chip that opens the shared ActionMenu
 * (checked preset, "Not sure", "Custom..."). Custom swaps the chip for a small minutes field.
 */
const EstimateChip = ({ value = 0, onChange }) => {
    const [custom, setCustom] = useState(false);
    const [text, setText] = useState('');
    const current = Number(value) || 0;
    const isPreset = ESTIMATE_PRESETS.some((p) => p.value === current);

    const commit = () => {
        const n = Math.round(Number(text) || 0);
        setCustom(false);
        if (n > 0 && n !== current) onChange(Math.min(n, 1440));
    };

    if (custom) {
        return (
            <input
                className="gl-mini-select has-value gl-mini-num"
                type="number"
                min="5"
                max="1440"
                step="5"
                value={text}
                autoFocus
                placeholder="min"
                aria-label="Estimated minutes"
                onChange={(e) => setText(e.target.value)}
                onBlur={commit}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') { e.preventDefault(); commit(); }
                    if (e.key === 'Escape') { e.stopPropagation(); setCustom(false); }
                }}
            />
        );
    }

    const items = [
        ...ESTIMATE_PRESETS.map((p) => ({ label: p.label, checked: current === p.value, onSelect: () => onChange(p.value) })),
        { label: current && !isPreset ? `Custom (${formatEstimate(current)})...` : 'Custom...', checked: Boolean(current) && !isPreset, onSelect: () => { setText(current ? String(current) : ''); setCustom(true); } },
        'divider',
        { label: 'Not sure', checked: !current, onSelect: () => onChange(0) },
    ];

    return (
        <ActionMenu
            items={items}
            label="Estimate: how long will this take?"
            triggerClassName={`gl-mini-select ${current ? 'has-value' : ''}`}
            triggerIcon={<span title="How long will this take?">{formatEstimate(current) || 'Est.'}</span>}
            align="left"
        />
    );
};

export default EstimateChip;
