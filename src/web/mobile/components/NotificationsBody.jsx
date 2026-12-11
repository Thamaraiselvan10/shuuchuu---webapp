// WEB-ONLY. Content of the notifications sheet: same data as the desktop bell (Layout's `notifications` prop).
import React from 'react';
import { Check, Clock, Settings as SettingsIcon, Sparkles, X } from '../../../components/icons';
import { differenceInMinutes, formatDistanceToNow } from 'date-fns';
import { useShell } from '../hooks/useShell';
import { ListRow, ListSection } from './ListRow';
import EmptyHero from './EmptyHero';
import { useSheet } from './Sheet';

export default function NotificationsBody() {
    const { notifications: n } = useShell();
    const sheet = useSheet();
    if (!n) return null;
    const now = new Date();
    const count = n.tasks.length + n.messages.length;
    const go = (fn) => () => { sheet.closeAll(); setTimeout(fn, 0); };
    return (
        <div className="mx-notif">
            {count === 0 && (
                <EmptyHero icon={<Check size={26} />} title={n.enabled ? "You're all caught up" : 'Notifications are off'}
                    body={n.enabled ? 'Tasks that are due soon and gentle nudges will show up here.' : 'Turn them on in settings to see due-soon reminders and nudges.'} />
            )}
            {n.tasks.length > 0 && (
                <ListSection title="Coming up">
                    {n.tasks.map((t) => {
                        const due = new Date(t.due_at);
                        const late = differenceInMinutes(due, now) < 0;
                        return (
                            <ListRow key={t.id} icon={<Clock size={18} />} iconTint={late ? 'var(--danger)' : undefined} title={t.title}
                                subtitle={`${late ? 'Was due' : 'Due'} ${formatDistanceToNow(due, { addSuffix: true })}`} chevron onClick={go(n.onOpenTasks)} />
                        );
                    })}
                </ListSection>
            )}
            {n.messages.length > 0 && (
                <ListSection title="Messages" action={<button type="button" className="mx-link" onClick={n.onClearMessages}>Clear {n.messages.length > 1 ? 'all' : ''}</button>}>
                    {n.messages.map((m) => (
                        <ListRow key={m.id} icon={<Sparkles size={18} />} title={m.title} subtitle={m.message}
                            meta={formatDistanceToNow(new Date(m.timestamp), { addSuffix: true })}
                            trailing={<button type="button" className="mx-iconbtn" aria-label={`Dismiss ${m.title}`} onClick={() => n.onDismissMessage(m.id)}><X size={18} /></button>} />
                    ))}
                </ListSection>
            )}
            <ListSection>
                <ListRow icon={<SettingsIcon size={18} />} title="Notification settings" chevron onClick={go(n.onOpenSettings)} />
            </ListSection>
        </div>
    );
}
