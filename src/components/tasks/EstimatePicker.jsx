import React from 'react';
import { Hourglass } from 'lucide-react';

export const ESTIMATE_OPTIONS = [
    { label: '15m', value: 15 },
    { label: '30m', value: 30 },
    { label: '45m', value: 45 },
    { label: '1h', value: 60 },
    { label: '2h', value: 120 },
    { label: 'Custom', value: 'custom' },
    { label: 'Not sure', value: 0 },
];

/** GOAL-4: presets for the compact estimate menu on goal steps (same labels as above, plus 4h and a day). */
export const ESTIMATE_PRESETS = [
    { label: '15m', value: 15 },
    { label: '30m', value: 30 },
    { label: '45m', value: 45 },
    { label: '1h', value: 60 },
    { label: '2h', value: 120 },
    { label: '4h', value: 240 },
    { label: '1 day', value: 480 },
];

/** 90 -> "1h 30m", 480 -> "1 day", 0 -> "". */
export const formatEstimate = (m) => {
    const n = Number(m) || 0;
    if (n <= 0) return '';
    const preset = ESTIMATE_PRESETS.find((p) => p.value === n);
    if (preset) return preset.label;
    const h = Math.floor(n / 60);
    const r = n % 60;
    return h ? (r ? `${h}h ${r}m` : `${h}h`) : `${r}m`;
};

/**
 * "How long will this take?" asked on every new task (planning fallacy).
 * `choice` is null until the user picks; a number of minutes, 'custom', or 0 for "Not sure".
 */
const EstimatePicker = ({ choice, customMinutes, onChoose, onCustomChange, showHint }) => (
    <div className={`tk-estimate ${showHint ? 'needs-answer' : ''}`}>
        <div className="tk-estimate-label">
            <Hourglass size={14} /> How long will this take?
        </div>
        <div className="tk-chips" role="radiogroup" aria-label="Estimated time">
            {ESTIMATE_OPTIONS.map((opt) => (
                <button
                    key={opt.label}
                    type="button"
                    role="radio"
                    aria-checked={choice === opt.value}
                    className={`tk-chip ${choice === opt.value ? 'is-selected' : ''} ${opt.value === 0 ? 'is-quiet' : ''}`}
                    onClick={() => onChoose(opt.value)}
                >
                    {opt.label}
                </button>
            ))}
            {choice === 'custom' && (
                <label className="tk-estimate-custom">
                    <input
                        type="number"
                        min="5"
                        max="1440"
                        step="5"
                        value={customMinutes}
                        onChange={(e) => onCustomChange(e.target.value)}
                        aria-label="Estimated minutes"
                        autoFocus
                    />
                    min
                </label>
            )}
        </div>
        {showHint && (
            <p className="tk-estimate-hint" role="status">
                A rough guess is fine. It helps plan a realistic day.
            </p>
        )}
    </div>
);

export const resolveEstimate = (choice, customMinutes) => {
    if (choice === 'custom') return Math.max(0, Math.round(Number(customMinutes) || 0));
    return typeof choice === 'number' ? choice : 0;
};

export default EstimatePicker;
