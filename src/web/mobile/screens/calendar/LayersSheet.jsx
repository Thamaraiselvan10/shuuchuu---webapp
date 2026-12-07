// WEB-ONLY. "Show on calendar" layers + working hours (settings.calendar), the phone twin of the desktop Show popover.
import React from 'react';
import { Sheet } from '../../components/Sheet';
import { LAYERS } from './useCalendarModel';

export default function LayersSheet({ open, onClose, layers, cal, setLayer, setWorkHours }) {
    return (
        <Sheet open={open} onClose={onClose} title="Show on calendar" detents={['auto']}>
            <div className="mx-cal-layers">
                <ul className="mx-cal-switches">
                    {LAYERS.map((l) => {
                        const on = layers[l.id] !== false;
                        return (
                            <li key={l.id}>
                                <button type="button" role="switch" aria-checked={on} className={`mx-cal-switch${on ? ' is-on' : ''}`} onClick={() => setLayer(l.id, !on)}>
                                    <span>{l.label}</span>
                                    <i aria-hidden="true" />
                                </button>
                            </li>
                        );
                    })}
                </ul>
                <h3 className="mx-cal-sub">Working hours</h3>
                <div className="mx-cal-hours">
                    <label><span>Starts</span><input type="time" className="gl-input" step={900} value={cal.workStart} onChange={(e) => setWorkHours({ workStart: e.target.value })} aria-label="Work starts" /></label>
                    <label><span>Ends</span><input type="time" className="gl-input" step={900} value={cal.workEnd} onChange={(e) => setWorkHours({ workEnd: e.target.value })} aria-label="Work ends" /></label>
                </div>
                <p className="gl-hint">Load bars and Find a time use these hours.</p>
            </div>
        </Sheet>
    );
}
