// WEB-ONLY. Customize Today: show / hide and reorder the cards. Same settings as the desktop edit mode
// (settings.dashboardWidgets, settings.dashboardOrder), so the two stay in step.
import React from 'react';
import { useSettings } from '../../../../context/SettingsContext';
import { CARDS, normalizeOrder } from '../../../../utils/dashboardInsights';
import ReorderList from '../../components/ReorderList';

function Switch({ checked, onChange, label }) {
    return (
        <label className="mx-td-switch">
            <input type="checkbox" role="switch" checked={checked} onChange={onChange} aria-label={label} />
            <span aria-hidden="true" />
        </label>
    );
}

export default function CustomizeSheet() {
    const { settings, updateSettings } = useSettings();
    const widgets = settings.dashboardWidgets || {};
    const order = normalizeOrder(settings.dashboardOrder);
    const label = (id) => CARDS.find((c) => c.id === id)?.label || id;
    const toggle = (id) => updateSettings({ dashboardWidgets: { ...widgets, [id]: widgets[id] === false } });
    return (
        <div className="mx-td-custom">
            <p className="mx-td-hint">Drag the handle to reorder, or switch a card off. Changes save right away.</p>
            <div className="mx-td-customrow is-fixed">
                <span className="mx-td-customname">Day timeline</span>
                <Switch checked={widgets.dayStrip !== false} onChange={() => toggle('dayStrip')} label="Show the day timeline" />
            </div>
            <ReorderList items={order} getId={(id) => id} handle="grip" onReorder={(next) => updateSettings({ dashboardOrder: normalizeOrder(next) })}
                renderItem={(id, { handle, dragging }) => (
                    <div className={`mx-td-customrow${dragging ? ' is-dragging' : ''}`}>
                        {handle}
                        <span className="mx-td-customname">{label(id)}</span>
                        <Switch checked={widgets[id] !== false} onChange={() => toggle(id)} label={`Show ${label(id)}`} />
                    </div>
                )} />
        </div>
    );
}
