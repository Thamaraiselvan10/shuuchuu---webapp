import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X } from '../icons';
import SproutIcon from '../SproutIcon';
import { Emoji } from '../icons/Emoji';

/**
 * Small card next to a clicked item: title, a few detail lines, and actions.
 * Positions itself beside `rect` and stays inside the window.
 */
const ItemPopover = ({ rect, title, color = 'blue', emoji, glyph, lines = [], actions = [], onClose }) => {
    const ref = useRef(null);
    const [pos, setPos] = useState({ top: -9999, left: -9999 });

    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        const w = el.offsetWidth;
        const h = el.offsetHeight;
        const r = rect || { left: window.innerWidth / 2 - w / 2, right: window.innerWidth / 2 + w / 2, top: window.innerHeight / 3, bottom: window.innerHeight / 3 };
        let left = r.right + 10;
        if (left + w > window.innerWidth - 12) left = r.left - w - 10;
        if (left < 12) left = Math.min(window.innerWidth - w - 12, Math.max(12, r.left));
        let top = r.top;
        if (top + h > window.innerHeight - 12) top = window.innerHeight - h - 12;
        setPos({ top: Math.max(12, top), left });
    }, [rect, lines.length, actions.length]);

    useEffect(() => {
        const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        const t = setTimeout(() => document.addEventListener('mousedown', onDown), 0);
        document.addEventListener('keydown', onKey);
        return () => {
            clearTimeout(t);
            document.removeEventListener('mousedown', onDown);
            document.removeEventListener('keydown', onKey);
        };
    }, [onClose]);

    return (
        <div ref={ref} className={`cl-pop gl-c-${color}`} style={pos} role="dialog" aria-label={title}>
            <div className="cl-pop-head">
                <span className="cl-pop-swatch" />
                <strong>{glyph === 'sprout' && <SproutIcon size={15} progress={1} />} {emoji ? <><Emoji e={emoji} />{' '}</> : null}{title}</strong>
                <button type="button" className="tk-icon-btn" onClick={onClose} aria-label="Close"><X size={14} /></button>
            </div>
            {lines.filter(Boolean).map((l, i) => <p key={i} className="cl-pop-line">{l}</p>)}
            {actions.length > 0 && (
                <div className="cl-pop-actions">
                    {actions.filter(a => !a.hidden).map(a => (
                        <button
                            key={a.label}
                            type="button"
                            className={`tk-btn ${a.primary ? 'tk-btn-primary' : 'tk-btn-ghost'} ${a.danger ? 'cl-danger-text' : ''}`}
                            onClick={() => { a.onClick(); if (!a.keepOpen) onClose(); }}
                        >
                            {a.icon}{a.label}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};

export default ItemPopover;
