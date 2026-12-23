import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal, Check } from './icons';
import './actionMenu.css';

/**
 * Shared action menu (UI-2). Brief: docs/phase-one/briefs/menus.md
 *
 * Two ways to use it:
 *   <ActionMenu items label />                      its own "..." button (uncontrolled; optional triggerTitle, disabled)
 *   <ActionMenu items anchor={{ x, y }} onClose />  open at a point (right-click)
 *   <ActionMenu items anchor={{ rect }} onClose />  open beside a rect (a "..." button elsewhere)
 *
 * Item: { label, icon, onSelect, danger?, hidden?, disabled?, hint?, checked? }
 *       'divider'
 *       { type: 'segmented', label, options: [{ value, label, color }], value, onChange }
 */

const MARGIN = 8;
const GAP = 4;

/** Drop hidden items, then dividers that lead, trail or repeat. */
const normalize = (items) => {
    const out = [];
    for (const it of items) {
        if (!it || it.hidden) continue;
        if (it === 'divider') {
            if (out.length === 0 || out[out.length - 1] === 'divider') continue;
        }
        out.push(it);
    }
    while (out.length && out[out.length - 1] === 'divider') out.pop();
    return out;
};

const ActionMenu = ({
    items,
    label = 'More actions',
    anchor = null,
    onClose,
    caption,
    triggerClassName = 'tk-icon-btn',
    triggerIcon,
    triggerTitle,
    disabled = false,
    align = 'right',
}) => {
    const controlled = Boolean(anchor);
    const [open, setOpen] = useState(false);
    const isOpen = controlled || open;
    const triggerRef = useRef(null);
    const menuRef = useRef(null);
    const returnRef = useRef(null);
    const openedByKeyRef = useRef(false);
    const typeRef = useRef({ text: '', timer: null });
    const [pos, setPos] = useState({ top: -9999, left: -9999, origin: 'top left' });

    const list = normalize(items);

    const close = useCallback((restoreFocus = true) => {
        if (!controlled) setOpen(false);
        if (restoreFocus) {
            const el = controlled ? returnRef.current : triggerRef.current;
            if (el && el.isConnected && typeof el.focus === 'function') el.focus();
        }
        onClose?.();
    }, [controlled, onClose]);

    // Remember what had focus when a controlled menu opened.
    useEffect(() => {
        if (controlled) returnRef.current = document.activeElement;
    }, [controlled]);

    // Placement: beside the trigger or rect, or at the point; flip or shift to stay inside the window.
    useLayoutEffect(() => {
        if (!isOpen) return;
        const el = menuRef.current;
        if (!el) return;
        const w = el.offsetWidth;
        const h = el.offsetHeight;
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const rect = anchor?.rect || (!controlled ? triggerRef.current?.getBoundingClientRect() : null);
        let left;
        let top;
        let flipX = false;
        let flipY = false;
        if (rect) {
            left = align === 'left' ? rect.left : rect.right - w;
            if (left < MARGIN) left = rect.left;
            if (left + w > vw - MARGIN) { left = rect.right - w; flipX = true; }
            top = rect.bottom + GAP;
            if (top + h > vh - MARGIN && rect.top - GAP - h >= MARGIN) { top = rect.top - GAP - h; flipY = true; }
        } else {
            const x = anchor?.x ?? 0;
            const y = anchor?.y ?? 0;
            left = x;
            top = y;
            if (left + w > vw - MARGIN) { left = x - w; flipX = true; }
            if (top + h > vh - MARGIN) { top = y - h; flipY = true; }
        }
        left = Math.max(MARGIN, Math.min(left, vw - w - MARGIN));
        top = Math.max(MARGIN, Math.min(top, vh - h - MARGIN));
        setPos({ top, left, origin: `${flipY ? 'bottom' : 'top'} ${flipX ? 'right' : 'left'}` });
    }, [isOpen, anchor, controlled, align, list.length]);

    const focusables = () => Array.from(menuRef.current?.querySelectorAll('[data-am-item]:not([aria-disabled="true"])') || []);

    // Focus the menu once placed. First item for keyboard opens, the menu itself otherwise.
    useEffect(() => {
        if (!isOpen) return;
        const id = requestAnimationFrame(() => {
            if (openedByKeyRef.current) focusables()[0]?.focus();
            else menuRef.current?.focus({ preventScroll: true });
            openedByKeyRef.current = false;
        });
        return () => cancelAnimationFrame(id);
    }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

    // Close on outside press, scroll and resize.
    useEffect(() => {
        if (!isOpen) return undefined;
        const onDown = (e) => {
            if (menuRef.current?.contains(e.target)) return;
            if (triggerRef.current?.contains(e.target)) return;
            close(false);
        };
        // Ignore the scroll a focus or scroll-into-view can cause right as the menu opens.
        const openedAt = Date.now();
        const onScroll = (e) => { if (Date.now() - openedAt > 300 && !menuRef.current?.contains(e.target)) close(false); };
        const onResize = () => close(false);
        document.addEventListener('mousedown', onDown, true);
        document.addEventListener('contextmenu', onDown, true);
        window.addEventListener('scroll', onScroll, true);
        window.addEventListener('resize', onResize);
        window.addEventListener('blur', onResize);
        return () => {
            document.removeEventListener('mousedown', onDown, true);
            document.removeEventListener('contextmenu', onDown, true);
            window.removeEventListener('scroll', onScroll, true);
            window.removeEventListener('resize', onResize);
            window.removeEventListener('blur', onResize);
        };
    }, [isOpen, close]);

    useEffect(() => () => clearTimeout(typeRef.current.timer), []);

    const select = (fn) => {
        // Return focus first so a dialog opened by the action can take it afterwards.
        close(true);
        fn?.();
    };

    const onMenuKeyDown = (e) => {
        e.stopPropagation();
        const els = focusables();
        const idx = els.indexOf(document.activeElement);
        const go = (n) => { e.preventDefault(); els[(n + els.length) % els.length]?.focus(); };
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') go(idx + 1);
        else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') go(idx < 0 ? els.length - 1 : idx - 1);
        else if (e.key === 'Home') go(0);
        else if (e.key === 'End') go(els.length - 1);
        else if (e.key === 'Escape') { e.preventDefault(); close(true); }
        else if (e.key === 'Tab') close(false);
        else if (e.key.length === 1 && /\S/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
            const t = typeRef.current;
            clearTimeout(t.timer);
            t.text += e.key.toLowerCase();
            t.timer = setTimeout(() => { t.text = ''; }, 600);
            const labelOf = (el) => (el.getAttribute('data-am-label') || '').toLowerCase();
            const order = [...els.slice(idx + 1), ...els.slice(0, idx + 1)];
            const hit = order.find(el => labelOf(el).startsWith(t.text))
                || order.find(el => labelOf(el).startsWith(e.key.toLowerCase()));
            if (hit) { e.preventDefault(); hit.focus(); }
        }
    };

    const renderItem = (item, i) => {
        if (item === 'divider') return <div key={`d${i}`} className="am-divider" role="separator" />;
        if (item.type === 'segmented') {
            return (
                <div key={`s${i}`} className="am-seg" role="group" aria-label={item.label}>
                    <span className="am-seg-label">{item.label}</span>
                    <span className="am-seg-opts">
                        {item.options.map(opt => {
                            const on = opt.value === item.value;
                            return (
                                <button
                                    key={String(opt.value)}
                                    type="button"
                                    role="menuitemradio"
                                    aria-checked={on}
                                    data-am-item
                                    data-am-label={`${item.label} ${opt.label}`}
                                    tabIndex={-1}
                                    className={`am-seg-opt ${on ? 'is-on' : ''}`}
                                    onClick={() => select(() => { if (!on) item.onChange?.(opt.value); })}
                                >
                                    {opt.color && <span className="am-seg-dot" style={{ background: opt.color }} aria-hidden="true" />}
                                    {opt.label}
                                </button>
                            );
                        })}
                    </span>
                </div>
            );
        }
        const role = item.checked !== undefined ? 'menuitemcheckbox' : 'menuitem';
        return (
            <button
                key={`${item.label}${i}`}
                type="button"
                role={role}
                aria-checked={item.checked !== undefined ? Boolean(item.checked) : undefined}
                aria-disabled={item.disabled || undefined}
                data-am-item
                data-am-label={item.label}
                tabIndex={-1}
                className={`am-item ${item.danger ? 'is-danger' : ''}`}
                onClick={() => { if (!item.disabled) select(item.onSelect || item.onClick); }}
            >
                <span className="am-icon" aria-hidden="true">{item.icon}</span>
                <span className="am-text">{item.label}</span>
                {item.checked ? <Check size={14} className="am-check" aria-hidden="true" /> : null}
                {item.hint ? <span className="am-hint">{item.hint}</span> : null}
            </button>
        );
    };

    const menu = isOpen ? createPortal(
        <div
            ref={menuRef}
            className="am-menu"
            role="menu"
            aria-label={caption || label}
            tabIndex={-1}
            style={{ top: pos.top, left: pos.left, transformOrigin: pos.origin }}
            onKeyDown={onMenuKeyDown}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }}
        >
            {caption && <div className="am-caption">{caption}</div>}
            {list.map(renderItem)}
        </div>,
        document.body,
    ) : null;

    if (controlled) return menu;

    return (
        <>
            <button
                ref={triggerRef}
                type="button"
                className={triggerClassName}
                aria-label={label}
                title={triggerTitle}
                disabled={disabled}
                aria-haspopup="menu"
                aria-expanded={open}
                onClick={(e) => {
                    e.stopPropagation();
                    openedByKeyRef.current = e.detail === 0;
                    setOpen(o => !o);
                }}
                onKeyDown={(e) => {
                    if (e.key === 'ArrowDown' && !open) { e.preventDefault(); openedByKeyRef.current = true; setOpen(true); }
                }}
            >
                {triggerIcon || <MoreHorizontal size={17} />}
            </button>
            {menu}
        </>
    );
};

export default ActionMenu;
