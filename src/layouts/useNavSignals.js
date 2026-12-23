import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTasks } from '../context/TasksContext';
import { useHabits } from '../context/HabitsContext';
import { useSettings } from '../context/SettingsContext';
import { useTimerContext } from '../context/TimerContext';
import { useRewards } from '../context/RewardsContext';
import { useGrove } from '../context/GroveContext';
import { calendarService } from '../services/calendarService';
import { rewardService } from '../services/rewardService';
import { shuuchuuGardenService } from '../services/shuuchuuGardenService';
import { isDayClosed } from '../services/dayRitual';
import { expandEvents } from '../utils/calendarInsights';
import { dayKey, dayPhase } from '../utils/dashboardInsights';
import { isQuietNow } from '../utils/quietHours';
import { dailyQuests, weeklyQuests } from '../utils/rewardRules';
import { navSignals, todayGlyph } from '../utils/navSignals';

/*
 * Feeds the sidebar (NAV-1). Reads the contexts that already exist, loads the few things they
 * don't hold (calendar events, garden and quest state), and runs the pure rules in
 * utils/navSignals.js. It recomputes about once a minute and whenever the contexts change.
 * No per-second work: the clock tick is one minute, event and garden reads are a few minutes apart.
 */

const NONE = { claimable: 0, thirsty: 0, giftReady: false, bloomed: 0, tankFull: false, fieldReady: false };

const useNavSignals = () => {
    const { pathname } = useLocation();
    const { tasks } = useTasks();
    const { habits } = useHabits();
    const { settings } = useSettings();
    const { mode, sessionType } = useTimerContext();
    const rewards = useRewards();
    const grove = useGrove();

    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const t = setInterval(() => setNow(new Date()), 60 * 1000);
        return () => clearInterval(t);
    }, []);

    /* Calendar events: on start, on every page change, and every 5 minutes. */
    const [events, setEvents] = useState([]);
    useEffect(() => {
        let alive = true;
        const load = () => calendarService.getEvents().then(ev => { if (alive) setEvents(ev || []); }).catch(() => {});
        load();
        const t = setInterval(load, 5 * 60 * 1000);
        return () => { alive = false; clearInterval(t); };
    }, [pathname]);

    /* Is the day closed? After midnight and before 4:00 the "day" is still yesterday (same rule as dayPhase). */
    const [dayClosed, setDayClosed] = useState(false);
    useEffect(() => {
        const check = () => {
            const d = new Date();
            const day = d.getHours() < 4 ? dayKey(new Date(d.getTime() - 86400000)) : dayKey(d);
            setDayClosed(isDayClosed(day));
        };
        check();
        window.addEventListener('shuuchuu:day-closed', check);
        return () => window.removeEventListener('shuuchuu:day-closed', check);
    }, [now, pathname]);

    /* Momentum extras: claimable quests, the garden. After each reward sync and every 10 minutes. */
    const [extra, setExtra] = useState(NONE);
    const slowTick = Math.floor(now.getTime() / (10 * 60 * 1000));
    useEffect(() => {
        if (!rewards.enabled) { setExtra(NONE); return undefined; }
        let alive = true;
        (async () => {
            try {
                const st = await rewardService.getState();
                const today = new Date();
                const claimed = new Set(st.ledger.filter(r => r.source === 'quest').map(r => r.source_id));
                const { caps, today: todayStats, week } = st.quests;
                let claimable = 0;
                dailyQuests(today, caps).forEach(q => { if ((todayStats[q.stat] || 0) >= q.target && !claimed.has(q.key)) claimable++; });
                weeklyQuests(today, caps).forEach(wq => { if ((week[wq.stat] || 0) >= wq.target && !claimed.has(wq.key)) claimable++; });
                // The Shuuchuu Garden (GAME-8): thirsty plants, a full tank, a field ready to open, today's seed. bloomed = plants at their fullest (the sprout glyph).
                const garden = await shuuchuuGardenService.status({ showedUp: st.stats.activeDays.includes(dayKey(today)) }).catch(() => null);
                if (alive) setExtra({ claimable, thirsty: garden?.thirsty || 0, giftReady: Boolean(garden?.giftReady), bloomed: garden?.full || 0, tankFull: Boolean(garden?.tank?.canPour), fieldReady: Boolean(garden?.fieldReady) });
            } catch {
                if (alive) setExtra(NONE);
            }
        })();
        return () => { alive = false; };
    }, [rewards.enabled, rewards.version, slowTick]);

    const phase = dayPhase({ now, workEnd: settings.calendar?.workEnd, workStart: settings.calendar?.workStart });
    const focusSession = mode === 'running' && sessionType === 'focus';
    const quietNow = isQuietNow(settings.notifications?.quiet, now);
    const soonEvents = useMemo(() => expandEvents(events, now, new Date(now.getTime() + 31 * 60 * 1000)), [events, now]);

    const signals = useMemo(() => navSignals({
        now, phase, dayClosed, quietNow, focusSession, tasks, events: soonEvents, habits,
        momentum: { enabled: rewards.enabled, unseenBadges: rewards.unseenBadges || 0, claimableQuests: extra.claimable, thirstyPlants: extra.thirsty, giftReady: extra.giftReady, tankFull: extra.tankFull, fieldReady: extra.fieldReady },
        grove: { enabled: grove.available && grove.enabled && Boolean(grove.me), requests: grove.status.counts.requests, invites: grove.status.counts.invites },
    }), [now, phase, dayClosed, quietNow, focusSession, tasks, soonEvents, habits, rewards.enabled, rewards.unseenBadges, extra, grove.available, grove.enabled, grove.me, grove.status.counts.requests, grove.status.counts.invites]);

    return { signals, glyph: todayGlyph({ now, phase }), bloomed: extra.bloomed };
};

export default useNavSignals;
