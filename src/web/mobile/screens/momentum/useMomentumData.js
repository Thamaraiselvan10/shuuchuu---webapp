// MIRRORS src/pages/Momentum.jsx @ 9fc5474
// WEB-ONLY. Momentum page logic (reward state, quests, claim/buy, "Your places" status) for the phone screen.
// Same services and storage keys as the desktop page: rewardService / roomService / gardenService, `momentum_welcome_seen`.
import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { dailyQuests, dayKey, levelFor, nextGoal, weeklyQuest } from '../../../../utils/rewardRules';

export function useMomentumData() {
    const rewards = useRewards();
    const { showToast } = useToast() || {};
    const [state, setState] = useState(null);
    const [integrity, setIntegrity] = useState(null);
    const [busy, setBusy] = useState(null);
    const [roomCount, setRoomCount] = useState(0);
    const [gardenStatus, setGardenStatus] = useState(null);
    const [landCount, setLandCount] = useState(0);
    const { isActive } = useTimerContext();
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

    // Badges count as seen a moment after you open the screen (clears the More dot).
    useEffect(() => {
        if (!state) return undefined;
        const t = setTimeout(async () => { await rewardService.markBadgesSeen(); }, 2500);
        return () => clearTimeout(t);
    }, [state]);

    const quests = useMemo(() => {
        if (!state) return null;
        const now = new Date();
        const caps = state.quests.caps;
        const daily = dailyQuests(now, caps);
        const weekly = weeklyQuest(now, caps);
        const values = {};
        daily.forEach((q) => { values[q.key] = state.quests.today[q.stat] || 0; });
        values[weekly.key] = state.quests.week[weekly.stat] || 0;
        const claimed = new Set(state.ledger.filter((r) => r.source === 'quest').map((r) => r.source_id));
        return { daily, weekly, values, claimed };
    }, [state]);

    const claim = async (q, v) => {
        setBusy(q.key);
        try {
            const row = await rewardService.claimQuest(q, v);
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

    return { rewards, state, integrity, busy, quests, level, welcome, showWelcome: Boolean(welcome && !welcomeHidden), hideWelcome, places, claim, buy, refresh };
}
