// MIRRORS src/pages/Momentum.jsx @ 0f89363
// WEB-ONLY. Momentum page logic (reward state, quests, claim/buy, "Your places" status) for the phone screen.
// Same services and storage keys as the desktop page: rewardService / roomService / gardenService, `momentum_welcome_seen`.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRewards } from '../../../../context/RewardsContext';
import { useToast } from '../../../../context/ToastContext';
import { rewardService } from '../../../../services/rewardService';
import { roomService } from '../../../../services/roomService';
import { gardenService } from '../../../../services/gardenService';
import { useTimerContext } from '../../../../context/TimerContext';
import { useSettings } from '../../../../context/SettingsContext';
import { SHOP_ITEMS } from '../../../../data/roomItems';
import { LAND, SEED_ITEMS, SPECIES_BY_ID } from '../../../../data/gardenItems';
import { loadSnapshot } from '../../../../components/game/snapshot';
import { isQuietNow } from '../../../../utils/quietHours';
import { beatBadgeIds, buildBeats, planReveals } from '../../../../utils/revealRules';
import { useArrivalOpen } from '../../../../hooks/useArrivalOpen';
import { useOnboardingOpen } from '../../../../hooks/useOnboardingOpen';
import { play as playSound } from '../../../../services/sound';
import { dailyQuests, dayKey, levelFor, nextGoal, nextUp, weeklyQuests } from '../../../../utils/rewardRules';

const SEEN_DAY_KEY = 'momentum_streak_seen_day';
const SEEN_XP_KEY = 'momentum_xp_seen';
const readLs = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const writeLs = (k, v) => { try { localStorage.setItem(k, String(v)); } catch { /* storage unavailable: the reveal just plays again */ } };

export function useMomentumData() {
    const rewards = useRewards();
    const { showToast } = useToast() || {};
    const [state, setState] = useState(null);
    const [integrity, setIntegrity] = useState(null);
    const [busy, setBusy] = useState(null);
    const [roomCount, setRoomCount] = useState(0);
    const [gardenStatus, setGardenStatus] = useState(null);
    const [landCount, setLandCount] = useState(0);
    const { isActive, mode: timerMode } = useTimerContext();
    const arrivalOpen = useArrivalOpen();
    const onboardingOpen = useOnboardingOpen();
    const { settings } = useSettings();
    const [welcomeHidden, setWelcomeHidden] = useState(() => localStorage.getItem('momentum_welcome_seen') === dayKey());

    useEffect(() => { roomService.list().then((r) => setRoomCount(r.filter((x) => Number(x.placed)).length)).catch(() => {}); }, []);

    const load = useCallback(async () => {
        const st = await rewardService.getState();
        setState(st);
        setIntegrity(await rewardService.verify());
    }, []);
    useEffect(() => { load(); }, [load, rewards.version]);

    const showedUp = Boolean(state?.stats.activeDays.includes(dayKey()));
    useEffect(() => {
        if (!state) return;
        gardenService.status({ showedUp }).then(setGardenStatus).catch(() => {});
        gardenService.listLand().then((l) => setLandCount(l.length)).catch(() => {});
    }, [state, showedUp]);

    // "Since last time" reveal (MOM-8): planned once from the first load, shown when nothing else is on screen.
    const revealsOn = rewards.enabled && settings.momentum?.reveals !== false;
    const [reveal, setReveal] = useState(null);
    const planned = useRef(false);
    const pending = useRef(false);
    useEffect(() => {
        if (!state || planned.current) return;
        planned.current = true;
        if (!revealsOn) { writeLs(SEEN_XP_KEY, state.xp); return; }
        const xpSeen = readLs(SEEN_XP_KEY);
        const plan = planReveals({ state, today: dayKey(), seen: { day: readLs(SEEN_DAY_KEY), xp: xpSeen === null ? null : Number(xpSeen) } });
        if (plan.markXpSilently) writeLs(SEEN_XP_KEY, state.xp);
        const beats = buildBeats(plan);
        if (beats.length) { pending.current = true; setReveal(beats); }
    }, [state, revealsOn]);
    // XP you watched rise on this screen is not replayed next time.
    useEffect(() => {
        if (state && planned.current && !pending.current) writeLs(SEEN_XP_KEY, state.xp);
    }, [state, reveal]);
    const persistBeat = useCallback((beat) => {
        if (beat.type === 'streak') writeLs(SEEN_DAY_KEY, dayKey());
        else if (beat.type === 'xp') writeLs(SEEN_XP_KEY, beat.to);
        const ids = beatBadgeIds(beat);
        if (ids.length) rewardService.markBadgesSeen(ids).catch(() => {});
    }, []);
    const revealDone = useCallback(() => {
        pending.current = false;
        setReveal(null);
        setTimeout(() => { rewards.refresh({ quiet: true }); }, 150); // clears the More dot
    }, [rewards]);
    const showReveal = Boolean(reveal && !arrivalOpen && !onboardingOpen && timerMode !== 'completed');

    // With reveals off, badges count as seen a moment after you open the screen (clears the More dot).
    useEffect(() => {
        if (!state || revealsOn) return undefined;
        const t = setTimeout(async () => { await rewardService.markBadgesSeen(); }, 2500);
        return () => clearTimeout(t);
    }, [state, revealsOn]);

    const quests = useMemo(() => {
        if (!state) return null;
        const now = new Date();
        const caps = state.quests.caps;
        const daily = dailyQuests(now, caps);
        const weekly = weeklyQuests(now, caps);
        const values = {};
        daily.forEach((q) => { values[q.key] = state.quests.today[q.stat] || 0; });
        weekly.forEach((q) => { values[q.key] = state.quests.week[q.stat] || 0; });
        const claimed = new Set(state.ledger.filter((r) => r.source === 'quest').map((r) => r.source_id));
        return { daily, weekly, values, claimed };
    }, [state]);

    const claim = async (q, v) => {
        setBusy(q.key);
        try {
            const row = await rewardService.claimQuest(q, v);
            if (row) playSound('coin');
            if (row) showToast?.(row.coins > 0 ? `Quest done: +${row.coins} coins, +${row.xp} XP` : `Quest done: +${row.xp} XP (daily coin limit reached)`, 'success');
            await rewards.refresh({ quiet: true });
            await load();
        } finally { setBusy(null); }
    };
    const buy = async (item) => {
        setBusy(item.id);
        try {
            await rewardService.buy(item.id);
            showToast?.(`Bought: ${item.name}`, 'success');
            await rewards.refresh({ quiet: true });
            await load();
        } catch (err) {
            showToast?.(err.message || 'Could not buy that.', 'info');
        } finally { setBusy(null); }
    };
    const hideWelcome = () => { localStorage.setItem('momentum_welcome_seen', dayKey()); setWelcomeHidden(true); };
    const refresh = async () => { await rewards.refresh({ quiet: true }); await load(); };

    const level = state ? levelFor(state.xp) : null;
    // Display only (rule 5): never written anywhere.
    const xpToday = state ? state.ledger.reduce((n, r) => (r.day === dayKey() ? n + (Number(r.xp) || 0) : n), 0) : 0;
    const nextBadge = state ? (nextUp(state.badges, state.stats, 1)[0] || null) : null;
    const coinGoal = state ? nextGoal(SHOP_ITEMS.filter((i) => i.price > 0), state.balance, state.pace) : null;
    const welcome = state ? state.ledger.find((r) => r.source === 'restart' && r.day === dayKey()) : null;
    const places = state ? {
        room: { placed: roomCount, image: loadSnapshot('room'), goal: nextGoal(SHOP_ITEMS.filter((i) => i.price > 0), state.balance, state.pace) },
        garden: {
            status: gardenStatus, image: loadSnapshot('garden'),
            nextName: gardenStatus?.next ? SPECIES_BY_ID[gardenStatus.next.species]?.name : '',
            goal: nextGoal([...SEED_ITEMS, ...LAND.filter((l) => l.available && l.n === landCount + 1)], state.balance, state.pace),
        },
        focusing: isActive, quiet: isQuietNow(settings.notifications?.quiet),
    } : null;

    return { rewards, state, integrity, busy, quests, level, xpToday, nextBadge, coinGoal, reveal, showReveal, persistBeat, revealDone, welcome, showWelcome: Boolean(welcome && !welcomeHidden), hideWelcome, places, claim, buy, refresh };
}
