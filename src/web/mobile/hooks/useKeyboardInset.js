// WEB-ONLY. On-screen keyboard height from visualViewport. Sets --mx-kb (px) on <html>, returns the number.
// Tab bar, FAB and mini bar hide when it is > 80. Tests can fake it: window.dispatchEvent(new CustomEvent('shuuchuu:fake-keyboard', {detail: 300})).
import { useEffect, useState } from 'react';

const OPEN_AT = 80;

function readInset() {
    const vv = window.visualViewport;
    if (!vv) return 0;
    const inset = window.innerHeight - vv.height - vv.offsetTop;
    return inset > 0 ? Math.round(inset) : 0;
}

export function useKeyboardInset({ active = true } = {}) {
    const [kb, setKb] = useState(0);
    useEffect(() => {
        if (!active) return undefined;
        let fake = null;
        let raf = 0;
        const set = (v) => {
            setKb((prev) => (prev === v ? prev : v));
            document.documentElement.style.setProperty('--mx-kb', `${v}px`);
            document.documentElement.dataset.mxKb = v > OPEN_AT ? '1' : '0';
        };
        const update = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => set(fake ?? readInset())); };
        const onFake = (e) => { fake = e.detail ? Number(e.detail) : null; update(); };
        const vv = window.visualViewport;
        vv?.addEventListener('resize', update);
        vv?.addEventListener('scroll', update);
        window.addEventListener('shuuchuu:fake-keyboard', onFake);
        // Keep the focused field visible once the keyboard is up.
        const onFocus = (e) => {
            const t = e.target;
            if (!(t instanceof HTMLElement) || !t.matches('input, textarea, select, [contenteditable="true"]')) return;
            setTimeout(() => { if (document.activeElement === t) t.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 250);
        };
        document.addEventListener('focusin', onFocus);
        set(readInset());
        return () => {
            cancelAnimationFrame(raf);
            vv?.removeEventListener('resize', update);
            vv?.removeEventListener('scroll', update);
            window.removeEventListener('shuuchuu:fake-keyboard', onFake);
            document.removeEventListener('focusin', onFocus);
            document.documentElement.style.removeProperty('--mx-kb');
            delete document.documentElement.dataset.mxKb;
        };
    }, [active]);
    return kb;
}

export const KEYBOARD_OPEN_AT = OPEN_AT;
