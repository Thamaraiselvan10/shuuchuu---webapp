import { v4 as uuidv4 } from 'uuid';
import { dbQuery } from '../platform';

/* Wellness data: practices/breaks log and article reading state. */
const now = () => new Date().toISOString();

export const wellnessService = {
    log: (kind, seconds = 0) => dbQuery('INSERT INTO wellness_log (id, kind, seconds, created_at) VALUES (?, ?, ?, ?)', [uuidv4(), kind, seconds, now()]),

    /** Today's practices by kind, plus focus minutes. */
    today: async () => {
        const start = new Date();
        start.setHours(0, 0, 0, 0);
        const iso = start.toISOString();
        const [rows, focus] = await Promise.all([
            dbQuery('SELECT kind, COUNT(*) AS n, COALESCE(SUM(seconds), 0) AS s FROM wellness_log WHERE created_at >= ? GROUP BY kind', [iso]),
            dbQuery("SELECT COALESCE(SUM(duration_minutes), 0) AS m FROM pomodoro_sessions WHERE type = 'focus' AND start_at >= ?", [iso]),
        ]);
        const by = Object.fromEntries((rows || []).map(r => [r.kind, Number(r.n)]));
        const breaks = ['eyes', 'stretch', 'water', 'walk'].reduce((s, k) => s + (by[k] || 0), 0);
        const practices = Object.values(by).reduce((a, b) => a + b, 0);
        return { by, breaks, practices, focusMinutes: Number(focus?.[0]?.m) || 0 };
    },

    articleStates: async () => {
        const rows = (await dbQuery('SELECT * FROM article_state')) || [];
        return Object.fromEntries(rows.map(r => [r.article_id, r]));
    },

    setArticleState: async (id, patch) => {
        const cur = (await dbQuery('SELECT * FROM article_state WHERE article_id = ?', [id]))?.[0];
        const next = { bookmarked: 0, progress: 0, read_at: null, ...cur, ...patch };
        if (cur) {
            await dbQuery('UPDATE article_state SET bookmarked = ?, progress = ?, read_at = ?, updated_at = ? WHERE article_id = ?',
                [next.bookmarked ? 1 : 0, next.progress, next.read_at, now(), id]);
        } else {
            await dbQuery('INSERT INTO article_state (article_id, bookmarked, progress, read_at, updated_at) VALUES (?, ?, ?, ?, ?)',
                [id, next.bookmarked ? 1 : 0, next.progress, next.read_at, now()]);
        }
        return next;
    },
};
