import { v4 as uuidv4 } from 'uuid';
import { dbQuery } from '../platform';

/*
 * Cozy room furniture (GAME-1). Buying happens in rewardService.buy (coins, ledger);
 * this service only keeps track of what you own and where it stands.
 */

const now = () => new Date().toISOString();

export const roomService = {
    list: async () => (await dbQuery('SELECT * FROM room_items ORDER BY created_at ASC')) || [],

    /** First visit: a little cactus by the window, so the room never starts empty. */
    ensureStarter: async () => {
        const seen = await dbQuery("SELECT value FROM reward_meta WHERE key = 'room_started'");
        if (seen?.length) return;
        // Fixed id + OR IGNORE: safe if two screens run this at the same moment.
        await dbQuery("INSERT OR IGNORE INTO room_items (id, item_id, placed, x, z, rot, created_at) VALUES ('starter-cactus', 'room-cactus', 1, 1, 4, 0, ?)", [now()]);
        await dbQuery("INSERT OR REPLACE INTO reward_meta (key, value) VALUES ('room_started', ?)", [JSON.stringify(now())]);
    },

    /** Called by rewardService.buy after the coins are spent. Lands in storage. */
    addOwned: (itemId) => dbQuery('INSERT INTO room_items (id, item_id, placed, created_at) VALUES (?, ?, 0, ?)', [uuidv4(), itemId, now()]),

    place: (id, { x, z, rot }) => dbQuery('UPDATE room_items SET placed = 1, x = ?, z = ?, rot = ?, updated_at = ? WHERE id = ?', [x, z, rot, now(), id]),

    store: (id) => dbQuery('UPDATE room_items SET placed = 0, updated_at = ? WHERE id = ?', [now(), id]),

    owns: async (itemId) => ((await dbQuery('SELECT COUNT(*) AS n FROM room_items WHERE item_id = ?', [itemId]))?.[0]?.n || 0) > 0,
};
