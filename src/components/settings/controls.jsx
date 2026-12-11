import React, { useEffect, useMemo, useState } from 'react';
import { Check, Upload, Trash2, Music, Waves, KeyRound, Headphones } from 'lucide-react';
import { ACCENTS, readable, isHex } from '../../data/themes';
import { play as playSound } from '../../services/sound';
import { trackGroups, isBuiltinId } from '../../utils/focusMusic';

/* Small, reusable setting controls (Settings page). Prefix: st-. */

/** SET-9: the one "Saved" tick, shown next to a row for ~1.5 s after a change. Fades; instant under reduced motion (CSS). */
export const SavedTick = () => (
    <span className="st-tick" role="status"><Check size={12} strokeWidth={3} aria-hidden="true" /> Saved</span>
);

export const Switch = ({ checked, onChange, label, disabled }) => (
    <label className={`st-switch ${disabled ? 'is-disabled' : ''}`}>
        <input type="checkbox" checked={Boolean(checked)} disabled={disabled} onChange={(e) => { playSound('click'); onChange(e.target.checked); }} aria-label={label} />
        <span />
    </label>
);

export const Segmented = ({ value, options, onChange, label, disabled }) => (
    <div className="gl-seg st-seg" role="radiogroup" aria-label={label}>
        {options.map(o => (
            <button key={String(o.value)} type="button" role="radio" aria-checked={value === o.value} disabled={disabled}
                className={`gl-seg-btn ${value === o.value ? 'is-on' : ''}`} onClick={() => onChange(o.value)}>{o.label}</button>
        ))}
    </div>
);

export const Select = ({ value, options, onChange, label, disabled }) => (
    <select className="gl-input st-select" value={value} disabled={disabled} aria-label={label} onChange={(e) => onChange(e.target.value)}>
        {options.map(o => <option key={String(o.value)} value={o.value}>{o.label}</option>)}
    </select>
);

export const NumberField = ({ value, min = 1, max = 999, step = 1, suffix, onChange, label }) => (
    <span className="st-number">
        <input className="gl-input" type="number" min={min} max={max} step={step} value={value} aria-label={label}
            onChange={(e) => { const n = parseInt(e.target.value, 10); if (!Number.isNaN(n)) onChange(Math.max(min, Math.min(max, n))); }} />
        {suffix && <span>{suffix}</span>}
    </span>
);

export const TimeField = ({ value, onChange, label, disabled }) => (
    <input className="gl-input st-time" type="time" step={900} value={value} disabled={disabled} aria-label={label} onChange={(e) => e.target.value && onChange(e.target.value)} />
);

/** Several on/off choices in one row, as toggle chips. items: [{ key, label }] */
export const ChipToggles = ({ items, values, onToggle }) => (
    <div className="st-chips">
        {items.map(i => (
            <button key={i.key} type="button" className={`gl-chip ${values[i.key] !== false ? 'is-on' : ''}`} aria-pressed={values[i.key] !== false} onClick={() => onToggle(i.key, values[i.key] === false)}>
                {i.label}
            </button>
        ))}
    </div>
);

/* ---------- Accent picker ---------- */

export const AccentPicker = ({ accent, customAccent, onPick }) => {
    const [hex, setHex] = useState(customAccent);
    useEffect(() => setHex(customAccent), [customAccent]);
    const fixed = useMemo(() => (isHex(hex) ? readable(hex) : { hex: customAccent, adjusted: false }), [hex, customAccent]);

    return (
        <div className="st-accent">
            <div className="st-accent-grid" role="radiogroup" aria-label="Accent theme">
                {ACCENTS.map(a => (
                    <button key={a.id} type="button" role="radio" aria-checked={accent === a.id} className={`st-theme ${accent === a.id ? 'is-on' : ''}`} onClick={() => onPick(a.id)} title={a.vibe}>
                        <span className="st-theme-swatch" style={{ background: `linear-gradient(135deg, ${a.primary} 0 60%, ${a.secondary} 60% 100%)` }}>
                            {accent === a.id && <Check size={15} strokeWidth={3} />}
                        </span>
                        <span className="st-theme-name">{a.name}</span>
                        <span className="st-theme-vibe">{a.vibe}</span>
                    </button>
                ))}
                <div className={`st-theme st-theme-custom ${accent === 'custom' ? 'is-on' : ''}`}>
                    <span className="st-theme-swatch" style={{ background: accent === 'custom' ? fixed.hex : 'conic-gradient(#e0507a, #f0b44c, #3ecf8e, #4988c4, #8b72e8, #e0507a)' }}>
                        {accent === 'custom' && <Check size={15} strokeWidth={3} />}
                    </span>
                    <span className="st-theme-name">Your own color</span>
                    <span className="st-custom-fields">
                        <input type="color" value={isHex(hex) ? hex : '#4988c4'} aria-label="Pick a color" onChange={(e) => { setHex(e.target.value); onPick('custom', e.target.value); }} />
                        <input className="gl-input" value={hex} maxLength={7} aria-label="Hex color" spellCheck={false}
                            onChange={(e) => { const v = e.target.value.startsWith('#') ? e.target.value : `#${e.target.value}`; setHex(v); if (isHex(v)) onPick('custom', v); }} />
                    </span>
                    {accent === 'custom' && fixed.adjusted && <span className="st-theme-vibe">Adjusted a little so text stays readable.</span>}
                </div>
                <div className="st-theme st-theme-soon" aria-disabled="true">
                    <span className="st-theme-swatch">+</span>
                    <span className="st-theme-name">More themes <span className="gl-soon">Soon</span></span>
                    <span className="st-theme-vibe">Full looks with their own backgrounds and sounds.</span>
                </div>
            </div>
            <div className="st-preview" aria-label="Preview of your accent">
                <span className="st-preview-btn">Start focus</span>
                <span className="st-preview-bar"><span /></span>
                <span className="st-preview-chip">Habit done</span>
                <span className="st-preview-link">A link looks like this</span>
            </div>
        </div>
    );
};

/* ---------- Key recorder (shortcuts) ---------- */

const NAMES = { ' ': 'Space', Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
export const comboLabel = (s) => [s.ctrl && 'Ctrl', s.alt && 'Alt', s.shift && 'Shift', s.meta && 'Meta', NAMES[s.key] || (s.key.length === 1 ? s.key.toUpperCase() : s.key)].filter(Boolean);
export const sameCombo = (a, b) => a.key.toLowerCase() === b.key.toLowerCase() && !!a.ctrl === !!b.ctrl && !!a.alt === !!b.alt && !!a.shift === !!b.shift && !!a.meta === !!b.meta;

/** Press-a-shortcut button. onRecord(combo) returns an error string or null. */
export const KeyRecorder = ({ combo, onRecord, label }) => {
    const [listening, setListening] = useState(false);
    const [error, setError] = useState('');
    useEffect(() => {
        if (!listening) return undefined;
        const onKey = (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (e.key === 'Escape' && !e.ctrlKey && !e.altKey) { setListening(false); setError(''); return; }
            if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
            if (!e.ctrlKey && !e.altKey && !e.metaKey) { setError('Hold Ctrl or Alt with the key.'); return; }
            const next = { key: e.key, ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey, meta: e.metaKey };
            const err = onRecord(next);
            if (err) { setError(err); return; }
            setError('');
            setListening(false);
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [listening, onRecord]);

    return (
        <span className="st-keyrec">
            <button type="button" className={`st-keys ${listening ? 'is-listening' : ''}`} onClick={() => { setError(''); setListening(true); }} aria-label={`${label}: change shortcut`}>
                {listening ? 'Press the new keys…' : comboLabel(combo).map((k, i) => <kbd key={i}>{k}</kbd>)}
            </button>
            {listening && <button type="button" className="tk-btn tk-btn-quiet" onClick={() => { setListening(false); setError(''); }}>Cancel</button>}
            {error && <span className="st-keyerr" role="alert">{error}</span>}
        </span>
    );
};

/* ---------- Focus music ---------- */

export const MusicBlock = ({ playlist = [], current, onPick, onAdd, onRemove, notify }) => {
    const upload = (e) => {
        const file = e.target.files[0];
        e.target.value = '';
        if (!file) return;
        if (file.size > 5 * 1024 * 1024) { notify('That file is over 5 MB. Choose a smaller MP3.', 'error'); return; }
        const reader = new FileReader();
        reader.onload = (ev) => onAdd({ id: Date.now().toString(), name: file.name.replace(/\.[^/.]+$/, ''), src: ev.target.result, type: 'file' });
        reader.readAsDataURL(file);
    };
    return (
        <div className="st-music">
            <label className="tk-btn tk-btn-soft">
                <input type="file" accept="audio/mp3,audio/mpeg" onChange={upload} hidden />
                <Upload size={14} /> Add an MP3 <span className="st-hint">(up to 5 MB)</span>
            </label>
            <ul className="st-tracks" role="radiogroup" aria-label="Focus sound">
                {trackGroups(playlist).map(g => (
                    <React.Fragment key={g.key}>
                        <li role="presentation" className="st-track-group">
                            {g.key === 'lofi' ? <Headphones size={13} aria-hidden="true" /> : g.key === 'ambient' ? <Waves size={13} aria-hidden="true" /> : <Music size={13} aria-hidden="true" />}
                            {g.label}
                        </li>
                        {g.tracks.map(t => {
                            const builtin = isBuiltinId(t.id);
                            const Icon = g.key === 'lofi' ? Headphones : builtin ? Waves : Music;
                            return (
                                <li key={t.id}>
                                    <button type="button" role="radio" aria-checked={current?.id === t.id} className="st-track-pick" onClick={() => onPick(t)}>
                                        <Icon size={14} aria-hidden="true" />
                                        <span className="st-track-name">{t.name}</span>
                                        {builtin && <span className="st-track-blurb">{t.blurb}</span>}
                                    </button>
                                    <em>{builtin ? 'Built-in' : 'Yours'}</em>
                                    {!builtin && <button type="button" className="tk-icon-btn" onClick={() => onRemove(t.id)} aria-label={`Remove ${t.name}`}><Trash2 size={14} /></button>}
                                </li>
                            );
                        })}
                    </React.Fragment>
                ))}
            </ul>
        </div>
    );
};

export const Hotkey = ({ children }) => <span className="st-hotkey"><KeyRound size={13} />{children}</span>;
