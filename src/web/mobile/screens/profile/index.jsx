// WEB-ONLY. Profile for phones (pushed from More). Logic: useProfileData.js (mirror of the desktop page).
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Pencil, SlidersHorizontal } from '../../../../components/icons';
import { Avatar, StoryStats, WhyCard, WorksForYou, WithFriends } from '../../../../components/profile/ProfileParts';
import ProfileSheet from '../../../../components/profile/ProfileSheet';
import { BADGES } from '../../../../utils/rewardRules';
import '../../../../components/tasks/tasks.css';
import '../../../../components/goals/goals.css';
import '../../../../components/profile/profile.css';
import Screen from '../../components/Screen';
import { useLayer } from '../../hooks/useBackStack';
import YearStrip from './YearStrip';
import { useProfileData } from './useProfileData';
import './profile.css';

export default function ProfileScreen() {
    const navigate = useNavigate();
    const p = useProfileData();
    const { shown, chips, data } = p;
    const empty = !shown.name && !shown.bio;

    // The edit sheet is its own overlay: Android Back closes it (without saving) before leaving the page.
    useLayer(Boolean(p.draft), { kind: 'sheet', onClose: p.cancelEdit });

    return (
        <Screen title="Profile" back large={false} search={false}
            actions={[{ id: 'edit', icon: <Pencil size={20} />, label: 'Edit profile', onClick: p.openEdit }]}>
            <div className="mx-pf-page pf-page">
                <header className="mx-pf-hero">
                    <Avatar profile={shown} size={104} />
                    <h1 className="mx-pf-name">{shown.name || 'Tell Shuuchuu who you are'}</h1>
                    {shown.bio ? <p className="mx-pf-about">{shown.bio}</p>
                        : <p className="mx-pf-about is-empty">{empty ? 'A name and one line about you make this page yours.' : 'Add a line about you.'}</p>}
                    {chips.length > 0 && (
                        <div className="mx-pf-identity">
                            <span>I'm becoming someone who</span>
                            <ul>{chips.map(c => <li key={c}>{c}</li>)}</ul>
                        </div>
                    )}
                    {data?.firstDay && (
                        <p className="mx-pf-since">
                            With you since {new Date(`${data.firstDay}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}
                            {data.totals.daysActive > 0 ? `, active on ${data.totals.daysActive} day${data.totals.daysActive === 1 ? '' : 's'}` : ''}.
                        </p>
                    )}
                    <div className="mx-pf-hero-actions">
                        <button type="button" className="mx-btn mx-btn-primary" onClick={p.openEdit}><Pencil size={16} /> Edit profile</button>
                        <button type="button" className="mx-btn mx-btn-ghost" onClick={() => navigate('/settings')}><SlidersHorizontal size={16} /> Settings</button>
                    </div>
                </header>

                <YearStrip days={p.days} onOpenDay={(key) => navigate(`/calendar?day=${key}`)} />

                {data && <StoryStats totals={data.totals} />}

                <WorksForYou insights={p.insights} />
                <WhyCard profile={shown} onEdit={p.openEdit} />

                <WithFriends profile={shown} shelf={p.shelf} total={BADGES.length} onOpenMomentum={p.rewards.enabled ? () => navigate('/momentum') : null} />
            </div>

            <ProfileSheet isOpen={Boolean(p.draft)} profile={p.draft || shown} onDraft={p.setDraft} onSave={p.save} onCancel={p.cancelEdit} />
        </Screen>
    );
}
