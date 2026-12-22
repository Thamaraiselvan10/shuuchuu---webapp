import React, { useMemo, useRef } from 'react';
import icons, { Flower2, ChevronLeft, ListChecks } from '../icons';
import { CORNER_TABS, sectionsOf } from '../../data/cornerItems';
import { useThumb } from './ItemThumbs';

/*
 * The item sheet (GAME-7 Step D2): five rounded icon tabs on top (Furniture, Wall things, Little things, Living things, Decorate),
 * then ONE scrolling list for the tab, grouped in sections (small icon, UPPERCASE label, a thin rule). Items are cut-out pictures in
 * a packed grid: hover lifts one, click (or Enter) adds it, a drag from it goes into the room. No paging, nothing locked.
 * "In this room" is a pinned button under the list; it swaps the list for the things already placed.
 * <ItemSheet tab onTab picked onAdd onItemPointerDown onOpenGarden decorate={node} room={node} roomCount inRoom onRoom />
 */

const Thumb = ({ item, count, onAdd, onPointerDown }) => {
    const thumb = useThumb(item.id, 0);
    return (
        <button type="button" className="cc-thing" aria-label={`Add ${item.name}`} title={`${item.name}. Click to add, or drag it into the room.`}
            onClick={() => onAdd(item)}
            onPointerDown={(e) => { if (e.button === 0) onPointerDown(item, e); }}>
            <span className="cc-thing-pic" style={{ '--sw': item.variants?.[0]?.a || '#ccc' }}>
                {thumb ? <img src={thumb} alt="" draggable={false} /> : <span className="cc-card-swatch" aria-hidden="true" />}
            </span>
            <span className="cc-thing-name" aria-hidden="true">{item.name}</span>
            {count > 1 && <span className="cc-card-count" title={`You picked ${count}`}>x{count}</span>}
        </button>
    );
};

const TabBar = ({ tab, onTab }) => {
    const refs = useRef([]);
    const onKey = (e, i) => {
        const n = CORNER_TABS.length;
        const to = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (i + 1) % n : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (i + n - 1) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null;
        if (to == null) return;
        e.preventDefault();
        onTab(CORNER_TABS[to].id);
        refs.current[to]?.focus();
    };
    return (
        <div className="cc-tabs" role="tablist" aria-label="Item groups">
            {CORNER_TABS.map((t, i) => {
                const Icon = icons[t.icon];
                const on = tab === t.id;
                return (
                    <button key={t.id} ref={(el) => { refs.current[i] = el; }} type="button" role="tab" aria-selected={on} aria-label={t.name} title={t.name}
                        tabIndex={on || (!CORNER_TABS.some(x => x.id === tab) && i === 0) ? 0 : -1} className={`cc-tabbtn ${on ? 'is-on' : ''}`}
                        onClick={() => onTab(t.id)} onKeyDown={(e) => onKey(e, i)}>
                        {Icon && <Icon size={22} strokeWidth={1.9} />}
                    </button>
                );
            })}
        </div>
    );
};

export const ItemSheet = ({ tab, onTab, picked, onAdd, onItemPointerDown, onOpenGarden, decorate, room, roomCount = 0, inRoom, onRoom }) => {
    const sections = useMemo(() => sectionsOf(tab, (i) => !i.fromGarden || picked?.[i.id] > 0), [tab, picked]);
    const body = inRoom ? room : tab === 'decorate' ? decorate : (
        <div key={tab} className="cc-sheet" role="tabpanel" aria-label={CORNER_TABS.find(t => t.id === tab)?.name}>
            {sections.map(sec => {
                const Icon = icons[sec.icon];
                return (
                    <section key={sec.id} className="cc-sec" aria-label={sec.name}>
                        <h3 className="cc-sec-h">{Icon && <Icon size={14} />}<span>{sec.name}</span></h3>
                        {sec.id === 'garden' && sec.items.length === 0 ? (
                            <div className="cc-empty">
                                <Flower2 size={20} />
                                <p>Bouquets from the earlier garden wait here, ready for a vase. The Shuuchuu Garden keeps its flowers growing, so none are picked now.</p>
                                <button type="button" className="tk-btn tk-btn-soft" onClick={onOpenGarden}>Visit the Shuuchuu Garden</button>
                            </div>
                        ) : (
                            <div className="cc-things">
                                {sec.items.map(it => <Thumb key={it.id} item={it} count={picked?.[it.id] || 0} onAdd={onAdd} onPointerDown={onItemPointerDown} />)}
                            </div>
                        )}
                    </section>
                );
            })}
            <p className="cc-tip">Click to add, or drag into the room.</p>
        </div>
    );
    return (
        <div className="cc-panel">
            <TabBar tab={inRoom ? '' : tab} onTab={onTab} />
            <div className="cc-body">{body}</div>
            <button type="button" className={`cc-roombtn ${inRoom ? 'is-on' : ''}`} aria-pressed={!!inRoom} onClick={onRoom}>
                {inRoom ? <><ChevronLeft size={15} />Back to things</> : <><ListChecks size={15} />In this room<span className="gm-dot">{roomCount}</span></>}
            </button>
        </div>
    );
};
