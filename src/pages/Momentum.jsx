import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Trophy } from '../components/icons';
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
import { beatBadgeIds, buildBeats, planReveals } from '../utils/revealRules';
import { useArrivalOpen } from '../hooks/useArrivalOpen';
import { useOnboardingOpen } from '../hooks/useOnboardingOpen';
import { dailyQuests, dayKey, levelFor, nextGoal, nextUp, weeklyQuests } from '../utils/rewardRules';
import {
    ActivityLog, BadgeDetail, PlacesSection, BadgeShelf, CoinsCard, HowItWorks, LevelCard, Quests, RewardTimeline, StreakCard, WelcomeBack,
} from '../components/momentum/MomentumParts';
import Reveal from '../components/momentum/Reveal';
import { play as playSound } from '../services/sound';
import '../components/tasks/tasks.css';
import '../components/goals/goals.css';
import '../components/momentum/momentum.css';

/*
 * Momentum (MOM-1..4, STREAK-1/2). The reward engine lives in services/rewardService.js.
 * Brief: docs/phase-one/briefs/momentum.md
 */

const SEEN_DAY_KEY = 'momentum_streak_seen_day';
const SEEN_XP_KEY = 'momentum_xp_seen';
const readLs = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const writeLs = (k, v) => { try { localStorage.setItem(k, String(v)); } catch { /* storage unavailable: the reveal just plays again */ } };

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
    const { isActive, mode: timerMode } = useTimerContext();
    const arrivalOpen = useArrivalOpen();
    const onboardingOpen = useOnboardingOpen();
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
    // XP you watched rise on this page is not replayed next time.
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
        setTimeout(() => { rewards.refresh({ quiet: true }); }, 150); // clears the sidebar dot
    }, [rewards]);

    // With reveals off, badges count as seen a moment after you open the page (clears the sidebar dot).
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
        daily.forEach(q => { values[q.key] = state.quests.today[q.stat] || 0; });
        weekly.forEach(q => { values[q.key] = state.quests.week[q.stat] || 0; });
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
    // Display only (rule 5): never written anywhere.
    const xpToday = state.ledger.reduce((n, r) => (r.day === dayKey() ? n + (Number(r.xp) || 0) : n), 0);
    const nextBadge = nextUp(state.badges, state.stats, 1)[0] || null;
    const welcome = state.ledger.find(r => r.source === 'restart' && r.day === dayKey());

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

    return (
        <div className="mo-page">
            {welcome && !welcomeHidden && (
                <WelcomeBack entry={welcome} onClose={() => { localStorage.setItem('momentum_welcome_seen', dayKey()); setWelcomeHidden(true); }} />
            )}

            <div className="mo-hero">
                <LevelCard level={level} xpToday={xpToday} nextBadge={nextBadge} />
                <CoinsCard balance={state.balance} earnedToday={state.earnedToday} pace={state.pace}
                    goal={nextGoal(SHOP_ITEMS.filter(i => i.price > 0), state.balance, state.pace)} />
                <StreakCard streak={state.stats.showUpStreak} best={state.stats.bestShowUpStreak} freezes={state.freezes}
                        activeDays={state.stats.activeDays} pendingFreeze={state.pendingFreeze} balance={state.balance} busy={busy === 'streak-freeze'}
                        onBuyFreeze={() => buy({ id: 'streak-freeze', name: 'Streak freeze' })} />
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

            {reveal && !arrivalOpen && !onboardingOpen && timerMode !== 'completed' && (
                <Reveal beats={reveal} state={state} persist={persistBeat} onDone={revealDone} />
            )}

            {badge && <BadgeDetail badge={badge} stats={state.stats} unlocked={state.badges[badge.id]} onClose={() => setBadge(null)} />}
        </div>
    );
};

export default Momentum;
