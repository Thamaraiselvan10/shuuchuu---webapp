import React from 'react';
import { resolveCategoryIcon } from '../data/categoryIcons';
import { categoryHue } from '../utils/taskInsights';
import './categoryIcon.css';
import { Emoji } from './icons/Emoji';

/** UI-4: the hue of a category (its own choice, else derived from its name). */
export const hueOfCategory = (category, name) => {
    if (category && Number.isFinite(category.hue)) return category.hue;
    return categoryHue(name ?? category?.name ?? '');
};

/**
 * The one category icon: a calm line icon in a rounded tile tinted with the category colour.
 * `value` is "lucide:Name" or an old emoji (still rendered). Pass `category` (or `name`) for the tint.
 * size: tile size in px (the glyph is about 52% of it).
 */
const CategoryIcon = ({ value, category, name, hue, size = 28, className = '', bare = false }) => {
    const v = value ?? category?.icon;
    const r = resolveCategoryIcon(v);
    const h = hue ?? hueOfCategory(category, name);
    const glyph = Math.round(size * 0.54);
    return (
        <span
            className={`ci-tile ${bare ? 'is-bare' : ''} ${className}`}
            style={{ '--ci-hue': h, '--ci-size': `${size}px` }}
            aria-hidden="true"
        >
            {r.Icon ? <r.Icon size={glyph} strokeWidth={1.9} /> : <span className="ci-emoji" style={{ fontSize: Math.round(size * 0.52) }}><Emoji e={r.emoji} /></span>}
        </span>
    );
};

export default CategoryIcon;
