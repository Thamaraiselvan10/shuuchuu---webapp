import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { v4 as uuidv4 } from 'uuid';
import { ArrowLeft, Camera, Check, Download, Globe, LayoutGrid, MoreHorizontal, Pencil, Redo2, Trash2, Undo2 } from '../icons';
import ActionMenu from '../ActionMenu';
import Modal from '../Modal';
import { GameShell } from '../game/GameShell';
import { saveSnapshot } from '../game/snapshot';
import { useToast } from '../../context/ToastContext';
import { deleteWithUndo } from '../../utils/undo';
import { saveImageFile } from '../../platform';
import { cornerService } from '../../services/cornerService';
import { cornerItem, tabOfCategory } from '../../data/cornerItems';
import { cornerShape, shapeBounds, shapeLevels } from '../../data/cornerShapes';
import { mergeDecor } from '../../data/cornerDecor';
import { cornerWorld } from '../../data/cornerWorlds';
import {
    cycleSelect, findFreeSpot, inFootprint, mirrorProps, normAngle, placementFor, rehome, ringRotation, SNAP_ANGLE, surfaceY,
    viewNudge, wallAlongSign,
} from '../../utils/cornerRules';
import { CornerScene } from './CornerScene';
import { ItemSheet } from './ItemSheet';
import { DecoratePanel } from './DecoratePanel';
import { ThumbRenderer, useThumb } from './ItemThumbs';
import { PropToolbar } from './PropToolbar';
import { WorldPicker } from './WorldPicker';
import { ShapePicker } from './ShapePicker';
import './corners.css';

/*
 * The Shuuchuu Corners editor (GAME-7). Every edit is an op { fwd, back } of { rows, corner, db }: it is applied to the screen at
 * once, written through cornerService in order (autosave, no Save button) and kept for Undo and Redo. Pointer work comes from
 * CornerScene one surface at a time; a microtask batch turns the surfaces under one native event into one decision.
 * Nothing here touches coins (rule 5).
 */

const MOVE_KEYS = ['x', 'y', 'z', 'rot', 'wall', 'scale'];
const DRAG_SLOP = { touch: 10, pen: 6, mouse: 4 };
const num = (n, d = 0) => (Number.isFinite(Number(n)) ? Number(n) : d);
const r3 = (n) => Math.round(n * 1000) / 1000;
const pick = (o, keys) => Object.fromEntries(keys.map(k => [k, o[k] ?? null]));
const same = (a, b) => (typeof a === 'number' || typeof b === 'number' ? Math.abs(num(a) - num(b)) < 1e-3 : (a ?? null) === (b ?? null));
const typing = (el) => !!el && (['TEXTAREA', 'SELECT'].includes(el.tagName) || (el.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button'].includes(el.type)) || el.isContentEditable);
const nextFrames = (n = 2) => new Promise((res) => { const step = (k) => (k <= 0 ? res() : requestAnimationFrame(() => step(k - 1))); step(n); });
const HISTORY_MAX = 100;

/* ---------- ops ---------- */

const updateOp = (id, before, after) => ({
    fwd: { rows: rs => rs.map(r => (r.id === id ? { ...r, ...after } : r)), db: () => cornerService.updateProp(id, after) },
    back: { rows: rs => rs.map(r => (r.id === id ? { ...r, ...before } : r)), db: () => cornerService.updateProp(id, before) },
});
const addOp = (row) => ({
    fwd: { rows: rs => [...rs.filter(r => r.id !== row.id), row], db: () => cornerService.restoreProp(row) },
    back: { rows: rs => rs.filter(r => r.id !== row.id), db: () => cornerService.removeProp(row.id) },
});
const removeOp = (row) => { const a = addOp(row); return { fwd: a.back, back: a.fwd }; };
const batchOp = (ops) => {
    const dir = (name, list) => ({
        rows: (rs) => list.reduce((acc, o) => (o[name].rows ? o[name].rows(acc) : acc), rs),
        corner: list.reduce((acc, o) => (o[name].corner ? { ...(acc || {}), ...o[name].corner } : acc), null),
        db: async () => { for (const o of list) if (o[name].db) await o[name].db(); },
    });
    return { fwd: dir('fwd', ops), back: dir('back', [...ops].reverse()) };
};

/* Things standing on a surface go with it: the new place of every rider when `id` changes by `patch`. Returns Map id -> patch. */
const carry = (rows, id, patch, out = new Map(), seen = new Set()) => {
    const old = rows.find(r => r.id === id);
    if (!old) return out;
    const it = cornerItem(old.item_id);
    const nw = { ...old, ...patch };
    out.set(id, { ...(out.get(id) || {}), ...patch });
    seen.add(id);
    if (it && it.surfaceTop != null) {
        const oldSurf = surfaceY(old, it), newSurf = surfaceY(nw, it);
        const oc = Math.cos(num(old.rot)), os = Math.sin(num(old.rot)), nc = Math.cos(num(nw.rot)), ns = Math.sin(num(nw.rot));
        const os2 = num(old.scale, 1), ns2 = num(nw.scale, 1);
        for (const p of rows) {
            if (seen.has(p.id)) continue;
            const pit = cornerItem(p.item_id);
            if (!pit || pit.kind !== 'stack') continue;
            if (Math.abs(num(p.y) - oldSurf) > 0.03 || !inFootprint(old, it, p.x, p.z)) continue;
            const dx = num(p.x) - num(old.x), dz = num(p.z) - num(old.z);
            const lx = (dx * oc - dz * os) / os2, lz = (dx * os + dz * oc) / os2;
            carry(rows, p.id, {
                x: r3(num(nw.x) + lx * ns2 * nc + lz * ns2 * ns), y: r3(newSurf), z: r3(num(nw.z) - lx * ns2 * ns + lz * ns2 * nc),
                rot: r3(num(p.rot) + num(nw.rot) - num(old.rot)),
            }, out, seen);
        }
    }
    return out;
};

/* The small picture in the "In this room" list. */
const RowThumb = ({ itemId }) => {
    const t = useThumb(itemId, 0);
    return <span className="cc-mini">{t ? <img src={t} alt="" draggable={false} /> : null}</span>;
};

export const CornerEditor = ({ corner: cornerIn, startCategory, onExit, onCornerChange }) => {
    const navigate = useNavigate();
    const { showToast } = useToast() || {};

    const [corner, setCorner] = useState(cornerIn);
    const [rows, setRows] = useState([]);
    const [loaded, setLoaded] = useState(false);
    const [selectedId, setSelectedIdState] = useState(null);
    const [hoverId, setHoverId] = useState(null);
    const [ghost, setGhost] = useState(null);
    const [snap, setSnap] = useState(() => { try { return localStorage.getItem('cc_snap') === '1'; } catch { return false; } });
    const [tab, setTab] = useState(() => tabOfCategory(startCategory || cornerWorld(cornerIn.world).firstCategory || 'furniture'));
    const [inRoom, setInRoom] = useState(false); // the "In this room" list instead of the item tabs
    const [levelIdx, setLevelIdx] = useState(0); // the floor new things are put on (rooms with more than one floor)
    const [picked, setPicked] = useState({});
    const [saved, setSaved] = useState(true);
    const [hist, setHist] = useState({ undo: 0, redo: 0 });
    const [modal, setModal] = useState(null); // 'rename' | 'world' | 'shape'
    const [nameDraft, setNameDraft] = useState('');
    const [chip, setChip] = useState(null); // { item, x, y } while a card is dragged

    const rowsRef = useRef([]);
    const cornerRef = useRef(cornerIn);
    const selRef = useRef(null);
    const snapRef = useRef(snap);
    const undoRef = useRef([]);
    const redoRef = useRef([]);
    const chainRef = useRef(Promise.resolve());
    const pendingRef = useRef(0);
    const captureRef = useRef(null);
    const camLockRef = useRef(null);
    const batchRef = useRef(null);
    const moveRef = useRef(null);
    const handleRef = useRef(null);
    const lastHandleEndRef = useRef(0);
    const cardDragRef = useRef(null);
    const ghostRef = useRef(null);
    const swallowClickRef = useRef(false);
    const lastDragEndRef = useRef(0);
    const thumbTimerRef = useRef(0);
    const modalRef = useRef(null);
    modalRef.current = modal;
    snapRef.current = snap;

    const shape = useMemo(() => cornerShape(corner.shape), [corner.shape]);
    const world = useMemo(() => cornerWorld(corner.world), [corner.world]);
    const shapeRef = useRef(shape);
    shapeRef.current = shape;
    const levels = useMemo(() => shapeLevels(shape), [shape]);
    const levelRef = useRef(0);
    levelRef.current = levels[Math.min(levelIdx, levels.length - 1)] ?? 0;
    useEffect(() => { setLevelIdx(0); }, [corner.shape]);

    const setSelected = useCallback((id) => { selRef.current = id; setSelectedIdState(id); }, []);
    const setRowsBoth = useCallback((fn) => { const next = fn(rowsRef.current); rowsRef.current = next; setRows(next); }, []);
    const camLock = useCallback((locked) => camLockRef.current?.setEnabled(!locked), []);

    /* ---------- load ---------- */

    useEffect(() => {
        let live = true;
        (async () => {
            const [list, vases] = await Promise.all([cornerService.listProps(cornerIn.id), cornerService.pickedVases().catch(() => ({}))]);
            if (!live) return;
            rowsRef.current = list;
            setRows(list);
            setPicked(vases);
            setLoaded(true);
        })();
        return () => { live = false; };
    }, [cornerIn.id]);

    /* ---------- saving ---------- */

    const captureThumb = useCallback(async () => {
        const url = captureRef.current?.();
        if (!url) return;
        await new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
                try {
                    const w = 360, h = Math.max(1, Math.round((img.height / img.width) * w));
                    const c = document.createElement('canvas');
                    c.width = w; c.height = h;
                    c.getContext('2d').drawImage(img, 0, 0, w, h);
                    cornerService.setThumb(cornerRef.current.id, c.toDataURL('image/jpeg', 0.65)).finally(resolve);
                } catch { resolve(); }
            };
            img.onerror = () => resolve();
            img.src = url;
        });
    }, []);

    const write = useCallback((fn) => {
        pendingRef.current += 1;
        setSaved(false);
        chainRef.current = chainRef.current.then(fn).catch((e) => console.error('Shuuchuu Corners: save failed', e)).then(async () => {
            pendingRef.current -= 1;
            if (pendingRef.current === 0) {
                try { await cornerService.touch(cornerRef.current.id); } catch { /* the room still saved */ }
                setSaved(true);
                clearTimeout(thumbTimerRef.current);
                thumbTimerRef.current = setTimeout(() => { captureThumb(); }, 1500);
            }
        });
    }, [captureThumb]);

    useEffect(() => () => clearTimeout(thumbTimerRef.current), []);

    /* ---------- history ---------- */

    const flags = () => setHist({ undo: undoRef.current.length, redo: redoRef.current.length });

    const apply = useCallback((dir) => {
        if (dir.rows) setRowsBoth(dir.rows);
        if (dir.corner) {
            cornerRef.current = { ...cornerRef.current, ...dir.corner };
            setCorner(cornerRef.current);
            onCornerChange?.(cornerRef.current);
        }
        if (dir.db) write(dir.db);
        if (selRef.current && !rowsRef.current.some(r => r.id === selRef.current)) setSelected(null);
    }, [onCornerChange, setRowsBoth, setSelected, write]);

    const commit = useCallback((op, { merge = null } = {}) => {
        apply(op.fwd);
        const last = undoRef.current[undoRef.current.length - 1];
        if (merge && last && last.merge === merge && Date.now() - last.t < 900) {
            last.fwd = op.fwd; last.t = Date.now();
        } else {
            undoRef.current.push({ ...op, merge, t: Date.now() });
            if (undoRef.current.length > HISTORY_MAX) undoRef.current.shift();
        }
        redoRef.current = [];
        flags();
        return undoRef.current[undoRef.current.length - 1];
    }, [apply]);

    const undo = useCallback(() => {
        const op = undoRef.current.pop();
        if (!op) return;
        apply(op.back);
        redoRef.current.push(op);
        flags();
    }, [apply]);

    const redo = useCallback(() => {
        const op = redoRef.current.pop();
        if (!op) return;
        apply(op.fwd);
        undoRef.current.push(op);
        flags();
    }, [apply]);

    /** Undo one specific op wherever it sits (the Undo toast of a delete). */
    const revert = useCallback((op) => {
        undoRef.current = undoRef.current.filter(o => o !== op);
        apply(op.back);
        flags();
    }, [apply]);

    /* ---------- helpers ---------- */

    const others = (ignoreId) => rowsRef.current.filter(r => r.id !== ignoreId);

    const editMany = useCallback((patches, merge = null) => {
        const ops = [];
        for (const [id, patch] of patches) {
            const row = rowsRef.current.find(r => r.id === id);
            if (!row) continue;
            const keys = Object.keys(patch).filter(k => !same(row[k], patch[k]));
            if (!keys.length) continue;
            ops.push(updateOp(id, pick(row, keys), pick(patch, keys)));
        }
        if (ops.length) commit(batchOp(ops), { merge });
    }, [commit]);

    /** A new place for a prop after its rot, scale, mirror or wall piece changed; riders follow. */
    const reshape = useCallback((id, fields, merge) => {
        const row = rowsRef.current.find(r => r.id === id);
        const item = row && cornerItem(row.item_id);
        if (!item) return;
        const rot = fields.rot ?? row.rot, scale = fields.scale ?? row.scale;
        const spot = placementFor(shapeRef.current, others(id), cornerItem, item, { x: row.x, y: row.y, z: row.z }, { rot, scale, ignoreId: id, hintWall: row.wall, level: num(row.y) });
        const patch = { ...fields, ...(spot ? { x: spot.x, y: spot.y, z: spot.z, rot: spot.rot, wall: spot.wall } : {}) };
        editMany(carry(rowsRef.current, id, patch), merge);
    }, [editMany]);

    const centre = useMemo(() => { const b = shapeBounds(shape); return { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 }; }, [shape]);
    /** The middle of the floors at one height (where new things go on that floor). */
    const levelCentre = useCallback((level) => {
        const sl = shapeRef.current.slabs.filter(x => Math.abs(x.y - level) < 0.05);
        if (!sl.length) return centre;
        const area = sl.reduce((a2, x) => a2 + x.w * x.d, 0);
        return { x: sl.reduce((a2, x) => a2 + (x.x + x.w / 2) * x.w * x.d, 0) / area, z: sl.reduce((a2, x) => a2 + (x.z + x.d / 2) * x.w * x.d, 0) / area };
    }, [centre]);

    /** Where a new item goes when it is added by a click: a free spot near the middle of the chosen floor (on a table for small things). */
    const spotForNew = useCallback((item) => {
        const list = rowsRef.current;
        const level = shapeLevels(shapeRef.current).length > 1 ? levelRef.current : null;
        const mid = levelCentre(level ?? 0);
        if (item.kind === 'stack') {
            const surfaces = list.filter(r => { const it = cornerItem(r.item_id); return it && it.surfaceTop != null && it.kind !== 'wall' && (level == null || Math.abs(num(r.y) - level) < 0.05); })
                .map(r => ({ r, d: Math.hypot(r.x - mid.x, r.z - mid.z), busy: list.filter(p => cornerItem(p.item_id)?.kind === 'stack' && Math.abs(p.y - surfaceY(r, cornerItem(r.item_id))) < 0.03 && inFootprint(r, cornerItem(r.item_id), p.x, p.z)).length }))
                .sort((a2, b2) => (a2.busy - b2.busy) || (a2.d - b2.d));
            const s2 = surfaces.find(x => x.busy < 3);
            if (s2) {
                const sit = cornerItem(s2.r.item_id);
                const off = ((s2.busy % 3) - 1) * Math.min(0.3, sit.w * 0.3);
                const c = Math.cos(num(s2.r.rot)), sn = Math.sin(num(s2.r.rot));
                return placementFor(shapeRef.current, list, cornerItem, item, { x: s2.r.x + off * c, z: s2.r.z - off * sn }, { level: num(s2.r.y) + 0.8 });
            }
        }
        return findFreeSpot(shapeRef.current, list, cornerItem, item, mid, { level });
    }, [levelCentre]);

    // People come in a different set of clothes each time, so a few of them do not look alike.
    const nextVariant = (item) => (item.category === 'people' ? rowsRef.current.filter(r => r.item_id.startsWith('person-')).length % item.variants.length : 0);
    const addItem = useCallback((item, spot = null) => {
        const s = spot || spotForNew(item);
        if (!s) { showToast?.('This room has no wall tall enough for that. Try another shape.', 'info'); return; }
        const t = new Date().toISOString();
        const row = { id: uuidv4(), corner_id: cornerRef.current.id, item_id: item.id, variant: nextVariant(item), x: s.x, y: s.y, z: s.z, rot: s.rot || 0, scale: 1, mirror: 0, wall: s.wall || null, created_at: t, updated_at: t };
        commit(addOp(row));
        setSelected(row.id);
    }, [commit, setSelected, showToast, spotForNew]);

    const onAdd = useCallback((item) => {
        if (Date.now() - lastDragEndRef.current < 400) return; // the click that ends a card drag
        addItem(item);
    }, [addItem]);

    /* ---------- where would a piece go for these surfaces ---------- */

    const placeAt = useCallback((item, b, { rot = 0, scale = 1, ignoreId = null, hintWall = null, off = null } = {}) => {
        const pts = b.props.filter(p => p.id !== ignoreId && p.point && cornerItem(rowsRef.current.find(r => r.id === p.id)?.item_id)?.surfaceTop != null);
        let pt = null;
        if (item.kind === 'wall') {
            pt = b.wall || (b.floor && { ...b.floor, y: num(b.floor.y) + 1.6 });
        } else if (item.kind === 'stack') {
            pt = (pts[0] && pts[0].point) || b.floor || b.wall;
        } else {
            pt = b.floor || b.wall;
            if (pt && off) pt = { ...pt, x: pt.x + off.x, z: pt.z + off.z };
        }
        if (!pt) return null;
        // On a surface the point's height tells the floor; otherwise the floor under the pointer does (floors stand one above the other).
        const onSurface = item.kind === 'stack' && pts[0] && pts[0].point === pt;
        return placementFor(shapeRef.current, others(ignoreId), cornerItem, item, pt, { rot, scale, snap: snapRef.current, ignoreId, hintWall, ...(onSurface ? { level: pt.y } : { slabId: b.floorSlab }) });
    }, []);

    /* ---------- pointer decisions (one per native event) ---------- */

    const onDown = useCallback((b) => {
        if (b.button !== 0 || cardDragRef.current?.active || !b.hits.length || handleRef.current) return;
        const sel = selRef.current;
        // A finger on something not yet selected only taps (the click selects it); the drag stays free to turn the camera.
        if (b.pointerType === 'touch' && !(sel && b.hits.includes(sel))) return;
        const id = sel && b.hits.includes(sel) ? sel : b.hits[0];
        const row = rowsRef.current.find(r => r.id === id);
        const item = row && cornerItem(row.item_id);
        if (!item) return;
        if (id !== sel) { setSelected(id); swallowClickRef.current = true; }
        let off = { x: 0, z: 0 };
        if (item.kind !== 'stack' && item.kind !== 'wall' && b.floor) {
            const lim = Math.max(item.w, item.d) * num(row.scale, 1);
            off = { x: Math.max(-lim, Math.min(lim, row.x - b.floor.x)), z: Math.max(-lim, Math.min(lim, row.z - b.floor.z)) };
        }
        moveRef.current = { id, sx: b.x, sy: b.y, started: false, off, snapshot: rowsRef.current, slop: DRAG_SLOP[b.pointerType] || 4 };
        camLock(true);
    }, [camLock, setSelected]);

    const onMove = useCallback((b) => {
        const cd = cardDragRef.current;
        if (cd?.active) {
            const s = placeAt(cd.item, b, {});
            const g = s ? { itemId: cd.item.id, variant: 0, x: s.x, y: s.y, z: s.z, rot: s.rot || 0, scale: 1, mirror: 0, ok: true, wall: s.wall || null } : null;
            ghostRef.current = g;
            setGhost(g);
            return;
        }
        const mv = moveRef.current;
        if (!mv || !(b.buttons & 1)) return;
        if (!mv.started) { if (Math.hypot(b.x - mv.sx, b.y - mv.sy) < mv.slop) return; mv.started = true; setHoverId(null); }
        const row = rowsRef.current.find(r => r.id === mv.id);
        const item = row && cornerItem(row.item_id);
        if (!item) return;
        const s = placeAt(item, b, { rot: num(row.rot), scale: num(row.scale, 1), ignoreId: mv.id, hintWall: row.wall, off: mv.off });
        if (!s) return;
        const patches = carry(rowsRef.current, mv.id, { x: s.x, y: s.y, z: s.z, rot: s.rot, wall: s.wall });
        setRowsBoth(rs => rs.map(r => (patches.has(r.id) ? { ...r, ...patches.get(r.id) } : r)));
    }, [placeAt, setRowsBoth]);

    const onClick = useCallback((b) => {
        if (swallowClickRef.current) { swallowClickRef.current = false; return; }
        if (cardDragRef.current?.active) return;
        setSelected(b.hits.length ? cycleSelect(b.hits, selRef.current) : null);
    }, [setSelected]);

    const onScenePointer = useCallback((ev) => {
        if (ev.type === 'over') { if (!moveRef.current?.started && !cardDragRef.current?.active) setHoverId(ev.propId); return; }
        if (ev.type === 'out') { setHoverId(h => (h === ev.propId ? null : h)); return; }
        if (ev.type === 'up') return;
        const native = ev.event?.nativeEvent;
        let b = batchRef.current;
        if (!b || b.native !== native || b.type !== ev.type) {
            b = { native, type: ev.type, floor: null, floorSlab: null, wall: null, props: [], hits: ev.hits || [], x: native?.clientX ?? 0, y: native?.clientY ?? 0, button: native?.button ?? 0, buttons: native?.buttons ?? 0, pointerType: native?.pointerType || 'mouse' };
            batchRef.current = b;
            const mine = b;
            queueMicrotask(() => {
                if (batchRef.current === mine) batchRef.current = null;
                if (mine.type === 'down') onDown(mine); else if (mine.type === 'move') onMove(mine); else if (mine.type === 'click') onClick(mine);
            });
        }
        if (ev.target === 'floor' && !b.floor && ev.point) { b.floor = ev.point; b.floorSlab = ev.slabId || null; }
        else if (ev.target === 'wall' && !b.wall && ev.point) b.wall = ev.point;
        else if (ev.target === 'prop') b.props.push({ id: ev.propId, point: ev.point });
        if ((ev.hits || []).length > b.hits.length) b.hits = ev.hits;
    }, [onClick, onDown, onMove]);

    const onPointerMissed = useCallback((e) => {
        if ((e?.delta || 0) > 4 || cardDragRef.current?.active || Date.now() - lastHandleEndRef.current < 400) return;
        swallowClickRef.current = false;
        setSelected(null);
    }, [setSelected]);

    /** One history step for everything that differs from `snapshot` (the end of a drag). */
    const commitDiff = useCallback((snapshot) => {
        const ops = [];
        for (const r of rowsRef.current) {
            const o = snapshot.find(x => x.id === r.id);
            if (!o) continue;
            const keys = MOVE_KEYS.filter(k => !same(o[k], r[k]));
            if (keys.length) ops.push(updateOp(r.id, pick(o, keys), pick(r, keys)));
        }
        if (ops.length) commit(batchOp(ops));
    }, [commit]);

    /* ---------- the in-scene handles: turn ring of the selected prop ---------- */

    const onHandle = useCallback((phase, kind, info) => {
        if (phase === 'start') {
            const row = rowsRef.current.find(r => r.id === selRef.current);
            if (!row) return;
            moveRef.current = null;
            handleRef.current = { kind, id: row.id, a0: info.angle, rot0: num(row.rot), snapshot: rowsRef.current };
            setHoverId(null);
            camLock(true);
            return;
        }
        const h = handleRef.current;
        if (!h) return;
        if (phase === 'end') {
            handleRef.current = null;
            lastHandleEndRef.current = Date.now();
            camLock(false);
            commitDiff(h.snapshot);
            return;
        }
        const row = rowsRef.current.find(r => r.id === h.id);
        const item = row && cornerItem(row.item_id);
        if (!item) return;
        const fields = { rot: ringRotation(h.rot0, h.a0, info.angle, snapRef.current) };
        const spot = placementFor(shapeRef.current, others(row.id), cornerItem, item, { x: row.x, y: row.y, z: row.z },
            { rot: fields.rot, scale: row.scale, ignoreId: row.id, hintWall: row.wall, level: num(row.y) });
        const patches = carry(rowsRef.current, row.id, { ...fields, ...(spot ? { x: spot.x, y: spot.y, z: spot.z, wall: spot.wall } : {}) });
        setRowsBoth(rs => rs.map(r => (patches.has(r.id) ? { ...r, ...patches.get(r.id) } : r)));
    }, [camLock, commitDiff, setRowsBoth]);

    // The end of a prop drag, or of a card drag, can happen anywhere in the window.
    useEffect(() => {
        const up = () => {
            const mv = moveRef.current;
            if (mv) {
                moveRef.current = null;
                camLock(false);
                if (mv.started) commitDiff(mv.snapshot);
            }
            const cd = cardDragRef.current;
            if (cd) {
                cardDragRef.current = null;
                setChip(null);
                if (cd.active) {
                    lastDragEndRef.current = Date.now();
                    const g = ghostRef.current;
                    ghostRef.current = null;
                    setGhost(null);
                    if (g) addItem(cd.item, g);
                }
            }
        };
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', up);
        return () => { window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
    }, [addItem, camLock, commitDiff]);

    const onItemPointerDown = useCallback((item, e) => {
        cardDragRef.current = { item, sx: e.clientX, sy: e.clientY, active: false };
        const move = (ev) => {
            const cd = cardDragRef.current;
            if (!cd) { window.removeEventListener('pointermove', move); return; }
            // A finger is held by the card that was touched; let go so the room under it sees the drag.
            try { if (e.target?.hasPointerCapture?.(ev.pointerId)) e.target.releasePointerCapture(ev.pointerId); } catch { /* not captured */ }
            if (!cd.active && Math.hypot(ev.clientX - cd.sx, ev.clientY - cd.sy) > 6) { cd.active = true; }
            if (cd.active) setChip({ item: cd.item, x: ev.clientX, y: ev.clientY });
        };
        window.addEventListener('pointermove', move);
        const stop = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', stop); window.removeEventListener('pointercancel', stop); };
        window.addEventListener('pointerup', stop);
        window.addEventListener('pointercancel', stop);
    }, []);

    /* ---------- tools for the selected prop ---------- */

    const selected = rows.find(r => r.id === selectedId) || null;
    const selItem = selected ? cornerItem(selected.item_id) : null;

    const turn = useCallback((dir) => {
        const row = rowsRef.current.find(r => r.id === selRef.current);
        const item = row && cornerItem(row.item_id);
        if (!item || item.kind === 'wall') return;
        reshape(row.id, { rot: r3(normAngle(num(row.rot) + dir * SNAP_ANGLE)) }, `turn:${row.id}`);
    }, [reshape]);

    const mirror = useCallback(() => {
        const row = rowsRef.current.find(r => r.id === selRef.current);
        if (row) editMany(new Map([[row.id, { mirror: Number(row.mirror) ? 0 : 1 }]]));
    }, [editMany]);

    const swap = useCallback(() => {
        const row = rowsRef.current.find(r => r.id === selRef.current);
        const item = row && cornerItem(row.item_id);
        if (!item) return;
        editMany(new Map([[row.id, { variant: (num(row.variant) + 1) % item.variants.length }]]));
    }, [editMany]);

    const raise = useCallback((dir) => {
        const row = rowsRef.current.find(r => r.id === selRef.current);
        const item = row && cornerItem(row.item_id);
        if (!item || item.kind !== 'wall') return;
        const s = placementFor(shapeRef.current, [], cornerItem, item, { x: row.x, y: num(row.y) + dir * 0.1, z: row.z }, { scale: row.scale, hintWall: row.wall });
        if (s) editMany(new Map([[row.id, { y: s.y }]]), `raise:${row.id}`);
    }, [editMany]);

    /** right: +1 Right key, -1 Left; away: +1 Up key (away from the camera, or up a wall), -1 Down. Seen from the camera. */
    const nudge = useCallback((right, away) => {
        const row = rowsRef.current.find(r => r.id === selRef.current);
        const item = row && cornerItem(row.item_id);
        if (!item) return;
        const step = snapRef.current ? 0.25 : 0.1;
        const az = camLockRef.current?.getAzimuth?.() ?? Math.PI / 4;
        let s;
        if (item.kind === 'wall') {
            const run = shapeRef.current.walls.find(w => w.id === row.wall);
            if (!run) return;
            const len = Math.hypot(run.x2 - run.x1, run.z2 - run.z1) || 1;
            const ux = (run.x2 - run.x1) / len, uz = (run.z2 - run.z1) / len;
            const along = right ? wallAlongSign(run, az, right) * step : 0; // Right = toward screen right along the wall
            s = placementFor(shapeRef.current, [], cornerItem, item, { x: row.x + ux * along, y: num(row.y) + away * step, z: row.z + uz * along }, { scale: row.scale, hintWall: row.wall });
        } else {
            const v = viewNudge(az, right, away, snapRef.current);
            s = placementFor(shapeRef.current, others(row.id), cornerItem, item, { x: row.x + v.dx * step, z: row.z + v.dz * step }, { rot: row.rot, scale: row.scale, ignoreId: row.id, level: num(row.y) });
        }
        if (s) editMany(carry(rowsRef.current, row.id, { x: s.x, y: s.y, z: s.z, rot: s.rot, wall: s.wall }), `nudge:${row.id}`);
    }, [editMany]);

    const duplicate = useCallback(() => {
        const row = rowsRef.current.find(r => r.id === selRef.current);
        const item = row && cornerItem(row.item_id);
        if (!item) return;
        const s = item.kind === 'wall'
            ? findFreeSpot(shapeRef.current, rowsRef.current, cornerItem, item, { x: row.x, z: row.z }, { level: Math.max(0, num(row.y) - 1.6) })
            : placementFor(shapeRef.current, rowsRef.current, cornerItem, item, { x: row.x + 0.4, z: row.z + 0.4 }, { rot: row.rot, scale: row.scale, level: num(row.y) });
        if (!s) return;
        const t = new Date().toISOString();
        const copy = { ...row, id: uuidv4(), x: s.x, y: s.y, z: s.z, rot: item.kind === 'wall' ? s.rot : row.rot, wall: s.wall || null, created_at: t, updated_at: t };
        commit(addOp(copy));
        setSelected(copy.id);
    }, [commit, setSelected]);

    const remove = useCallback(async (id = selRef.current) => {
        const row = rowsRef.current.find(r => r.id === id);
        if (!row) return;
        const item = cornerItem(row.item_id);
        const rest = rowsRef.current.filter(r => r.id !== id);
        const drops = rehome(shapeRef.current, rest, cornerItem);
        const ops = [removeOp(row)];
        for (const d of drops) {
            const cur = rest.find(r => r.id === d.id);
            if (cur) ops.push(updateOp(d.id, pick(cur, Object.keys(d.patch)), d.patch));
        }
        let op = null;
        await deleteWithUndo({
            message: `${item?.name || 'That'} removed.`,
            remove: () => { op = commit(batchOp(ops)); setSelected(null); },
            restore: () => { if (op) revert(op); },
        });
    }, [commit, revert, setSelected]);

    /* ---------- keyboard ---------- */

    useEffect(() => {
        const onKey = (e) => {
            if (typing(e.target) || modalRef.current) return;
            const k = e.key;
            const ctrl = e.ctrlKey || e.metaKey;
            if (ctrl && (k === 'z' || k === 'Z')) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
            if (ctrl && (k === 'y' || k === 'Y')) { e.preventDefault(); redo(); return; }
            if (ctrl && (k === 'd' || k === 'D')) { e.preventDefault(); duplicate(); return; }
            if (ctrl || e.altKey) return;
            if (k === 'Escape') {
                if (cardDragRef.current?.active) { cardDragRef.current = null; setChip(null); ghostRef.current = null; setGhost(null); } else setSelected(null);
                return;
            }
            if (!selRef.current) return;
            if (k === 'q' || k === 'Q' || k === 'e' || k === 'E') {
                // With something selected, Q and E turn it (the camera keeps its buttons and R).
                e.preventDefault(); e.stopImmediatePropagation();
                turn(k === 'q' || k === 'Q' ? -1 : 1);
            } else if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); remove(); }
            else if (k === 'ArrowLeft') { e.preventDefault(); nudge(-1, 0); }
            else if (k === 'ArrowRight') { e.preventDefault(); nudge(1, 0); }
            else if (k === 'ArrowUp') { e.preventDefault(); nudge(0, 1); }
            else if (k === 'ArrowDown') { e.preventDefault(); nudge(0, -1); }
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [duplicate, nudge, redo, remove, setSelected, turn, undo]);

    /* ---------- picture, menu, leaving ---------- */

    const leave = useCallback(async () => {
        await captureThumb();
        const url = captureRef.current?.();
        if (url) saveSnapshot('room', url);
        onExit();
    }, [captureThumb, onExit]);

    const onLeaveShell = useCallback(() => {
        const url = captureRef.current?.();
        if (url) saveSnapshot('room', url);
        captureThumb();
    }, [captureThumb]);

    const savePicture = useCallback(async () => {
        setSelected(null); setHoverId(null);
        await nextFrames(3);
        const url = captureRef.current?.();
        if (!url) { showToast?.('Could not make the picture. Try again in a moment.', 'error'); return; }
        saveSnapshot('room', url);
        const name = String(cornerRef.current.name || 'My corner').replace(/[^\w\- ]+/g, '').trim() || 'My corner';
        const r = await saveImageFile({ defaultName: `${name}.png`, dataUrl: url });
        showToast?.(r?.saved ? 'Picture saved.' : 'Could not save the picture.', r?.saved ? 'success' : 'error');
    }, [setSelected, showToast]);

    const rename = async () => {
        const name = nameDraft.trim() || 'My corner';
        await cornerService.rename(cornerRef.current.id, name);
        cornerRef.current = { ...cornerRef.current, name };
        setCorner(cornerRef.current);
        onCornerChange?.(cornerRef.current);
        setModal(null);
    };

    const changeWorld = (id) => {
        setModal(null);
        if (id === cornerRef.current.world) return;
        const old = cornerRef.current.world;
        commit({
            fwd: { corner: { world: id }, db: () => cornerService.setWorld(cornerRef.current.id, id) },
            back: { corner: { world: old }, db: () => cornerService.setWorld(cornerRef.current.id, old) },
        });
    };

    /** Walls, floor, ground or sky (see DecoratePanel): one history step, autosaved. */
    const changeDecor = useCallback((patch) => {
        const old = cornerRef.current.decor ?? null;
        const next = mergeDecor(old, patch);
        if ((next ?? null) === (mergeDecor(old, {}) ?? null)) return;
        const cid = cornerRef.current.id;
        commit({
            fwd: { corner: { decor: next }, db: () => cornerService.setDecor(cid, next) },
            back: { corner: { decor: old }, db: () => cornerService.setDecor(cid, old) },
        }, { merge: `decor:${Object.keys(patch)[0]}:${Object.keys(Object.values(patch)[0] || {})[0] || ''}` });
    }, [commit]);

    const changeShape = (id) => {
        setModal(null);
        if (id === cornerRef.current.shape) return;
        const old = cornerRef.current.shape;
        const target = cornerShape(id);
        // The mirror of the room: things flip across with it, then rehome settles whatever is left.
        const flip = target.mirrorOf === old || cornerShape(old).mirrorOf === id ? mirrorProps(rowsRef.current) : [];
        const flipped = rowsRef.current.map(r => { const f = flip.find(x => x.id === r.id); return f ? { ...r, ...f.patch } : r; });
        const settle = rehome(target, flipped, cornerItem);
        const merged = new Map();
        for (const c of [...flip, ...settle]) merged.set(c.id, { ...(merged.get(c.id) || {}), ...c.patch });
        const changes = [...merged.entries()].map(([cid2, patch]) => ({ id: cid2, patch }));
        const before = changes.map(c => ({ id: c.id, patch: pick(rowsRef.current.find(r => r.id === c.id) || {}, Object.keys(c.patch)) }));
        const patchRows = (list) => (rs) => rs.map(r => { const c = list.find(x => x.id === r.id); return c ? { ...r, ...c.patch } : r; });
        const cid = cornerRef.current.id;
        commit({
            fwd: { corner: { shape: id }, rows: patchRows(changes), db: async () => { await cornerService.setShape(cid, id); await cornerService.updateMany(changes); } },
            back: { corner: { shape: old }, rows: patchRows(before), db: async () => { await cornerService.setShape(cid, old); await cornerService.updateMany(before); } },
        });
        if (settle.length) showToast?.(`${settle.length === 1 ? 'One thing' : `${settle.length} things`} moved to fit the new room. Ctrl+Z puts them back.`, 'info');
    };

    const toggleSnap = () => setSnap(s => { const n = !s; try { localStorage.setItem('cc_snap', n ? '1' : '0'); } catch { /* not saved */ } return n; });

    /* ---------- the pieces ---------- */

    const menuItems = [
        { label: 'Rename', icon: <Pencil size={15} />, onSelect: () => { setNameDraft(cornerRef.current.name || ''); setModal('rename'); } },
        { label: 'Change world', icon: <Globe size={15} />, onSelect: () => setModal('world') },
        { label: 'Change room shape', icon: <LayoutGrid size={15} />, onSelect: () => setModal('shape') },
        'divider',
        { label: 'Save picture', icon: <Download size={15} />, onSelect: savePicture },
        { label: 'My corners', icon: <ArrowLeft size={15} />, onSelect: leave },
    ];

    const note = (
        <>
            <div className="cc-top cc-top-left">
                <button type="button" className="cc-pill" onClick={leave} title="Back to My corners"><ArrowLeft size={14} /> My corners</button>
                <div className="cc-pill-group" role="group" aria-label="History">
                    <button type="button" aria-label="Undo last change" title="Undo (Ctrl+Z)" disabled={!hist.undo} onClick={undo}><Undo2 size={15} /></button>
                    <button type="button" aria-label="Redo last change" title="Redo (Ctrl+Y)" disabled={!hist.redo} onClick={redo}><Redo2 size={15} /></button>
                </div>
                {levels.length > 1 && (
                    <div className="cc-pill-group cc-floors" role="group" aria-label="Floor for new things">
                        {levels.map((y, i) => (
                            <button key={y} type="button" aria-pressed={i === levelIdx} className={i === levelIdx ? 'is-on' : ''} title={`Put new things on floor ${i + 1}`} aria-label={`Floor ${i + 1}`} onClick={() => setLevelIdx(i)}>{i + 1}</button>
                        ))}
                    </div>
                )}
                <button type="button" className={`cc-pill ${snap ? 'is-on' : ''}`} aria-pressed={snap} onClick={toggleSnap} title="Snap to a 25 cm grid and 15 degree turns">
                    {snap && <Check size={13} />} Snap
                </button>
            </div>
            <div className="cc-top cc-top-right">
                <span className={`cc-saved ${saved ? '' : 'is-busy'}`} role="status">{saved ? 'Saved' : 'Saving…'}</span>
                <button type="button" className="cc-pill" onClick={savePicture} title="Save a picture of this room"><Camera size={14} /> Save picture</button>
                <ActionMenu label="Room options" items={menuItems} triggerClassName="cc-pill cc-pill-icon" triggerIcon={<MoreHorizontal size={16} />} />
            </div>
        </>
    );

    const toolbar = selected && selItem ? (
        <PropToolbar item={selItem} row={selected} onTurn={turn} onMirror={mirror} onSwap={swap} onRaise={raise}
            onDuplicate={duplicate} onDelete={() => remove()} onClose={() => setSelected(null)} />
    ) : (loaded && rows.length === 0 ? (
        <div className="gm-toolbar cc-bar"><span className="gm-hint">An empty room. Pick something from the sheet to start.</span></div>
    ) : null);

    const stage = (
        <>
            <div className="cc-stage" onPointerLeave={() => { if (cardDragRef.current?.active) { ghostRef.current = null; setGhost(null); } }}>
                <CornerScene
                    shape={shape} world={world} decor={corner.decor} rows={rows} selectedId={selectedId} hoverId={hoverId} ghost={ghost}
                    onScenePointer={onScenePointer} onPointerMissed={onPointerMissed} onHandle={onHandle} captureRef={captureRef} camLockRef={camLockRef}
                    persistKey={`corner-${corner.id}`} />
            </div>
            <ThumbRenderer />
            {chip && (
                <div className="cc-chip" style={{ left: chip.x + 12, top: chip.y + 12 }} aria-hidden="true">{chip.item.name}</div>
            )}
        </>
    );

    const roomList = (
        <div className="gm-list">
            {rows.length === 0 ? <div className="gm-empty"><p>Nothing here yet.</p></div> : rows.map(r => {
                const it = cornerItem(r.item_id);
                if (!it) return null;
                return (
                    <div key={r.id} className={`gm-row cc-inroom ${r.id === selectedId ? 'is-on' : ''}`}>
                        <button type="button" className="cc-inroom-pick" onClick={() => setSelected(r.id)} aria-label={`Select ${it.name}`}>
                            <RowThumb itemId={it.id} />
                            <span className="gm-row-text"><strong>{it.name}</strong><em>{it.variants[num(r.variant) % it.variants.length]?.name}</em></span>
                        </button>
                        <button type="button" className="tk-icon-btn" aria-label={`Remove ${it.name}`} title="Remove" onClick={() => remove(r.id)}><Trash2 size={15} /></button>
                    </div>
                );
            })}
        </div>
    );
    const side = (
        <ItemSheet tab={tab} onTab={(t) => { setInRoom(false); setTab(t); }} picked={picked} onAdd={onAdd} onItemPointerDown={onItemPointerDown}
            onOpenGarden={() => navigate('/momentum/garden')} inRoom={inRoom} onRoom={() => setInRoom(v => !v)} roomCount={rows.length} room={roomList}
            decorate={<DecoratePanel world={world} shape={shape} decor={corner.decor} onChange={changeDecor} onShape={() => setModal('shape')} />} />
    );

    return (
        <>
            <GameShell
                title="Shuuchuu Corners"
                status={`${corner.name || 'My corner'} · ${saved ? 'Saved' : 'Saving…'}`}
                pausedTitle="Your corner waits while you focus."
                offText="Shuuchuu Corners lives in Momentum. Turn rewards on in Settings to play."
                onLeave={onLeaveShell}
                stage={stage} note={note} toolbar={toolbar}
                side={side}
            />
            <Modal isOpen={modal === 'rename'} onClose={() => setModal(null)} title="Rename this corner" size="sm">
                <form className="cc-rename" onSubmit={(e) => { e.preventDefault(); rename(); }}>
                    <input type="text" value={nameDraft} maxLength={40} autoFocus aria-label="Corner name" onChange={(e) => setNameDraft(e.target.value)} />
                    <div className="cc-rename-foot">
                        <button type="button" className="tk-btn tk-btn-ghost" onClick={() => setModal(null)}>Cancel</button>
                        <button type="submit" className="tk-btn tk-btn-primary">Save name</button>
                    </div>
                </form>
            </Modal>
            <Modal isOpen={modal === 'world'} onClose={() => setModal(null)} title="Change world" size="lg">
                <WorldPicker compact current={corner.world} onPick={changeWorld} />
            </Modal>
            <Modal isOpen={modal === 'shape'} onClose={() => setModal(null)} title="Change room shape" size="lg">
                <ShapePicker compact world={corner.world} decor={corner.decor} current={corner.shape} onPick={changeShape} />
            </Modal>
        </>
    );
};

