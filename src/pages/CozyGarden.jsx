import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Droplets, Flower2, Gift, Lock, Sprout, Sun, ShoppingBag, ShoppingBasket, BookOpen, Sparkles, X, Check } from '../components/icons';
import { useRewards } from '../context/RewardsContext';
import { useToast } from '../context/ToastContext';
import { useTimerContext } from '../context/TimerContext';
import { useSettings } from '../context/SettingsContext';
import { rewardService } from '../services/rewardService';
import { gardenService } from '../services/gardenService';
import { LAND, SEED_ITEMS, SEED_PACK, SPECIES, SPECIES_BY_ID } from '../data/gardenItems';
import { STAGE_LABEL, SUN_HOLD_MAX, summarize, tick, view } from '../utils/gardenGrowth';
import { BLOCK, canPlant, nextPatchNumber, ownedBlocks, saleSites, tilesOf } from '../utils/gardenGrid';
import { daysToAfford } from '../utils/rewardRules';
import { dayPhase } from '../utils/dashboardInsights';
import { GardenScene } from '../components/garden/GardenScene';
import { Almanac } from '../components/garden/Almanac';
import { canPick, parseVaseId } from '../utils/gardenPick';
import { roomItem } from '../data/roomItems';
import { play } from '../services/sound';
import { GameShell, prefersReducedMotion, useTabVisible } from '../components/game/GameShell';
import { saveSnapshot } from '../components/game/snapshot';
import '../components/garden/garden.css';
import { Emoji } from '../components/icons/Emoji';

/*
 * Cozy garden (GAME-2, D-24). Brief: docs/phase-one/briefs/garden.md
 * A calm place to spend coins slowly: water, plant, give sunshine, watch things bloom.
 * Paused while a focus session runs. Plants never die. The garden only hands out seeds and
 * sunshine, never coins (rule 5). Loaded lazily (three.js is large).
 */

const COACH = [
    { title: 'Water your plants', body: 'Pick the watering can, then click a plant. A little water each day keeps everything growing.' },
    { title: 'Seeds and sunshine', body: 'Seeds in your pouch go on empty soil. A focus session of 10+ minutes gives sunshine that helps one plant grow.' },
    { title: 'Come back tomorrow', body: 'Nothing dies and nothing is lost while you are away. Plants just wait, and show you what bloomed.' },
];

const CozyGarden = () => {
    const rewards = useRewards();
    const { showToast } = useToast() || {};
    const { isActive } = useTimerContext();
    const { settings } = useSettings();
    const navigate = useNavigate();
    const tabVisible = useTabVisible();
    const reduced = useMemo(prefersReducedMotion, []);

    const [plants, setPlants] = useState([]);
    const [seeds, setSeeds] = useState({});
    const [land, setLand] = useState([]);
    const [sun, setSun] = useState(0);
    const [gift, setGift] = useState({ available: false, claimed: false, species: 'tulip' });
    const [pace, setPace] = useState(0);
    const [basket, setBasket] = useState([]);
    const [picking, setPicking] = useState(null);
    const [tab, setTab] = useState('seeds');
    const [tool, setTool] = useState('water');
    const [seedSel, setSeedSel] = useState(null);
    const [hover, setHover] = useState(null);
    const [siteSel, setSiteSel] = useState(null);
    const [pulses, setPulses] = useState({});
    const [sparkleIds, setSparkleIds] = useState(() => new Set());
    const [now, setNow] = useState(() => new Date());
    const [busy, setBusy] = useState(false);
    const [restNote, setRestNote] = useState(false);
    const [accent, setAccent] = useState('#4988c4');
    const captureRef = useRef(null);
    const lastWater = useRef({});
    const arrived = useRef(false);

    const saveShot = useCallback(() => { const url = captureRef.current?.(); if (url) saveSnapshot('garden', url); }, []);
    useEffect(() => { setAccent(getComputedStyle(document.documentElement).getPropertyValue('--primary-color').trim() || '#4988c4'); }, []);

    const load = useCallback(async () => {
        await gardenService.syncSunshine();
        await gardenService.migrateAlbum(); // GAME-6: pressed flowers from the old album become vases in the basket
        const [p, s, l, held, showed, bk] = await Promise.all([
            gardenService.listPlants(), gardenService.listSeeds(), gardenService.listLand(), gardenService.sunshineHeld(), rewardService.hasShownUpToday(), gardenService.basket(),
        ]);
        setPlants(p); setSeeds(s); setLand(l); setSun(held); setBasket(bk);
        setGift(await gardenService.giftState({ showedUp: showed }));
        setNow(new Date());
        return p;
    }, []);

    // Arrive: starter pouch on the first visit, sparkle for anything that bloomed while away, kind words after a long break.
    useEffect(() => {
        if (arrived.current) return undefined;
        arrived.current = true;
        let alive = true;
        (async () => {
            await gardenService.ensureStarter();
            const last = await gardenService.getLastVisit();
            const p = await load();
            if (!alive) return;
            const n = new Date();
            const fresh = p.filter(x => { const t = tick(x, n).bloomed_at; return t && (!last || new Date(t) > new Date(last)); });
            if (last && fresh.length) {
                setSparkleIds(new Set(fresh.map(x => x.id)));
                showToast?.(fresh.length === 1 ? `Your ${SPECIES_BY_ID[fresh[0].species]?.name.toLowerCase()} bloomed while you were away.` : `${fresh.length} flowers bloomed while you were away.`, 'success');
            }
            const days = last ? (n - new Date(last)) / 86400000 : 0;
            if (days >= 3 && p.some(x => view(x, n).thirsty)) showToast?.('They missed you. A little water and they will perk right up.', 'info');
            gardenService.setLastVisit(n.toISOString());
        })().catch(err => console.error('Garden failed to open', err));
        rewardService.getState().then(st => alive && setPace(st.pace || 0)).catch(() => {});
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Leaving: save the preview picture and the visit time.
    useEffect(() => () => { saveShot(); gardenService.setLastVisit(new Date().toISOString()).catch(() => {}); }, [saveShot]);

    // Thirst and stages move with the clock.
    useEffect(() => { const t = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(t); }, []);

    // After a long stay, a soft nudge back to the day (never blocks).
    useEffect(() => { const t = setTimeout(() => setRestNote(true), 15 * 60000); return () => clearTimeout(t); }, []);

    const views = useMemo(() => plants.map(row => ({ row, v: view(row, now) })), [plants, now]);
    const sum = useMemo(() => summarize(plants, now), [plants, now]);
    const blocks = useMemo(() => ownedBlocks(land), [land]);
    const tiles = useMemo(() => tilesOf(blocks), [blocks]);
    const nextN = nextPatchNumber(land);
    const nextPatch = LAND[nextN - 1] || null;
    const sites = useMemo(() => (nextPatch?.available ? saleSites(blocks) : []), [blocks, nextPatch]);
    const phase = dayPhase({ now, workEnd: settings.calendar?.workEnd, windDown: settings.wellness?.windDown });
    const plantAtTile = (x, z) => views.find(({ row }) => row.x === x && row.z === z);
    const readyToPick = views.filter(({ row, v }) => canPick(row, v.bloomed));
    const basketGroups = useMemo(() => {
        const g = {};
        basket.forEach(r => { (g[r.item_id] ||= []).push(r); });
        return Object.entries(g);
    }, [basket]);
    const seedList = SPECIES.filter(s => seeds[s.id] > 0);

    /* ---------- Actions ---------- */

    const waterRow = useCallback((row) => {
        const n = new Date();
        const v = view(row, n);
        if (lastWater.current[row.id] && Date.now() - lastWater.current[row.id] < 1500) return;
        lastWater.current[row.id] = Date.now();
        setPulses(p => ({ ...p, [row.id]: Date.now() }));
        if (v.bloomed) return; // blooming plants are content: just a little splash
        const up = tick(row, n);
        const t = n.toISOString();
        setPlants(ps => ps.map(p => (p.id === row.id ? { ...p, ...up, last_tick: t, watered_at: t } : p)));
        setNow(n);
        if (up.bloomed_at && !row.bloomed_at) {
            showToast?.(`Your ${SPECIES_BY_ID[row.species].name.toLowerCase()} bloomed!`, 'success');
            setSparkleIds(s => new Set([...s, row.id]));
        }
        gardenService.water([row.id]).catch(err => console.error('Watering failed', err));
    }, [showToast]);

    const waterAll = () => {
        const todo = views.filter(({ v }) => !v.bloomed);
        todo.forEach(({ row }) => waterRow(row));
        if (!todo.length) showToast?.('Everything is in bloom and happy.', 'info');
    };

    const doPlant = async (x, z) => {
        if (!seedSel || !(seeds[seedSel] > 0)) { showToast?.('Pick a seed from your pouch first.', 'info'); setTab('seeds'); return; }
        const check = canPlant({ x, z, plants, tiles });
        if (!check.ok) { showToast?.(check.reason, 'info'); return; }
        setBusy(true);
        try {
            const id = await gardenService.plant({ species: seedSel, x, z });
            const left = (seeds[seedSel] || 1) - 1;
            await load();
            setPulses(p => ({ ...p, [id]: Date.now() }));
            showToast?.(`${SPECIES_BY_ID[seedSel].name} planted. It is already having a drink.`, 'success');
            if (left <= 0) { setSeedSel(null); setTool('water'); }
        } catch (err) { showToast?.(err.message || 'Could not plant that.', 'info'); } finally { setBusy(false); }
    };

    // GAME-6: pick a bloom into the basket. The plant steps back to Leafy and blooms again; no coins, no seeds.
    const doPick = async (plantId) => {
        const entry = views.find(({ row }) => row.id === plantId);
        if (!entry || !canPick(entry.row, entry.v.bloomed)) {
            showToast?.('Only a flower in bloom can be picked.', 'info');
            return;
        }
        setPicking(plantId);
        try {
            const r = await gardenService.pick(plantId);
            await load();
            setPulses(p => ({ ...p, [plantId]: Date.now() }));
            play('goalStep');
            showToast?.(`Picked a ${SPECIES_BY_ID[r.species].name.toLowerCase()}. It's in your basket; the plant will bloom again.`, 'success');
        } catch (err) { showToast?.(err.message || 'Could not pick that.', 'info'); } finally { setPicking(null); }
    };

    const doSun = async (entry) => {
        if (sun < 1) { showToast?.('No sunshine right now. A focus session of 10+ minutes brings one.', 'info'); return; }
        if (entry.v.bloomed) { showToast?.('That one is already in bloom.', 'info'); return; }
        try {
            const r = await gardenService.applySunshine(entry.row.id);
            await load();
            setPulses(p => ({ ...p, [entry.row.id]: Date.now() }));
            if (r.bloomed) setSparkleIds(s => new Set([...s, entry.row.id]));
            showToast?.(r.bloomed ? `Sunshine did it: your ${SPECIES_BY_ID[entry.row.species].name.toLowerCase()} bloomed!` : 'A little closer to blooming.', 'success');
        } catch (err) { showToast?.(err.message || 'Could not do that.', 'info'); }
    };

    // GAME-3: a drag moves the camera now, so watering is a click (or "Water everything").
    const onHover = useCallback((h) => {
        setHover(prev => (prev?.x === h?.x && prev?.z === h?.z ? prev : h));
    }, []);
    const onTileClick = (x, z) => {
        if (tool === 'water') { const e = plantAtTile(x, z); if (e) waterRow(e.row); }
        else if (tool === 'plant') doPlant(x, z);
        else if (tool === 'sun') { const e = plantAtTile(x, z); if (e) doSun(e); }
        else if (tool === 'pick') { const e = plantAtTile(x, z); if (e) doPick(e.row.id); }
    };

    const claimGift = async () => {
        const showed = await rewardService.hasShownUpToday();
        const r = await gardenService.claimDailyGift({ showedUp: showed });
        await load();
        if (r) showToast?.(`A ${SPECIES_BY_ID[r.species].name.toLowerCase()} seed, for showing up today.`, 'success');
    };

    const buySeed = async (item) => {
        setBusy(true);
        try {
            await rewardService.buy(item.id);
            await rewards.refresh({ quiet: true });
            await load();
            showToast?.(`${SEED_PACK} ${item.name.toLowerCase()} are in your pouch.`, 'success');
        } catch (err) { showToast?.(err.message || 'Could not buy that.', 'info'); } finally { setBusy(false); }
    };

    const buyLand = async () => {
        if (!nextPatch || !siteSel) return;
        setBusy(true);
        try {
            await rewardService.buy(nextPatch.id, { site: { bx: siteSel.bx, bz: siteSel.bz } });
            await rewards.refresh({ quiet: true });
            await load();
            setSiteSel(null);
            showToast?.('Your garden grew. New soil is ready for planting.', 'success');
        } catch (err) { showToast?.(err.message || 'Could not buy that.', 'info'); } finally { setBusy(false); }
    };

    const pickSite = (s) => {
        if (!nextPatch?.available) { showToast?.('More land opens in a later update.', 'info'); return; }
        setTab('shop');
        setSiteSel({ bx: s.bx, bz: s.bz, side: s.side });
    };

    const pickTool = useCallback((t) => { setTool(t); setSiteSel(null); }, []);

    useEffect(() => {
        const onKey = (e) => {
            if (['INPUT', 'TEXTAREA'].includes(e.target?.tagName)) return;
            if (e.key === '1') pickTool('water');
            else if (e.key === '2') pickTool('sun');
            else if (e.key === '3') pickTool('plant');
            else if (e.key === '4') pickTool('pick');
            else if (e.key === 'Escape') { setSiteSel(null); setTool('water'); }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [pickTool]);

    /* ---------- View ---------- */

    const hoverEntry = hover ? plantAtTile(hover.x, hover.z) : null;
    const hint = (() => {
        if (hoverEntry) {
            const sp = SPECIES_BY_ID[hoverEntry.row.species];
            return `${sp.name} · ${STAGE_LABEL[hoverEntry.v.stage]} · ${hoverEntry.v.thirsty && !hoverEntry.v.dry ? 'would love water' : hoverEntry.v.etaText}`;
        }
        if (tool === 'water') return 'Click a plant to water it. Drag to turn the view.';
        if (tool === 'pick') return 'Click a flower in bloom to pick it. It grows back in a day or two.';
        if (tool === 'sun') return sun ? 'Pick a plant to give sunshine.' : 'No sunshine yet. Focus 10+ minutes to earn some.';
        return seedSel ? `Click empty soil to plant ${SPECIES_BY_ID[seedSel].name.toLowerCase()}.` : 'Pick a seed in Seeds first.';
    })();

    const ghost = tool === 'plant' && seedSel && hover && !hoverEntry
        ? { species: seedSel, x: hover.x, z: hover.z, ok: canPlant({ x: hover.x, z: hover.z, plants, tiles }).ok }
        : null;

    const statusParts = [];
    if (sum.count) statusParts.push(sum.thirsty ? `${sum.thirsty} ${sum.thirsty === 1 ? 'flower would' : 'flowers would'} love water` : 'Everyone is happy');
    if (sum.next) statusParts.push(`${SPECIES_BY_ID[sum.next.species].name}: ${sum.next.text.toLowerCase()}`);
    const status = statusParts.length ? statusParts.join(' · ') : 'A fresh plot, waiting for you.';

    const tabs = [
        { id: 'seeds', label: 'Seeds', icon: Sprout, badge: gift.available ? 1 : 0 },
        { id: 'shop', label: 'Shop', icon: ShoppingBag },
        { id: 'almanac', label: 'Almanac', icon: BookOpen },
        { id: 'basket', label: 'Basket', icon: ShoppingBasket, badge: readyToPick.length },
    ];

    const sitePos = siteSel ? `on the ${siteSel.side} side` : '';
    const toolbar = siteSel && nextPatch ? (
        <div className="gm-toolbar" role="toolbar" aria-label="Buy land">
            <span className="gm-hint">{nextPatch.name} {sitePos}</span>
            <button type="button" className="is-primary" onClick={buyLand} disabled={busy || rewards.balance < nextPatch.price}
                title={rewards.balance < nextPatch.price ? `${nextPatch.price - rewards.balance} more coins needed` : undefined}>
                <span className="mo-coin" style={{ width: 13, height: 13 }} /> Buy for {nextPatch.price}
            </button>
            <button type="button" onClick={() => setSiteSel(null)}><X size={15} /> Cancel</button>
        </div>
    ) : (
        <div className="gm-toolbar" role="toolbar" aria-label="Garden tools">
            <button type="button" className={tool === 'water' ? 'is-on' : ''} onClick={() => pickTool('water')} aria-pressed={tool === 'water'}><Droplets size={15} /> Water <kbd>1</kbd></button>
            <button type="button" className={tool === 'sun' ? 'is-on' : ''} onClick={() => pickTool('sun')} aria-pressed={tool === 'sun'}>
                <Sun size={15} /> Sunshine {sun > 0 && <span className="gd-tools"><span className="gd-count">{sun}</span></span>} <kbd>2</kbd>
            </button>
            <button type="button" className={tool === 'plant' ? 'is-on' : ''} onClick={() => { pickTool('plant'); if (!seedSel && seedList[0]) setSeedSel(seedList[0].id); }} aria-pressed={tool === 'plant'}>
                <Sprout size={15} /> {seedSel && tool === 'plant' ? SPECIES_BY_ID[seedSel].name : 'Plant'} <kbd>3</kbd>
            </button>
            <button type="button" className={tool === 'pick' ? 'is-on' : ''} onClick={() => pickTool('pick')} aria-pressed={tool === 'pick'}><Flower2 size={15} /> Pick <kbd>4</kbd></button>
            <span className="gd-sep" aria-hidden="true" />
            <span className="gm-hint">{hint}</span>
        </div>
    );

    const seedsTab = (
        <div className="gm-list">
            {gift.available ? (
                <div className="gd-gift">
                    <span className="gd-gift-art" aria-hidden="true"><Gift size={20} /></span>
                    <span className="gd-gift-text"><strong>Today's seed</strong><em>For showing up today. One {SPECIES_BY_ID[gift.species].name.toLowerCase()} seed.</em></span>
                    <button type="button" className="tk-btn tk-btn-primary" onClick={claimGift}>Claim</button>
                </div>
            ) : (
                <div className="gd-gift is-quiet">
                    <span className="gd-gift-art" aria-hidden="true">{gift.claimed ? <Check size={20} /> : <Gift size={20} />}</span>
                    <span className="gd-gift-text">
                        <strong>{gift.claimed ? "Today's seed is in your pouch" : 'A seed for showing up'}</strong>
                        <em>{gift.claimed ? 'A new surprise tomorrow, if you show up.' : 'Finish a task, focus 5 minutes or check in a habit, and a surprise seed waits here.'}</em>
                    </span>
                </div>
            )}

            <div className="gd-sun">
                <span className="gd-sun-drops" aria-label={`${sun} sunshine`}>
                    {Array.from({ length: SUN_HOLD_MAX }).map((_, i) => <i key={i} className={`gd-drop ${i < sun ? '' : 'is-empty'}`} />)}
                </span>
                <p>{sun ? 'Sunshine from your focus. Each drop gives one plant 3 hours of growth.' : 'Each focus session of 10+ minutes brings a drop of sunshine.'}</p>
            </div>

            {sum.thirsty > 0 && (
                <button type="button" className="tk-btn tk-btn-soft" onClick={waterAll}><Droplets size={14} /> Water everything</button>
            )}

            <div className="gd-section">Seed pouch</div>
            {seedList.length === 0 ? (
                <div className="gm-empty">
                    <Sprout size={20} />
                    <p>Your pouch is empty. Daily seeds are free; more are in the shop.</p>
                    <button type="button" className="tk-btn tk-btn-soft" onClick={() => setTab('shop')}>Browse the shop</button>
                </div>
            ) : seedList.map(s => (
                <div key={s.id} className={`gm-row gd-seed ${seedSel === s.id && tool === 'plant' ? 'is-picked' : ''}`}>
                    <span className="gm-emoji" aria-hidden="true"><Emoji e={s.emoji} /></span>
                    <span className="gm-row-text"><strong>{s.name}</strong><em>Blooms about {s.growHours >= 48 ? `${Math.round(s.growHours / 24)} days` : s.growHours > 24 ? 'a day and a half' : 'a day'} after planting.</em></span>
                    <span className="gd-seed-n">×{seeds[s.id]}</span>
                    <button type="button" className="tk-btn tk-btn-primary" onClick={() => { setSeedSel(s.id); pickTool('plant'); }}>Plant</button>
                </div>
            ))}
            <p className="gm-tip">Plants never die. If you are away they simply wait, and a little water gets them going again.</p>
        </div>
    );

    const shopTab = (
        <div className="gm-list">
            <div className="gd-section">Seeds ({SEED_PACK} per pack)</div>
            {SEED_ITEMS.map(it => {
                const afford = rewards.balance >= it.price;
                return (
                    <div key={it.id} className="gm-row">
                        <span className="gm-emoji" aria-hidden="true"><Emoji e={it.emoji} /></span>
                        <span className="gm-row-text"><strong>{it.name}</strong><em>{it.desc}{seeds[it.species] ? ` You have ${seeds[it.species]}.` : ''}</em></span>
                        <button type="button" className="tk-btn tk-btn-soft gm-buy" disabled={!afford || busy} onClick={() => buySeed(it)}
                            title={afford ? `Buy for ${it.price} coins` : `${it.price - rewards.balance} more coins needed`}>
                            <span className="mo-coin" style={{ width: 13, height: 13 }} /> {it.price}
                        </button>
                    </div>
                );
            })}

            <div className="gd-section">Land ({BLOCK} × {BLOCK} tiles each)</div>
            {LAND.map(l => {
                const owned = l.n < nextN;
                const isNext = l.n === nextN;
                const days = daysToAfford(l.price, rewards.balance, pace);
                return (
                    <div key={l.id} className={`gm-row gd-land ${isNext && l.available ? 'is-next' : ''}`}>
                        <span className="gm-emoji" aria-hidden="true">{owned ? <Emoji e="🌱" /> : l.available ? <Emoji e="🪧" /> : <Lock size={18} />}</span>
                        <span className="gm-row-text">
                            <strong>{l.name}</strong>
                            <em>{owned ? 'Part of your garden now.' : isNext && l.available ? (rewards.balance >= l.price ? 'Pick a signpost in the garden, or use the button.' : `${l.price - rewards.balance} coins to go${days ? `, about ${days} ${days === 1 ? 'day' : 'days'} at your pace` : ''}.`) : l.available ? 'Buy the earlier patch first.' : l.desc}</em>
                            {isNext && l.available && !owned && <span className="gd-goal" aria-hidden="true"><i style={{ width: `${Math.min(100, (rewards.balance / l.price) * 100)}%` }} /></span>}
                        </span>
                        {owned ? <span className="gm-owned">Yours</span>
                            : isNext && l.available ? (
                                <button type="button" className="tk-btn tk-btn-soft gm-buy" disabled={busy || sites.length === 0} onClick={() => { setTool('water'); setSiteSel({ bx: sites[0].bx, bz: sites[0].bz, side: sites[0].side }); }}>
                                    <span className="mo-coin" style={{ width: 13, height: 13 }} /> {l.price}
                                </button>
                            ) : l.available ? <span className="gd-soon">Later</span> : <span className="gd-soon">Soon</span>}
                    </div>
                );
            })}
            <p className="gm-tip">Coins come from tasks, focus and habits, up to 60 a day. Seeds are small, land takes a few days.</p>
        </div>
    );

    const basketTab = (
        <div className="gm-list gd-basket">
            <div className="gd-almanac-head">
                <ShoppingBasket size={16} />
                <strong>{basket.length === 0 ? 'Your basket' : `${basket.length} ${basket.length === 1 ? 'bouquet' : 'bouquets'} in your basket`}</strong>
            </div>

            {readyToPick.length > 0 && (
                <>
                    <div className="gd-section">Ready to pick</div>
                    {readyToPick.map(({ row }) => {
                        const sp = SPECIES_BY_ID[row.species];
                        return (
                            <div key={row.id} className="gm-row gd-ready">
                                <span className="gm-emoji" aria-hidden="true"><Emoji e={sp.emoji} /></span>
                                <span className="gm-row-text"><strong>{sp.name}</strong><em>In bloom. Pick it for a vase; the plant grows back.</em></span>
                                <button type="button" className="tk-btn tk-btn-soft" disabled={picking === row.id} onClick={() => doPick(row.id)}>Pick</button>
                            </div>
                        );
                    })}
                </>
            )}

            {basketGroups.length === 0 ? (
                <div className="gm-empty">
                    <Flower2 size={20} />
                    <p>{readyToPick.length ? 'Pick your first flower above. It waits here until you put it in a vase.' : 'When a flower blooms, pick it and it waits here, ready for a vase in your room. The plant blooms again later.'}</p>
                </div>
            ) : (
                <>
                    <div className="gd-section">In your basket</div>
                    {basketGroups.map(([itemId, list]) => {
                        const it = roomItem(itemId);
                        const rare = parseVaseId(itemId)?.variant === 'rare';
                        if (!it) return null;
                        return (
                            <div key={itemId} className={`gm-row ${rare ? 'gd-rare' : ''}`}>
                                <span className="gm-emoji" aria-hidden="true"><Emoji e={it.emoji} /></span>
                                <span className="gm-row-text">
                                    <strong>{it.name}{rare && <Sparkles size={12} className="gd-rare-mark" aria-label="Rare colour" />}</strong>
                                    <em>{list.length > 1 ? `${list.length} in the basket` : 'In the basket'}</em>
                                </span>
                                <button type="button" className="tk-btn tk-btn-primary" onClick={() => navigate(`/momentum/room?place=${encodeURIComponent(list[0].id)}`)}>Put in a vase in your room</button>
                            </div>
                        );
                    })}
                </>
            )}
            <p className="gm-tip">Picking never costs or earns coins. The plant stays and blooms again.</p>
        </div>
    );

    const note = restNote ? (
        <div className="gm-note" role="status">
            <span>Your garden's happy. Ready to get back to your day?</span>
            <button type="button" onClick={() => setRestNote(false)} aria-label="Dismiss"><X size={14} /></button>
        </div>
    ) : null;

    return (
        <GameShell
            title="Your cozy garden"
            status={status}
            pausedTitle="Your garden waits while you focus."
            offText="The cozy garden uses Momentum coins. Turn rewards on in Settings to play."
            onLeave={saveShot}
            coachId="garden" coach={COACH}
            note={note}
            stage={(
                <GardenScene
                    captureRef={captureRef} phase={phase} accent={accent}
                    tiles={tiles} blocks={blocks} sites={sites} siteSel={siteSel} sitePrice={nextPatch?.price}
                    plants={views} hover={hover} ghost={ghost} sparkleIds={sparkleIds} pulses={pulses}
                    sway={!reduced && tabVisible && !isActive}
                    onHover={onHover} onTileClick={onTileClick} onPickSite={pickSite}
                />
            )}
            toolbar={toolbar}
            tabs={tabs} tab={tab} onTab={setTab}
            side={tab === 'seeds' ? seedsTab : tab === 'shop' ? shopTab : tab === 'basket' ? basketTab
                : <Almanac plants={plants} now={now} />}
        />
    );
};



export default CozyGarden;
