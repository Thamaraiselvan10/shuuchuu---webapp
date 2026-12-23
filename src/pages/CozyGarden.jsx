import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Droplets, Eye, Flower2, LayoutGrid, Leaf, LocateFixed, Lock, Maximize2, Sprout, Wind, ZoomIn, ZoomOut } from '../components/icons';
import { useTimerContext } from '../context/TimerContext';
import { useSettings } from '../context/SettingsContext';
import { useCelebration } from '../context/CelebrationContext';
import { isTestRun } from '../platform';
import { shuuchuuGardenService as garden } from '../services/shuuchuuGardenService';
import { ambientPlay, ambientStop, play as playSound } from '../services/sound';
import { SPECIES_BY_ID, KIND_LABEL } from '../data/gardenSpecies';
import { DECOR_BY_ID } from '../data/gardenDecor';
import { STAGE_LABEL, essenceOf, summarize, view } from '../utils/gardenLife';
import { CENTRE, CLEAR_CLICKS, FIELD_SIZE, parseFieldId, MAP_H, MAP_W, allFields, neighbour, occupiedTiles, stepByKey, tileId } from '../utils/gardenFields';
import { badgeChips, fieldBadges, fieldChip, fieldCoords, fieldName, fieldSummary, gardenSkyId } from '../utils/gardenCamera';
import { POUR_MS, POUR_REDUCED_MS, fieldState, fieldStateText, levelMoment, liquidAnimates, tankInView } from '../utils/gardenTank';
import { CAN_MAX, TOOLS, checkTool, lineTiles, nextLine, planSweep, sweepAdd, toolByKey } from '../utils/gardenTools';
import { toolUnlocked } from '../utils/gardenEssence';
import { BARROW_TOOLS, BREATHE, ambientPhase, breatheAt, brushAnchor, brushTiles, openBox } from '../utils/gardenRelax';
import { dayPhase } from '../utils/dashboardInsights';
import { ShuuchuuScene } from '../components/garden/ShuuchuuScene';
import { DecorBox, SeedPouch, TOOL_ICON, ToolBar } from '../components/garden/GardenTools';
import { DISSOLVE_MS } from '../components/garden/models/Effects';
import { TankHud } from '../components/garden/TankHud';
import { GameShell, prefersReducedMotion, useTabVisible } from '../components/game/GameShell';
import { saveSnapshot } from '../components/game/snapshot';
import '../components/garden/garden.css';

/*
 * Shuuchuu Garden (GAME-8, replaces the Cozy garden at /momentum/garden). Brief: docs/phase-one/briefs/shuuchuu-garden.md
 * G-B: the world and the camera (a 3 x 3 map of 5 x 5 tile fields, Field view and Map view).
 * G-C: the tools and the life. Seven tools on keys 1 to 7 (Hands, Clear, Till, Compost, Seeds, Watering can, Sunshine) act on a click or a
 * sweep (press, drag across tiles, release). The watering can holds CAN_MAX waterings and is refilled at the well or the stream. Every
 * minute (and on open) plants whose full window is over return to essence: they dissolve into glowing drops. No picking (Q-4).
 * G-D: the glowing tank (scene and HUD), the pour into the Garden Shrine (garden level up, one moment card), opening wild fields, and
 * stumps that take three clears. Essence is a garden measure; the garden is free and never pays coins (rule 5). Loaded lazily.
 * G-E: the relax layer and the level unlocks. Sit and watch (V) hides the UI and drifts the camera over your open fields until any key, click
 * or Esc; Breathe (B) is a one-minute guide (in 4, hold 4, out 6) on the same drift. Ambient garden sounds (Settings > Garden sounds, off by
 * default) through services/sound.js. Decor tool (key 8): lanterns, a bench, a bird bath and sprinklers on cleared tiles (garden_items), the
 * sprinkler waters its 3 x 3 once a day on the minute tick, and the Wheelbarrow (X, level 8) makes Clear, Till and Compost work a 2 x 2 patch.
 */

const COACH = [
    { title: 'Move between fields', body: 'Use the arrow keys or WASD, the arrows on screen, or click the next field. Press M to see the whole garden.' },
    { title: 'Your tools', body: 'Pick a tool along the bottom, or press 1 to 8. Clear wild land, till it, then plant a seed from the pouch. Drag to do many tiles at once.' },
    { title: 'Come back tomorrow', body: 'Nothing dies and nothing is lost while you are away. Plants just wait for you.' },
];

const SOIL_NAME = { wild: 'Wild land', cleared: 'Cleared ground', tilled: 'Tilled soil', rich: 'Rich soil' };
const WILD_NAME = { grass: 'Tall grass', stone: 'A stone in the way', stump: 'An old stump' };
const BADGE_ICON = { thirsty: Droplets, ready: Flower2, free: Sprout, wild: Leaf, locked: Lock, openable: Leaf };
const SOUND_FOR = { clear: 'gardenClear', till: 'gardenTill', compost: 'gardenCompost' };
const HINT_MS = 3600;
const GREY = '#9aa0a6';
const RED = '#e5604d';

const countItems = (m) => { const c = {}; if (m) for (const it of m.values()) c[it.item_id] = (c[it.item_id] || 0) + 1; return c; };
const typing = (el) => !!el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable);
const onButton = (el) => !!el && (el.tagName === 'BUTTON' || el.getAttribute?.('role') === 'button');
const footprintOf = (p) => SPECIES_BY_ID[p.species]?.footprint || { w: 1, d: 1 };

const CozyGarden = () => {
    const { isActive } = useTimerContext();
    const { settings } = useSettings();
    const { triggerCelebration } = useCelebration();
    const tabVisible = useTabVisible();
    const reduced = useMemo(prefersReducedMotion, []);

    const [data, setData] = useState({ fields: [], tiles: [], plants: [], items: [], level: 1, seeds: {}, sun: 0, can: CAN_MAX, hits: {} });
    const [tank, setTank] = useState({ level: 1, capacity: 100, amount: 0, ratio: 0, canPour: false, waiting: 0 });
    const [sloshAt, setSloshAt] = useState(0);
    const [pour, setPour] = useState(null);
    const [wobbles, setWobbles] = useState({});
    const [ready, setReady] = useState(false);
    const [failed, setFailed] = useState(false);
    const [now, setNow] = useState(() => new Date());
    const [mode, setMode] = useState('field');
    const [field, setField] = useState({ fx: CENTRE.fx, fz: CENTRE.fz });
    const [hover, setHover] = useState(null);
    const [selected, setSelected] = useState(null);
    const [tool, setTool] = useState('hands');
    const [species, setSpecies] = useState(null);
    const [pouch, setPouch] = useState(false);
    const [hint, setHint] = useState('');
    const [pulses, setPulses] = useState({});
    const [sparkles, setSparkles] = useState({});
    const [dissolving, setDissolving] = useState([]);
    const [waitingIds, setWaitingIds] = useState(() => new Set());
    const [splash, setSplash] = useState(null);
    const [sweepTiles, setSweepTiles] = useState([]);
    const [accent, setAccent] = useState('#4988c4');
    const [decorItem, setDecorItem] = useState(null);
    const [decorBox, setDecorBox] = useState(false);
    const [barrow, setBarrow] = useState(false);
    const [watching, setWatching] = useState(false);
    const [breathing, setBreathing] = useState(null); // { at } while the one-minute guide runs
    const [breathSec, setBreathSec] = useState(0);
    const captureRef = useRef(null);
    const camApi = useRef(null);
    const badgeEls = useRef(new Map());
    const arrived = useRef(false);
    const sweepRef = useRef(null);
    const queue = useRef(Promise.resolve());
    const cursorEl = useRef(null);
    const hintTimer = useRef(0);
    const pouring = useRef(false);
    const tankTimer = useRef(0);
    const prevAmount = useRef(null);

    const saveShot = useCallback(() => { const url = captureRef.current?.(); if (url) saveSnapshot('garden', url); }, []);
    useEffect(() => { setAccent(getComputedStyle(document.documentElement).getPropertyValue('--primary-color').trim() || '#4988c4'); }, []);

    /* ---------- Reading everything ---------- */

    // delayTank: essence from a plant that is dissolving reaches the tank when its drops do (the number counts up and the liquid rises then)
    const load = useCallback(async ({ delayTank = 0 } = {}) => {
        const [fields, tiles, plants, level, seeds, sun, can, hits, tk, items] = await Promise.all([
            garden.listFields(), garden.listTiles(), garden.listPlants(), garden.level(), garden.listSeeds(),
            garden.syncSunshine().catch(() => 0).then(() => garden.sunshineHeld()), garden.canLevel(), garden.stumpHits(), garden.tank(), garden.listItems(),
        ]);
        setData({ fields, tiles, plants, items, level, seeds, sun, can, hits });
        setNow(new Date());
        const applyTank = () => {
            if (prevAmount.current != null && tk.amount > prevAmount.current && !live.current.reducedMotion) setSloshAt(Date.now());
            prevAmount.current = tk.amount;
            setTank(tk);
        };
        clearTimeout(tankTimer.current);
        if (delayTank > 0 && tk.amount > (prevAmount.current ?? 0)) tankTimer.current = setTimeout(applyTank, delayTank);
        else applyTank();
    }, []);
    useEffect(() => () => clearTimeout(tankTimer.current), []);

    const say = useCallback((text) => {
        clearTimeout(hintTimer.current);
        setHint(text || '');
        if (text) hintTimer.current = setTimeout(() => setHint(''), HINT_MS);
    }, []);
    useEffect(() => () => clearTimeout(hintTimer.current), []);

    /* ---------- Life: plants that are done return to essence (on open, every minute, and when you come back) ---------- */

    const runReturns = useCallback(async () => {
        const res = await garden.processReturns({ now: new Date() });
        setWaitingIds(prev => (prev.size === res.waiting.length && res.waiting.every(id => prev.has(id)) ? prev : new Set(res.waiting)));
        if (res.sprinkled?.length) {
            playSound('gardenWater');
            say(res.sprinkled.length === 1 ? 'The sprinkler gave a plant its morning drink.' : `The sprinklers gave ${res.sprinkled.length} plants a drink.`);
            stamp(setPulses, res.sprinkled);
            await load();
        }
        if (!res.returned.length) return;
        const t = Date.now();
        setDissolving(list => [...list, ...res.returned.map(r => ({ id: r.id, species: r.species, fieldId: r.field_id, x: r.x, z: r.z, startedAt: t }))]);
        playSound('gardenDissolve');
        const first = SPECIES_BY_ID[res.returned[0].species];
        say(res.returned.length === 1
            ? `${first?.name || 'A plant'} returned to essence and left a seed behind.`
            : `${res.returned.length} plants returned to essence and left seeds behind.`);
        await load({ delayTank: reduced ? 300 : Math.round(DISSOLVE_MS * 0.85) });
        setTimeout(() => setDissolving(list => list.filter(d => d.startedAt !== t)), (reduced ? 900 : DISSOLVE_MS) + 400);
    }, [load, reduced, say]);

    // Arrive: the map and the old garden move in once (ensureReady), then read everything and settle any returns.
    const open = useCallback(() => {
        setFailed(false);
        (async () => {
            await garden.ensureReady();
            await load();
            setReady(true);
        })().catch(err => { console.error('The garden failed to open', err); setFailed(true); });
    }, [load]);
    useEffect(() => {
        if (arrived.current) return undefined;
        arrived.current = true;
        open();
        return undefined;
    }, [open]);

    // Leaving: save the preview picture and the visit time.
    useEffect(() => () => { saveShot(); garden.setLastVisit(new Date().toISOString()).catch(() => {}); }, [saveShot]);

    // Stages and thirst move with the clock; returns are checked every minute while the page is visible and again when you come back.
    useEffect(() => {
        if (!ready || !tabVisible) return undefined;
        const tick = () => { setNow(new Date()); runReturns().catch(() => {}); };
        const t = setInterval(tick, 60000);
        tick();
        return () => clearInterval(t);
    }, [ready, tabVisible, runReturns]);

    /* ---------- Derived data ---------- */

    const fields = useMemo(() => (data.fields.length ? data.fields : []), [data.fields]);
    const tilesByField = useMemo(() => {
        const m = {};
        for (const t of data.tiles) (m[t.field_id] ||= []).push(t);
        return m;
    }, [data.tiles]);
    const views = useMemo(() => data.plants.map(row => ({ row, v: view(row, now, { waiting: waitingIds.has(row.id) }) })), [data.plants, now, waitingIds]);
    const sum = useMemo(() => summarize(data.plants, now), [data.plants, now]);
    const badges = useMemo(() => fieldBadges({ fields, plants: data.plants, tiles: data.tiles, level: data.level, now }), [fields, data.plants, data.tiles, data.level, now]);
    const lockedIds = useMemo(() => new Set(Object.values(badges).filter(b => b.locked).map(b => b.id)), [badges]);
    const fieldRows = useMemo(() => allFields().map(f => ({ ...f, b: badges[f.id] })), [badges]);
    const phase = dayPhase({ now, workEnd: settings.calendar?.workEnd, workStart: settings.calendar?.workStart });
    const skyId = (isTestRun() && window.localStorage.getItem('garden_test_sky')) || gardenSkyId(phase, now); // the test can pin a sky (evening light shots)
    // Which plant covers which tile ("x,z" -> plant row), per field (a tree covers four tiles)
    const cover = useMemo(() => {
        const m = {};
        for (const p of data.plants) {
            const fp = footprintOf(p);
            for (let dz = 0; dz < fp.d; dz++) for (let dx = 0; dx < fp.w; dx++) (m[p.field_id] ||= new Map()).set(`${p.x + dx},${p.z + dz}`, p);
        }
        return m;
    }, [data.plants]);
    const fieldHere = useMemo(() => fields.find(f => f.fx === field.fx && f.fz === field.fz) || null, [fields, field]);
    // Placed decor by field ("x,z" -> item row) and how many of each a field holds
    const itemsAt = useMemo(() => {
        const m = {};
        for (const it of data.items) (m[it.field_id] ||= new Map()).set(`${it.x},${it.z}`, it);
        return m;
    }, [data.items]);
    const barrowOpen = toolUnlocked('wheelbarrow', data.level);
    const barrowOn = barrow && barrowOpen;

    // The latest of everything, for handlers that outlive a render (pointer events, keys, the action queue)
    const live = useRef({});
    live.current = { reducedMotion: reduced, tank, data, fields, tilesByField, cover, lockedIds, now, tool, species, mode, field, fieldHere, waitingIds, selected, hover, pouch, itemsAt, decorItem, decorBox, barrowOn, watching, breathing };

    /* ---------- Tiles and what a tool may do to them ---------- */

    /** A tile as the scene describes it; a tile under a plant becomes the plant's own (anchor) tile. */
    const normTile = useCallback((t) => {
        if (!t) return t;
        const L = live.current;
        const p = L.cover[t.fieldId]?.get(`${t.x},${t.z}`);
        if (!p) {
            const it = L.itemsAt[t.fieldId]?.get(`${t.x},${t.z}`);
            return it ? { ...t, itemId: it.item_id, itemRowId: it.id } : t;
        }
        const f = L.fields.find(x => x.id === t.fieldId);
        const fp = footprintOf(p);
        return { id: tileId(t.fieldId, p.x, p.z), fieldId: t.fieldId, fx: f?.fx ?? t.fx, fz: f?.fz ?? t.fz, x: p.x, z: p.z, w: fp.w, d: fp.d, plantId: p.id };
    }, []);
    const tileAtXZ = useCallback((x, z) => {
        const L = live.current;
        const row = (L.tilesByField[L.fieldHere?.id] || []).find(r => r.x === x && r.z === z);
        return L.fieldHere ? normTile({ id: tileId(L.fieldHere.id, x, z), fieldId: L.fieldHere.id, fx: L.fieldHere.fx, fz: L.fieldHere.fz, x, z, soil: row?.soil, wild_kind: row?.wild_kind }) : null;
    }, [normTile]);

    const cellFor = useCallback((tile, taken = new Set()) => {
        const L = live.current;
        const f = L.fields.find(x => x.id === tile.fieldId);
        const rows = L.tilesByField[tile.fieldId] || [];
        const soilOf = (x, z) => rows.find(r => r.x === x && r.z === z)?.soil || 'wild';
        const plant = L.cover[tile.fieldId]?.get(`${tile.x},${tile.z}`) || null;
        const occupied = occupiedTiles(L.data.plants.filter(p => p.field_id === tile.fieldId), footprintOf);
        for (const k of taken) { const [fid, xz] = k.split('|'); if (fid === tile.fieldId) occupied.add(xz); }
        return {
            x: tile.x, z: tile.z, soil: soilOf(tile.x, tile.z), soilOf, occupied, fieldOpen: f?.state === 'open', locked: L.lockedIds.has(tile.fieldId),
            plant: plant ? { id: plant.id, full: view(plant, L.now).full } : null,
            item: L.itemsAt[tile.fieldId]?.get(`${tile.x},${tile.z}`) || null, itemCounts: countItems(L.itemsAt[tile.fieldId]),
        };
    }, []);
    const supplies = () => {
        const L = live.current;
        return { species: L.species, seedCount: L.data.seeds[L.species] || 0, can: L.data.can, sun: L.data.sun, decor: L.decorItem, level: L.data.level };
    };

    /* ---------- Acting ---------- */

    const stamp = (setter, ids) => { const t = Date.now(); setter(prev => ({ ...prev, ...Object.fromEntries(ids.map(i => [i, t])) })); };

    const act = useCallback((toolId, tiles) => {
        queue.current = queue.current.then(async () => {
            const L = live.current;
            let list = tiles.map(normTile);
            if (L.barrowOn && BARROW_TOOLS.includes(toolId)) { // the wheelbarrow: each tile of the sweep is a 2 x 2 patch
                const seen = new Map();
                for (const t of list) for (const b of brushTiles(t.x, t.z)) { const n = tileAtXZ(b.x, b.z); if (n && !seen.has(n.id)) seen.set(n.id, n); }
                list = [...seen.values()];
            }
            const plan = planSweep(toolId, list, cellFor, supplies());
            if (!plan.act.length) { say(plan.hint); return; }
            try {
                if (toolId === 'clear' || toolId === 'till' || toolId === 'compost') {
                    const r = await garden.useTool(toolId, plan.act.map(t => t.id));
                    if (r.changed.length || r.hit?.length) playSound(SOUND_FOR[toolId]);
                    if (r.hit?.length) { stamp(setWobbles, r.hit.map(h => h.id)); say(r.hit[0].left === 1 ? 'The stump is giving way. One more clear.' : `The stump is stubborn. ${r.hit[0].left} more clears.`); }
                    await load();
                } else if (toolId === 'seeds') {
                    const sp = SPECIES_BY_ID[L.species];
                    const ids = [];
                    for (const t of plan.act) ids.push(await garden.plant({ species: L.species, fieldId: t.fieldId, x: t.x, z: t.z }));
                    playSound('gardenPlant');
                    await load();
                    stamp(setPulses, ids);
                    const left = (L.data.seeds[L.species] || 0) - ids.length;
                    if (left <= 0) { setSpecies(null); say(`That was your last ${sp.name.toLowerCase()} seed. Plants give a seed back when they return.`); }
                } else if (toolId === 'water') {
                    const ids = plan.act.map(t => t.plantId);
                    const r = await garden.water(ids);
                    const can = await garden.useCan(r.watered);
                    playSound('gardenWater');
                    await load();
                    stamp(setPulses, ids);
                    if (r.full.length) stamp(setSparkles, r.full);
                    if (can <= 0) say('The can is empty. Refill it at the well or the stream.');
                } else if (toolId === 'decor') {
                    const t = plan.act[0];
                    await garden.placeItem({ itemId: L.decorItem, fieldId: t.fieldId, x: t.x, z: t.z });
                    playSound('gardenPlant');
                    await load();
                    say(`${DECOR_BY_ID[L.decorItem].name} placed. Pick it up with Hands any time.`);
                } else if (toolId === 'sun') {
                    const ids = [];
                    for (const t of plan.act) { try { await garden.applySunshine(t.plantId); ids.push(t.plantId); } catch (err) { say(err.message); break; } }
                    if (ids.length) { playSound('gardenSun'); await load(); stamp(setPulses, ids); stamp(setSparkles, ids); say(ids.length === 1 ? 'A drop of sunshine: three more hours of growth.' : `${ids.length} drops of sunshine given.`); }
                }
            } catch (err) { say(err?.message || 'That did not work. Try again.'); await load().catch(() => {}); }
        }).catch(() => {});
        return queue.current;
    }, [cellFor, load, normTile, say, tileAtXZ]);

    const refill = useCallback((where, point) => {
        queue.current = queue.current.then(async () => {
            if (live.current.data.can >= CAN_MAX) { say('The can is already full.'); return; }
            await garden.refillCan();
            playSound('gardenRefill');
            const p = point || { x: -3.5, z: 4.4 };
            setSplash({ at: Date.now(), x: p.x, z: p.z });
            await load();
            say(where === 'stream' ? 'Filled the can at the stream.' : 'Filled the can at the well.');
        }).catch(() => {});
    }, [load, say]);

    /* ---------- Tank: pour into the shrine, open a wild field ---------- */

    // The liquid flows along the pipe, the shrine glows and the tank empties; then the level moment (one quiet card). Never coins.
    const doPour = useCallback(() => {
        if (pouring.current) return;
        const T = live.current.tank;
        if (!T.canPour) { say(`The tank holds ${Math.round(T.amount)} of ${T.capacity}. It is ready when it is full.`); return; }
        pouring.current = true;
        setPour({ at: Date.now() });
        playSound('gardenPour');
        queue.current = queue.current.then(async () => {
            try {
                const r = await garden.pour();
                await new Promise(res => setTimeout(res, reduced ? POUR_REDUCED_MS : POUR_MS));
                prevAmount.current = null;
                await load();
                setPour(null);
                triggerCelebration('garden_level', levelMoment(r.unlocks, r.seeds));
            } catch (err) { setPour(null); say(err?.message || 'The pour did not work. Try again.'); await load().catch(() => {}); }
            finally { pouring.current = false; }
        }).catch(() => { pouring.current = false; setPour(null); });
    }, [load, reduced, say, triggerCelebration]);

    const openWild = useCallback((id) => {
        queue.current = queue.current.then(async () => {
            try {
                await garden.openField(id);
                playSound('gardenClear');
                await load();
                say(`${fieldName(...Object.values(parseFieldId(id)))} is open. Clear the wild land, then till it.`);
            } catch (err) { say(err?.message || 'That field is not ready yet.'); }
        }).catch(() => {});
    }, [load, say]);

    /* ---------- Tools ---------- */

    const pickTool = useCallback((id) => {
        sweepRef.current = null;
        setSweepTiles([]);
        if (id === 'seeds') setPouch(p => (live.current.tool === 'seeds' ? !p : true));
        else setPouch(false);
        if (id === 'decor') setDecorBox(p => (live.current.tool === 'decor' ? !p : true));
        else setDecorBox(false);
        setTool(id);
        if (id === 'hands') say('');
    }, [say]);
    const pickSpecies = useCallback((id) => { setSpecies(id); setPouch(false); setTool('seeds'); say(''); }, [say]);
    const pickDecor = useCallback((id) => { setDecorItem(id); setDecorBox(false); setTool('decor'); say(''); }, [say]);
    const closePouch = useCallback(() => setPouch(false), []);
    const closeDecorBox = useCallback(() => setDecorBox(false), []);
    const pickUp = useCallback((rowId) => {
        queue.current = queue.current.then(async () => {
            const it = live.current.data.items.find(i => i.id === rowId);
            try {
                await garden.removeItem(rowId);
                playSound('gardenClear');
                setSelected(null); setHover(null);
                await load();
                say(`Picked up the ${DECOR_BY_ID[it?.item_id]?.name.toLowerCase() || 'item'}.`);
            } catch (err) { say(err?.message || 'That did not work. Try again.'); }
        }).catch(() => {});
    }, [load, say]);
    // A species that ran out leaves the pouch
    useEffect(() => { if (species && !(data.seeds[species] > 0)) setSpecies(null); }, [data.seeds, species]);

    /* ---------- Relax: Sit and watch, Breathe, garden sounds (G-E) ---------- */

    const startWatch = useCallback((withBreathe = false) => {
        setMode('field'); setSelected(null); setHover(null); setPouch(false); setDecorBox(false);
        sweepRef.current = null; setSweepTiles([]);
        setBreathSec(0);
        setBreathing(withBreathe ? { at: Date.now() } : null);
        setWatching(true);
    }, []);
    const stopWatch = useCallback(() => { setWatching(false); setBreathing(null); }, []);
    const driftBox = useMemo(() => openBox(fields), [fields]);

    // Any key, click or touch brings you back (a held key's repeats do not count)
    useEffect(() => {
        if (!watching) return undefined;
        const key = (e) => { if (e.repeat) return; e.preventDefault(); e.stopPropagation(); stopWatch(); };
        const ptr = () => stopWatch();
        window.addEventListener('keydown', key, true);
        window.addEventListener('pointerdown', ptr, true);
        return () => { window.removeEventListener('keydown', key, true); window.removeEventListener('pointerdown', ptr, true); };
    }, [watching, stopWatch]);

    // The breathe guide: the number of seconds is read four times a second, the ring itself is CSS
    useEffect(() => {
        if (!breathing) return undefined;
        const t = setInterval(() => {
            const sec = (Date.now() - breathing.at) / 1000;
            setBreathSec(sec);
            if (sec >= BREATHE.total + 3) setBreathing(null); // the card says "Well done" for a moment, then the plain drift goes on
        }, 250);
        return () => clearInterval(t);
    }, [breathing]);

    // Garden sounds: off by default (Settings > Garden sounds). Only while the garden is on screen and no focus session runs.
    const soundOn = settings.momentum?.gardenSound === true;
    const soundPhase = ambientPhase(skyId);
    useEffect(() => {
        if (!ready || !soundOn || !tabVisible || isActive) return undefined;
        ambientPlay({ phase: soundPhase });
        return () => ambientStop();
    }, [ready, soundOn, tabVisible, isActive, soundPhase]);
    useEffect(() => { if (ready && soundOn && tabVisible && !isActive) ambientPlay({ phase: soundPhase, volume: settings.soundVolume }); }, [settings.soundVolume]); // eslint-disable-line react-hooks/exhaustive-deps

    /* ---------- Camera moves ---------- */

    const goTo = useCallback((fx, fz) => { setField(f => (f.fx === fx && f.fz === fz ? f : { fx, fz })); setSelected(null); setHover(null); }, []);
    const enter = useCallback((fx, fz) => { goTo(fx, fz); setMode('field'); }, [goTo]);
    const step = useCallback((key) => {
        setField(f => { const n = stepByKey(f.fx, f.fz, key); return n.fx === f.fx && n.fz === f.fz ? f : n; });
        setSelected(null);
        setHover(null);
    }, []);
    const toMap = () => { setMode('map'); setSelected(null); setHover(null); sweepRef.current = null; setSweepTiles([]); };

    /** Move the keyboard cursor inside the field (Shift + arrows). */
    const moveCursor = useCallback((key) => {
        const L = live.current;
        if (L.mode !== 'field' || !L.fieldHere) return;
        const from = L.selected && L.selected.fieldId === L.fieldHere.id ? L.selected : { x: 2, z: 2 };
        const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[key];
        let x = Math.max(0, Math.min(FIELD_SIZE - 1, from.x + d[0])), z = Math.max(0, Math.min(FIELD_SIZE - 1, from.z + d[1]));
        // moving off a tree's anchor tile steps past the whole tree
        const here = L.cover[L.fieldHere.id]?.get(`${from.x},${from.z}`);
        if (here && footprintOf(here).w > 1) {
            if (d[0] > 0) x = Math.min(FIELD_SIZE - 1, here.x + 2);
            if (d[1] > 0) z = Math.min(FIELD_SIZE - 1, here.z + 2);
            if (d[0] < 0) x = Math.max(0, here.x - 1);
            if (d[1] < 0) z = Math.max(0, here.z - 1);
        }
        setSelected(tileAtXZ(x, z));
        setHover(null);
    }, [tileAtXZ]);

    useEffect(() => {
        const onKey = (e) => {
            if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target) || typing(document.activeElement)) return;
            const L = live.current;
            if (L.watching) return; // the Sit and watch listener (capture) already took this key
            const arrow = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key);
            if (arrow && e.shiftKey) { e.preventDefault(); moveCursor(e.key); }
            else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd', 'W', 'A', 'S', 'D'].includes(e.key)) { e.preventDefault(); step(e.key); }
            else if (toolByKey(e.key) && !e.shiftKey) { e.preventDefault(); pickTool(toolByKey(e.key).id); }
            else if (e.key === 'v' || e.key === 'V') { e.preventDefault(); if (!e.repeat) startWatch(false); }
            else if (e.key === 'b' || e.key === 'B') { e.preventDefault(); if (!e.repeat) startWatch(true); }
            else if (e.key === 'x' || e.key === 'X') { e.preventDefault(); setBarrow(b => !b); }
            else if (e.key === 'm' || e.key === 'M') { e.preventDefault(); setMode(m => (m === 'map' ? 'field' : 'map')); setSelected(null); setHover(null); }
            else if (e.key === 'Enter' && L.mode === 'map') { setMode('field'); }
            else if (e.key === 'Enter' && L.mode === 'field' && !onButton(e.target)) {
                const t = L.hover || L.selected;
                if (!t || t.fieldId !== L.fieldHere?.id) return;
                e.preventDefault();
                if (L.tool === 'hands') setSelected(prev => (prev?.id === t.id ? null : t));
                else act(L.tool, [t]);
            } else if (e.key === 'Escape') {
                if (L.pouch) setPouch(false);
                else if (L.decorBox) setDecorBox(false);
                else if (sweepRef.current) { sweepRef.current = null; setSweepTiles([]); }
                else if (L.tool !== 'hands') pickTool('hands');
                else if (L.selected) setSelected(null);
                else if (L.mode === 'map') setMode('field');
            }
            else if (e.key === '+' || e.key === '=') camApi.current?.zoom(0.85);
            else if (e.key === '-' || e.key === '_') camApi.current?.zoom(1.18);
            else if (e.key === 'r' || e.key === 'R') camApi.current?.resetLook();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [step, act, pickTool, moveCursor, startWatch]);

    /* ---------- Pointer on tiles and plants ---------- */

    const onHoverTile = useCallback((t) => {
        setHover(prev => (prev?.id === t?.id && prev?.plantId === t?.plantId ? prev : t));
        const sw = sweepRef.current;
        if (sw && t && t.fieldId === sw.tiles[0].fieldId) {
            const next = normTile(t);
            const last = sw.tiles[sw.tiles.length - 1];
            let list = sw.tiles;
            // fill in tiles a quick drag jumped over
            for (const p of (last && last.id !== next.id ? lineTiles(last, next) : [next]).slice(0, 12)) list = sweepAdd(list, tileAtXZ(p.x, p.z) || next);
            if (list !== sw.tiles) { sw.tiles = list; setSweepTiles(list); }
        }
    }, [normTile, tileAtXZ]);

    const onPressTile = useCallback((t) => {
        const L = live.current;
        if (L.tool === 'hands' || L.mode !== 'field' || t.fieldId !== L.fieldHere?.id) return;
        if (L.pouch) setPouch(false);
        const n = normTile(t);
        sweepRef.current = { tool: L.tool, tiles: [n] };
        setSweepTiles([n]);
    }, [normTile]);

    // Releasing the button anywhere ends the sweep and acts once per tile
    useEffect(() => {
        const up = (e) => {
            const sw = sweepRef.current;
            if (!sw) return;
            sweepRef.current = null;
            setSweepTiles([]);
            if (e.type === 'pointerup' && sw.tiles.length) act(sw.tool, sw.tiles);
        };
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', up);
        return () => { window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
    }, [act]);

    const onClickTile = useCallback((t) => {
        const L = live.current;
        if (L.mode === 'map') { enter(t.fx, t.fz); return; }
        if (t.fx !== L.field.fx || t.fz !== L.field.fz) { goTo(t.fx, t.fz); return; }
        if (L.tool === 'hands') setSelected(prev => (prev?.id === t.id ? null : t)); // other tools act when the button is released
    }, [enter, goTo]);

    // The tool follows the pointer as a small chip (no re-render per move)
    const onStageMove = useCallback((e) => {
        const el = cursorEl.current;
        if (!el) return;
        const r = e.currentTarget.getBoundingClientRect();
        el.style.transform = `translate(${(e.clientX - r.left + 16).toFixed(0)}px, ${(e.clientY - r.top + 16).toFixed(0)}px)`;
        el.style.opacity = e.target.tagName === 'CANVAS' ? '1' : '0';
    }, []);

    /* ---------- What the card says ---------- */

    const card = useMemo(() => {
        const t = hover || selected;
        if (!t || mode === 'map') return null;
        const fieldRow = fields.find(f => f.id === t.fieldId);
        const lockedHere = lockedIds.has(t.fieldId);
        if (t.itemId) { const d = DECOR_BY_ID[t.itemId]; return d ? { title: d.name, meta: 'Decor', lines: [d.tip, selected?.itemRowId === t.itemRowId ? '' : 'Click it, then pick it up if you like.'].filter(Boolean), pick: t.itemRowId } : null; }
        const plantEntry = t.plantId ? views.find(x => x.row.id === t.plantId) : null;
        if (plantEntry) {
            const sp = SPECIES_BY_ID[plantEntry.row.species];
            const v = plantEntry.v;
            return {
                title: sp.name, meta: `${KIND_LABEL[sp.kind]} · ${STAGE_LABEL[v.stage]}`,
                lines: [
                    v.thirsty && !v.dry ? 'Would love some water' : v.etaText,
                    nextLine(v, { tool, sun: data.sun, can: data.can }),
                    `Gives ${essenceOf(plantEntry.row)} Shuuchuu essence when it returns`,
                ].filter(Boolean),
                thirsty: v.thirsty, fact: sp.fact,
            };
        }
        const tile = (tilesByField[t.fieldId] || []).find(x => x.x === t.x && x.z === t.z);
        if (!tile) return null;
        if (tile.soil === 'wild') {
            const need = tile.wild_kind === 'stump' ? CLEAR_CLICKS.stump - (data.hits[tile.id] || 0) : 0;
            const stumpLine = need > 0 ? (need === CLEAR_CLICKS.stump ? `A stump takes ${need} clears.` : `${need} more ${need === 1 ? 'clear' : 'clears'} to go.`) : '';
            return { title: lockedHere ? 'Wild land' : WILD_NAME[tile.wild_kind] || 'Wild land', meta: lockedHere ? 'Locked for now' : 'Wild', lines: [lockedHere ? 'This field opens as your garden grows.' : stumpLine || (fieldRow?.state === 'open' ? 'Clear it to make room.' : 'Clearing opens the field.')] };
        }
        return { title: SOIL_NAME[tile.soil] || 'Soil', meta: fieldName(t.fx, t.fz), lines: [tile.soil === 'cleared' ? 'Ready to be tilled.' : tile.soil === 'rich' ? 'Rich soil: the next plant grows a little faster.' : 'Ready for a seed.'] };
    }, [hover, selected, mode, views, tilesByField, fields, lockedIds, tool, data.sun, data.can, data.hits]);

    /* ---------- What the tool is about to do ---------- */

    const inField = mode === 'field' && fieldHere;
    const toolDef = TOOLS.find(t => t.id === tool);
    const target = inField && hover && hover.fieldId === fieldHere.id ? normTile(hover) : null;
    const targetCheck = target && tool !== 'hands' ? checkTool(tool, cellFor(target), supplies()) : null;
    const seedFp = tool === 'seeds' && species ? SPECIES_BY_ID[species].footprint : null;
    const brush = target && barrowOn && BARROW_TOOLS.includes(tool) ? { ...target, ...brushAnchor(target.x, target.z), w: 2, d: 2 } : null;
    const hoverMark = brush || (target && seedFp && !target.plantId ? { ...target, w: seedFp.w, d: seedFp.d } : target || hover);
    const hoverColor = targetCheck ? (targetCheck.ok ? accent : (tool === 'seeds' ? RED : GREY)) : undefined;
    const ghost = target && targetCheck && tool === 'seeds' && species ? { species, tile: target, ok: targetCheck.ok } : null;
    const marks = sweepTiles.map(t => ({ tile: t, color: checkTool(tool, cellFor(t), supplies()).ok ? accent : GREY }));

    // A tiny probe for the smoke test, never in a normal run
    useEffect(() => {
        if (!isTestRun()) return undefined;
        window.__gardenProbe = { project: (...a) => camApi.current?.project(...a), field: () => ({ ...live.current.field }) };
        return () => { delete window.__gardenProbe; };
    }, []);

    /* ---------- Text ---------- */

    const statusParts = [];
    if (sum.count) statusParts.push(sum.thirsty ? `${sum.thirsty} would love water` : 'Everyone is happy');
    if (sum.next) statusParts.push(`${SPECIES_BY_ID[sum.next.species].name}: ${sum.next.text.toLowerCase()}`);
    const status = statusParts.length ? statusParts.join(' · ') : 'A calm place to grow things slowly.';

    const nField = (dir) => neighbour(field.fx, field.fz, dir);
    const dirs = [
        { dir: 'north', key: 'ArrowUp', Icon: ChevronUp, cls: 'is-n' },
        { dir: 'west', key: 'ArrowLeft', Icon: ChevronLeft, cls: 'is-w' },
        { dir: 'east', key: 'ArrowRight', Icon: ChevronRight, cls: 'is-e' },
        { dir: 'south', key: 'ArrowDown', Icon: ChevronDown, cls: 'is-s' },
    ];

    const toolbar = (
        <ToolBar
            tool={tool} onTool={pickTool} species={species} seedCount={data.seeds[species] || 0} can={data.can} sun={data.sun} pouchOpen={pouch} onRefill={() => refill('well')}
            decor={DECOR_BY_ID[decorItem]} decorOpen={decorBox} barrow={barrowOpen ? { on: barrowOn } : null} onBarrow={() => setBarrow(b => !b)}
        />
    );

    const CursorIcon = TOOL_ICON[toolDef?.icon];
    const stage = (
        <div className={`gd-stage ${tool !== 'hands' && mode === 'field' ? 'is-tool' : ''} ${watching ? 'is-watching' : ''}`} onPointerLeave={() => { setHover(null); if (cursorEl.current) cursorEl.current.style.opacity = '0'; }} onPointerMove={onStageMove}>
            {ready && (
                <ShuuchuuScene
                    captureRef={captureRef} skyId={skyId} accent={accent}
                    fields={fields} tilesByField={tilesByField} plants={views} lockedIds={lockedIds}
                    mode={mode} field={field} hover={hoverMark} hoverColor={hoverColor} selected={selected}
                    onHoverTile={onHoverTile} onClickTile={onClickTile} onPressTile={onPressTile}
                    pulses={pulses} sparkles={sparkles} sweep={tool !== 'hands' && mode === 'field'} marks={marks} ghost={ghost}
                    dissolving={dissolving} splash={splash} onRefill={refill}
                    tankFill={tank.ratio} sloshAt={sloshAt} pourAt={pour?.at || 0} canPour={tank.canPour && !pour} onTank={doPour} wobbles={wobbles} hits={data.hits}
                    liquidOn={liquidAnimates({ reduced, tabVisible, focusing: isActive, inView: tankInView(mode, field), ready })}
                    sway={!reduced && tabVisible && !isActive && mode === 'field' && views.length > 0} reduced={reduced}
                    items={data.items} life={!reduced && tabVisible && !isActive && ready} drift={watching ? { box: driftBox } : null}
                    badgeEls={badgeEls} badgeOn={mode === 'map'} badgeTick={fieldRows.length + data.plants.length} apiRef={camApi}
                />
            )}
            {!ready && !failed && <div className="gd-loading" role="status">Opening the garden...</div>}
            {failed && (
                <div className="gd-loading" role="alert">
                    <span>The garden did not open. Your plants are safe.</span>
                    <button type="button" className="tk-btn tk-btn-primary" onClick={open}>Try again</button>
                </div>
            )}

            <div className="gd-ui">
            <div className="gd-chip" aria-live="polite">
                <strong>{mode === 'map' ? 'The whole garden' : fieldName(field.fx, field.fz)}</strong>
                <span>{mode === 'map' ? `${MAP_W} by ${MAP_H} fields` : fieldCoords(field.fx, field.fz)}</span>
            </div>
            <div className="gd-views" role="toolbar" aria-label="Garden view">
                <button type="button" className={mode === 'field' ? 'is-on' : ''} onClick={() => setMode('field')} aria-pressed={mode === 'field'}><Maximize2 size={14} /> Field view</button>
                <button type="button" className={mode === 'map' ? 'is-on' : ''} onClick={toMap} aria-pressed={mode === 'map'}><LayoutGrid size={14} /> Map view <kbd>M</kbd></button>
                <span className="gd-views-sep" aria-hidden="true" />
                <button type="button" className="gd-views-icon" onClick={() => startWatch(false)} aria-label="Sit and watch" aria-keyshortcuts="V" title="Sit and watch (V): hide everything and let the garden drift by. Any key or click brings you back."><Eye size={15} /></button>
                <button type="button" className="gd-views-icon" onClick={() => startWatch(true)} aria-label="Breathe for a minute" aria-keyshortcuts="B" title="Breathe (B): a one-minute guide, in 4, hold 4, out 6, over the drifting garden."><Wind size={15} /></button>
            </div>

            {ready && <TankHud compact tank={tank} reduced={reduced} pouring={!!pour} onPour={doPour} />}
            {mode === 'field' && fieldHere && fieldState(badges[fieldHere.id]) === 'ready' && (
                <div className="gd-open-bar" role="group" aria-label="Open this field">
                    <span>{fieldName(fieldHere.fx, fieldHere.fz)} is wild land. It is ready to open.</span>
                    <button type="button" className="gd-open" onClick={() => openWild(fieldHere.id)}><Leaf size={13} /> Open this field</button>
                </div>
            )}

            {card && (
                <div className={`gd-card ${card.thirsty ? 'is-thirsty' : ''}`} role="status">
                    <strong>{card.title}</strong>
                    <em>{card.meta}</em>
                    {card.lines.map((l, i) => <span key={i}>{l}</span>)}
                    {card.fact && <p>{card.fact}</p>}
                    {card.pick && selected?.itemRowId === card.pick && <button type="button" className="tk-btn tk-btn-ghost gd-card-btn" onClick={() => pickUp(card.pick)}>Pick up</button>}
                </div>
            )}

            {mode === 'map' && (
                <div className="gd-badges">
                    {fieldRows.map(f => {
                        const chips = badgeChips(f.b);
                        const here = f.fx === field.fx && f.fz === field.fz;
                        return (
                            <div key={f.id} className={`gd-badge-wrap ${here ? 'is-here' : ''}`} ref={(el) => { if (el) badgeEls.current.set(f.id, el); else badgeEls.current.delete(f.id); }}>
                                {here && <span className="gd-fname" aria-hidden="true">{fieldName(f.fx, f.fz)}</span>}
                                {chips.map(c => {
                                    const Icon = BADGE_ICON[c.kind];
                                    return <span key={c.kind} className={`gd-badge is-${c.kind}`} aria-hidden="true">{Icon && <Icon size={12} />}{c.n ? c.n : c.label}</span>;
                                })}
                                {fieldState(f.b) === 'ready' && <button type="button" className="gd-open" onClick={() => openWild(f.id)} aria-label={`Open the ${fieldName(f.fx, f.fz).toLowerCase()}`}>Open this field</button>}
                            </div>
                        );
                    })}
                </div>
            )}

            {mode === 'field' && (
                <div className="gd-dpad" role="group" aria-label="Move to another field">
                    {dirs.map(({ dir, key, Icon, cls }) => {
                        const n = nField(dir);
                        return (
                            <button
                                key={dir} type="button" className={`gd-dpad-btn ${cls}`} disabled={!n}
                                aria-label={n ? `Go to the ${fieldName(n.fx, n.fz).toLowerCase()}` : `No field to the ${dir}`}
                                title={n ? `${fieldName(n.fx, n.fz)} (${key.replace('Arrow', '')})` : 'The garden ends here'}
                                onClick={() => step(key)}
                            ><Icon size={16} /></button>
                        );
                    })}
                </div>
            )}
            <div className="gm-cam" role="group" aria-label="Camera">
                <button type="button" className="gm-cam-btn" aria-label="Zoom out" title="Zoom out (-)" onClick={() => camApi.current?.zoom(1.18)}><ZoomOut size={15} /></button>
                <button type="button" className="gm-cam-btn" aria-label="Zoom in" title="Zoom in (+)" onClick={() => camApi.current?.zoom(0.85)}><ZoomIn size={15} /></button>
                <button type="button" className="gm-cam-btn" aria-label="Reset view" title="Straight on (R)" onClick={() => camApi.current?.resetLook()}><LocateFixed size={15} /></button>
            </div>

            {mode === 'field' && !pouch && (
                <p className={`gd-hint ${hint ? 'is-note' : ''}`} role="status" aria-live="polite">{hint || toolDef?.tip}</p>
            )}
            {pouch && <SeedPouch seeds={data.seeds} level={data.level} species={species} onPick={pickSpecies} onClose={closePouch} />}
            {decorBox && <DecorBox level={data.level} item={decorItem} onPick={pickDecor} onClose={closeDecorBox} />}
            </div>
            {watching && (
                <div className="gd-watch" role="status" aria-live="polite">
                    {breathing ? (() => {
                        const b = breatheAt(breathSec);
                        return (
                            <div className={`gd-breathe is-${b.phase}`}>
                                <span className="gd-breathe-ring" style={reduced ? undefined : { transform: `scale(${b.size})` }} aria-hidden="true" />
                                <strong>{b.label}</strong>
                                {b.phase !== 'done' && <em>{Math.ceil(b.left)}</em>}
                            </div>
                        );
                    })() : null}
                    <p className="gd-watch-hint">Press any key or click to come back</p>
                </div>
            )}
            <span ref={cursorEl} className="gd-cursor" aria-hidden="true">
                {tool === 'seeds' && species ? <span>{SPECIES_BY_ID[species].emoji}</span> : CursorIcon ? <CursorIcon size={16} /> : null}
            </span>
        </div>
    );

    const side = (
        <div className="gm-list">
            <TankHud tank={tank} reduced={reduced} pouring={!!pour} onPour={doPour} />
            <div className="gd-level">
                <strong>{data.fields.filter(f => f.state === 'open').length} of {fields.length || 9} fields open</strong>
                <em>New fields open as your garden level rises.</em>
            </div>
            <div className="gd-section">Fields</div>
            {fieldRows.map(f => {
                const chips = badgeChips(f.b);
                const here = f.fx === field.fx && f.fz === field.fz;
                return (
                    <React.Fragment key={f.id}>
                    <button type="button" className={`gm-row gd-field ${here ? 'is-picked' : ''}`} onClick={() => enter(f.fx, f.fz)} aria-current={here ? 'true' : undefined}>
                        <span className="gd-field-art" aria-hidden="true">{f.b?.locked ? <Lock size={16} /> : f.b?.wild ? <Leaf size={16} /> : <Sprout size={16} />}</span>
                        <span className="gm-row-text">
                            <strong>{fieldName(f.fx, f.fz)}</strong>
                            <em>{f.b?.open ? fieldSummary(f.b) : 'Wild land'}</em>
                        </span>
                        <span className={`gd-field-state is-${fieldState(f.b)}`}>{fieldStateText(f.b)}</span>
                        {f.b?.open && chips.length > 0 && <span className="gd-field-chips" aria-hidden="true">{chips.map(c => { const Icon = BADGE_ICON[c.kind]; return <span key={c.kind} className={`gd-badge is-${c.kind}`}>{Icon && <Icon size={11} />}{c.n || ''}</span>; })}</span>}
                    </button>
                    {fieldState(f.b) === 'ready' && <button type="button" className="gd-open gd-field-open" onClick={() => openWild(f.id)}><Leaf size={13} /> Open this field</button>}
                    </React.Fragment>
                );
            })}
            <p className="gm-tip">Pick a tool (keys 1 to 7), then click or drag over tiles. Shift and the arrow keys move a cursor inside the field, Enter uses the tool. Plants never die; they wait for you.</p>
        </div>
    );

    return (
        <GameShell
            title="Shuuchuu Garden"
            status={status}
            pausedTitle="Your garden waits while you focus."
            offText="The Shuuchuu Garden is part of Momentum. Turn rewards on in Settings to play."
            onLeave={saveShot} calm={watching}
            coachId="shuuchuu-garden-tools" coach={COACH} cameraCoach={false}
            stage={stage}
            toolbar={toolbar}
            side={side}
        />
    );
};

export default CozyGarden;
