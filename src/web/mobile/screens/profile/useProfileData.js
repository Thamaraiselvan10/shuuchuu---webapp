// MIRRORS src/pages/Profile.jsx @ 0f89363
// Profile data and insights for phones: same contexts, services and rules as the desktop page. Presentation: index.jsx.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useProfile, EMPTY_PROFILE } from '../../../../context/ProfileContext';
import { useHabits } from '../../../../context/HabitsContext';
import { useToast } from '../../../../context/ToastContext';
import { useRewards } from '../../../../context/RewardsContext';
import { profileService } from '../../../../services/profileService';
import { rewardService } from '../../../../services/rewardService';
import { diaryService } from '../../../../services/diaryService';
import { isUnlocked } from '../../../../services/diaryVault';
import { betterDays, yearStart } from '../../../../utils/diaryInsights';
import { bestFocusWindow, buildYear, identityChips, steadiestHabit, topWeekday } from '../../../../utils/profileInsights';

export function useProfileData() {
    const { profile, updateProfile } = useProfile();
    const { allHabits } = useHabits();
    const { showToast } = useToast();
    const rewards = useRewards();
    const [data, setData] = useState(null);
    const [mood, setMood] = useState(null);
    const [draft, setDraft] = useState(null); // while the edit sheet is open
    const [shelf, setShelf] = useState([]);

    const reload = useCallback(() => profileService.load().then(setData), []);
    useEffect(() => { reload(); }, [reload]);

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

    return { profile, data, days, insights, shown, chips, draft, setDraft, openEdit, cancelEdit, save, shelf, rewards, reload };
}
