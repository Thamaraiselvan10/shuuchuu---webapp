// WEB-ONLY. Swipe actions for a row (pointer events, touch-action: pan-y).
//   <SwipeRow leading={[action]} trailing={[action, ...]} fullSwipeCommits="leading|trailing|both|none" onTap onLongPress disabled haptic>
//     {row}
//   </SwipeRow>
//   action = { id, label, icon, color: 'var(--success)'|..., onCommit, remove?: true }
// Order is edge-inward: index 0 is the outermost button and is the one a full swipe (> 55% of the row) commits.
// leading = revealed by swiping right (left edge), trailing = by swiping left (right edge). 72px per button.
// remove: true collapses the row (200ms) before onCommit, for actions that delete/hide the row; others snap back.
// Only one row stays open; tapping elsewhere closes it. Assistive tech / keyboard: a visually hidden "Actions" button
// opens an action sheet with every action.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MoreHorizontal } from '../../../components/icons';
import { haptic as buzz } from '../lib/haptics';
import { useLongPress } from '../hooks/useLongPress';
import { useActionSheet } from './ActionSheet';

const BTN = 72;
let openRow = null; // { close }

export default function SwipeRow({
    leading = [], trailing = [], fullSwipeCommits = 'both', onTap, onLongPress, disabled = false, haptic = true, children, className = '',
}) {
    const wrap = useRef(null);
    const content = useRef(null);
    const st = useRef(null);
    const [x, setX] = useState(0);
    const [anim, setAnim] = useState(false);
    const [collapsed, setCollapsed] = useState(false);
    const [h, setH] = useState(null);
    const dragged = useRef(false);
    const { choose } = useActionSheet();
    const lw = leading.length * BTN;
    const tw = trailing.length * BTN;
    const canLead = lw > 0 && !disabled;
    const canTrail = tw > 0 && !disabled;
    const lp = useLongPress(() => onLongPress?.(), { disabled: !onLongPress || disabled });
    const lpOf = (k) => lp[k];

    const close = useCallback(() => { setAnim(true); setX(0); }, []);
    useEffect(() => () => { if (openRow && openRow.close === close) openRow = null; }, [close]);

    const commit = useCallback(async (a, dir) => {
        if (haptic) buzz('commit');
        const w = wrap.current?.offsetWidth || 360;
        setAnim(true);
        setX(dir === 'lead' ? w : -w);
        await new Promise((r) => setTimeout(r, 160));
        if (a.remove) {
            setH(wrap.current?.offsetHeight || 56);
            await new Promise((r) => requestAnimationFrame(r));
            setCollapsed(true);
            await new Promise((r) => setTimeout(r, 200));
            a.onCommit?.();
            // If the parent keeps the row, bring it back.
            setTimeout(() => { setCollapsed(false); setH(null); setAnim(true); setX(0); }, 60);
        } else {
            a.onCommit?.();
            setX(0);
        }
    }, [haptic]);

    const down = (e) => {
        if (disabled || (!canLead && !canTrail)) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        st.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, base: x, locked: null, crossed: false, w: wrap.current?.offsetWidth || 360 };
        dragged.current = false;
    };
    const move = (e) => {
        const s = st.current;
        if (!s || e.pointerId !== s.id) return;
        const dx = e.clientX - s.x0;
        const dy = e.clientY - s.y0;
        if (s.locked == null) {
            if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
            if (Math.abs(dy) > Math.abs(dx)) { st.current = null; return; }
            s.locked = 'x';
            content.current?.setPointerCapture?.(e.pointerId);
            if (openRow && openRow.close !== close) openRow.close();
            setAnim(false);
        }
        dragged.current = true;
        let v = s.base + dx;
        const maxL = canLead ? s.w : 0;
        const maxT = canTrail ? s.w : 0;
        v = Math.max(-maxT, Math.min(maxL, v));
        // rubber band beyond the revealed width
        const lim = (v > 0 ? lw : tw);
        if (Math.abs(v) > lim && lim > 0) {
            const over = Math.abs(v) - lim;
            const resisted = lim + over * 0.55;
            v = Math.sign(v) * resisted;
        }
        const side = v > 0 ? 'lead' : 'trail';
        const full = fullSwipeCommits === 'both' || fullSwipeCommits === (side === 'lead' ? 'leading' : 'trailing');
        const crossed = full && Math.abs(v) > s.w * 0.55;
        if (crossed !== s.crossed) { s.crossed = crossed; if (haptic) buzz('tick'); }
        s.v = v;
        setX(v);
    };
    const up = () => {
        const s = st.current;
        st.current = null;
        if (!s || s.locked !== 'x') return;
        setAnim(true);
        const v = s.v ?? 0;
        if (s.crossed) {
            const dir = v > 0 ? 'lead' : 'trail';
            const a = dir === 'lead' ? leading[0] : trailing[0];
            if (a) { commit(a, dir); return; }
        }
        if (v > BTN * 0.5 && canLead) { setX(lw); openRow = { close }; }
        else if (v < -BTN * 0.5 && canTrail) { setX(-tw); openRow = { close }; }
        else { setX(0); }
    };

    // Tap outside closes an open row.
    useEffect(() => {
        if (x === 0) return undefined;
        const f = (e) => { if (!wrap.current?.contains(e.target)) close(); };
        document.addEventListener('pointerdown', f, true);
        return () => document.removeEventListener('pointerdown', f, true);
    }, [x, close]);

    const click = (e) => {
        lp.onClickCapture(e);
        if (e.isPropagationStopped()) return;
        if (dragged.current) { e.preventDefault(); e.stopPropagation(); dragged.current = false; return; }
        if (x !== 0) { e.preventDefault(); e.stopPropagation(); close(); return; }
        onTap?.(e);
    };

    const all = [...leading.map((a) => ({ ...a, d: 'lead' })), ...trailing.map((a) => ({ ...a, d: 'trail' }))];
    const reveal = (a) => { if (a.onCommit) commit(a, a.d); };

    return (
        <div ref={wrap} className={`mx-swipe${collapsed ? ' is-collapsed' : ''} ${className}`.trim()} style={h != null ? { height: collapsed ? 0 : h } : undefined}>
            {canLead && (
                <div className="mx-swipe-actions is-lead" style={{ width: Math.max(lw, x > 0 ? x : 0) }} aria-hidden={x <= 0}>
                    {leading.map((a, i) => (
                        <button key={a.id} type="button" tabIndex={x > 0 ? 0 : -1} className="mx-swipe-btn" style={{ background: a.color || 'var(--primary-color)', width: x > lw && i === 0 ? x - (lw - BTN) : BTN }}
                            onClick={() => commit(a, 'lead')}>{a.icon}<span>{a.label}</span></button>
                    ))}
                </div>
            )}
            {canTrail && (
                <div className="mx-swipe-actions is-trail" style={{ width: Math.max(tw, x < 0 ? -x : 0) }} aria-hidden={x >= 0}>
                    {trailing.map((a, i) => (
                        <button key={a.id} type="button" tabIndex={x < 0 ? 0 : -1} className="mx-swipe-btn" style={{ background: a.color || 'var(--danger)', width: -x > tw && i === 0 ? -x - (tw - BTN) : BTN }}
                            onClick={() => commit(a, 'trail')}>{a.icon}<span>{a.label}</span></button>
                    ))}
                </div>
            )}
            <div
                ref={content} className={`mx-swipe-content${anim ? ' is-anim' : ''}`} style={{ transform: x ? `translateX(${x}px)` : undefined }}
                onPointerDown={(e) => { lpOf('onPointerDown')(e); down(e); }}
                onPointerMove={(e) => { lpOf('onPointerMove')(e); move(e); }}
                onPointerUp={(e) => { lpOf('onPointerUp')(e); up(e); }}
                onPointerCancel={(e) => { lpOf('onPointerCancel')(e); up(e); }}
                onPointerLeave={lp.onPointerLeave} onContextMenu={lp.onContextMenu} onClickCapture={click}
                onTransitionEnd={() => setAnim(false)}
            >
                {children}
                {all.length > 0 && (
                    <button type="button" className="mx-swipe-more" aria-label="Actions"
                        onClick={(e) => { e.stopPropagation(); choose({ actions: all.map((a) => ({ label: a.label, icon: a.icon, onSelect: () => reveal(a) })) }); }}>
                        <MoreHorizontal size={18} />
                    </button>
                )}
            </div>
        </div>
    );
}
