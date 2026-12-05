import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Moon, Sun } from 'lucide-react';
import Wordmark from '../brand/Wordmark';
import { useTheme } from '../../context/ThemeContext';
import { useAccount } from '../../context/AccountContext';
import './onboarding.css';

/*
 * Welcome (SET-4): the first-launch screen. One calm, full-window moment: the wordmark draws itself and
 * the leaf on the first "h" unfurls (about 1.2 s, once; a plain fade under reduced motion), then a name
 * (optional), Light / Dark (applies as you click), and two ways forward.
 * Brief: docs/phase-one/briefs/beta-release.md (Step 1)
 *
 * onFinish(choice, name): choice is 'tour' or 'explore'. In preview nothing is saved: the theme goes
 * back to what it was and the name is ignored (the controller handles that).
 */

const Welcome = ({ preview = false, onFinish }) => {
    const { theme, resolvedTheme, setTheme } = useTheme();
    const { available: accountAvailable, openAccount } = useAccount();
    const [name, setName] = useState('');
    const start = useRef({ theme });
    const markRef = useRef(null);
    const inputRef = useRef(null);
    const backRef = useRef(null);
    const mode = resolvedTheme === 'light' ? 'light' : 'dark';

    // Measure the real strokes so the same drawing can be drawn in. Nothing is redrawn.
    useLayoutEffect(() => {
        const svg = markRef.current?.querySelector('svg');
        if (!svg) return;
        svg.querySelectorAll('path:not(.leaf)').forEach((p) => {
            if (p.closest('mask')) return;
            let len = 100;
            try { len = Math.ceil(p.getTotalLength()) + 2; } catch { /* keep the fallback */ }
            p.style.setProperty('--ob-len', String(len));
            p.classList.add('ob-stroke');
        });
        svg.querySelector('.leaf')?.classList.add('ob-leaf');
    }, []);

    // Focus the name field once the mark has drawn, but never before the window is ready.
    useEffect(() => {
        const t = setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 1100);
        return () => clearTimeout(t);
    }, []);

    const finish = (choice) => onFinish(choice, name.trim(), start.current.theme);

    // Esc is "Explore on my own"; Enter in the name field takes the tour; Tab stays on the screen.
    useEffect(() => {
        const onKey = (e) => {
            if (e.metaKey || e.ctrlKey || e.altKey) return;
            if (document.querySelector('.acc-sheet')) return; // the Account sheet is on top: it owns Esc and Tab
            if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onFinish('explore', name.trim(), start.current.theme); }
            else if (e.key === 'Tab') {
                const items = [...(backRef.current?.querySelectorAll('input, button:not(:disabled)') || [])];
                if (!items.length) return;
                const i = items.indexOf(document.activeElement);
                e.preventDefault();
                items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length].focus();
            }
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [onFinish, name]);

    return createPortal(
        <div className="ob-welcome" ref={backRef} role="dialog" aria-modal="true" aria-labelledby="ob-welcome-line">
            <div className="ob-welcome-inner">
                <div className="ob-mark" ref={markRef}><Wordmark size="lg" /></div>
                <p className="ob-line" id="ob-welcome-line">A calm place to plan, focus and grow. Everything stays on this computer unless you turn on sync. No account needed.</p>

                <div className="ob-form">
                    <label className="ob-label" htmlFor="ob-name">What should we call you? <span>Optional</span></label>
                    <input
                        id="ob-name" ref={inputRef} className="ob-input" value={name} maxLength={40} autoComplete="off" spellCheck={false}
                        placeholder="Your name" onChange={(e) => setName(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); finish('tour'); } }}
                    />

                    <div className="ob-label" id="ob-theme-label">Look</div>
                    <div className="ob-seg" role="radiogroup" aria-labelledby="ob-theme-label">
                        {[['light', 'Light', Sun], ['dark', 'Dark', Moon]].map(([id, label, Icon]) => (
                            <button
                                key={id} type="button" role="radio" aria-checked={mode === id}
                                className={`ob-seg-btn${mode === id ? ' is-on' : ''}`} onClick={() => setTheme(id)}
                            >
                                <Icon size={15} aria-hidden="true" /> {label}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="ob-actions">
                    <button type="button" className="ob-btn ob-btn-primary ob-btn-lg" onClick={() => finish('tour')}>Take the 2-minute tour</button>
                    <button type="button" className="ob-btn ob-btn-ghost ob-btn-lg" onClick={() => finish('explore')}>Explore on my own</button>
                </div>
                {accountAvailable && !preview && (
                    <button type="button" className="ob-link ob-signin" onClick={() => openAccount('signin')}>Already use Shuuchuu? Sign in</button>
                )}
                {preview && <p className="ob-preview">Preview: nothing here is saved.</p>}
            </div>
        </div>,
        document.body,
    );
};

export default Welcome;
