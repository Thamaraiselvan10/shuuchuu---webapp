import { useCallback, useEffect, useMemo, useState } from 'react';
import { social, onSocialChanged } from '../../platform';
import { useGrove } from '../../context/GroveContext';
import { checkedInToday } from '../../utils/groveRules';

/*
 * Habit buddies (SOC-8): who is in each buddy habit and what they checked in, read from the main process cache
 * (works offline; "stale" says so). Reloads when Grove says members, check-ins or habit links changed.
 * Partners' check-ins are display only: they are never written to habit_logs, so they never pay coins (rule 5).
 *   useBuddies(itemIds) -> { [itemId]: { item, members, room, cap, days: { userId: { day: kind } }, together, cachedAt, stale } }
 */
export const useBuddies = (itemIds) => {
    const grove = useGrove();
    const on = grove.available && grove.enabled && Boolean(grove.me);
    const key = useMemo(() => [...new Set((itemIds || []).filter(Boolean))].sort().join('|'), [itemIds]);
    const [data, setData] = useState({});

    const load = useCallback(async () => {
        const ids = key ? key.split('|') : [];
        const out = {};
        await Promise.all(ids.map(async (id) => {
            const [m, c] = await Promise.all([social.members(id), social.checkins(id)]);
            if (m?.ok) out[id] = { item: m.item, members: m.members, room: m.room, cap: m.cap, days: c?.ok ? c.days : {}, together: c?.ok ? c.together : 0, cachedAt: m.cachedAt, stale: Boolean(m.stale) };
        }));
        return out;
    }, [key]);

    useEffect(() => {
        if (!on || !key) { setData({}); return undefined; }
        let live = true;
        const run = () => load().then((out) => { if (live) setData(out); });
        run();
        const off = onSocialChanged((p) => { const parts = p?.parts || []; if (parts.some((x) => ['members', 'checkins', 'habits'].includes(x))) run(); });
        return () => { live = false; off(); };
    }, [on, key, load, grove.status.lastRefreshedAt]);

    return data;
};

/** The partners to show beside a habit: active people other than me, with whether they checked in today. */
export const partnersOf = (info) => (info?.members || [])
    .filter((m) => !m.isMe && m.status === 'active')
    .map((m) => ({ userId: m.userId, name: m.name, avatar: m.avatar, today: checkedInToday(info.days?.[m.userId]) }));
