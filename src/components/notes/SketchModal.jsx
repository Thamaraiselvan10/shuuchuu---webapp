import React, { useEffect, useRef } from 'react';
import Modal from '../Modal';
import SketchPad, { parseStrokes, strokesToPng } from './SketchPad';

/** Sketch pad in a dialog, for sketch blocks inside notes. */
const SketchModal = ({ isOpen, initialStrokes = '[]', onClose, onSave }) => {
    const latest = useRef([]);
    useEffect(() => { if (isOpen) latest.current = parseStrokes(initialStrokes); }, [isOpen, initialStrokes]);

    const done = () => {
        onSave({ strokes: latest.current, png: strokesToPng(latest.current) });
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Sketch" maxWidth="980px">
            <div className="nt-sketch-modal">
                <SketchPad initialStrokes={initialStrokes} onChange={(s) => { latest.current = s; }} autoFocus />
                <div className="gl-confirm-actions">
                    <span className="gl-hint nt-sketch-tip">Tip: a pen tablet draws with pressure. Ctrl+Z undoes.</span>
                    <button type="button" className="tk-btn tk-btn-ghost" onClick={onClose}>Cancel</button>
                    <button type="button" className="tk-btn tk-btn-primary" onClick={done}>Done</button>
                </div>
            </div>
        </Modal>
    );
};

export default SketchModal;
