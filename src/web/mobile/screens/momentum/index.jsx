// WEB-ONLY. Phone Momentum (MOM-10): level, coins + streak (swipe row), your places, quests, recent activity (full log in a sheet), badges
// (detail sheet), how it works (sheet). Logic in useMomentumData (mirror of the desktop page). Tablet: desktop page, games full-bleed.
import React, { Suspense, lazy, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { HelpCircle, Trophy } from '../../../../components/icons';
import Screen from '../../components/Screen';
import EmptyHero from '../../components/EmptyHero';
import { Sheet } from '../../components/Sheet';
import { useMomentumData } from './useMomentumData';
import { ECONOMY, RARITY, badgeProgress } from '../../../../utils/rewardRules';
import {
    ActivityLog, BadgeShelf, CoinsCard, HowItWorks, LevelCard, PlacesSection, Quests, RecentActivity, StreakCard, WelcomeBack,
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
    const [sheet, setSheet] = useState(null); // 'how' | 'log'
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

                <header className="mo-pagehead">
                    <p className="mo-summary">Level {d.level.level} · {state.stats.showUpStreak} {state.stats.showUpStreak === 1 ? 'day' : 'days'} in a row · {state.balance} {state.balance === 1 ? 'coin' : 'coins'}</p>
                    <button type="button" className="mo-howbtn" onClick={() => setSheet('how')}><HelpCircle size={15} aria-hidden="true" /> How it works</button>
                </header>

                <LevelCard level={d.level} xpToday={d.xpToday} nextBadge={d.nextBadge} onOpenBadge={setBadge} />

                {/* The compact MOM-10b cards stack on phones, so the Streak card and its freeze row are never hidden off screen. */}
                <CoinsCard balance={state.balance} earnedToday={state.earnedToday} pace={state.pace} />
                <StreakCard streak={state.stats.showUpStreak} best={state.stats.bestShowUpStreak} freezes={state.freezes}
                    activeDays={state.stats.activeDays} pendingFreeze={state.pendingFreeze} balance={state.balance} busy={d.busy === 'streak-freeze'}
                    onBuyFreeze={() => d.buy({ id: 'streak-freeze', name: 'Streak freeze' })} />

                <PlacesSection balance={state.balance} focusing={d.places.focusing} quiet={d.places.quiet}
                    room={d.places.room} garden={d.places.garden}
                    onOpenRoom={() => navigate('/momentum/room')} onOpenGarden={() => navigate('/momentum/garden')} />

                <Quests daily={d.quests.daily} weekly={d.quests.weekly} values={d.quests.values} claimed={d.quests.claimed} onClaim={d.claim} busyKey={d.busy} />

                <RecentActivity ledger={state.ledger} integrity={d.integrity} onSeeAll={() => setSheet('log')} />

                <BadgeShelf stats={state.stats} badges={state.badges} onOpen={setBadge} />
            </div>
            {d.showReveal && <Reveal beats={d.reveal} state={state} persist={d.persistBeat} onDone={d.revealDone} />}
            <Sheet open={sheet === 'how'} onClose={() => setSheet(null)} title="How rewards work" detents={['large']}>
                <div className="mo-page mx-mo-sheetbody"><HowItWorks startedAt={state.startedAt} /></div>
            </Sheet>
            <Sheet open={sheet === 'log'} onClose={() => setSheet(null)} title="Activity log" detents={['large']}>
                <div className="mo-page mx-mo-sheetbody">
                    <div className="mo-log-sheet-head">
                        <span className="mo-muted">Every coin and XP you earned, newest first.</span>
                        {d.integrity && <span className={`mo-integrity ${d.integrity.ok ? 'is-ok' : 'is-bad'}`}>{d.integrity.ok ? 'Intact' : 'Some entries were changed outside the app'}</span>}
                    </div>
                    <ActivityLog ledger={state.ledger} />
                </div>
            </Sheet>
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
