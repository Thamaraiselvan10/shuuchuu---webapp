import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Flower2, Hand, Move, RotateCw, ShoppingBag, Sparkles, X } from '../components/icons';
import { useRewards } from '../context/RewardsContext';
import { useToast } from '../context/ToastContext';
import { useSettings } from '../context/SettingsContext';
import { rewardService } from '../services/rewardService';
import { roomService } from '../services/roomService';
import { roomItem, SHOP_ITEMS } from '../data/roomItems';
import { canPlace, findFreeSpot, snapToCell } from '../utils/roomGrid';
import { dayPhase } from '../utils/dashboardInsights';
import { RoomScene } from '../components/room/RoomScene';
import { GameShell } from '../components/game/GameShell';
import { saveSnapshot } from '../components/game/snapshot';
import { Emoji } from '../components/icons/Emoji';

/*
 * Cozy room (GAME-1, D-24). Buy furniture with Momentum coins, then place, move, rotate or
 * store it on a grid. Paused while a focus session runs. Loaded lazily (three.js is large).
 * Frame (header, pause card, tabs, coach marks) comes from components/game/GameShell.
 */

const CozyRoom = () => {
    const rewards = useRewards();
    const { showToast } = useToast() || {};
    const { settings } = useSettings();

    const [params, setParams] = useSearchParams();
    const [rows, setRows] = useState([]);
    const [loaded, setLoaded] = useState(false);
    const [tab, setTab] = useState('things');
    const [selectedId, setSelectedId] = useState(null);
    const [placing, setPlacing] = useState(null); // { rowId, itemId, rot, x, z }
    const [busy, setBusy] = useState(false);
    const [accent, setAccent] = useState('#4988c4');
    const captureRef = useRef(null);
    // Save a preview picture for Momentum when you leave.
    const saveShot = useCallback(() => { const url = captureRef.current?.(); if (url) saveSnapshot('room', url); }, []);
    useEffect(() => saveShot, [saveShot]);

    const load = useCallback(async () => {
        await roomService.ensureStarter();
        setRows(await roomService.list());
        setLoaded(true);
    }, []);
    useEffect(() => { load(); }, [load]);
    useEffect(() => { setAccent(getComputedStyle(document.documentElement).getPropertyValue('--primary-color').trim() || '#4988c4'); }, []);

    const expanded = rows.some(r => r.item_id === 'room-second');
    const placed = rows.filter(r => Number(r.placed) && roomItem(r.item_id)?.layer !== 'upgrade');
    const stored = rows.filter(r => !Number(r.placed) && roomItem(r.item_id) && roomItem(r.item_id).layer !== 'upgrade');
    const storedGroups = useMemo(() => {
        const g = {};
        stored.forEach(r => { (g[r.item_id] ||= []).push(r); });
        return Object.entries(g);
    }, [stored]);
    const shopGroups = storedGroups.filter(([id]) => !roomItem(id).fromGarden);
    const gardenGroups = storedGroups.filter(([id]) => roomItem(id).fromGarden);
    const ownedCount = (id) => rows.filter(r => r.item_id === id).length;
    const phase = dayPhase({ now: new Date(), workEnd: settings.calendar?.workEnd, windDown: settings.wellness?.windDown });
    const selected = rows.find(r => r.id === selectedId);

    const ghost = placing ? {
        ...placing,
        ok: canPlace({ item: roomItem(placing.itemId), x: placing.x, z: placing.z, rot: placing.rot, placed, expanded, ignoreId: placing.rowId }).ok,
    } : null;

    /* ---------- Actions ---------- */

    const startPlacing = (row, keepSpot = false) => {
        const item = roomItem(row.item_id);
        const spot = keepSpot && Number(row.placed) ? { x: row.x, z: row.z, rot: row.rot } : (findFreeSpot({ item, placed, expanded }) || { x: 1, z: 1, rot: 0 });
        setSelectedId(null);
        setPlacing({ rowId: row.id, itemId: row.item_id, ...spot });
    };

    // GAME-6: the garden's basket opens the room with ?place=<rowId>: start placing that vase once the rows are in.
    const wanted = params.get('place');
    const placeHandled = useRef(null);
    useEffect(() => {
        if (!wanted || !loaded || placeHandled.current === wanted) return;
        placeHandled.current = wanted;
        const row = rows.find(r => r.id === wanted);
        if (row && roomItem(row.item_id)) { setTab('things'); startPlacing(row); }
        setParams({}, { replace: true });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [wanted, loaded, rows]);

    const onFloorMove = (point) => setPlacing(p => {
        if (!p) return p;
        const s = snapToCell(roomItem(p.itemId), point, p.rot);
        return s.x === p.x && s.z === p.z && s.rot === p.rot ? p : { ...p, ...s };
    });

    const commit = async () => {
        if (!placing) return;
        const item = roomItem(placing.itemId);
        const check = canPlace({ item, x: placing.x, z: placing.z, rot: placing.rot, placed, expanded, ignoreId: placing.rowId });
        if (!check.ok) { showToast?.(check.reason, 'info'); return; }
        await roomService.place(placing.rowId, placing);
        setPlacing(null);
        setSelectedId(placing.rowId);
        await load();
    };

    const rotate = useCallback(async () => {
        if (placing) {
            const item = roomItem(placing.itemId);
            if (item.layer === 'wall') return;
            setPlacing(p => ({ ...p, rot: (p.rot + 1) % 4 }));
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
                const row = [...list].reverse().find(r => r.item_id === item.id && !Number(r.placed));
                showToast?.(`${item.name} is yours. Pick a spot for it.`, 'success');
                if (row) { setTab('things'); startPlacing(row); }
            }
        } catch (err) {
            showToast?.(err.message || 'Could not buy that.', 'info');
        } finally { setBusy(false); }
    };

    // Keyboard: R rotate, Enter place, Esc cancel, Delete put away.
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

    const tabs = [
        { id: 'things', label: 'Your things', badge: stored.length },
        { id: 'shop', label: 'Shop', icon: ShoppingBag },
    ];

    const toolbar = placing ? (
        <div className="gm-toolbar" role="toolbar" aria-label="Placing">
            <span className={`gm-hint ${ghost?.ok ? '' : 'is-bad'}`}>
                {ghost?.ok ? 'Click a spot to place it.' : canPlace({ item: roomItem(placing.itemId), ...placing, placed, expanded, ignoreId: placing.rowId }).reason}
            </span>
            {roomItem(placing.itemId).layer !== 'wall' && <button type="button" onClick={rotate}><RotateCw size={15} /> Rotate <kbd>R</kbd></button>}
            <button type="button" className="is-primary" onClick={commit} disabled={!ghost?.ok}><Hand size={15} /> Place here <kbd>Enter</kbd></button>
            <button type="button" onClick={() => setPlacing(null)}><X size={15} /> Cancel</button>
        </div>
    ) : (selected && roomItem(selected.item_id) && (
        <div className="gm-toolbar" role="toolbar" aria-label={roomItem(selected.item_id).name}>
            <span className="gm-hint"><span aria-hidden="true"><Emoji e={roomItem(selected.item_id).emoji} /></span> {roomItem(selected.item_id).name}</span>
            <button type="button" onClick={() => startPlacing(selected, true)}><Move size={15} /> Move</button>
            {roomItem(selected.item_id).layer !== 'wall' && <button type="button" onClick={rotate}><RotateCw size={15} /> Rotate <kbd>R</kbd></button>}
            <button type="button" onClick={() => putAway()}><Box size={15} /> Put away</button>
            <button type="button" onClick={() => setSelectedId(null)} aria-label="Deselect"><X size={15} /></button>
        </div>
    ));

    const renderGroup = ([itemId, list]) => (
        <div key={itemId} className="gm-row">
            <span className="gm-emoji" aria-hidden="true"><Emoji e={roomItem(itemId).emoji} /></span>
            <span className="gm-row-text"><strong>{roomItem(itemId).name}</strong><em>{list.length > 1 ? `${list.length} in storage` : 'In storage'}</em></span>
            <button type="button" className="tk-btn tk-btn-primary" onClick={() => startPlacing(list[0])}>Place</button>
        </div>
    );

    const side = tab === 'things' ? (
        <div className="gm-list">
            {storedGroups.length === 0 ? (
                <div className="gm-empty">
                    <Sparkles size={20} />
                    <p>Everything you own is in the room. New things you buy wait here until you place them.</p>
                    <button type="button" className="tk-btn tk-btn-soft" onClick={() => setTab('shop')}>Browse the shop</button>
                </div>
            ) : (
                <>
                    {shopGroups.map(renderGroup)}
                    {gardenGroups.length > 0 && (
                        <>
                            <div className="gm-section"><Flower2 size={12} aria-hidden="true" /> From your garden</div>
                            {gardenGroups.map(renderGroup)}
                        </>
                    )}
                </>
            )}
            <p className="gm-tip">Tip: click anything in the room to move, turn or put it away.</p>
        </div>
    ) : (
        <div className="gm-list">
            {SHOP_ITEMS.map(it => {
                const owned = ownedCount(it.id);
                const isUpgrade = it.id === 'room-second';
                const done = isUpgrade && owned > 0;
                const afford = rewards.balance >= it.price;
                return (
                    <div key={it.id} className={`gm-row ${isUpgrade ? 'is-upgrade' : ''}`}>
                        <span className="gm-emoji" aria-hidden="true"><Emoji e={it.emoji} /></span>
                        <span className="gm-row-text">
                            <strong>{it.name}</strong>
                            <em>{it.desc}{owned && !isUpgrade ? ` You have ${owned}.` : ''}</em>
                        </span>
                        {done ? <span className="gm-owned">Yours</span> : (
                            <button type="button" className="tk-btn tk-btn-soft gm-buy" disabled={!afford || busy} onClick={() => buy(it)}
                                title={afford ? `Buy for ${it.price} coins` : `${it.price - rewards.balance} more coins needed`}>
                                <span className="mo-coin" style={{ width: 13, height: 13 }} /> {it.price}
                            </button>
                        )}
                    </div>
                );
            })}
            <p className="gm-tip">Coins come from tasks, focus and habits, up to 60 a day. Small things take a day or two, big ones a week or more.</p>
        </div>
    );

    return (
        <GameShell
            title="Your cozy room"
            status={placed.length ? `${placed.length} ${placed.length === 1 ? 'thing' : 'things'} placed. Drag to look around, scroll to zoom.` : 'An empty room, waiting for you.'}
            pausedTitle="Your room waits while you focus."
            offText="The cozy room uses Momentum coins. Turn rewards on in Settings to play."
            onLeave={saveShot}
            stage={(
                <RoomScene
                    captureRef={captureRef}
                    rows={rows} expanded={expanded} phase={phase} accent={accent}
                    mode={placing ? 'placing' : 'idle'}
                    ghost={ghost}
                    selectedId={selectedId}
                    onFloorMove={onFloorMove}
                    onFloorClick={commit}
                    onPick={setSelectedId}
                />
            )}
            toolbar={toolbar}
            tabs={tabs} tab={tab} onTab={setTab}
            side={side}
        />
    );
};

export default CozyRoom;
