import React, { createContext, useState, useContext, useCallback, useEffect, useRef } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { setToastHandler, UNDO_MS } from '../utils/undo';
import { play as playSound } from '../services/sound';
import './toast.css';

const ToastContext = createContext();

export const useToast = () => useContext(ToastContext);

const DEFAULT_MS = 3500;

/*
 * One toast. The countdown pauses while the pointer or keyboard focus is on it,
 * and Undo toasts draw a thin line that drains over the window (UI-1).
 */
const Toast = ({ toast, onDone }) => {
    const total = toast.duration;
    const remaining = useRef(total);
    const startedAt = useRef(Date.now());
    const timer = useRef(null);
    const [paused, setPaused] = useState(false);

    useEffect(() => {
        if (paused) return undefined;
        startedAt.current = Date.now();
        timer.current = setTimeout(() => onDone(toast.id), remaining.current);
        return () => {
            clearTimeout(timer.current);
            remaining.current = Math.max(0, remaining.current - (Date.now() - startedAt.current));
        };
    }, [paused, onDone, toast.id]);

    const hasAction = Boolean(toast.action);
    return (
        <div
            className={`toast toast-${toast.type}`}
            role={toast.type === 'error' ? 'alert' : 'status'}
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={() => setPaused(false)}
        >
            <div className="toast-row">
                <span className="toast-text">{toast.message}</span>
                {hasAction && (
                    <button
                        type="button"
                        className="toast-action"
                        onClick={() => { toast.action.onClick(); onDone(toast.id); }}
                    >
                        {toast.action.label}
                    </button>
                )}
                <button type="button" className="toast-x" onClick={() => onDone(toast.id)} aria-label="Dismiss">&times;</button>
            </div>
            {hasAction && (
                <span
                    className={`toast-line ${paused ? 'is-paused' : ''}`}
                    style={{ animationDuration: `${total}ms` }}
                    aria-hidden="true"
                />
            )}
        </div>
    );
};

export const ToastProvider = ({ children }) => {
    const [toasts, setToasts] = useState([]);

    // Optional third argument: { action: { label, onClick }, duration }.
    // Used for "Undo" toasts instead of confirmation dialogs (utils/undo.js).
    const showToast = useCallback((message, type = 'info', options = {}) => {
        const id = uuidv4();
        if (type === 'error') playSound('error'); // UI-5: a low soft thud, rarely
        const action = options.action || null;
        const duration = options.duration || (action ? UNDO_MS : DEFAULT_MS);
        setToasts(prev => [...prev.slice(-3), { id, message, type, action, duration }]);
        return id;
    }, []);

    const removeToast = useCallback((id) => {
        setToasts(prev => prev.filter(t => t.id !== id));
    }, []);

    useEffect(() => {
        setToastHandler(showToast);
        return () => setToastHandler(null);
    }, [showToast]);

    return (
        <ToastContext.Provider value={{ showToast }}>
            {children}
            <div className="toast-container" aria-live="polite">
                {toasts.map(toast => <Toast key={toast.id} toast={toast} onDone={removeToast} />)}
            </div>
        </ToastContext.Provider>
    );
};
