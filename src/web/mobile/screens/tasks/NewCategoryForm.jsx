// WEB-ONLY. "New category" sheet body (name, icon, colour). Mirrors the desktop modal in src/pages/Tasks.jsx.
import React, { useState } from 'react';
import CategoryIcon from '../../../../components/CategoryIcon';
import CategoryIconPicker from '../../../../components/CategoryIconPicker';
import { DEFAULT_CATEGORY_ICON } from '../../../../data/categoryIcons';
import Field from '../../components/Field';

export default function NewCategoryForm({ first, onCreate, onCancel }) {
    const [draft, setDraft] = useState({ name: '', icon: DEFAULT_CATEGORY_ICON, hue: null });
    const ok = draft.name.trim().length > 0;
    return (
        <form className="mx-tk-newcat" onSubmit={(e) => { e.preventDefault(); if (ok) onCreate(draft); }}>
            {first && <p className="mx-tk-intro">Group your tasks the way you think about your life. You can add more categories any time.</p>}
            <Field label="Category name" value={draft.name} placeholder="e.g. Shopping" maxLength={40} autoFocus
                onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} />
            <div className="mx-tk-newcat-preview">
                <CategoryIcon value={draft.icon} name={draft.name || 'New'} hue={draft.hue ?? undefined} size={44} />
                <span>{draft.name.trim() || 'Your category'}</span>
            </div>
            <CategoryIconPicker value={draft.icon} hue={draft.hue}
                onChange={(icon) => setDraft((d) => ({ ...d, icon }))} onHueChange={(hue) => setDraft((d) => ({ ...d, hue }))} />
            <div className="mx-tk-newcat-foot">
                <button type="button" className="mx-btn mx-btn-ghost" onClick={onCancel}>Cancel</button>
                <button type="submit" className="mx-btn mx-btn-primary" disabled={!ok}>Add category</button>
            </div>
        </form>
    );
}
