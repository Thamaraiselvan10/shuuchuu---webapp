// WEB-ONLY. Horizontally scrollable chips with snap and faded edges.
//   <ChipRow chips={[{ id, label, count?, icon? }]} value={id | [ids]} onChange={(id)=>...} multi />   or children <Chip/>.
import React, { useEffect, useRef, useState } from 'react';

export function Chip({ active, onClick, children, icon, count, className = '', ...rest }) {
    return (
        <button type="button" className={`mx-chip${active ? ' is-on' : ''} ${className}`.trim()} aria-pressed={active ?? undefined} onClick={onClick} {...rest}>
            {icon}{children}{count != null && <span className="mx-chip-count">{count}</span>}
        </button>
    );
}

export default function ChipRow({ chips, value, onChange, multi = false, children, className = '', ...rest }) {
    const ref = useRef(null);
    const [edge, setEdge] = useState({ l: false, r: false });
    useEffect(() => {
        const el = ref.current;
        if (!el) return undefined;
        const f = () => setEdge({ l: el.scrollLeft > 4, r: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
        f();
        el.addEventListener('scroll', f, { passive: true });
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(f) : null;
        ro?.observe(el);
        return () => { el.removeEventListener('scroll', f); ro?.disconnect(); };
    }, [chips, children]);
    const isOn = (id) => (multi ? (value || []).includes(id) : value === id);
    return (
        <div className={`mx-chips${edge.l ? ' fade-l' : ''}${edge.r ? ' fade-r' : ''} ${className}`.trim()}>
            <div className="mx-chips-scroll" ref={ref} {...rest}>
                {chips?.map((c) => (
                    <Chip key={c.id} active={isOn(c.id)} icon={c.icon} count={c.count} onClick={() => onChange?.(c.id)}>{c.label}</Chip>
                ))}
                {children}
            </div>
        </div>
    );
}
