import React from 'react';
import ActionMenu from '../ActionMenu';

/**
 * Goals and Habits "..." menu (UI-2): a thin wrapper over ActionMenu.
 * items: [{ label, icon?, onClick, danger?, hidden? }]. A divider is added before the danger item.
 */
const Menu = ({ items, label = 'More actions', align = 'right' }) => {
    const mapped = [];
    for (const item of items) {
        if (item.hidden) continue;
        if (item.danger && mapped.length) mapped.push('divider');
        mapped.push({ ...item, onSelect: item.onClick });
    }
    return <ActionMenu items={mapped} label={label} align={align} />;
};

export default Menu;
