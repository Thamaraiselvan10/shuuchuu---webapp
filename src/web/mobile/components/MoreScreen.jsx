// WEB-ONLY. /more (phone only): profile card, section tiles from visibleGroups (same list as the desktop sidebar, with live badges),
// notifications, appearance, settings, tour.
import Avatar from '../../../components/Avatar';
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, ChevronRight, Cloud, CloudOff, HelpCircle, Settings as SettingsIcon, Palette, User } from '../../../components/icons';
import Screen from './Screen';
import Segmented from './Segmented';
import { ListRow, ListSection } from './ListRow';
import CoinChip from './CoinChip';
import { useShell } from '../hooks/useShell';
import { visibleGroups } from '../../../layouts/navItems';
import useNavSignals from '../../../layouts/useNavSignals';
import { useProfile } from '../../../context/ProfileContext';
import { useRewards } from '../../../context/RewardsContext';
import { useSettings } from '../../../context/SettingsContext';
import { useTheme } from '../../../context/ThemeContext';
import { useAccount } from '../../../context/AccountContext';
import { describeSync } from '../../../utils/syncRules';
import { startTour } from '../../../components/onboarding/onboardingEvents';

export default function MoreScreen() {
    const navigate = useNavigate();
    const { profile } = useProfile();
    const rewards = useRewards();
    const { settings } = useSettings();
    const { theme, setTheme } = useTheme();
    const { status, syncStatus, available } = useAccount();
    const { signals } = useNavSignals();
    const { count, openNotifications } = useShell();
    const counts = Boolean(settings.sidebar?.showCounts);
    const groups = visibleGroups({ rewardsEnabled: rewards.enabled, showExtensions: settings.sidebar?.showExtensions !== false })
        .filter((g) => !['today', 'do'].includes(g.id));
    const initial = profile.name ? profile.name.trim()[0].toUpperCase() : null;
    const sync = describeSync(syncStatus);
    const showSync = available && status?.signedIn && sync.kind !== 'idle';

    return (
        <Screen title="More" large>
            <div className="mx-me">
                <button type="button" className="mx-me-main" onClick={() => navigate('/profile')} aria-label="Open your profile">
                    <span className={`mx-avatar gl-c-${profile.color || 'blue'}`} aria-hidden="true">
                        <Avatar value={profile.photo}>{initial || <User size={22} />}</Avatar>
                    </span>
                    <span className="mx-me-text">
                        <strong>{profile.name || 'Welcome'}</strong>
                        <span className={`mx-me-sub${showSync && sync.kind === 'error' ? ' is-warn' : ''}`}>
                            {showSync ? (sync.kind === 'error' || sync.kind === 'offline' ? <CloudOff size={13} /> : <Cloud size={13} />) : null}
                            {showSync ? sync.short : (profile.bio || 'Add a line about you')}
                        </span>
                    </span>
                </button>
                <CoinChip />
                <ChevronRight size={20} className="mx-row-chev" aria-hidden="true" />
            </div>

            {groups.map((g) => (
                <section key={g.id} className="mx-section" data-tour={`group-${g.id}`}>
                    <div className="mx-section-head"><h2 className="mx-section-title">{g.label}</h2></div>
                    <div className="mx-tiles">
                        {g.items.map((it) => {
                            const Icon = it.icon;
                            const sig = signals[it.id];
                            return (
                                <button key={it.id} type="button" className="mx-tile" onClick={() => navigate(it.to)} aria-label={sig?.reason ? `${it.label}. ${sig.reason}` : it.label}>
                                    <span className="mx-tile-icon"><Icon size={22} /></span>
                                    <span className="mx-tile-label">{it.label}</span>
                                    {it.soon && <span className="mx-tile-soon">Soon</span>}
                                    {sig && <span className={`mx-tile-mark${counts ? ' has-count' : ''}`}>{counts ? (sig.count > 9 ? '9+' : sig.count) : null}</span>}
                                </button>
                            );
                        })}
                    </div>
                </section>
            ))}

            <ListSection>
                <ListRow icon={<Bell size={18} />} title="Notifications" meta={count > 0 ? count : undefined} chevron onClick={openNotifications} />
                <ListRow icon={<Palette size={18} />} title="Appearance" trailing={
                    <Segmented className="mx-seg-inline" aria-label="Appearance" value={theme} onChange={setTheme}
                        options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }, { value: 'system', label: 'Auto' }]} />
                } />
                <ListRow icon={<SettingsIcon size={18} />} title="Settings" chevron onClick={() => navigate('/settings')} />
                <ListRow icon={<HelpCircle size={18} />} title="Take the tour" chevron onClick={() => startTour()} />
            </ListSection>
        </Screen>
    );
}
