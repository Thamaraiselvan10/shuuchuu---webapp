// MIRRORS src/pages/CozyRoom.jsx @ 0f89363
// WEB-ONLY. Cozy room on touch: full-screen stage, floating controls, bottom dock + "Your things / Shop" drawer.
// Same services and storage as the desktop page (roomService, rewardService.buy, snapshot key game_snapshot_room).
// Touch placement: tap a spot to move the ghost there (it never commits on tap), then "Place here". Drag orbits, pinch zooms.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Flower2, Hand, Move, RotateCw, ShoppingBag, Sparkles, X, Armchair } from '../../../../components/icons';
import { useRewards } from '../../../../context/RewardsContext';
import { useToast } from '../../../../context/ToastContext';
import { useSettings } from '../../../../context/SettingsContext';
import { rewardService } from '../../../../services/rewardService';
import { roomService } from '../../../../services/roomService';
import { roomItem, SHOP_ITEMS } from '../../../../data/roomItems';
import { canPlace, findFreeSpot, snapToCell } from '../../../../utils/roomGrid';
import { dayPhase } from '../../../../utils/dashboardInsights';
import { RoomScene } from '../../../../components/room/RoomScene';
import { saveSnapshot } from '../../../../components/game/snapshot';
import { Coin } from '../../../../components/momentum/MomentumParts';
import { Sheet } from '../../components/Sheet';
import Segmented from '../../components/Segmented';
import GameFrame, { HelpSheet, useCanvasTouch } from './GameFrame';
import { Emoji } from '../../../../components/icons/Emoji';

const HELP = [
    { title: 'Look around', body: 'Drag with one finger to turn the room, pinch with two to zoom.' },
    { title: 'Move things', body: 'Tap any furniture to select it, then Move, Rotate or Put away.' },
    { title: 'Placing', body: 'Tap the spot you want. The outline turns green when it fits. Then press Place here.' },
    { title: 'Coins', body: 'Coins come from tasks, focus and habits, up to 60 a day. Small things take a day or two, big ones a week or more.' },
];

export function RoomGame() {
    const rewards = useRewards();
    const { showToast } = useToast() || {};
    const { settings } = useSettings();
    const touch = useCanvasTouch();

    const [params, setParams] = useSearchParams();
    const [rows, setRows] = useState([]);
    const [loaded, setLoaded] = useState(false);
    const [tab, setTab] = useState('things');
    const [drawer, setDrawer] = useState(false);
    const [help, setHelp] = useState(false);
    const [selectedId, setSelectedId] = useState(null);
    const [placing, setPlacing] = useState(null); // { rowId, itemId, rot, x, z }
    const [busy, setBusy] = useState(false);
    const [accent, setAccent] = useState('#4988c4');
    const captureRef = useRef(null);
    const saveShot = useCallback(() => { const url = captureRef.current?.(); if (url) saveSnapshot('room', url); }, []);
    useEffect(() => saveShot, [saveShot]);

    const load = useCallback(async () => {
        await roomService.ensureStarter();
        setRows(await roomService.list());
        setLoaded(true);
    }, []);
    useEffect(() => { load(); }, [load]);
    useEffect(() => { setAccent(getComputedStyle(document.documentElement).getPropertyValue('--primary-color').trim() || '#4988c4'); }, []);

    const expanded = rows.some((r) => r.item_id === 'room-second');
    const placed = rows.filter((r) => Number(r.placed) && roomItem(r.item_id)?.layer !== 'upgrade');
    const stored = rows.filter((r) => !Number(r.placed) && roomItem(r.item_id) && roomItem(r.item_id).layer !== 'upgrade');
    const storedGroups = useMemo(() => {
        const g = {};
        stored.forEach((r) => { (g[r.item_id] ||= []).push(r); });
        return Object.entries(g);
    }, [stored]);
    const shopGroups = storedGroups.filter(([id]) => !roomItem(id).fromGarden);
    const gardenGroups = storedGroups.filter(([id]) => roomItem(id).fromGarden);
    const ownedCount = (id) => rows.filter((r) => r.item_id === id).length;
    const phase = dayPhase({ now: new Date(), workEnd: settings.calendar?.workEnd, windDown: settings.wellness?.windDown });
    const selected = rows.find((r) => r.id === selectedId);

    const placeCheck = placing ? canPlace({ item: roomItem(placing.itemId), x: placing.x, z: placing.z, rot: placing.rot, placed, expanded, ignoreId: placing.rowId }) : null;
    const ghost = placing ? { ...placing, ok: placeCheck.ok } : null;

    const startPlacing = (row, keepSpot = false) => {
        const item = roomItem(row.item_id);
        const spot = keepSpot && Number(row.placed) ? { x: row.x, z: row.z, rot: row.rot } : (findFreeSpot({ item, placed, expanded }) || { x: 1, z: 1, rot: 0 });
        setSelectedId(null);
        setDrawer(false);
        setPlacing({ rowId: row.id, itemId: row.item_id, ...spot });
    };

    // GAME-6: the garden's basket opens the room with ?place=<rowId>: start placing that vase once the rows are in.
    const wanted = params.get('place');
    const placeHandled = useRef(null);
    useEffect(() => {
        if (!wanted || !loaded || placeHandled.current === wanted) return;
        placeHandled.current = wanted;
        const row = rows.find((r) => r.id === wanted);
        if (row && roomItem(row.item_id)) { setTab('things'); startPlacing(row); }
        setParams({}, { replace: true });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [wanted, loaded, rows]);

    const onFloorMove = (point) => {
        // Touch: only a tap moves the ghost (a drag is the camera orbiting). Mouse/pen hover works as on desktop.
        if (touch.isTouch() && !touch.fromTap()) return;
        setPlacing((p) => {
            if (!p) return p;
            const s = snapToCell(roomItem(p.itemId), point, p.rot);
            return s.x === p.x && s.z === p.z && s.rot === p.rot ? p : { ...p, ...s };
        });
    };

    const commit = async () => {
        if (!placing) return;
        const check = canPlace({ item: roomItem(placing.itemId), x: placing.x, z: placing.z, rot: placing.rot, placed, expanded, ignoreId: placing.rowId });
        if (!check.ok) { showToast?.(check.reason, 'info'); return; }
        await roomService.place(placing.rowId, placing);
        setPlacing(null);
        setSelectedId(placing.rowId);
        await load();
    };
    // A finger tap on the floor only positions the ghost; a mouse click still places like desktop.
    const onFloorClick = () => { if (!touch.isTouch()) commit(); };

    const rotate = useCallback(async () => {
        if (placing) {
            if (roomItem(placing.itemId).layer === 'wall') return;
            setPlacing((p) => ({ ...p, rot: (p.rot + 1) % 4 }));
            return;
        }
        if (!selected) return;
        const item = roomItem(selected.item_id);
        if (item.layer === 'wall') { showToast?.('Move a painting to switch walls.', 'info'); return; }
        const next = { x: selected.x, z: selected.z, rot: (selected.rot + 1) % 4 };
        const check = canPlace({ item, ...next, placed, expanded, ignoreId: selected.id });
        if (!check.ok) { showToast?.(`Can't turn it here: ${check.reason.toLowerCase()}.`, 'info'); return; }
        await roomService.place(selected.id, next);
        await load();
    }, [placing, selected, placed, expanded, load, showToast]);

    const putAway = useCallback(async (id = selectedId) => {
        if (!id) return;
        await roomService.store(id);
        setSelectedId(null);
        await load();
    }, [selectedId, load]);

    const buy = async (item) => {
        setBusy(true);
        try {
            await rewardService.buy(item.id);
            await rewards.refresh({ quiet: true });
            const list = await roomService.list();
            setRows(list);
            if (item.id === 'room-second') {
                showToast?.('Your room grew into a small house. Walk through the doorway.', 'success');
            } else {
                const row = [...list].reverse().find((r) => r.item_id === item.id && !Number(r.placed));
                showToast?.(`${item.name} is yours. Pick a spot for it.`, 'success');
                if (row) { setTab('things'); startPlacing(row); }
            }
        } catch (err) {
            showToast?.(err.message || 'Could not buy that.', 'info');
        } finally { setBusy(false); }
    };

    // External keyboard: R rotate, Enter place, Esc cancel, Delete put away (same as desktop).
    useEffect(() => {
        const onKey = (e) => {
            if (['INPUT', 'TEXTAREA'].includes(e.target?.tagName)) return;
            if (e.key === 'r' || e.key === 'R') { e.preventDefault(); rotate(); }
            else if (e.key === 'Escape') { setPlacing(null); setSelectedId(null); }
            else if (e.key === 'Enter' && placing) commit();
            else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId && !placing) putAway();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });

    const isWall = (id) => roomItem(id)?.layer === 'wall';
    const status = placed.length ? `${placed.length} ${placed.length === 1 ? 'thing' : 'things'} placed` : 'An empty room, waiting for you';

    let hint = null;
    let dock;
    if (placing) {
        const ok = ghost.ok;
        hint = { text: ok ? 'Tap a spot to move it, then place.' : placeCheck.reason, bad: !ok };
        dock = (
            <div className="mx-mo-dock" role="toolbar" aria-label="Placing">
                <span className="mx-mo-dock-name"><span aria-hidden="true"><Emoji e={roomItem(placing.itemId).emoji} /></span> {roomItem(placing.itemId).name}</span>
                <div className="mx-mo-dock-row">
                    {!isWall(placing.itemId) && <button type="button" className="mx-mo-tool" onClick={rotate}><RotateCw size={20} /><span>Rotate</span></button>}
                    <button type="button" className="mx-mo-tool" onClick={() => setPlacing(null)}><X size={20} /><span>Cancel</span></button>
                    <button type="button" className="mx-mo-tool is-primary" onClick={commit} disabled={!ghost.ok}><Hand size={20} /><span>Place here</span></button>
                </div>
            </div>
        );
    } else if (selected && roomItem(selected.item_id)) {
        const it = roomItem(selected.item_id);
        dock = (
            <div className="mx-mo-dock" role="toolbar" aria-label={it.name}>
                <span className="mx-mo-dock-name"><span aria-hidden="true"><Emoji e={it.emoji} /></span> {it.name}</span>
                <div className="mx-mo-dock-row">
                    <button type="button" className="mx-mo-tool" onClick={() => startPlacing(selected, true)}><Move size={20} /><span>Move</span></button>
                    {it.layer !== 'wall' && <button type="button" className="mx-mo-tool" onClick={rotate}><RotateCw size={20} /><span>Rotate</span></button>}
                    <button type="button" className="mx-mo-tool" onClick={() => putAway()}><Box size={20} /><span>Put away</span></button>
                    <button type="button" className="mx-mo-tool is-quiet" onClick={() => setSelectedId(null)} aria-label="Deselect"><X size={20} /><span>Done</span></button>
                </div>
            </div>
        );
    } else {
        hint = 'Drag to look around, pinch to zoom. Tap anything to change it.';
        dock = (
            <div className="mx-mo-dock" role="toolbar" aria-label="Room">
                <div className="mx-mo-dock-row">
                    <button type="button" className="mx-mo-tool" onClick={() => { setTab('things'); setDrawer(true); }}>
                        <Armchair size={20} /><span>Your things</span>{stored.length > 0 && <b className="mx-mo-badge">{stored.length}</b>}
                    </button>
                    <button type="button" className="mx-mo-tool is-primary" onClick={() => { setTab('shop'); setDrawer(true); }}><ShoppingBag size={20} /><span>Shop</span></button>
                </div>
            </div>
        );
    }

    const renderGroup = ([itemId, list]) => (
        <div key={itemId} className="mx-mo-row">
            <span className="mx-mo-emoji" aria-hidden="true"><Emoji e={roomItem(itemId).emoji} /></span>
            <span className="mx-mo-row-text"><strong>{roomItem(itemId).name}</strong><em>{list.length > 1 ? `${list.length} in storage` : 'In storage'}</em></span>
            <button type="button" className="mx-btn mx-btn-primary mx-mo-act" onClick={() => startPlacing(list[0])}>Place</button>
        </div>
    );
    const things = storedGroups.length === 0 ? (
        <div className="mx-mo-empty">
            <Sparkles size={22} />
            <p>Everything you own is in the room. New things you buy wait here until you place them.</p>
            <button type="button" className="mx-btn mx-btn-ghost" onClick={() => setTab('shop')}>Browse the shop</button>
        </div>
    ) : (
        <>
            {shopGroups.map(renderGroup)}
            {gardenGroups.length > 0 && (
                <>
                    <h3 className="mx-mo-section"><Flower2 size={12} aria-hidden="true" /> From your garden</h3>
                    {gardenGroups.map(renderGroup)}
                </>
            )}
        </>
    );

    const shop = SHOP_ITEMS.map((it) => {
        const owned = ownedCount(it.id);
        const isUpgrade = it.id === 'room-second';
        const done = isUpgrade && owned > 0;
        const afford = rewards.balance >= it.price;
        return (
            <div key={it.id} className={`mx-mo-row${isUpgrade ? ' is-upgrade' : ''}`}>
                <span className="mx-mo-emoji" aria-hidden="true"><Emoji e={it.emoji} /></span>
                <span className="mx-mo-row-text"><strong>{it.name}</strong><em>{it.desc}{owned && !isUpgrade ? ` You have ${owned}.` : ''}{!afford && !done ? ` ${it.price - rewards.balance} more coins needed.` : ''}</em></span>
                {done ? <span className="mx-mo-owned">Yours</span> : (
                    <button type="button" className="mx-btn mx-btn-ghost mx-mo-act" disabled={!afford || busy} onClick={() => buy(it)} aria-label={`Buy ${it.name} for ${it.price} coins`}>
                        <Coin size={14} /> {it.price}
                    </button>
                )}
            </div>
        );
    });

    return (
        <>
            <GameFrame
                title="Your cozy room" status={status}
                pausedTitle="Your room waits while you focus."
                offText="The cozy room uses Momentum coins. Turn rewards on in Settings to play."
                fitZoom={{ maxScale: expanded ? 1.25 : 1.6, camKey: 'room' }}
                onLeave={saveShot} onHelp={() => setHelp(true)} stageProps={touch.stageProps} hint={hint} dock={dock}
                stage={(
                    <RoomScene captureRef={captureRef} rows={rows} expanded={expanded} phase={phase} accent={accent}
                        mode={placing ? 'placing' : 'idle'} ghost={ghost} selectedId={selectedId}
                        onFloorMove={onFloorMove} onFloorClick={onFloorClick} onPick={setSelectedId} />
                )}
            />
            <Sheet open={drawer} onClose={() => setDrawer(false)} title={tab === 'shop' ? 'Shop' : 'Your things'} detents={['medium', 'full']}
                headerRight={<span className="mx-mo-wallet is-sheet"><Coin size={16} /> {rewards.balance}</span>}>
                <Segmented value={tab} onChange={setTab} aria-label="Room panel"
                    options={[{ value: 'things', label: 'Your things', count: stored.length || undefined }, { value: 'shop', label: 'Shop' }]} />
                <div className="mx-mo-list">
                    {tab === 'things' ? things : shop}
                    <p className="mx-mo-tip">{tab === 'things' ? 'Tip: tap anything in the room to move, turn or put it away.' : 'Coins come from tasks, focus and habits, up to 60 a day. Small things take a day or two, big ones a week or more.'}</p>
                </div>
            </Sheet>
            <HelpSheet open={help} onClose={() => setHelp(false)} title="Your cozy room" steps={HELP} />
        </>
    );
}

export default function RoomScreen() { return <RoomGame />; }
