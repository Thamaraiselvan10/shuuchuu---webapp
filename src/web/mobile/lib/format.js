// WEB-ONLY. Small date helpers for phone screens (date-fns is already a dependency).
import { differenceInCalendarDays, format, formatDistanceToNowStrict, isThisYear, isToday, isTomorrow, isYesterday } from 'date-fns';

/** "Today", "Tomorrow", "Yesterday", "Mon 8 Dec", or "8 Dec 2025" for another year. */
export function dayLabel(date, now = new Date()) {
    const d = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(d.getTime())) return '';
    if (isToday(d)) return 'Today';
    if (isTomorrow(d)) return 'Tomorrow';
    if (isYesterday(d)) return 'Yesterday';
    const diff = Math.abs(differenceInCalendarDays(d, now));
    if (diff < 7) return format(d, 'EEEE');
    return isThisYear(d) ? format(d, 'EEE d MMM') : format(d, 'd MMM yyyy');
}

/** "in 3 hours" / "2 days ago". */
export function relative(date) {
    const d = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(d.getTime())) return '';
    return formatDistanceToNowStrict(d, { addSuffix: true });
}

/** 95 -> "1h 35m", 25 -> "25m". */
export function minutesLabel(mins) {
    const m = Math.round(Number(mins) || 0);
    if (m < 60) return `${m}m`;
    const h = Math.floor(m / 60);
    return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
}

export const greeting = (now = new Date()) => {
    const h = now.getHours();
    return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};
