// WEB-ONLY. Phone Momentum: level, coins + streak (swipe row), your places, quests, reward timeline, badges (detail sheet),
// activity log, how it works. Logic in useMomentumData (mirror of the desktop page). Tablet: desktop page, games full-bleed.
import React, { Suspense, lazy, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { Trophy } from '../../../../components/icons';
import Screen from '../../components/Screen';
import EmptyHero from '../../components/EmptyHero';
import { Sheet } from '../../components/Sheet';
import { useMomentumData } from './useMomentumData';
import { ECONOMY, RARITY, badgeProgress } from '../../../../utils/rewardRules';
import {
    ActivityLog, BadgeShelf, CoinsCard, HowItWorks, LevelCard, PlacesSection, Quests, RewardTimeline, StreakCard, WelcomeBack,
} from '../../../../components/momentum/MomentumParts';
import { BadgeEmblem } from '../../../../components/momentum/BadgeEmblem';
import Reveal from '../../../../components/momentum/Reveal';
import '../../../../components/tasks/tasks.css';
import '../../../../components/goals/goals.css';
import '../../../../components/momentum/momentum.css';
import './momentum.css';

const DesktopMomentum = lazy(() => import('../../../../pages/Momentum'));
const RoomGame = lazy(() => import('./Room').then((m) => ({ default: m.RoomGame })));
const GardenGame = lazy(() => import('./Garden').then((m) => ({ default: m.GardenGame })));

function BadgeSheet({ badge, stats, unlocked, onClose }) {
    const p = badge ? badgeProgress(badge, stats) : null;
    return (
        <Sheet open={Boolean(badge)} onClose={onClose} title={badge?.name || 'Badge'} detents={['auto']}>
            {badge && (
                <div className="mx-mo-badge-sheet mo-page">
                    <div className={`mo-badge is-${badge.rarity} ${unlocked ? 'is-unlocked' : 'is-locked'} is-large`}>
                        <span className="mo-badge-frame">
                            <span className="mo-badge-rarity">{RARITY[badge.rarity].label}</span>
                            <span className="mo-badge-art" aria-hidden="true"><BadgeEmblem id={badge.id} size={58} /></span>
                            <span className="mo-badge-name">{badge.name}</span>
                        </span>
                    </div>
                    <p className="mo-sheet-desc">{badge.desc}</p>
                    <p className="mo-muted">
                        {unlocked
                            ? `Collected on ${format(parseISO(unlocked.unlocked_at), 'MMMM d, yyyy')}. Worth ${ECONOMY.badgeXp[badge.rarity]} XP.`
                            : `Progress: ${p.value} of ${p.target}. Worth ${ECONOMY.badgeXp[badge.rarity]} XP when you unlock it.`}
                    </p>
                </div>
            )}
        </Sheet>
    );
}

export default function MomentumScreen() {
    const navigate = useNavigate();
    const d = useMomentumData();
    const [badge, setBadge] = useState(null);
    const { rewards, state } = d;

    if (!rewards.enabled) {
        return (
            <Screen title="Momentum" className="mx-mo">
                <EmptyHero icon={<Trophy size={30} />} title="Momentum is turned off"
                    body="Coins, XP and badges are switched off in Settings. Your tasks, habits and focus work the same either way."
                    action={{ label: 'Open Settings', onClick: () => navigate('/settings') }} />
            </Screen>
        );
    }
    if (!state || !d.quests) {
        return <Screen title="Momentum" className="mx-mo"><p className="mo-muted mx-mo-loading">Loading your momentum...</p></Screen>;
    }

    return (
        <Screen title="Momentum" className="mx-mo" onRefresh={d.refresh}>
            <div className="mo-page mx-mo-stack">
                {d.showWelcome && <WelcomeBack entry={d.welcome} onClose={d.hideWelcome} />}

                <LevelCard level={d.level} xpToday={d.xpToday} nextBadge={d.nextBadge} />

                <div className="mx-mo-snap" role="group" aria-label="Coins and streak">
                    <div className="mx-mo-snap-item">
                        <CoinsCard balance={state.balance} earnedToday={state.earnedToday} pace={state.pace} goal={d.coinGoal} />
                    </div>
                    <div className="mx-mo-snap-item">
                        <StreakCard streak={state.stats.showUpStreak} best={state.stats.bestShowUpStreak} freezes={state.freezes}
                            activeDays={state.stats.activeDays} pendingFreeze={state.pendingFreeze} balance={state.balance} busy={d.busy === 'streak-freeze'}
                            onBuyFreeze={() => d.buy({ id: 'streak-freeze', name: 'Streak freeze' })} />
                    </div>
                </div>

                <PlacesSection balance={state.balance} focusing={d.places.focusing} quiet={d.places.quiet}
                    room={d.places.room} garden={d.places.garden}
                    onOpenRoom={() => navigate('/momentum/room')} onOpenGarden={() => navigate('/momentum/garden')} />

                <Quests daily={d.quests.daily} weekly={d.quests.weekly} values={d.quests.values} claimed={d.quests.claimed} onClaim={d.claim} busyKey={d.busy} />

                <RewardTimeline balance={state.balance} pace={state.pace} onBuy={d.buy} busy={Boolean(d.busy)} />

                <BadgeShelf stats={state.stats} badges={state.badges} onOpen={setBadge} />

                <ActivityLog ledger={state.ledger} integrity={d.integrity} />

                <HowItWorks startedAt={state.startedAt} />
            </div>
            {d.showReveal && <Reveal beats={d.reveal} state={state} persist={d.persistBeat} onDone={d.revealDone} />}
            <BadgeSheet badge={badge} stats={state.stats} unlocked={badge ? state.badges[badge.id] : null} onClose={() => setBadge(null)} />
        </Screen>
    );
}

/* Tablet: the desktop Momentum page, but the two games go full-bleed over the layout (same overlay controls as phone). */
export function Tablet() {
    const { pathname } = useLocation();
    const fallback = <div className="mx-mo-tablet-wait" />;
    if (pathname === '/momentum/room') return <div className="mx-mo-fixed"><Suspense fallback={fallback}><RoomGame /></Suspense></div>;
    if (pathname === '/momentum/garden') return <div className="mx-mo-fixed"><Suspense fallback={fallback}><GardenGame /></Suspense></div>;
    return <Suspense fallback={null}><DesktopMomentum /></Suspense>;
}
