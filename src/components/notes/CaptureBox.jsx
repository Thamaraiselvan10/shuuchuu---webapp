import React, { useEffect, useRef, useState } from 'react';
import { Inbox, Check } from 'lucide-react';
import { noteService, captureToNote } from '../../services/noteService';
import { closeCaptureWindow, notifyNotesChanged, onCaptureOpen } from '../../platform';
import { useSpellcheck } from '../../utils/spellcheck';
import './notes.css';

/*
 * Global quick-capture box (NOTE-4, NOTE-5). Opens from the hotkey anywhere in
 * Windows. Enter saves to the Notes Inbox and closes; Shift+Enter = new line;
 * Esc closes. No title, no folder, no decisions.
 */
const CaptureBox = () => {
    const [text, setText] = useState('');
    const [saved, setSaved] = useState(false);
    const ref = useRef(null);
    const spell = useSpellcheck(); // NOTE-13: this window has no providers, so it reads the saved setting

    useEffect(() => {
        document.body.classList.add('nt-capture-body');
        ref.current?.focus();
        return onCaptureOpen(() => {
            setText('');
            setSaved(false);
            setTimeout(() => ref.current?.focus(), 20);
        });
    }, []);

    const save = async () => {
        const t = text.trim();
        if (!t) { closeCaptureWindow(); return; }
        const { title, content } = captureToNote(t);
        await noteService.create({ title, content, inbox: 1 });
        notifyNotesChanged();
        setSaved(true);
        setTimeout(() => {
            setText('');
            setSaved(false);
            closeCaptureWindow();
        }, 450);
    };

    return (
        <div className="nt-capture-win">
            <div className="nt-capture-head">
                <Inbox size={15} />
                <span>Capture to Inbox</span>
                <span className="nt-capture-keys">Enter save · Shift+Enter new line · Esc close</span>
            </div>
            {saved ? (
                <div className="nt-capture-saved"><Check size={18} strokeWidth={3} /> Saved to Inbox</div>
            ) : (
                <textarea
                    ref={ref}
                    className="nt-capture-input"
                    spellCheck={spell}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); save(); }
                        if (e.key === 'Escape') { e.preventDefault(); setText(''); closeCaptureWindow(); }
                    }}
                    placeholder="What's on your mind? Get it out, sort it later."
                    aria-label="Quick capture"
                    rows={3}
                />
            )}
        </div>
    );
};

export default CaptureBox;
