// WEB-ONLY. Bottom sheets, history-backed (Android back / edge swipe closes the top sheet first).
//
//   const { open, close, closeAll } = useSheet();
//   const id = open({
//     title, detents: ['auto'|'medium'|'large'|'full', ...],   // first = initial; drag the grabber to move between them
//     dismissible = true,      // false: no backdrop/drag/back dismiss (use a button that calls close)
//     dirty,                   // true: dismissing asks "Discard changes?" first
//     content: ({ close }) => <jsx/>,   // rendered as a component: hooks are fine
//     footer,                  // sticky bottom node (use BottomActionBar-style buttons), sits above the keyboard
//     onClose,
//   });
//   close(id?)  closes that sheet (top one without id) immediately, no dirty prompt.
//
// Declarative twin: <Sheet open onClose title detents footer dirty>...</Sheet>
// On tablets sheets render as a centered card (max 560px), same API.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from '../../../components/icons';
import { useLayers, useLayer } from '../hooks/useBackStack';
import { useConfirm } from '../../../context/ConfirmContext';

const Ctx = createContext({ open: () => 0, close: () => {}, closeAll: () => {} });
export const useSheet = () => useContext(Ctx);

let seq = 0;
const EXIT_MS = 240;

const detentPx = (d, vh, natural) => {
    if (d === 'medium') return Math.round(vh * 0.6);
    if (d === 'large') return Math.round(vh * 0.92);
    if (d === 'full') return vh;
    return natural; // auto
};

function useDiscardGuard(dirty) {
    const confirm = useConfirm();
    return useCallback(async () => {
        if (!dirty) return true;
        return confirm({ title: 'Discard changes?', body: 'What you entered here has not been saved.', tone: 'danger', confirmLabel: 'Discard', cancelLabel: 'Keep editing' });
    }, [dirty, confirm]);
}

/** The presentational sheet: backdrop, panel, grabber, title row, scroll body, sticky footer, drag between detents. */
export function SheetFrame({
    title, detents = ['auto'], dismissible = true, footer, closing = false, onDismiss, children, className = '', hideHeader = false, headerRight, label,
}) {
    const panel = useRef(null);
    const body = useRef(null);
    const drag = useRef(null);
    const born = useRef(performance.now());
    const [idx, setIdx] = useState(0);
    const first = detents[0] || 'auto';
    const current = detents[Math.min(idx, detents.length - 1)] || 'auto';
    const isFull = current === 'full';

    useEffect(() => {
        const el = panel.current;
        if (el) { const prev = document.activeElement; el.focus({ preventScroll: true }); return () => { if (prev && document.contains(prev) && prev.focus) prev.focus({ preventScroll: true }); }; }
        return undefined;
    }, []);

    const vh = () => window.innerHeight;
    const natural = () => {
        const el = panel.current;
        if (!el) return 300;
        const h = el.style.height; el.style.height = 'auto';
        const px = Math.min(el.offsetHeight, Math.round(vh() * 0.92));
        el.style.height = h;
        return px;
    };
    const targets = () => {
        const nat = natural();
        return detents.map((d) => detentPx(d, vh(), nat));
    };

    const onDown = (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (e.target.closest('button')) return;
        const el = panel.current;
        if (!el) return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        const t = targets();
        drag.current = { y: e.clientY, h: el.offsetHeight, t, min: Math.min(...t), max: Math.max(...t), lastY: e.clientY, lastT: performance.now(), v: 0, moved: false, id: e.pointerId };
        el.style.transition = 'none';
    };
    const onMove = (e) => {
        const d = drag.current;
        if (!d || e.pointerId !== d.id) return;
        const dy = e.clientY - d.y;
        if (Math.abs(dy) > 3) d.moved = true;
        const el = panel.current;
        let h = d.h - dy;
        let ty = 0;
        if (h > d.max) h = d.max + (h - d.max) * 0.15;
        if (h < d.min) {
            ty = dismissible ? d.min - h : (d.min - h) * 0.2;
            h = d.min;
        }
        el.style.height = `${h}px`;
        el.style.transform = ty ? `translateY(${ty}px)` : '';
        const now = performance.now();
        const dt = now - d.lastT;
        if (dt > 0) d.v = (e.clientY - d.lastY) / dt;
        d.lastY = e.clientY; d.lastT = now; d.ty = ty; d.h2 = h;
    };
    const onUp = () => {
        const d = drag.current;
        drag.current = null;
        const el = panel.current;
        if (!d || !el) return;
        el.style.transition = 'height 240ms cubic-bezier(0.32,0.72,0,1), transform 240ms cubic-bezier(0.32,0.72,0,1)';
        const ty = d.ty || 0;
        if (dismissible && (ty > 90 || (d.v > 0.7 && ty > 8) || (d.v > 1.1 && d.moved))) {
            onDismiss?.();
            return;
        }
        el.style.transform = '';
        const proj = (d.h2 ?? d.h) - d.v * 160;
        let best = 0;
        d.t.forEach((px, i) => { if (Math.abs(px - proj) < Math.abs(d.t[best] - proj)) best = i; });
        setIdx(best);
        el.style.height = detents[best] === 'auto' ? '' : `${d.t[best]}px`;
        if (detents[best] === 'auto') el.style.height = '';
        setTimeout(() => { if (panel.current) panel.current.style.transition = ''; }, 260);
    };

    const cls = `mx-sheet d-${current}${isFull ? ' is-full' : ''} ${className}`.trim();
    return createPortal(
        <div className={`mx-sheet-root${closing ? ' is-closing' : ''}`}>
            <div className="mx-backdrop" onClick={() => { if (dismissible && performance.now() - born.current > 450) onDismiss?.(); }} />
            <div
                ref={panel} className={cls} role="dialog" aria-modal="true" aria-label={label || title || 'Sheet'} tabIndex={-1}
                data-detents={detents.join(',')}
                onKeyDown={(e) => { if (e.key === 'Escape' && dismissible) { e.stopPropagation(); onDismiss?.(); } }}
            >
                <div className="mx-sheet-grab" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
                    <span className="mx-sheet-handle" aria-hidden="true" />
                    {!hideHeader && (title || dismissible) && (
                        <div className="mx-sheet-head">
                            <h2 className="mx-sheet-title">{title}</h2>
                            {headerRight}
                            {dismissible && (
                                <button type="button" className="mx-iconbtn mx-sheet-x" aria-label="Close" onClick={() => onDismiss?.()}><X size={20} /></button>
                            )}
                        </div>
                    )}
                </div>
                <div className="mx-sheet-body" ref={body}>{children}</div>
                {footer ? <div className="mx-sheet-foot">{footer}</div> : null}
            </div>
        </div>,
        document.body,
    );
}

function ContentRunner({ content, close }) {
    if (typeof content === 'function') return content({ close });
    return content ?? null;
}

export function SheetProvider({ children }) {
    const layers = useLayers();
    const layersRef = useRef(layers);
    layersRef.current = layers;
    const [items, setItems] = useState([]);
    const itemsRef = useRef([]);
    itemsRef.current = items;
    const confirm = useConfirm();
    const confirmRef = useRef(confirm);
    confirmRef.current = confirm;

    const finalize = useCallback((id, { fromPop = false } = {}) => {
        const it = itemsRef.current.find((i) => i.id === id);
        if (!it || it.closing) return;
        setItems((list) => list.map((i) => (i.id === id ? { ...i, closing: true } : i)));
        if (!fromPop) layersRef.current.remove(it.layerId);
        setTimeout(() => {
            setItems((list) => list.filter((i) => i.id !== id));
            it.opts.onClose?.();
        }, EXIT_MS);
    }, []);

    // Dismiss gestures (backdrop, drag, X, Escape, back): honour `dismissible` and `dirty`.
    const requestClose = useCallback(async (id, { fromPop = false } = {}) => {
        const it = itemsRef.current.find((i) => i.id === id);
        if (!it || it.closing) return;
        if (it.opts.dismissible === false) return;
        if (it.opts.dirty) {
            const ok = await confirmRef.current({ title: 'Discard changes?', body: 'What you entered here has not been saved.', tone: 'danger', confirmLabel: 'Discard', cancelLabel: 'Keep editing' });
            if (!ok) return;
            // The history entry may already have been re-pushed while the question was open.
            finalize(id, { fromPop: false });
            return;
        }
        finalize(id, { fromPop });
    }, [finalize]);

    const open = useCallback((opts) => {
        const id = ++seq;
        const layerId = layersRef.current.push({
            kind: 'sheet',
            close: ({ fromPop } = {}) => requestClose(id, { fromPop }),
            isOpen: () => itemsRef.current.some((i) => i.id === id && !i.closing),
        });
        setItems((list) => [...list, { id, layerId, opts, closing: false }]);
        return id;
    }, [requestClose]);

    const close = useCallback((id) => {
        const list = itemsRef.current.filter((i) => !i.closing);
        const target = id != null ? list.find((i) => i.id === id) : list[list.length - 1];
        if (target) finalize(target.id);
    }, [finalize]);

    const closeAll = useCallback(() => {
        [...itemsRef.current].reverse().forEach((i) => finalize(i.id));
    }, [finalize]);

    const api = useMemo(() => ({ open, close, closeAll }), [open, close, closeAll]);
    return (
        <Ctx.Provider value={api}>
            {children}
            {items.map((it) => {
                const o = it.opts;
                return (
                    <SheetFrame
                        key={it.id} title={o.title} detents={o.detents || ['auto']} dismissible={o.dismissible !== false}
                        footer={typeof o.footer === 'function' ? o.footer({ close: () => close(it.id) }) : o.footer}
                        closing={it.closing} className={o.className} hideHeader={o.hideHeader} headerRight={o.headerRight} label={o.label}
                        onDismiss={() => requestClose(it.id)}
                    >
                        <ContentRunner content={o.content} close={() => close(it.id)} />
                    </SheetFrame>
                );
            })}
        </Ctx.Provider>
    );
}

/** Declarative sheet: <Sheet open onClose title detents footer dirty>content</Sheet> (history-backed too). */
export function Sheet({ open, onClose, dirty = false, dismissible = true, children, ...frame }) {
    const [present, setPresent] = useState(open);
    const [closing, setClosing] = useState(false);
    const openRef = useRef(open);
    openRef.current = open;
    const guard = useDiscardGuard(dirty);
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    useEffect(() => {
        if (open) { setPresent(true); setClosing(false); return undefined; }
        if (!present) return undefined;
        setClosing(true);
        const t = setTimeout(() => { setPresent(false); setClosing(false); }, EXIT_MS);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const request = useCallback(async () => {
        if (!dismissible) return;
        if (!(await guard())) return;
        onCloseRef.current?.();
    }, [dismissible, guard]);

    useLayer(open, { kind: 'sheet', onClose: request, isOpen: () => openRef.current });
    if (!present) return null;
    return <SheetFrame {...frame} dismissible={dismissible} closing={closing} onDismiss={request}>{children}</SheetFrame>;
}
