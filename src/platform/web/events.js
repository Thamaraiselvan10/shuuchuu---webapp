const subs = new Map(); // channel -> Set(cb)
export const on = (channel, cb) => { if (!subs.has(channel)) subs.set(channel, new Set()); subs.get(channel).add(cb); return () => subs.get(channel)?.delete(cb); };
// Async delivery like Electron IPC: never re-enter the caller, one listener's error never stops others.
export const emit = (channel, payload) => { for (const cb of [...(subs.get(channel) || [])]) queueMicrotask(() => { try { cb(payload); } catch (e) { console.warn(`[events] ${channel}:`, e); } }); };
