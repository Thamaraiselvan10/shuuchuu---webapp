// WEB-ONLY. Remembers the last URL of each tab so switching back restores where you were (the URL stays the truth).
// Kept in memory + sessionStorage (mx_tab_stacks). Deep-link-only params (new, capture, focus) are never remembered.
import { useCallback } from 'react';

const KEY = 'mx_tab_stacks';
let map = {};
try { map = JSON.parse(sessionStorage.getItem(KEY) || '{}') || {}; } catch { map = {}; }

const SKIP = ['new', 'capture', 'focus', 'plan'];

export function rememberTabUrl(tabId, pathname, search = '') {
    if (!tabId) return;
    const params = new URLSearchParams(search);
    if (SKIP.some((k) => params.has(k))) search = tabId === 'more' && pathname === '/' ? '?more=1' : '';
    map[tabId] = pathname + (search || '');
    try { sessionStorage.setItem(KEY, JSON.stringify(map)); } catch { /* ignore */ }
}

export const lastTabUrl = (tabId) => map[tabId] || null;
export const forgetTab = (tabId) => { delete map[tabId]; try { sessionStorage.setItem(KEY, JSON.stringify(map)); } catch { /* ignore */ } };

export function useTabStacks() {
    return { last: useCallback(lastTabUrl, []), remember: rememberTabUrl, forget: forgetTab };
}
