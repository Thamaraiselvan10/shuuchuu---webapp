import React, { useCallback, useEffect, useId, useLayoutEffect, useRef } from 'react';
import ReactDOM from 'react-dom';
import { X } from 'lucide-react';
import './Modal.css';

/*
 * Modal v2 (UI-1, docs/phase-one/briefs/dialogs.md). Same props as before:
 * isOpen, onClose, title, children, maxWidth. New and optional:
 *   size          'sm' (420) | 'md' (560) | 'lg' (720). Wins over maxWidth.
 *   maxWidth      Old API. Mapped up to the nearest size that fits it; wider than 720 stays an override.
 *   hideHeader    No title bar (ConfirmDialog draws its own). Needs labelledBy or ariaLabel.
 *   labelledBy    id of the element that names the dialog (default: the title).
 *   ariaLabel     Name for the dialog when there is no visible title.
 *   initialFocus  A ref (or element) to focus first. Default: first field, else the first control.
 */

const SIZES = { sm: 420, md: 560, lg: 720 };

const sizeFor = (size, maxWidth) => {
    if (size && SIZES[size]) return { name: size, style: undefined };
    const px = parseInt(maxWidth, 10);
    if (!px) return { name: 'md', style: undefined };
    if (px <= SIZES.sm) return { name: 'sm', style: undefined };
    if (px <= SIZES.md) return { name: 'md', style: undefined };
    if (px <= SIZES.lg) return { name: 'lg', style: undefined };
    return { name: 'lg', style: { maxWidth: maxWidth } };
};

const FOCUSABLE = [
    'a[href]', 'button:not([disabled])', 'input:not([disabled]):not([type="hidden"])', 'select:not([disabled])',
    'textarea:not([disabled])', '[tabindex]:not([tabindex="-1"])', '[contenteditable="true"]',
].join(',');

const focusables = (root) => Array.from(root.querySelectorAll(FOCUSABLE))
    .filter(el => el.offsetWidth > 0 || el.offsetHeight > 0 || el === document.activeElement);

// Open modals, oldest first. Only the last one answers Esc and Tab.
const stack = [];

// FOCUS-8: other layers (the session-end card) take the top of the stack so Esc and Tab go to them,
// not to a modal that is open underneath.
export const pushLayer = () => { const token = Symbol('layer'); stack.push(token); return token; };
export const popLayer = (token) => { const i = stack.indexOf(token); if (i >= 0) stack.splice(i, 1); };

let scrollLocks = 0;
let savedOverflow = '';

const lockScroll = () => {
    if (scrollLocks === 0) {
        savedOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
    }
    scrollLocks += 1;
};
const unlockScroll = () => {
    scrollLocks = Math.max(0, scrollLocks - 1);
    if (scrollLocks === 0) document.body.style.overflow = savedOverflow;
};

const Modal = ({
    isOpen, onClose, title, children, size, maxWidth, hideHeader = false,
    labelledBy, ariaLabel, initialFocus, className = '',
}) => {
    const uid = useId();
    const titleId = `modal-title-${uid}`;
    const dialogRef = useRef(null);
    const closeRef = useRef(onClose);
    closeRef.current = onClose;
    const downOnBackdrop = useRef(false);
    const tokenRef = useRef(null);

    // Stack, scroll lock, focus in, focus back out.
    useLayoutEffect(() => {
        if (!isOpen) return undefined;
        const opener = document.activeElement;
        const token = Symbol('modal');
        tokenRef.current = token;
        stack.push(token);
        lockScroll();

        const dialog = dialogRef.current;
        const target = initialFocus && (initialFocus.current || initialFocus);
        if (target && typeof target.focus === 'function') {
            target.focus();
        } else if (dialog && !dialog.contains(document.activeElement)) {
            // Fields in the body first (the first thing to type into), then any control.
            const body = dialog.querySelector('.modal-body');
            const first = (body && focusables(body)[0]) || focusables(dialog)[0] || dialog;
            first.focus();
        }

        return () => {
            const i = stack.indexOf(token);
            if (i >= 0) stack.splice(i, 1);
            unlockScroll();
            if (opener && typeof opener.focus === 'function' && document.contains(opener)) opener.focus();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    // Esc closes the top modal only. Tab stays inside it.
    useEffect(() => {
        if (!isOpen) return undefined;
        const onKey = (e) => {
            if (stack[stack.length - 1] !== tokenRef.current) return;
            if (e.key === 'Escape') {
                e.preventDefault();
                closeRef.current?.();
                return;
            }
            if (e.key !== 'Tab' || !dialogRef.current) return;
            const list = focusables(dialogRef.current);
            if (list.length === 0) { e.preventDefault(); dialogRef.current.focus(); return; }
            const first = list[0];
            const last = list[list.length - 1];
            const active = document.activeElement;
            if (e.shiftKey && (active === first || !dialogRef.current.contains(active))) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && (active === last || !dialogRef.current.contains(active))) { e.preventDefault(); first.focus(); }
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [isOpen]);

    const onBackdropDown = useCallback((e) => { downOnBackdrop.current = e.target === e.currentTarget; }, []);
    const onBackdropClick = useCallback((e) => {
        if (downOnBackdrop.current && e.target === e.currentTarget) closeRef.current?.();
        downOnBackdrop.current = false;
    }, []);

    if (!isOpen) return null;

    const { name, style } = sizeFor(size, maxWidth);
    const hasTitle = !hideHeader && Boolean(title);
    const labelId = labelledBy || (hasTitle ? titleId : undefined);

    return ReactDOM.createPortal(
        <div className="modal-overlay" onMouseDown={onBackdropDown} onClick={onBackdropClick}>
            <div
                ref={dialogRef}
                className={`modal-content modal-${name} ${className}`.trim()}
                style={style}
                role="dialog"
                aria-modal="true"
                aria-labelledby={labelId}
                aria-label={labelId ? undefined : (ariaLabel || undefined)}
                tabIndex={-1}
            >
                {!hideHeader && (
                    <div className={`modal-header ${hasTitle ? '' : 'is-bare'}`}>
                        {hasTitle && <h3 id={titleId}>{title}</h3>}
                        <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
                            <X size={18} />
                        </button>
                    </div>
                )}
                <div className="modal-body">
                    {children}
                </div>
            </div>
        </div>,
        document.body
    );
};

export default Modal;
