import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Trophy } from 'lucide-react';
import { useRewards } from '../context/RewardsContext';
import { useToast } from '../context/ToastContext';
import { rewardService } from '../services/rewardService';
import { roomService } from '../services/roomService';
import { gardenService } from '../services/gardenService';
import { useTimerContext } from '../context/TimerContext';
import { useSettings } from '../context/SettingsContext';
import { SHOP_ITEMS } from '../data/roomItems';
import { LAND, SEED_ITEMS, SPECIES_BY_ID } from '../data/gardenItems';
import { loadSnapshot } from '../components/game/snapshot';
import { isQuietNow } from '../utils/quietHours';
import { dailyQuests, dayKey, levelFor, nextGoal, weeklyQuest } from '../utils/rewardRules';
import {
    ActivityLog, BadgeDetail, PlacesSection, BadgeShelf, CoinsCard, HowItWorks, LevelCard, Quests, RewardTimeline, StreakCard, WelcomeBack,
} from '../components/momentum/MomentumParts';
import '../components/tasks/tasks.css';
import '../components/goals/goals.css';
import '../components/momentum/momentum.css';

/*
 * Momentum (MOM-1..4, STREAK-1/2). The reward engine lives in services/rewardService.js.
 * Brief: docs/phase-one/briefs/momentum.md
 */

const Momentum = () => {
    const navigate = useNavigate();
    const rewards = useRewards();
    const { showToast } = useToast() || {};
    const [state, setState] = useState(null);
    const [integrity, setIntegrity] = useState(null);
    const [busy, setBusy] = useState(null);
    const [badge, setBadge] = useState(null);
    const [roomCount, setRoomCount] = useState(0);
    const [gardenStatus, setGardenStatus] = useState(null);
    const [landCount, setLandCount] = useState(0);
    const { isActive } = useTimerContext();
    const { settings } = useSettings();
    useEffect(() => { roomService.list().then(r => setRoomCount(r.filter(x => Number(x.placed)).length)).catch(() => {}); }, []);
    const [welcomeHidden, setWelcomeHidden] = useState(() => localStorage.getItem('momentum_welcome_seen') === dayKey());

    const load = useCallback(async () => {
        const st = await rewardService.getState();
        setState(st);
        setIntegrity(await rewardService.verify());
    }, []);

    useEffect(() => { load(); }, [load, rewards.version]);

    // Garden status for "Your places" (thirsty plants, next bloom, gifts waiting).
    const showedUp = Boolean(state?.stats.activeDays.includes(dayKey()));
    useEffect(() => {
        if (!state) return;
        gardenService.status({ showedUp }).then(setGardenStatus).catch(() => {});
        gardenService.listLand().then(l => setLandCount(l.length)).catch(() => {});
    }, [state, showedUp]);

    // Badges count as seen a moment after you open the page (clears the sidebar dot).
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
        daily.forEach(q => { values[q.key] = state.quests.today[q.stat] || 0; });
        values[weekly.key] = state.quests.week[weekly.stat] || 0;
        const claimed = new Set(state.ledger.filter(r => r.source === 'quest').map(r => r.source_id));
        return { daily, weekly, values, claimed };
    }, [state]);

    if (!rewards.enabled) {
        return (
            <div className="mo-page">
                <section className="mo-card mo-off">
                    <Trophy size={28} />
                    <h1>Momentum is turned off</h1>
                    <p className="mo-muted">Coins, XP and badges are switched off in Settings. Your tasks, habits and focus work the same either way.</p>
                    <button type="button" className="tk-btn tk-btn-primary" onClick={() => navigate('/settings')}>Open Settings</button>
                </section>
            </div>
        );
    }
    if (!state || !quests) return <div className="mo-page"><p className="mo-muted">Loading your momentum…</p></div>;

    const level = levelFor(state.xp);
    const welcome = state.ledger.find(r => r.source === 'restart' && r.day === dayKey());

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

    return (
        <div className="mo-page">
            {welcome && !welcomeHidden && (
                <WelcomeBack entry={welcome} onClose={() => { localStorage.setItem('momentum_welcome_seen', dayKey()); setWelcomeHidden(true); }} />
            )}

            <div className="mo-hero">
                <LevelCard level={level} />
                <div className="mo-hero-side">
                    <CoinsCard balance={state.balance} earnedToday={state.earnedToday} pace={state.pace} />
                    <StreakCard streak={state.stats.showUpStreak} best={state.stats.bestShowUpStreak} freezes={state.freezes}
                        pendingFreeze={state.pendingFreeze} balance={state.balance} busy={busy === 'streak-freeze'}
                        onBuyFreeze={() => buy({ id: 'streak-freeze', name: 'Streak freeze' })} />
                </div>
            </div>

            <PlacesSection
                balance={state.balance} focusing={isActive} quiet={isQuietNow(settings.notifications?.quiet)}
                room={{ placed: roomCount, image: loadSnapshot('room'), goal: nextGoal(SHOP_ITEMS.filter(i => i.price > 0), state.balance, state.pace) }}
                garden={{
                    status: gardenStatus, image: loadSnapshot('garden'),
                    nextName: gardenStatus?.next ? SPECIES_BY_ID[gardenStatus.next.species]?.name : '',
                    goal: nextGoal([...SEED_ITEMS, ...LAND.filter(l => l.available && l.n === landCount + 1)], state.balance, state.pace),
                }}
                onOpenRoom={() => navigate('/momentum/room')} onOpenGarden={() => navigate('/momentum/garden')} />

            <div className="mo-grid">
                <Quests daily={quests.daily} weekly={quests.weekly} values={quests.values} claimed={quests.claimed} onClaim={claim} busyKey={busy} />
                <ActivityLog ledger={state.ledger} integrity={integrity} />
            </div>

            <RewardTimeline balance={state.balance} pace={state.pace} onBuy={buy} busy={Boolean(busy)} />

            <BadgeShelf stats={state.stats} badges={state.badges} onOpen={setBadge} />

            <HowItWorks startedAt={state.startedAt} />

            {badge && <BadgeDetail badge={badge} stats={state.stats} unlocked={state.badges[badge.id]} onClose={() => setBadge(null)} />}
        </div>
    );
};

export default Momentum;
