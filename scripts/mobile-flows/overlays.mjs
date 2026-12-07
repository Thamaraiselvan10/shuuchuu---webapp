// WP-6 QA flow (read-only): shell overlays on a phone: toast, celebration moment card, Arrival, Onboarding Welcome + Tour, SessionEnd.
// Usage: MX_BASE=http://localhost:5187 node scripts/mobile-flows/overlays.mjs [--out dir]
import path from 'path';
import { launch, newContext, openSeeded, measure, shotBoth, shot, realErrors, ensureDir, OUT_DEFAULT, hashRoute } from './_helpers.mjs';

const oi = process.argv.indexOf('--out');
const OUT = ensureDir(path.resolve(oi > -1 ? process.argv[oi + 1] : path.join(OUT_DEFAULT, 'overlays')));
const log = (...a) => console.log(...a);
const row = (name, ok, extra = '') => log(`${ok ? 'OK  ' : 'ISSUE'}  ${name}${extra ? `  (${extra})` : ''}`);

// Reach a context API through the React tree (no desktop edits): climb fibers to the provider that owns `key`.
const ctx = (page, key, args) => page.evaluate(({ key, args }) => {
    const el = document.querySelector('#root *');
    const fk = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
    for (let f = el[fk]; f; f = f.return) {
        const v = f.memoizedProps?.value;
        if (v && typeof v[key] === 'function') { v[key](...args); return true; }
    }
    return false;
}, { key, args });

const browser = await launch();
const { page, errors } = await newContext(browser, 'phone390', { fixedTime: '2026-12-06T10:30:00' });
page.setDefaultTimeout(20000);
await openSeeded(page, '/');
await page.waitForTimeout(1500);

// ---- toasts
log('\n== Toasts');
row('showToast reachable', await ctx(page, 'showToast', ['Task moved to tomorrow', 'success']));
await ctx(page, 'showToast', ['Deleted "Work task 1 with a long title". Undo?', 'info']);
await page.waitForTimeout(500);
const t = await page.evaluate(() => { const c = document.querySelector('.toast-container'); const r = c?.getBoundingClientRect(); const tab = document.querySelector('.mx-tabbar')?.getBoundingClientRect(); return c ? { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), tabTop: Math.round(tab?.top ?? 0), vw: innerWidth, count: c.querySelectorAll('.toast').length } : null; });
row('toast container above the tab bar, inside the screen width', Boolean(t) && t.bottom <= t.tabTop && t.left >= 0 && t.right <= t.vw, JSON.stringify(t));
const mt = await measure(page, { within: '.toast-container' });
row('toast buttons >= 44', mt.small.length === 0, JSON.stringify(mt.small));
await shotBoth(page, OUT, 'toast');

// ---- celebration
log('\n== Celebration moment card');
row('triggerCelebration reachable', await ctx(page, 'triggerCelebration', ['goal_achieved', 'Launch my portfolio site']));
await page.waitForTimeout(1200);
const ce = await page.evaluate(() => { const m = document.querySelector('.modal-content, .ce-card, [class*="ce-"]'); return m ? { cls: m.className, h: Math.round(m.getBoundingClientRect().height), w: Math.round(m.getBoundingClientRect().width) } : null; });
row('moment card shows', Boolean(ce), JSON.stringify(ce));
const mc = await measure(page, { within: '.modal-overlay' });
row('celebration targets >= 44, no overflow', mc.small.length === 0 && !mc.overflowX, JSON.stringify(mc.small));
await shotBoth(page, OUT, 'celebration');
await page.keyboard.press('Escape'); await page.waitForTimeout(500);
if (await page.locator('.modal-overlay').count()) await page.locator('.modal-overlay button').last().tap().catch(() => {});
await page.waitForTimeout(500);

// ---- Arrival
log('\n== Arrival');
await page.evaluate(() => window.dispatchEvent(new CustomEvent('shuuchuu:arrival-preview')));
await page.waitForTimeout(2500);
const ar = await page.evaluate(() => { const r = document.querySelector('.ar-card')?.getBoundingClientRect(); return { card: Boolean(r), w: r && Math.round(r.width), h: r && Math.round(r.height), full: Boolean(document.querySelector('.ar-root, .arrival, [class^="ar-"]')) }; });
row('arrival preview shows a card', ar.card, JSON.stringify(ar));
const ma = await measure(page);
row('arrival: no overflow, targets >= 44', !ma.overflowX && ma.small.filter((s) => !/tabbar|mx-tab/.test(s.el)).length === 0, JSON.stringify(ma.small.slice(0, 4)));
await shotBoth(page, OUT, 'arrival');
await page.keyboard.press('Escape'); await page.waitForTimeout(600);
if (await page.locator('.ar-skip').count()) await page.locator('.ar-skip').tap().catch(() => {});
await page.waitForTimeout(800);

// ---- Welcome
log('\n== Onboarding Welcome');
await page.evaluate(() => window.dispatchEvent(new CustomEvent('shuuchuu:welcome-preview')));
await page.waitForTimeout(2500);
row('welcome shows full-screen', await page.locator('.ob-welcome').count() === 1);
const mw = await measure(page, { within: '.ob-welcome' });
row('welcome: no overflow, targets >= 44', !mw.overflowX && mw.small.length === 0, JSON.stringify(mw.small));
await shotBoth(page, OUT, 'welcome');
await page.locator('.ob-input').tap().catch(() => {});
await page.waitForTimeout(400);
await shot(page, OUT, 'welcome-focus-input');
const primary = page.locator('.ob-welcome .ob-btn-primary, .ob-welcome button[type="submit"]').last();
const pb = await primary.boundingBox().catch(() => null);
row('welcome primary button reachable on screen (visible after focus)', Boolean(pb) && pb.y + pb.height <= 844, JSON.stringify(pb));
await primary.tap().catch(() => {});
await page.waitForTimeout(1500);

// ---- Tour
log('\n== Onboarding Tour');
await page.evaluate(() => window.dispatchEvent(new CustomEvent('shuuchuu:tour-start')));
await page.waitForTimeout(1500);
for (let i = 1; i <= 7; i++) {
    await page.waitForTimeout(900);
    const s = await page.evaluate(() => ({ count: document.querySelector('.ob-card-count')?.textContent, title: document.querySelector('.ob-card-title')?.textContent, spot: Boolean(document.querySelector('.ob-spot')), card: (() => { const r = document.querySelector('.ob-card')?.getBoundingClientRect(); return r && { t: Math.round(r.top), b: Math.round(r.bottom), l: Math.round(r.left), r: Math.round(r.right) }; })(), vh: innerHeight, vw: innerWidth }));
    if (!s.title) { row(`tour step ${i}: card present`, false, 'no card'); break; }
    const inside = s.card && s.card.t >= 0 && s.card.b <= s.vh && s.card.l >= 0 && s.card.r <= s.vw;
    row(`tour ${s.count} "${s.title}": target found on phone (spotlight)`, s.spot, `route ${await hashRoute(page)}`);
    row(`tour ${s.count}: card fully on screen`, inside, JSON.stringify(s.card));
    const mt2 = await measure(page, { within: '.ob-card' });
    row(`tour ${s.count}: card targets >= 44`, mt2.small.length === 0, JSON.stringify(mt2.small.slice(0, 3)));
    if (i === 1 || i === 4 || i === 7) await shotBoth(page, OUT, `tour-${i}`);
    const next = page.locator('.ob-card .ob-btn-primary');
    await next.tap().catch(() => {});
}
await page.waitForTimeout(800);

// ---- SessionEnd overlay
log('\n== SessionEnd');
await page.evaluate(() => { location.hash = '#/'; }); await page.reload(); await page.waitForTimeout(2500);
await page.locator('.mx-tab', { hasText: 'Focus' }).tap(); await page.waitForTimeout(1500);
await page.getByRole('button', { name: /^15m$/ }).tap().catch(() => {});
await page.getByRole('button', { name: /start focus/i }).first().tap().catch(() => {});
await page.waitForTimeout(900);
await page.getByRole('button', { name: /ready to focus/i }).tap().catch(() => {});
await page.waitForTimeout(1500);
// leave /focus without stopping the timer (Android back), then let it finish
await page.goBack(); await page.waitForTimeout(1200);
await page.clock.fastForward(16 * 60 * 1000);
await page.waitForTimeout(2500);
const se = await page.evaluate(() => { const o = document.querySelector('.fx-end-overlay, .fx-end, [class*="fx-end"]'); const r = o?.getBoundingClientRect(); return { found: Boolean(o), cls: o?.className, h: r && Math.round(r.height), route: location.hash }; });
row('session-end overlay appears when a session completes away from /focus', se.found, JSON.stringify(se));
if (se.found) {
    const ms = await measure(page, { within: '[class*="fx-end"]' });
    row('session-end: no overflow, targets >= 44', !ms.overflowX && ms.small.length === 0, JSON.stringify(ms.small.slice(0, 4)));
    await shotBoth(page, OUT, 'session-end');
} else await shotBoth(page, OUT, 'session-end-missing');

const errs = realErrors(errors);
row('no console errors during overlays', errs.length === 0, errs.slice(0, 3).join(' | '));
await browser.close();
log(`Screenshots: ${OUT}`);
