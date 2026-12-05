import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pen, Highlighter, Eraser, Undo2, Redo2, Trash2 } from 'lucide-react';
import { deleteWithUndo } from '../../utils/undo';

/*
 * Drawing space (NOTE-2). Strokes are kept as data (editable later) and
 * exported as a PNG on paper. Pen tablets give pressure via pointer events.
 */

export const SKETCH_W = 1600;
export const SKETCH_H = 1000;
const PAPER = '#fbfaf7';
const COLORS = ['#1f2937', '#2563eb', '#dc2626', '#16a34a', '#7c3aed', '#f59e0b'];
const SIZES = [{ id: 's', w: 2 }, { id: 'm', w: 4 }, { id: 'l', w: 9 }];

const drawStroke = (ctx, s) => {
    const pts = s.points;
    if (!pts.length) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = s.color;
    ctx.fillStyle = s.color;
    if (s.tool === 'eraser') ctx.globalCompositeOperation = 'destination-out';
    if (s.tool === 'highlighter') { ctx.globalAlpha = 0.32; ctx.globalCompositeOperation = 'multiply'; }
    const base = s.tool === 'highlighter' ? s.size * 4 : s.tool === 'eraser' ? s.size * 5 : s.size;
    if (pts.length === 1) {
        ctx.beginPath();
        ctx.arc(pts[0][0], pts[0][1], base / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
    }
    if (s.tool === 'pen') {
        // Variable width from pressure: short quadratic segments.
        for (let i = 1; i < pts.length; i++) {
            const [x0, y0, p0] = pts[i - 1];
            const [x1, y1, p1] = pts[i];
            ctx.lineWidth = base * (0.45 + 0.9 * ((p0 + p1) / 2));
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y1);
            ctx.stroke();
        }
    } else {
        ctx.lineWidth = base;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length - 1; i++) {
            const mx = (pts[i][0] + pts[i + 1][0]) / 2;
            const my = (pts[i][1] + pts[i + 1][1]) / 2;
            ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
        }
        const last = pts[pts.length - 1];
        ctx.lineTo(last[0], last[1]);
        ctx.stroke();
    }
    ctx.restore();
};

/** Render strokes to a PNG data URL on paper (for previews and note blocks). */
export const strokesToPng = (strokes) => {
    const layer = document.createElement('canvas');
    layer.width = SKETCH_W;
    layer.height = SKETCH_H;
    const lctx = layer.getContext('2d');
    strokes.forEach(s => drawStroke(lctx, s));
    const out = document.createElement('canvas');
    // Half resolution keeps notes small.
    out.width = SKETCH_W / 2;
    out.height = SKETCH_H / 2;
    const octx = out.getContext('2d');
    octx.fillStyle = PAPER;
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(layer, 0, 0, out.width, out.height);
    return out.toDataURL('image/png');
};

export const parseStrokes = (json) => {
    try {
        const v = typeof json === 'string' ? JSON.parse(json) : json;
        return Array.isArray(v) ? v : [];
    } catch {
        return [];
    }
};

const SketchPad = ({ initialStrokes = [], onChange, autoFocus = false }) => {
    const canvasRef = useRef(null);
    const [strokes, setStrokes] = useState(() => parseStrokes(initialStrokes));
    const [redo, setRedo] = useState([]);
    const [tool, setTool] = useState('pen');
    const [color, setColor] = useState(COLORS[0]);
    const [size, setSize] = useState('m');
    const current = useRef(null);
    const strokesRef = useRef(strokes);
    strokesRef.current = strokes;

    const redraw = useCallback((list) => {
        const c = canvasRef.current;
        if (!c) return;
        const ctx = c.getContext('2d');
        ctx.clearRect(0, 0, SKETCH_W, SKETCH_H);
        list.forEach(s => drawStroke(ctx, s));
    }, []);

    useEffect(() => { redraw(strokes); }, [strokes, redraw]);

    const commit = (list) => {
        setStrokes(list);
        onChange?.(list);
    };

    const toPoint = (e) => {
        const r = canvasRef.current.getBoundingClientRect();
        const pressure = e.pointerType === 'pen' ? (e.pressure || 0.5) : 0.5;
        return [((e.clientX - r.left) / r.width) * SKETCH_W, ((e.clientY - r.top) / r.height) * SKETCH_H, pressure];
    };

    const down = (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const w = SIZES.find(s => s.id === size).w;
        current.current = { tool, color: tool === 'eraser' ? '#000' : color, size: w, points: [toPoint(e)] };
        drawStroke(canvasRef.current.getContext('2d'), current.current);
    };
    const move = (e) => {
        const s = current.current;
        if (!s) return;
        const evs = e.nativeEvent.getCoalescedEvents ? e.nativeEvent.getCoalescedEvents() : [e.nativeEvent];
        evs.forEach(ev => s.points.push(toPoint(ev)));
        // Redraw everything for tools with blending; pen draws incrementally.
        if (s.tool === 'pen') {
            const n = s.points.length;
            drawStroke(canvasRef.current.getContext('2d'), { ...s, points: s.points.slice(Math.max(0, n - evs.length - 1)) });
        } else {
            redraw([...strokesRef.current, s]);
        }
    };
    const up = () => {
        const s = current.current;
        current.current = null;
        if (!s) return;
        setRedo([]);
        commit([...strokesRef.current, s]);
    };

    const undo = () => {
        if (!strokes.length) return;
        setRedo(r => [...r, strokes[strokes.length - 1]]);
        commit(strokes.slice(0, -1));
    };
    const doRedo = () => {
        if (!redo.length) return;
        const s = redo[redo.length - 1];
        setRedo(r => r.slice(0, -1));
        commit([...strokes, s]);
    };
    // Small and reversible: clear at once, keep the strokes in memory so Undo brings the drawing back (UI-1).
    const clear = () => {
        if (!strokes.length) return;
        const before = strokes;
        deleteWithUndo({
            message: 'Sketch cleared.',
            remove: () => { setRedo([]); commit([]); },
            restore: () => commit(before),
        });
    };

    useEffect(() => {
        const onKey = (e) => {
            if (!(e.ctrlKey || e.metaKey)) return;
            if (e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
            if (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey)) { e.preventDefault(); doRedo(); }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });

    return (
        <div className="nt-sketchpad">
            <div className="nt-sketch-tools" role="toolbar" aria-label="Drawing tools">
                {[['pen', Pen, 'Pen'], ['highlighter', Highlighter, 'Highlighter'], ['eraser', Eraser, 'Eraser']].map(([id, Icon, label]) => (
                    <button key={id} type="button" className={`nt-tool ${tool === id ? 'is-on' : ''}`} onClick={() => setTool(id)} title={label} aria-pressed={tool === id}>
                        <Icon size={16} />
                    </button>
                ))}
                <span className="nt-tool-sep" />
                {COLORS.map(c => (
                    <button key={c} type="button" className={`nt-color ${color === c && tool !== 'eraser' ? 'is-on' : ''}`} style={{ background: c }}
                        onClick={() => { setColor(c); if (tool === 'eraser') setTool('pen'); }} aria-label={`Color ${c}`} />
                ))}
                <span className="nt-tool-sep" />
                {SIZES.map(s => (
                    <button key={s.id} type="button" className={`nt-size ${size === s.id ? 'is-on' : ''}`} onClick={() => setSize(s.id)} aria-label={`Size ${s.id}`}>
                        <span style={{ width: s.w + 4, height: s.w + 4 }} />
                    </button>
                ))}
                <span className="nt-tool-sep" />
                <button type="button" className="nt-tool" onClick={undo} disabled={!strokes.length} title="Undo (Ctrl+Z)"><Undo2 size={16} /></button>
                <button type="button" className="nt-tool" onClick={doRedo} disabled={!redo.length} title="Redo (Ctrl+Y)"><Redo2 size={16} /></button>
                <button type="button" className="nt-tool" onClick={clear} disabled={!strokes.length} title="Clear"><Trash2 size={16} /></button>
            </div>
            <div className="nt-paper">
                <canvas
                    ref={canvasRef}
                    width={SKETCH_W}
                    height={SKETCH_H}
                    className={`nt-canvas tool-${tool}`}
                    onPointerDown={down}
                    onPointerMove={move}
                    onPointerUp={up}
                    onPointerCancel={up}
                    tabIndex={autoFocus ? 0 : -1}
                    aria-label="Drawing canvas"
                />
            </div>
        </div>
    );
};

export default SketchPad;
