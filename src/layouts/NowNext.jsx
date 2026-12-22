import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { differenceInCalendarDays, differenceInMinutes, format, isValid, parseISO } from 'date-fns';
import { useTasks } from '../context/TasksContext';
import { useSettings } from '../context/SettingsContext';

/*
 * Now and next (header): the time, and the next task that has a time. Quiet on purpose (header brief): muted text,
 * no seconds, no motion. The only accent is the task when it is less than an hour away.
 * Pure rules for "which task" and "how to say when" are below the component so they stay easy to test.
 */

/** Re-renders on the minute, aligned to the clock, and again when the window wakes up (sleep, tab switch). */
const useMinute = () => {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        let t;
        const tick = () => {
            setNow(new Date());
            const d = new Date();
            t = setTimeout(tick, 60000 - (d.getSeconds() * 1000 + d.getMilliseconds()) + 50);
        };
        const d = new Date();
        t = setTimeout(tick, 60000 - (d.getSeconds() * 1000 + d.getMilliseconds()) + 50);
        const wake = () => { if (document.visibilityState === 'visible') setNow(new Date()); };
        document.addEventListener('visibilitychange', wake);
        window.addEventListener('focus', wake);
        return () => { clearTimeout(t); document.removeEventListener('visibilitychange', wake); window.removeEventListener('focus', wake); };
    }, []);
    return now;
};

/** When a task is meant to happen: the time it is planned for, else its deadline. */
export const taskTime = (task) => {
    for (const v of [task.planned_start, task.due_at]) {
        if (!v) continue;
        const d = parseISO(v);
        if (isValid(d)) return d;
    }
    return null;
};

/** The open task with the soonest time that has not passed yet, or null. */
export const nextTimedTask = (tasks, now) => {
    let best = null;
    for (const t of tasks || []) {
        if (!t || t.status === 'completed') continue;
        const when = taskTime(t);
        if (!when || when < now) continue;
        if (!best || when < best.when) best = { task: t, when };
    }
    return best;
};

/** "5:00 PM", "Tomorrow 9:00 AM", "Fri 9:00 AM", "Dec 29, 9:00 AM". */
export const whenLabel = (when, now, clockFmt) => {
    const time = format(when, clockFmt);
    const days = differenceInCalendarDays(when, now);
    if (days <= 0) return time;
    if (days === 1) return `Tomorrow ${time}`;
    if (days < 7) return `${format(when, 'EEE')} ${time}`;
    return `${format(when, 'MMM d')}, ${time}`;
};

/** "in 25 min", "in 2h 10m": only for today, otherwise ''. */
export const inLabel = (when, now) => {
    if (differenceInCalendarDays(when, now) !== 0) return '';
    const mins = Math.max(0, differenceInMinutes(when, now));
    if (mins < 1) return 'now';
    if (mins < 60) return `in ${mins} min`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m ? `in ${h}h ${m}m` : `in ${h}h`;
};

const NowNext = () => {
    const now = useMinute();
    const { tasks } = useTasks();
    const { settings } = useSettings();
    const is24 = settings.general?.timeFormat === '24';
    const clockFmt = is24 ? 'HH:mm' : 'h:mm a';

    const next = useMemo(() => nextTimedTask(tasks, now), [tasks, now]);
    const soon = next ? differenceInMinutes(next.when, now) < 60 : false;
    const rel = next ? inLabel(next.when, now) : '';

    return (
        <div className="hd-now" role="group" aria-label="Time and next task">
            <time className="hd-clock" dateTime={now.toISOString()} title={format(now, 'EEEE, d MMMM yyyy')}>
                <span className="hd-clock-main">{format(now, is24 ? 'HH:mm' : 'h:mm')}</span>
                {!is24 && <span className="hd-clock-ampm">{format(now, 'a')}</span>}
            </time>
            {next && (
                <Link
                    to="/tasks"
                    className={`hd-next${soon ? ' is-soon' : ''}`}
                    title={`${next.task.title}\n${whenLabel(next.when, now, clockFmt)}${rel ? ` (${rel})` : ''}. Open Tasks.`}
                >
                    <span className="hd-next-label">Next</span>
                    <span className="hd-next-title">{next.task.title}</span>
                    <span className="hd-next-when">{soon && rel ? rel : whenLabel(next.when, now, clockFmt)}</span>
                </Link>
            )}
        </div>
    );
};

export default NowNext;
