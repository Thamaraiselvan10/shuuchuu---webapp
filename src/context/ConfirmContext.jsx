import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import ConfirmDialog from '../components/ConfirmDialog';

/*
 * useConfirm() (UI-1). Resolves true when the person confirms, false for Cancel, Esc,
 * the backdrop, or the alternative button (whose own onSelect runs first).
 *
 *   const confirm = useConfirm();
 *   const ok = await confirm({ title, body, tone: 'danger', confirmLabel, cancelLabel, alternative, typeToConfirm });
 *
 * Costly actions only. Small, reversible ones use deleteWithUndo (utils/undo.js).
 * Never window.confirm.
 */

const ConfirmContext = createContext(null);

export const useConfirm = () => {
    const confirm = useContext(ConfirmContext);
    if (!confirm) throw new Error('useConfirm must be used within a ConfirmProvider');
    return confirm;
};

export const ConfirmProvider = ({ children }) => {
    const [current, setCurrent] = useState(null); // { options, resolve }
    const queue = useRef([]);

    const next = useCallback(() => {
        // Keep a dialog that was opened right after the last one closed (a follow-up question); otherwise show the next waiting one.
        setCurrent(prev => prev || queue.current.shift() || null);
    }, []);

    const confirm = useCallback((options) => new Promise((resolve) => {
        const item = { options, resolve };
        setCurrent(prev => {
            if (prev) { queue.current.push(item); return prev; }
            return item;
        });
    }), []);

    const finish = useCallback((value) => {
        setCurrent(prev => {
            prev?.resolve(value);
            return null;
        });
        // Show the next waiting dialog (if any) after this one has closed.
        setTimeout(next, 0);
    }, [next]);

    return (
        <ConfirmContext.Provider value={confirm}>
            {children}
            {current && <ConfirmDialog key={current.options.title} options={current.options} onResult={finish} />}
        </ConfirmContext.Provider>
    );
};
