// WEB-ONLY. Floating action button, 56px. Place inside a positioned parent (Screen does it for you via its `fab` prop).
//   <FAB icon label extended onClick hidden longPressActions={[{ label, icon, onSelect }]} />
// Hides itself when `hidden` (Screen passes scroll-down) and while the keyboard is open (CSS). Extended = label shown (empty lists only).
import React from 'react';
import { Plus } from '../../../components/icons';
import { useLongPress } from '../hooks/useLongPress';
import { useActionSheet } from './ActionSheet';

export default function FAB({ icon, label, extended = false, onClick, longPressActions, hidden = false, className = '' }) {
    const { choose } = useActionSheet();
    const has = longPressActions && longPressActions.length > 0;
    const lp = useLongPress(() => choose({ title: label, actions: longPressActions }), { disabled: !has });
    return (
        <button
            type="button" className={`mx-fab${extended ? ' is-extended' : ''}${hidden ? ' is-hidden' : ''} ${className}`.trim()}
            onClick={onClick} aria-label={label} tabIndex={hidden ? -1 : 0} {...(has ? lp : {})}
        >
            {icon || <Plus size={26} />}
            {extended && <span className="mx-fab-label">{label}</span>}
        </button>
    );
}
