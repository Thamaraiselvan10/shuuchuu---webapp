// WP-5 flow plumbing (diary / settings / extensions). Re-exports the shared helpers and adds `go`.
// `go` exists because a bare `location.hash = ...` from a router entry that has no history.state (a fresh page: key "default")
// is ignored by StackView (it compares location.key). A pushState with a unique key + popstate behaves like a real navigation.
export * from './_helpers.mjs';
import { BASE, newContext as baseNewContext } from './_helpers.mjs';

/** Same as the shared helper, with roomier timeouts (the dev server compiles lazily on first hit). */
export async function newContext(browser, device, opts) {
    const c = await baseNewContext(browser, device, opts);
    c.page.setDefaultTimeout(15000);
    c.page.setDefaultNavigationTimeout(45000);
    return c;
}

export async function go(page, route, wait = 900) {
    await page.evaluate((r) => {
        const state = { usr: null, key: `t${Math.random().toString(36).slice(2, 8)}`, idx: (history.state?.idx ?? 0) + 1 };
        history.pushState(state, '', `${location.pathname}${location.search}#${r}`);
        window.dispatchEvent(new PopStateEvent('popstate', { state }));
    }, route);
    await page.waitForTimeout(wait);
}

/** Open a route as a cold start (reload on that hash) so deep links are exercised as the app boots. */
export async function cold(page, route, wait = 1800) {
    await go(page, route, 300);
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(wait);
}
export { BASE };
