import React, { useEffect, useRef, useState } from 'react';
import { RotateCw, X, Upload, ShoppingBag, Trash2, Search } from '../icons';
import Modal from '../Modal';
import { STARTER_STICKERS } from '../../data/diaryData';
import { deleteWithUndo } from '../../utils/undo';
import { STICKER_GROUPS, searchStickers, stickerSvg } from '../../data/stickerArt';
import { Emoji } from '../icons/Emoji';

/*
 * Stickers (DIARY-3, DIARY-4 starter pack).
 * Placement: { id, kind: 'emoji' | 'art' (DIARY-6, drawn) | 'photo', value (emoji, art id or photo id), x (% of width), y (px), size (px), rot (deg) }
 */

const uid = () => Math.random().toString(36).slice(2, 10);

export const makePlacement = (kind, value, width = 600, top = 80) => ({
    // Lands in the right margin, so it decorates the page without covering words.
    id: uid(), kind, value, x: 82 + Math.random() * 8, y: top + Math.random() * 80, size: kind === 'emoji' ? 64 : kind === 'art' ? 96 : 110, rot: Math.round(Math.random() * 24 - 12),
});

/* ---------- Layer on the page ---------- */

export const StickerLayer = ({ placements, photos, onChange }) => {
    const ref = useRef(null);
    const [sel, setSel] = useState(null);
    const drag = useRef(null);
    const latest = useRef({ placements, onChange });
    latest.current = { placements, onChange };
    const alive = useRef(true);
    useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

    // Small and reversible: remove at once, Undo puts the same sticker back where it was (UI-1).
    const removePlacement = (p) => {
        setSel(null);
        deleteWithUndo({
            message: 'Sticker removed.',
            remove: () => latest.current.onChange(latest.current.placements.filter(x => x.id !== p.id)),
            restore: () => {
                if (!alive.current) throw new Error('The page is no longer open');
                const cur = latest.current.placements;
                if (!cur.some(x => x.id === p.id)) latest.current.onChange([...cur, p]);
            },
        });
    };

    useEffect(() => {
        const onKey = (e) => {
            if (!sel) return;
            if ((e.key === 'Delete' || e.key === 'Backspace') && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName) && !document.activeElement?.isContentEditable) {
                const p = placements.find(x => x.id === sel);
                if (p) removePlacement(p);
            }
            if (e.key === 'Escape') setSel(null);
        };
        const onDown = (e) => { if (!e.target.closest?.('.dy-sticker')) setSel(null); };
        window.addEventListener('keydown', onKey);
        window.addEventListener('mousedown', onDown);
        return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('mousedown', onDown); };
    }, [sel, placements, onChange]);

    const start = (e, p, mode) => {
        e.preventDefault();
        e.stopPropagation();
        setSel(p.id);
        const rect = ref.current.getBoundingClientRect();
        drag.current = { mode, id: p.id, sx: e.clientX, sy: e.clientY, orig: { ...p }, rect };
        e.currentTarget.setPointerCapture?.(e.pointerId);
    };
    const move = (e) => {
        const d = drag.current;
        if (!d) return;
        const dx = e.clientX - d.sx;
        const dy = e.clientY - d.sy;
        let next = { ...d.orig };
        if (d.mode === 'move') {
            next.x = Math.min(98, Math.max(2, d.orig.x + (dx / d.rect.width) * 100));
            next.y = Math.max(0, d.orig.y + dy);
        } else if (d.mode === 'size') {
            next.size = Math.min(320, Math.max(32, d.orig.size + Math.max(dx, dy)));
        } else if (d.mode === 'rot') {
            const cx = d.rect.left + (d.orig.x / 100) * d.rect.width;
            const cy = d.rect.top + d.orig.y;
            next.rot = Math.round((Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI + 90);
        }
        onChange(placements.map(p => (p.id === d.id ? next : p)), { transient: true });
    };
    const end = () => {
        if (drag.current) onChange(placements);
        drag.current = null;
    };

    return (
        <div className="dy-sticker-layer" ref={ref} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
            {placements.map(p => {
                const photo = p.kind === 'photo' ? photos.find(s => s.id === p.value) : null;
                if (p.kind === 'photo' && !photo) return null;
                return (
                    <div
                        key={p.id}
                        className={`dy-sticker ${sel === p.id ? 'is-sel' : ''}`}
                        style={{ left: `${p.x}%`, top: p.y, width: p.size, height: p.size, transform: `translate(-50%, -50%) rotate(${p.rot}deg)` }}
                        onPointerDown={(e) => start(e, p, 'move')}
                        title="Drag to move. Corner to resize, top dot to rotate. Delete to remove."
                    >
                        {p.kind === 'emoji'
                            ? <span className="dy-sticker-emoji" style={{ fontSize: p.size * 0.78 }}><Emoji e={p.value} /></span>
                            : p.kind === 'art'
                                ? <span className="dy-sticker-art" dangerouslySetInnerHTML={{ __html: stickerSvg(p.value) }} />
                                : <img src={photo.src} alt="" draggable={false} />}
                        {sel === p.id && (
                            <>
                                <span className="dy-st-rot" onPointerDown={(e) => start(e, p, 'rot')} title="Rotate"><RotateCw size={11} /></span>
                                <span className="dy-st-size" onPointerDown={(e) => start(e, p, 'size')} title="Resize" />
                                <button type="button" className="dy-st-del" onPointerDown={(e) => e.stopPropagation()} onClick={() => removePlacement(p)} aria-label="Remove sticker"><X size={11} /></button>
                            </>
                        )}
                    </div>
                );
            })}
        </div>
    );
};

/* ---------- Tray ---------- */

export const StickerTray = ({ photos, onPick, onMake, onDeletePhoto, onClose }) => {
    const ref = useRef(null);
    const [tab, setTab] = useState('moods');
    const [q, setQ] = useState('');
    useEffect(() => {
        const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
        const t = setTimeout(() => document.addEventListener('mousedown', onDown), 0);
        return () => { clearTimeout(t); document.removeEventListener('mousedown', onDown); };
    }, [onClose]);
    const tabs = [...STICKER_GROUPS.map(g => ({ id: g.id, label: g.label })), { id: 'starter', label: 'Emoji' }, { id: 'mine', label: 'Photos' }];
    const searching = q.trim().length > 0;
    const artList = searching ? searchStickers(q) : (STICKER_GROUPS.find(g => g.id === tab)?.items || []);
    const artGrid = (list) => (
        <div className="dy-tray-grid" role="list">
            {list.map(a => (
                <button key={a.id} type="button" role="listitem" className="dy-tray-item is-art" onClick={() => onPick('art', a.id)} title={a.name} aria-label={`Sticker ${a.name}`}
                    dangerouslySetInnerHTML={{ __html: stickerSvg(a.id) }} />
            ))}
        </div>
    );
    return (
        <div className="dy-tray" ref={ref} role="dialog" aria-label="Stickers">
            <label className="dy-tray-search">
                <Search size={13} />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search stickers" aria-label="Search stickers" />
            </label>
            {!searching && (
                <div className="dy-tray-tabs" role="tablist" aria-label="Sticker groups">
                    {tabs.map(t => (
                        <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`dy-tray-tab ${tab === t.id ? 'is-on' : ''}`} onClick={() => setTab(t.id)}>{t.label}</button>
                    ))}
                </div>
            )}
            {(searching || STICKER_GROUPS.some(g => g.id === tab)) && (artList.length ? artGrid(artList) : <p className="dy-tray-empty">No sticker matches "{q}".</p>)}
            {!searching && tab === 'starter' && (
                <div className="dy-tray-grid">
                    {STARTER_STICKERS.map(s => (
                        <button key={s} type="button" className="dy-tray-item" onClick={() => onPick('emoji', s)} aria-label="Sticker"><span><Emoji e={s} /></span></button>
                    ))}
                </div>
            )}
            {!searching && tab === 'mine' && (
                <div className="dy-tray-grid">
                    <button type="button" className="dy-tray-item is-make" onClick={onMake} title="Make a sticker from a photo"><Upload size={18} /></button>
                    {photos.map(p => (
                        <span key={p.id} className="dy-tray-photo">
                            <button type="button" className="dy-tray-item" onClick={() => onPick('photo', p.id)}><img src={p.src} alt={p.name} /></button>
                            <button type="button" className="dy-tray-del" onClick={() => onDeletePhoto(p)} aria-label="Delete sticker"><Trash2 size={10} /></button>
                        </span>
                    ))}
                </div>
            )}
            <button type="button" className="dy-shop" disabled title="The sticker shop opens when coins arrive (M7)"><ShoppingBag size={14} /> Sticker shop <span className="gl-soon">Soon</span></button>
        </div>
    );
};

/* ---------- Photo -> sticker ---------- */

const SHAPES = ['circle', 'rounded', 'heart', 'star'];
const OUT = 320;

const shapePath = (ctx, shape, s, pad) => {
    const c = s / 2;
    const r = c - pad;
    ctx.beginPath();
    if (shape === 'circle') ctx.arc(c, c, r, 0, Math.PI * 2);
    else if (shape === 'rounded') {
        const x = pad, y = pad, w = s - pad * 2, rr = w * 0.22;
        ctx.moveTo(x + rr, y);
        ctx.arcTo(x + w, y, x + w, y + w, rr);
        ctx.arcTo(x + w, y + w, x, y + w, rr);
        ctx.arcTo(x, y + w, x, y, rr);
        ctx.arcTo(x, y, x + w, y, rr);
    } else if (shape === 'heart') {
        const top = pad + r * 0.35;
        ctx.moveTo(c, s - pad);
        ctx.bezierCurveTo(pad - r * 0.1, c + r * 0.25, pad, top - r * 0.55, c - r * 0.5, top - r * 0.55);
        ctx.bezierCurveTo(c - r * 0.15, top - r * 0.55, c, top - r * 0.2, c, top);
        ctx.bezierCurveTo(c, top - r * 0.2, c + r * 0.15, top - r * 0.55, c + r * 0.5, top - r * 0.55);
        ctx.bezierCurveTo(s - pad, top - r * 0.55, s - pad + r * 0.1, c + r * 0.25, c, s - pad);
    } else {
        for (let i = 0; i < 10; i++) {
            const a = -Math.PI / 2 + (i * Math.PI) / 5;
            const rad = i % 2 === 0 ? r : r * 0.5;
            const px = c + Math.cos(a) * rad;
            const py = c + Math.sin(a) * rad;
            if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
    }
    ctx.closePath();
};

export const StickerMaker = ({ isOpen, onClose, onSave }) => {
    const [img, setImg] = useState(null);
    const [shape, setShape] = useState('circle');
    const [zoom, setZoom] = useState(1);
    const [off, setOff] = useState({ x: 0, y: 0 });
    const canvasRef = useRef(null);
    const dragRef = useRef(null);

    useEffect(() => { if (isOpen) { setImg(null); setShape('circle'); setZoom(1); setOff({ x: 0, y: 0 }); } }, [isOpen]);

    const render = (target, size) => {
        const ctx = target.getContext('2d');
        ctx.clearRect(0, 0, size, size);
        if (!img) return;
        const pad = size * 0.06;
        // white die-cut border + soft shadow
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.25)';
        ctx.shadowBlur = size * 0.03;
        ctx.shadowOffsetY = size * 0.01;
        shapePath(ctx, shape, size, pad * 0.35);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.restore();
        ctx.save();
        shapePath(ctx, shape, size, pad);
        ctx.clip();
        const scale = (Math.max(size / img.width, size / img.height)) * zoom;
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2 + off.x * (size / OUT), (size - h) / 2 + off.y * (size / OUT), w, h);
        ctx.restore();
    };

    useEffect(() => { if (canvasRef.current) render(canvasRef.current, OUT); });

    const load = (file) => {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            const im = new Image();
            im.onload = () => { setImg(im); setZoom(1); setOff({ x: 0, y: 0 }); };
            im.src = reader.result;
        };
        reader.readAsDataURL(file);
    };

    const save = () => {
        const c = document.createElement('canvas');
        c.width = OUT;
        c.height = OUT;
        render(c, OUT);
        onSave(c.toDataURL('image/png'));
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Make a sticker" maxWidth="520px">
            <div className="gl-form dy-maker">
                {!img ? (
                    <label className="dy-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); load(e.dataTransfer.files?.[0]); }}>
                        <Upload size={26} />
                        <strong>Choose a photo</strong>
                        <span>or drop one here. It stays on this computer.</span>
                        <input type="file" accept="image/*" onChange={(e) => load(e.target.files?.[0])} hidden />
                    </label>
                ) : (
                    <>
                        <div
                            className="dy-maker-stage"
                            onPointerDown={(e) => { dragRef.current = { x: e.clientX, y: e.clientY, o: off }; e.currentTarget.setPointerCapture(e.pointerId); }}
                            onPointerMove={(e) => { const d = dragRef.current; if (d) setOff({ x: d.o.x + (e.clientX - d.x), y: d.o.y + (e.clientY - d.y) }); }}
                            onPointerUp={() => { dragRef.current = null; }}
                        >
                            <canvas ref={canvasRef} width={OUT} height={OUT} />
                        </div>
                        <div className="gl-seg" role="radiogroup" aria-label="Shape">
                            {SHAPES.map(s => (
                                <button key={s} type="button" role="radio" aria-checked={shape === s} className={`gl-seg-btn ${shape === s ? 'is-on' : ''}`} onClick={() => setShape(s)}>
                                    {s[0].toUpperCase() + s.slice(1)}
                                </button>
                            ))}
                        </div>
                        <label className="dy-zoom">Zoom <input type="range" min="1" max="3" step="0.05" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} /></label>
                        <p className="gl-hint">Drag the photo to choose what's inside the shape.</p>
                    </>
                )}
                <div className="gl-confirm-actions">
                    {img && <button type="button" className="tk-btn tk-btn-quiet" onClick={() => setImg(null)}>Other photo</button>}
                    <button type="button" className="tk-btn tk-btn-ghost" onClick={onClose}>Cancel</button>
                    <button type="button" className="tk-btn tk-btn-primary" disabled={!img} onClick={save}>Save sticker</button>
                </div>
            </div>
        </Modal>
    );
};
