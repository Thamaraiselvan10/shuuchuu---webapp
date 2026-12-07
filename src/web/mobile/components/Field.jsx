// WEB-ONLY. Labelled 16px inputs (no iOS zoom), 48px tall, theme tokens.
//   <Field label hint error as="input|textarea|select" value onChange ...native props />
//   <DateTimeField type="date|time|datetime-local" label value onChange />   (native pickers, styled)
import React, { forwardRef, useId } from 'react';

const Field = forwardRef(function Field({ label, hint, error, as: As = 'input', className = '', children, ...rest }, ref) {
    const id = useId();
    return (
        <div className={`mx-field${error ? ' has-error' : ''} ${className}`.trim()}>
            {label && <label className="mx-field-label" htmlFor={id}>{label}</label>}
            <As ref={ref} id={id} className={`mx-input${As === 'textarea' ? ' is-area' : ''}`} aria-invalid={error ? true : undefined} aria-describedby={hint || error ? `${id}-h` : undefined} {...rest}>
                {children}
            </As>
            {(error || hint) && <p id={`${id}-h`} className={`mx-field-hint${error ? ' is-error' : ''}`}>{error || hint}</p>}
        </div>
    );
});
export default Field;

export const DateTimeField = forwardRef(function DateTimeField({ type = 'date', ...rest }, ref) {
    return <Field ref={ref} type={type} className="mx-datetime" {...rest} />;
});
