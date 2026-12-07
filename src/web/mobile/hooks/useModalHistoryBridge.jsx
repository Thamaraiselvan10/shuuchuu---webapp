// WEB-ONLY. ModalHistoryBridge: legacy Modal.jsx dialogs become history layers, so Android back / edge swipe closes the dialog first.
// A MutationObserver on <body> sees `.modal-overlay` appear (push a layer) and disappear (pop it). On back it dispatches Escape (Modal closes
// its top dialog on Escape); if the dialog survives (dirty-form confirm) the layer manager puts the history entry back.
// Also: on touch devices, dragging the dialog's header down dismisses it like a sheet.
import { useEffect, useRef } from 'react';
import { useLayers } from './useBackStack';

const esc = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));

function attachDrag(overlay) {
    const dlg = overlay.querySelector('.modal-content');
    if (!dlg) return;
    let d = null;
    dlg.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' || document.body.dataset.device !== 'phone') return;
        const r = dlg.getBoundingClientRect();
        if (e.clientY - r.top > 56 || e.target.closest('button')) return;
        d = { y: e.clientY, id: e.pointerId, t: performance.now(), dy: 0 };
        dlg.setPointerCapture?.(e.pointerId);
        dlg.style.transition = 'none';
    });
    dlg.addEventListener('pointermove', (e) => {
        if (!d || e.pointerId !== d.id) return;
        d.dy = Math.max(0, e.clientY - d.y);
        dlg.style.transform = `translateY(${d.dy}px)`;
    });
    const end = () => {
        if (!d) return;
        const { dy, t } = d; d = null;
        dlg.style.transition = 'transform 220ms cubic-bezier(0.32,0.72,0,1)';
        const fast = dy / Math.max(1, performance.now() - t) > 0.7;
        if (dy > 110 || (fast && dy > 20)) { dlg.style.transform = 'translateY(100%)'; setTimeout(esc, 120); setTimeout(() => { dlg.style.transform = ''; dlg.style.transition = ''; }, 400); }
        else { dlg.style.transform = ''; }
    };
    dlg.addEventListener('pointerup', end);
    dlg.addEventListener('pointercancel', end);
}

export default function ModalHistoryBridge() {
    const layers = useLayers();
    const ref = useRef(layers);
    ref.current = layers;
    useEffect(() => {
        const entries = new Map();
        const add = (el) => {
            if (entries.has(el)) return;
            const id = ref.current.push({ kind: 'modal', close: () => esc(), isOpen: () => document.body.contains(el) });
            entries.set(el, id);
            attachDrag(el);
        };
        const drop = (el) => {
            const id = entries.get(el);
            if (id == null) return;
            entries.delete(el);
            ref.current.remove(id);
        };
        const isModal = (n) => n.nodeType === 1 && n.classList.contains('modal-overlay');
        document.querySelectorAll('.modal-overlay').forEach(add);
        const mo = new MutationObserver((records) => {
            records.forEach((r) => {
                r.addedNodes.forEach((n) => { if (isModal(n)) add(n); });
                r.removedNodes.forEach((n) => { if (isModal(n)) drop(n); });
            });
        });
        mo.observe(document.body, { childList: true });
        return () => { mo.disconnect(); entries.forEach((id) => ref.current.remove(id)); entries.clear(); };
    }, []);
    return null;
}
