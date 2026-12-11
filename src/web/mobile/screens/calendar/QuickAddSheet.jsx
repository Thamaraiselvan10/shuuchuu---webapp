// WEB-ONLY. Quick add ("Call mom Fri 7:30pm") as a keyboard-friendly sheet: type, see the parsed preview, Add.
import React from 'react';
import { CornerDownLeft } from '../../../../components/icons';
import { Sheet } from '../../components/Sheet';
import Segmented from '../../components/Segmented';
import { describeParsed } from '../../../../utils/calendarInsights';

export default function QuickAddSheet({ open, onClose, m, onNeedsDate }) {
    const { quick, setQuick, quickKind, setQuickKind, now } = m;
    const parsed = quick.trim() ? m.parseQuickAdd(quick, now) : null;
    const submit = async () => {
        const r = await m.submitQuick();
        if (r?.openCreate) { onClose(); setTimeout(() => onNeedsDate(r.openCreate), 160); return; }
        if (quick.trim() && parsed?.title) onClose();
    };
    return (
        <Sheet
            open={open} onClose={onClose} title="Quick add" detents={['auto']}
            footer={(
                <button type="button" className="mx-btn mx-btn-primary" disabled={!parsed?.title} onClick={submit}>
                    <CornerDownLeft size={18} /> Add {quickKind === 'event' ? 'event' : 'task'}
                </button>
            )}
        >
            <div className="mx-cal-quick">
                <Segmented value={quickKind} onChange={setQuickKind} aria-label="Quick add type" options={[{ value: 'event', label: 'Event' }, { value: 'task', label: 'Task' }]} />
                <input
                    className="gl-input mx-cal-quick-input" value={quick} onChange={(e) => setQuick(e.target.value)} autoFocus enterKeyHint="done"
                    onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
                    placeholder={quickKind === 'event' ? 'Call mom Fri 7:30pm' : 'Write report tomorrow 10am for 1h'}
                    aria-label="Quick add"
                />
                <p className="mx-cal-quick-preview" aria-live="polite">
                    {parsed?.title ? <><strong>{parsed.title}</strong> · {describeParsed(parsed)}</> : 'Type a title and when, in plain words.'}
                </p>
            </div>
        </Sheet>
    );
}
