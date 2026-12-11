import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProfile, EMPTY_PROFILE } from '../context/ProfileContext';
import { useHabits } from '../context/HabitsContext';
import { useToast } from '../context/ToastContext';
import { profileService } from '../services/profileService';
import { rewardService } from '../services/rewardService';
import { BADGES } from '../utils/rewardRules';
import { useRewards } from '../context/RewardsContext';
import { diaryService } from '../services/diaryService';
import { isUnlocked } from '../services/diaryVault';
import { betterDays, yearStart } from '../utils/diaryInsights';
import { bestFocusWindow, buildYear, identityChips, steadiestHabit, topWeekday } from '../utils/profileInsights';
import { IdentityCard, StoryStats, WithFriends, WhyCard, WorksForYou, YearRibbon } from '../components/profile/ProfileParts';
import ProfileSheet from '../components/profile/ProfileSheet';
import '../components/tasks/tasks.css';
import '../components/goals/goals.css';
import '../components/profile/profile.css';

/*
 * Profile (brief: docs/phase-one/briefs/profile-settings.md).
 * A mirror of who you're becoming: identity, your year at a glance, totals that
 * never reset, and what works for you. Everything is computed locally.
 */

const Profile = () => {
    const navigate = useNavigate();
    const { profile, updateProfile } = useProfile();
    const { allHabits } = useHabits();
    const { showToast } = useToast();
    const [data, setData] = useState(null);
    const [mood, setMood] = useState(null);
    const [draft, setDraft] = useState(null); // while the edit sheet is open

    useEffect(() => { profileService.load().then(setData); }, []);
    const rewards = useRewards();
    const [shelf, setShelf] = useState([]);
    useEffect(() => { if (rewards.enabled) rewardService.listBadges().then(setShelf).catch(() => setShelf([])); }, [rewards.enabled, rewards.version]);

    // "Better days" come from the Diary, only when it can be read (no lock, or unlocked right now).
    useEffect(() => {
        let alive = true;
        (async () => {
            try {
                const vault = await diaryService.getVault();
                if (vault && !isUnlocked()) return;
                const [entries, signals] = await Promise.all([diaryService.getAll(), diaryService.getSignals(yearStart())]);
                const top = betterDays(entries.filter(e => !e.locked), signals)[0];
                if (alive && top) setMood(top.label);
            } catch { /* diary unavailable: skip this insight */ }
        })();
        return () => { alive = false; };
    }, []);

    const days = useMemo(() => (data ? buildYear(data.byDay) : []), [data]);

    const insights = useMemo(() => {
        if (!data) return [];
        const out = [];
        const win = bestFocusWindow(data.sessions);
        if (win) out.push({ kind: 'focus', text: `You focus best between ${win.from} and ${win.to}. About ${win.share}% of your focus time happens then.` });
        const habit = steadiestHabit(allHabits);
        if (habit) out.push({ kind: 'habit', text: `${habit.emoji || '🌱'} ${habit.title} is your steadiest habit: you showed up on ${habit.rate}% of its scheduled days lately.` });
        const wd = topWeekday(days);
        if (wd) out.push({ kind: 'weekday', text: `You show up most on ${wd.label}: ${wd.days} active ones in the last year.` });
        if (mood) out.push({ kind: 'mood', text: `Your better days often include ${mood}.` });
        return out;
    }, [data, days, allHabits, mood]);

    const shown = draft ?? profile;
    const chips = useMemo(() => identityChips(allHabits), [allHabits]);

    const openEdit = () => setDraft({ ...EMPTY_PROFILE, ...profile, values: [...(profile.values || [])] });
    const cancelEdit = useCallback(() => setDraft(null), []);
    const save = () => {
        updateProfile({ ...draft, name: draft.name.trim(), bio: draft.bio.trim(), mission: draft.mission.trim() });
        setDraft(null);
        showToast('Profile saved', 'success');
    };

    return (
        <div className="gl-page pf-page">
            <div className="gl-scroll">
                <div className="pf-wrap">
                    <IdentityCard
                        profile={shown}
                        chips={chips}
                        since={data?.firstDay}
                        daysActive={data?.totals.daysActive || 0}
                        onEdit={openEdit}
                        onSettings={() => navigate('/settings')}
                    />

                    <YearRibbon days={days} onOpenDay={(key) => navigate(`/calendar?day=${key}`)} />

                    {data && <StoryStats totals={data.totals} />}

                    <div className="pf-two">
                        <WorksForYou insights={insights} />
                        <WhyCard profile={shown} onEdit={openEdit} />
                    </div>

                    <WithFriends profile={profile} shelf={shelf} total={BADGES.length} onOpenMomentum={rewards.enabled ? () => navigate('/momentum') : null} />
                </div>
            </div>

            <ProfileSheet isOpen={Boolean(draft)} profile={draft || shown} onDraft={setDraft} onSave={save} onCancel={cancelEdit} />
        </div>
    );
};

export default Profile;
