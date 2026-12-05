import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import ItemGlyph from './ItemGlyph';
import { fmtTime } from '../../utils/calendarInsights';

/** UI-4: "+N more" list for a month cell or the all-day strip. rect = the button that opened it. */
const MorePopover = ({ rect, title, items, onItemClick, onClose }) => {
    const ref = useRef(null);
    useEffect(() => {
        const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
        const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey, true);
        return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey, true); };
    }, [onClose]);
    const width = 250;
    const left = Math.max(8, Math.min(window.innerWidth - width - 8, rect.left));
    const top = Math.max(8, Math.min(window.innerHeight - 280, rect.bottom + 4));
    return createPortal(
        <div ref={ref} className="cl-more-pop" role="dialog" aria-label={title} style={{ left, top, width }}>
            <div className="cl-more-head"><strong>{title}</strong><button type="button" className="tk-icon-btn" onClick={onClose} aria-label="Close"><X size={14} /></button></div>
            <ul>
                {items.map(it => (
                    <li key={it.id}>
                        <button type="button" className={`cl-mitem cl-k-${it.kind} gl-c-${it.color || 'blue'} is-allday ${it.late ? 'is-late' : ''}`}
                            onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onClose(); onItemClick(it, r); }}>
                            {!it.allDay && <span className="cl-mitem-time">{fmtTime(it.start)}</span>}
                            <ItemGlyph item={it} />
                            <span className="cl-mitem-text">{it.label || it.title}</span>
                        </button>
                    </li>
                ))}
            </ul>
        </div>,
        document.body,
    );
};

export default MorePopover;
