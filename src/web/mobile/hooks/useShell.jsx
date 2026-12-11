// WEB-ONLY. Data MobileRoot hands to descendants: the Layout props (notifications, session chip, ...) and a few shell actions.
//   const { notifications, count, openNotifications } = useShell();
//   const bell = useBellAction();     // ready-made AppBar action for Today: icon, badge, opens the notifications sheet
import React, { createContext, useContext } from 'react';
import { Bell, BellOff } from '../../../components/icons';

export const ShellCtx = createContext({
    layout: {}, notifications: null, count: 0, openNotifications: () => {},
});

export const useShell = () => useContext(ShellCtx);

export function useBellAction() {
    const { notifications, count, openNotifications } = useShell();
    return {
        id: 'bell',
        icon: notifications && !notifications.enabled ? <BellOff size={22} /> : <Bell size={22} />,
        label: count > 0 ? `Notifications, ${count} waiting` : 'Notifications',
        badge: count > 0 ? count : undefined,
        onClick: openNotifications,
    };
}
