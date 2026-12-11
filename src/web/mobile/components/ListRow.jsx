// WEB-ONLY. Rows and grouped lists.
//   <ListSection title footer> <ListRow icon title subtitle meta trailing chevron onClick selected minHeight dense /> ... </ListSection>
// icon: node shown in a 32px tinted tile (iconTint = css color); leading: any node instead of the tile. Without onClick the row is a plain div.
import React from 'react';
import { ChevronRight } from '../../../components/icons';

export function ListRow({
    icon, iconTint, leading, title, subtitle, meta, trailing, chevron = false, onClick, selected, minHeight = 56, dense = false,
    className = '', danger = false, disabled = false, as, children, ...rest
}) {
    const Tag = as || (onClick ? 'button' : 'div');
    const props = Tag === 'button' ? { type: 'button', onClick, disabled } : { onClick };
    return (
        <Tag className={`mx-row${selected ? ' is-selected' : ''}${dense ? ' is-dense' : ''}${danger ? ' is-danger' : ''}${onClick ? ' is-tappable' : ''} ${className}`.trim()}
            style={{ minHeight: dense ? Math.min(minHeight, 44) : minHeight }} {...props} {...rest}>
            {leading ?? (icon ? <span className="mx-row-icon" style={iconTint ? { '--mx-tint': iconTint } : undefined} aria-hidden="true">{icon}</span> : null)}
            <span className="mx-row-main">
                {title != null && <span className="mx-row-title">{title}</span>}
                {subtitle != null && subtitle !== '' && <span className="mx-row-sub">{subtitle}</span>}
                {children}
            </span>
            {meta != null && <span className="mx-row-meta">{meta}</span>}
            {trailing}
            {chevron && <ChevronRight size={18} className="mx-row-chev" aria-hidden="true" />}
        </Tag>
    );
}

export function ListSection({ title, footer, children, className = '', action }) {
    return (
        <section className={`mx-section ${className}`.trim()}>
            {(title || action) && (
                <div className="mx-section-head">
                    <h2 className="mx-section-title">{title}</h2>
                    {action}
                </div>
            )}
            <div className="mx-section-card">{children}</div>
            {footer ? <p className="mx-section-foot">{footer}</p> : null}
        </section>
    );
}

export default ListRow;
