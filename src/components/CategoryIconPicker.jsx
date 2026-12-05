import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { CATEGORY_ICONS, lucideValue } from '../data/categoryIcons';
import './categoryIcon.css';

const HUES = [4, 28, 48, 96, 150, 180, 210, 250, 285, 325];

/**
 * UI-4: icon grid with search and a colour row, for the new category dialog.
 * value: "lucide:Name" (or old emoji). hue: number or null (null = derived from the name).
 */
const CategoryIconPicker = ({ value, hue, onChange, onHueChange }) => {
    const [q, setQ] = useState('');
    const list = useMemo(() => {
        const s = q.trim().toLowerCase();
        if (!s) return CATEGORY_ICONS;
        return CATEGORY_ICONS.filter(i => `${i.label} ${i.name} ${i.tags}`.toLowerCase().includes(s));
    }, [q]);
    const tint = hue ?? 210;

    return (
        <div className="ci-picker">
            <label className="ci-search">
                <Search size={15} />
                <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search icons" aria-label="Search icons" />
            </label>
            <div className="ci-grid" role="radiogroup" aria-label="Icon" style={{ '--ci-hue': tint }}>
                {list.map(({ name, label, Icon }) => {
                    const on = value === lucideValue(name);
                    return (
                        <button key={name} type="button" role="radio" aria-checked={on} className={`ci-opt ${on ? 'is-on' : ''}`} title={label} aria-label={label} onClick={() => onChange(lucideValue(name))}>
                            <Icon size={20} strokeWidth={1.9} />
                        </button>
                    );
                })}
                {list.length === 0 && <p className="ci-none">No icon matches that.</p>}
            </div>
            <div className="ci-colors" role="radiogroup" aria-label="Colour">
                <button type="button" role="radio" aria-checked={hue == null} className={`ci-swatch is-auto ${hue == null ? 'is-on' : ''}`} title="Automatic" aria-label="Automatic colour" onClick={() => onHueChange(null)} />
                {HUES.map(h => (
                    <button key={h} type="button" role="radio" aria-checked={hue === h} className={`ci-swatch ${hue === h ? 'is-on' : ''}`} style={{ '--ci-hue': h }} aria-label={`Colour ${h}`} onClick={() => onHueChange(h)} />
                ))}
            </div>
        </div>
    );
};

export default CategoryIconPicker;
