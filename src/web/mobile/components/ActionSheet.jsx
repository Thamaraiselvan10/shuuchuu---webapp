// WEB-ONLY. Action sheet (replaces ActionMenu on phones). Promise based, history-backed (back closes it).
//   const { choose } = useActionSheet();
//   const picked = await choose({ title?, message?, cancelLabel = 'Cancel',
//                                 actions: [{ id?, label, icon?, danger?, disabled?, hidden?, onSelect? }] });
// Resolves with the chosen action (its onSelect has already run) or undefined when dismissed. Rows are 56px.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLayers } from '../hooks/useBackStack';
import { haptic } from '../lib/haptics';

const Ctx = createContext({ choose: async () => undefined });
export const useActionSheet = () => useContext(Ctx);

let seq = 0;

export function ActionSheetProvider({ children }) {
    const layers = useLayers();
    const layersRef = useRef(layers);
    layersRef.current = layers;
    const [items, setItems] = useState([]);
    const itemsRef = useRef([]);
    itemsRef.current = items;
    const queue = useRef([]);

    const finish = useCallback((id, picked, { fromPop = false } = {}) => {
        const it = itemsRef.current.find((i) => i.id === id);
        if (!it || it.closing) return;
        setItems((list) => list.map((i) => (i.id === id ? { ...i, closing: true } : i)));
        if (!fromPop) layersRef.current.remove(it.layerId);
        // Run the action only after the sheet's own history entry is gone. Otherwise that history -1 lands after
        // the action and undoes it (closes the modal it opened, reverts its navigation, swallows a chained sheet).
        const afterPop = (fn) => {
            if (fromPop) { setTimeout(fn, 0); return; }
            let done = false;
            const go = () => { if (done) return; done = true; window.removeEventListener('popstate', onPop); fn(); };
            const onPop = () => setTimeout(go, 0);
            window.addEventListener('popstate', onPop);
            setTimeout(go, 300); // fallback if no pop happens (entry already gone)
        };
        setTimeout(() => {
            setItems((list) => list.filter((i) => i.id !== id));
            it.resolve(picked);
            const nextOne = queue.current.shift();
            if (nextOne) nextOne();
        }, 230);
        if (picked?.onSelect) afterPop(() => picked.onSelect());
    }, []);

    const open = useCallback((opts, resolve) => {
        const id = ++seq;
        const layerId = layersRef.current.push({
            kind: 'action',
            close: ({ fromPop } = {}) => finish(id, undefined, { fromPop }),
            isOpen: () => itemsRef.current.some((i) => i.id === id && !i.closing),
        });
        setItems((list) => [...list, { id, layerId, opts, resolve, closing: false }]);
    }, [finish]);

    const choose = useCallback((opts) => new Promise((resolve) => {
        const run = () => open(opts, resolve);
        if (itemsRef.current.some((i) => !i.closing)) queue.current.push(run); else run();
    }), [open]);

    const value = useMemo(() => ({ choose }), [choose]);
    return (
        <Ctx.Provider value={value}>
            {children}
            {items.map((it) => <ActionSheetView key={it.id} item={it} onPick={(a) => finish(it.id, a)} onCancel={() => finish(it.id, undefined)} />)}
        </Ctx.Provider>
    );
}

function ActionSheetView({ item, onPick, onCancel }) {
    const { title, message, actions = [], cancelLabel = 'Cancel' } = item.opts;
    const list = actions.filter((a) => a && !a.hidden);
    const ref = useRef(null);
    const born = useRef(performance.now());
    // The finger that long-pressed to open this must not dismiss it on release.
    const backdrop = () => { if (performance.now() - born.current > 450) onCancel(); };
    useEffect(() => { ref.current?.focus(); }, []);
    return createPortal(
        <div className={`mx-as-root${item.closing ? ' is-closing' : ''}`}>
            <div className="mx-backdrop" onClick={backdrop} />
            <div
                className="mx-as" role="dialog" aria-modal="true" aria-label={title || 'Actions'} tabIndex={-1} ref={ref}
                onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onCancel(); } }}
            >
                <div className="mx-as-card">
                    {(title || message) && (
                        <div className="mx-as-head">
                            {title && <strong>{title}</strong>}
                            {message && <span>{message}</span>}
                        </div>
                    )}
                    <div className="mx-as-list" role="menu">
                        {list.map((a, i) => (
                            <button
                                key={a.id || `${a.label}-${i}`} type="button" role="menuitem"
                                className={`mx-as-item${a.danger ? ' is-danger' : ''}`}
                                disabled={a.disabled}
                                onClick={() => { if (performance.now() - born.current < 450) return; if (a.danger) haptic('commit'); onPick(a); }}
                            >
                                {a.icon ? <span className="mx-as-icon" aria-hidden="true">{a.icon}</span> : null}
                                <span className="mx-as-label">{a.label}</span>
                            </button>
                        ))}
                    </div>
                </div>
                <button type="button" className="mx-as-cancel" onClick={onCancel}>{cancelLabel}</button>
            </div>
        </div>,
        document.body,
    );
}
