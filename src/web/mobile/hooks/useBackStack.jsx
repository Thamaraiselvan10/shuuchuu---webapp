// WEB-ONLY. Layer manager: palette, sheets, action sheets and legacy Modal dialogs are "layers" that own a history entry.
//
//   push(layer)  -> id     layer = { kind, close({fromPop}), isOpen?() }  pushes a history entry (same URL, state.mxLayer = n)
//   remove(id)             the layer closed itself: its history entry is popped (deferred, so a navigation that follows wins)
//   closeTop()             what a hardware back press does to the top layer
//   count                  number of open layers
//
// Back (popstate) with a lower state.mxLayer closes the top layers (palette > sheet > modal, last opened first).
// A layer that stays open after close() (dirty form confirm) is re-pushed. Entries left behind when a layer closed
// and the app navigated on ("dead" entries) are skipped automatically with history -1 when you land on them.
// Brief: docs/ section 2.9 of the mobile UX spec.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

const LayersCtx = createContext(null);

const historyLayer = () => {
    try { return Number(window.history.state?.usr?.mxLayer) || 0; } catch { return 0; }
};

export function LayerProvider({ children }) {
    const navigate = useNavigate();
    const location = useLocation();
    const layers = useRef([]);
    const idSeq = useRef(0);
    const popPending = useRef(false);
    const popTimer = useRef(null);
    const loc = useRef(location);
    loc.current = location;
    const [count, setCount] = useState(0);
    const sync = () => setCount(layers.current.length);

    const here = () => ({ pathname: loc.current.pathname, search: loc.current.search, hash: loc.current.hash });

    const popOne = useCallback(() => {
        popPending.current = true;
        clearTimeout(popTimer.current);
        popTimer.current = setTimeout(() => { popPending.current = false; }, 700);
        navigate(-1);
    }, [navigate]);

    const reconcile = useCallback(() => {
        if (popPending.current) return;
        if (historyLayer() > layers.current.length) popOne();
    }, [popOne]);

    const push = useCallback((layer) => {
        const id = ++idSeq.current;
        layers.current.push({ ...layer, id });
        navigate(here(), { state: { ...(loc.current.state || {}), mxLayer: layers.current.length } });
        sync();
        return id;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [navigate]);

    const remove = useCallback((id) => {
        const i = layers.current.findIndex((l) => l.id === id);
        if (i < 0) return;
        layers.current.splice(i, 1);
        sync();
        // Deferred: if the caller navigates right after closing (palette item, sheet action) that navigation wins.
        setTimeout(reconcile, 0);
    }, [reconcile]);

    const closeTop = useCallback(() => {
        const top = layers.current[layers.current.length - 1];
        if (!top) return false;
        top.close?.({ fromPop: false });
        return true;
    }, []);

    const closeAll = useCallback(() => {
        [...layers.current].reverse().forEach((l) => l.close?.({ fromPop: false }));
    }, []);

    // History moved (back, forward, reload): bring layers and entries back in step.
    const handled = useRef(null);
    useEffect(() => {
        if (handled.current === location.key) return;
        handled.current = location.key;
        popPending.current = false;
        const st = Number(location.state?.mxLayer) || 0;
        if (st < layers.current.length) {
            const closing = [];
            while (layers.current.length > st) closing.push(layers.current.pop());
            sync();
            closing.forEach((l) => {
                l.close?.({ fromPop: true });
                // A layer that refuses to close (unsaved changes): put its history entry back.
                setTimeout(() => {
                    if (l.isOpen?.() && !layers.current.includes(l)) {
                        layers.current.push(l);
                        navigate(here(), { state: { ...(loc.current.state || {}), mxLayer: layers.current.length } });
                        sync();
                    }
                }, 260);
            });
        } else {
            reconcile();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [location.key]);

    useEffect(() => () => clearTimeout(popTimer.current), []);

    const value = useMemo(() => ({ push, remove, closeTop, closeAll, count }), [push, remove, closeTop, closeAll, count]);
    return <LayersCtx.Provider value={value}>{children}</LayersCtx.Provider>;
}

const NONE = { push: () => 0, remove: () => {}, closeTop: () => false, closeAll: () => {}, count: 0 };
export const useLayers = () => useContext(LayersCtx) || NONE;

/**
 * Declarative layer: while `active` is true there is a history entry; back calls onClose (set active false there).
 *   useLayer(open, { kind: 'sheet', onClose: () => setOpen(false) })
 */
export function useLayer(active, { kind = 'sheet', onClose, isOpen } = {}) {
    const layers = useLayers();
    const closeRef = useRef(onClose);
    closeRef.current = onClose;
    const openRef = useRef(isOpen);
    openRef.current = isOpen;
    // Default "still open?" answer is the live `active` value, so a layer that closed on Back is not re-pushed.
    const activeRef = useRef(active);
    activeRef.current = active;
    const idRef = useRef(0);
    useEffect(() => {
        if (!active) return undefined;
        const layer = { kind, close: (o) => closeRef.current?.(o), isOpen: () => (openRef.current ? openRef.current() : activeRef.current) };
        idRef.current = layers.push(layer);
        const id = idRef.current;
        return () => layers.remove(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [active, kind]);
}
