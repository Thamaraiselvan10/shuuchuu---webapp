// WEB-ONLY. Empty state. <EmptyHero art|icon title body action={{label,onClick,icon?}} secondaryAction={{...}} />
import React from 'react';

export default function EmptyHero({ art, icon, title, body, action, secondaryAction, className = '' }) {
    return (
        <div className={`mx-empty ${className}`.trim()}>
            {art ? <div className="mx-empty-art">{art}</div> : icon ? <div className="mx-empty-icon" aria-hidden="true">{icon}</div> : null}
            <h2 className="mx-empty-title">{title}</h2>
            {body && <p className="mx-empty-body">{body}</p>}
            {action && <button type="button" className="mx-btn mx-btn-primary" onClick={action.onClick}>{action.icon}{action.label}</button>}
            {secondaryAction && <button type="button" className="mx-btn mx-btn-ghost" onClick={secondaryAction.onClick}>{secondaryAction.icon}{secondaryAction.label}</button>}
        </div>
    );
}
