// WEB-ONLY. 44px segmented control with a sliding thumb.
//   <Segmented value options={[{ value, label, count? }]} onChange sticky? aria-label />
import React from 'react';

export default function Segmented({ value, options, onChange, sticky = false, className = '', ...rest }) {
    const i = Math.max(0, options.findIndex((o) => o.value === value));
    const onKey = (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        const n = (i + (e.key === 'ArrowRight' ? 1 : -1) + options.length) % options.length;
        onChange?.(options[n].value);
    };
    return (
        <div className={`mx-seg${sticky ? ' is-sticky' : ''} ${className}`.trim()} role="radiogroup" onKeyDown={onKey}
            style={{ '--n': options.length, '--i': i }} {...rest}>
            <span className="mx-seg-thumb" aria-hidden="true" />
            {options.map((o) => (
                <button key={o.value} type="button" role="radio" aria-checked={o.value === value} tabIndex={o.value === value ? 0 : -1}
                    className={`mx-seg-btn${o.value === value ? ' is-on' : ''}`} onClick={() => onChange?.(o.value)}>
                    {o.label}{o.count != null && <span className="mx-seg-count">{o.count}</span>}
                </button>
            ))}
        </div>
    );
}
