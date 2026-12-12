import React, { useEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import './tooltip.css';

/*
 * UI-8: one tooltip for the whole app. The browser's plain `title` bubble is replaced by a styled one
 * (same look as the sidebar tooltip). Mounted once; it listens to the whole document, so every
 * `title="..."` already in the app gets it with no other change.
 *
 * While the tip is wanted, the element's `title` is moved aside (so the browser bubble never shows) and
 * put back when the pointer or focus leaves, so screen readers and the DOM keep their text.
 * Shows after a short delay, hides on leave, click, scroll, Esc or a key press. Skipped on touch.
 */
const DELAY = 450;
const GAP = 8;

const TooltipLayer = () => {
    const [tip, setTip] = useState(null); // { text, x, y, below }
    const state = useRef({ el: null, text: '', timer: null });
    const boxRef = useRef(null);

    useEffect(() => {
        const s = state.current;

        const restore = () => {
            clearTimeout(s.timer);
            if (s.el && s.text && !s.el.getAttribute('title')) s.el.setAttribute('title', s.text);
            s.el = null; s.text = '';
            setTip(null);
        };

        const show = () => {
            if (!s.el || !s.el.isConnected) { restore(); return; }
            const r = s.el.getBoundingClientRect();
            setTip({ text: s.text, cx: r.left + r.width / 2, top: r.top, bottom: r.bottom });
        };

        const enter = (e) => {
            if (e.pointerType === 'touch') return;
            const el = e.target instanceof Element ? e.target.closest('[title]') : null;
            if (!el || el === s.el) return;
            const text = (el.getAttribute('title') || '').trim();
            if (!text || el.hasAttribute('data-native-title')) return;
            restore();
            s.el = el; s.text = text;
            el.removeAttribute('title');
            s.timer = setTimeout(show, DELAY);
        };
        const leave = (e) => {
            if (!s.el) return;
            const to = e.relatedTarget;
            if (to instanceof Node && s.el.contains(to)) return;
            restore();
        };
        const onKey = (e) => { if (s.el && e.type === 'keydown') restore(); };

        document.addEventListener('mouseover', enter, true);
        document.addEventListener('mouseout', leave, true);
        document.addEventListener('focusin', enter, true);
        document.addEventListener('focusout', leave, true);
        document.addEventListener('mousedown', restore, true);
        document.addEventListener('keydown', onKey, true);
        window.addEventListener('scroll', restore, true);
        window.addEventListener('blur', restore);
        return () => {
            document.removeEventListener('mouseover', enter, true);
            document.removeEventListener('mouseout', leave, true);
            document.removeEventListener('focusin', enter, true);
            document.removeEventListener('focusout', leave, true);
            document.removeEventListener('mousedown', restore, true);
            document.removeEventListener('keydown', onKey, true);
            window.removeEventListener('scroll', restore, true);
            window.removeEventListener('blur', restore);
            restore();
        };
    }, []);

    // Place it above the element, or below when there is no room; keep it inside the window.
    const [pos, setPos] = useState(null);
    useEffect(() => {
        if (!tip || !boxRef.current) { setPos(null); return; }
        const b = boxRef.current.getBoundingClientRect();
        const below = tip.top - b.height - GAP < 6;
        const top = below ? tip.bottom + GAP : tip.top - b.height - GAP;
        const left = Math.max(8, Math.min(tip.cx - b.width / 2, window.innerWidth - b.width - 8));
        setPos({ top, left, below });
    }, [tip]);

    if (!tip) return null;
    return ReactDOM.createPortal(
        <div
            ref={boxRef} role="tooltip" className={`app-tip ${pos?.below ? 'is-below' : ''}`}
            style={{ top: pos ? pos.top : -9999, left: pos ? pos.left : -9999, visibility: pos ? 'visible' : 'hidden' }}
        >
            {tip.text}
        </div>,
        document.body,
    );
};

export default TooltipLayer;
