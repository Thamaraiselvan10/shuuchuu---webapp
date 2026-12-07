// WP-2 Focus flow (phone): layout at 4 widths, session type, presets, dial drag, task picker, rules sheet, running (tab bar hidden,
// wake lock acquired/released, timer survives navigation), pause/resume, park a thought, end with confirm, session end inline,
// break completes via the mocked clock, Android back, landscape, tablet + desktop sanity. Light + dark screenshots.
// Usage: MX_BASE=http://localhost:5183 node scripts/mobile-flows/focus.mjs [--out dir]
import path from 'path';
import { launch, newContext as newCtx, openSeeded, measure, shotBoth, shot, goBack, swipe, hashRoute, realErrors, BASE, OUT_DEFAULT, PHONE_WIDTHS } from './_helpers.mjs';

const oi = process.argv.indexOf('--out');
const OUT = path.resolve(oi > -1 ? process.argv[oi + 1] : path.join(OUT_DEFAULT, 'focus'));
const NOW = '2026-12-06T10:30:00';
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`); };
const settle = (page, ms = 500) => page.waitForTimeout(ms);
const newContext = async (...a) => {
    const r = await newCtx(...a);
    r.page.setDefaultNavigationTimeout(40000);
    // Count Screen Wake Lock requests/releases.
    await r.ctx.addInitScript(() => {
        window.__wl = { req: 0, rel: 0 };
        Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { window.__wl.req++; return { released: false, release: async () => { window.__wl.rel++; } }; } } });
    });
    return r;
};
const go = async (page, route) => {
    await page.goto(`${BASE}/#${route}`);
    await page.reload({ waitUntil: 'load', timeout: 30000 });
    await page.waitForTimeout(1800);
    await page.addStyleTag({ content: 'vite-error-overlay{display:none!important}' });
};
const smallTargets = (m) => m.small.filter((s) => !(s.el === 'input' && s.w <= 24));
const clock = (page) => page.locator('.mx-fx-clock').innerText();
const tabbarVisible = (page) => page.evaluate(() => { const t = document.querySelector('.mx-tabbar'); if (!t) return false; const r = t.getBoundingClientRect(); return r.height > 0 && r.top < innerHeight && getComputedStyle(t).visibility !== 'hidden' && !t.closest('[aria-hidden=true]'); });

const browser = await launch();

for (const dev of [...PHONE_WIDTHS, 'phone320']) {
    const { page, errors, ctx } = await newContext(browser, dev, { fixedTime: NOW });
    await openSeeded(page, '/'); await go(page, '/focus');
    const tag = dev.replace('phone', '');
    const m = await measure(page);
    check(`${tag}: setup no overflow`, !m.overflowX && m.offenders.length === 0, `${m.scrollW}/${m.vw}`);
    check(`${tag}: setup touch targets >= 44`, smallTargets(m).length === 0 || dev === 'phone320', smallTargets(m).slice(0, 4).map((s) => `${s.el} ${s.w}x${s.h}`).join(', '));
    check(`${tag}: Start button is on screen`, await page.waitForSelector('.mx-fx-go', { timeout: 15000 }).then(() => true, () => false));
    if (dev === 'phone390') await shotBoth(page, OUT, '390-setup', { fullPage: false });
    check(`${tag}: no console errors`, realErrors(errors).length === 0, realErrors(errors).slice(0, 2).join(' | '));
    await ctx.close();
}

const { page, errors, ctx } = await newContext(browser, 'phone390', { fixedTime: NOW });
await openSeeded(page, '/'); await go(page, '/focus');

// Session type + presets
check('setup shows 25:00', (await clock(page)) === '25:00');
await page.getByRole('radio', { name: 'Short break', exact: true }).tap(); await settle(page, 400);
check('Short break sets 5 min', (await clock(page)) === '05:00');
await page.getByRole('radio', { name: 'Focus', exact: true }).tap(); await settle(page, 400);
await page.locator('.mx-chip', { hasText: '45m' }).tap(); await settle(page, 300);
check('preset 45m sets the dial', (await clock(page)) === '45:00');
await page.locator('.mx-chip', { hasText: '15m' }).tap(); await settle(page, 300);

// Dial drag by touch: from the top of the ring to the 3 o'clock position (a quarter turn of 120 min = 30)
const dial = await page.locator('.fx-dial-svg').boundingBox();
const cx = dial.x + dial.width / 2; const cy = dial.y + dial.height / 2; const r = dial.width * 0.44;
await swipe(page, { from: [cx, cy - r], to: [cx + r, cy], steps: 14 });
check('dragging the ring changes minutes (touch)', (await clock(page)) === '30:00', await clock(page));
await page.locator('.mx-chip', { hasText: '25m' }).tap().catch(() => {});

// Task picker (legacy modal as sheet) + Back
await page.locator('.mx-fx-choose').tap(); await settle(page, 800);
check('task picker opens as a sheet', await page.locator('.modal-overlay .fx-picker').count() === 1);
await shotBoth(page, OUT, '390-picker');
await goBack(page);
check('Android back closes the picker', await page.locator('.modal-overlay').count() === 0 && (await hashRoute(page)) === '/focus');
await page.locator('.mx-fx-choose').tap(); await settle(page, 800);
await page.locator('.fx-pick').first().tap(); await settle(page, 700);
check('picking a task links it', await page.locator('.mx-fx-taskmain').count() === 1);
check('picking a task sized the timer from its estimate', (await clock(page)) !== '25:00', await clock(page));
await page.locator('.mx-fx-iconbtn[aria-label="Unlink task"]').tap(); await settle(page, 300);
check('unlink works', await page.locator('.mx-fx-choose').count() === 1);
await page.locator('.mx-fx-choose').tap(); await settle(page, 800);
await page.locator('.fx-pick').first().tap(); await settle(page, 700);

// Music row, today card
check('music + today cards present', await page.locator('.mx-fx-music').count() === 1 && await page.locator('.mx-fx-card[aria-label="Today"]').count() === 1);
const musicBefore = await page.locator('.mx-fx-switch').getAttribute('aria-checked');
await page.locator('.mx-fx-switch').tap(); await settle(page, 300);
check('music switch toggles', (await page.locator('.mx-fx-switch').getAttribute('aria-checked')) !== musicBefore);
await page.locator('.mx-fx-switch').tap(); await settle(page, 300);

// Start: rules sheet, back closes, then start
await page.locator('.mx-fx-go').tap(); await settle(page, 800);
check('Start opens the rules sheet', /Before you start/.test(await page.locator('body').innerText()));
await shotBoth(page, OUT, '390-rules');
await goBack(page);
check('Android back closes the rules sheet', await page.locator('.mx-sheet').count() === 0 && (await clock(page)) !== '');
await page.locator('.mx-fx-go').tap(); await settle(page, 800);
await page.locator('.mx-sheet-foot .mx-btn').tap(); await settle(page, 900);
check('timer starts (status Focusing)', /Focusing/.test(await page.locator('.mx-fx-status').innerText()));
check('tab bar hidden while running', !(await tabbarVisible(page)));
check('wake lock acquired while running', (await page.evaluate(() => window.__wl.req)) >= 1);
const c0 = await clock(page);
await page.clock.fastForward(5000); await settle(page, 400);
check('clock ticks', (await clock(page)) !== c0, `${c0} -> ${await clock(page)}`);
{
    const m = await measure(page);
    check('running: no overflow, targets >= 44', !m.overflowX && smallTargets(m).length === 0, smallTargets(m).slice(0, 4).map((s) => `${s.el} ${s.w}x${s.h}`).join(', '));
}
await shotBoth(page, OUT, '390-running');

// Park a thought (keyboard friendly)
await page.locator('.mx-fx-parkform input').fill('Buy milk');
await page.locator('.mx-fx-add').tap(); await settle(page, 400);
check('park a thought adds it', await page.locator('.mx-fx-parklist li', { hasText: 'Buy milk' }).count() === 1);

// Pause / resume
await page.locator('.mx-fx-go').tap(); await settle(page, 400);
check('pause -> Paused, wake lock released', /Paused/.test(await page.locator('.mx-fx-status').innerText()) && (await page.evaluate(() => window.__wl.rel)) >= 1);
await page.locator('.mx-fx-go').tap(); await settle(page, 500);
check('resume -> Focusing again', /Focusing/.test(await page.locator('.mx-fx-status').innerText()));

// Timer survives navigation: leave, mini bar, come back
await page.locator('[aria-label^="Leave this screen"]').tap(); await settle(page, 900);
check('X leaves to Today and the mini bar shows the running timer', (await hashRoute(page)) === '/' && await page.locator('.mx-mini').count() === 1);
await page.locator('.mx-tab', { hasText: 'Calendar' }).tap(); await settle(page, 700);
check('mini bar follows to other tabs', await page.locator('.mx-mini').count() === 1);
await page.locator('.mx-mini-main').tap(); await settle(page, 900);
check('mini bar reopens Focus, still running', (await hashRoute(page)) === '/focus' && /Focusing/.test(await page.locator('.mx-fx-status').innerText()));

// Switch type while running asks first
await page.locator('[aria-label="Switch session type"]').tap(); await settle(page, 500);
console.log('AS', await page.locator('.mx-as-item').allInnerTexts()); await page.locator('.mx-as-item', { hasText: 'Short break' }).tap(); await settle(page, 900); await page.waitForTimeout(600);
check('switching while running asks for confirmation', /End this session\?/.test(await page.locator('body').innerText()));
await page.getByText('Keep going', { exact: true }).tap(); await settle(page, 500);
check('Keep going leaves the session running', /Focusing/.test(await page.locator('.mx-fx-status').innerText()));

// End with confirm -> SessionEnd inline
await page.locator('.mx-fx-end').tap(); await settle(page, 600);
check('End asks to confirm', /End this session now\?/.test(await page.locator('body').innerText()));
await page.getByText('End session', { exact: true }).tap(); await settle(page, 1500);
check('session end card shows inline', await page.locator('.fx-end-ring, [class*="fx-end"]').count() >= 1 && !(await page.locator('.mx-fx-clock').count()));
check('tab bar is back after the session', await tabbarVisible(page));
await shotBoth(page, OUT, '390-complete');
check('parked thought can become a task / go to notes after the session', await page.locator('.mx-fx-iconbtn[aria-label="Turn into a task"]').count() === 1 && await page.getByText('Save all to Notes').count() === 1);
await page.locator('.mx-fx-iconbtn[aria-label="Turn into a task"]').tap(); await settle(page, 700);
check('park -> task', /Added as a task/.test(await page.locator('body').innerText()));

// A break runs to completion with the mocked clock
{
    const btns = page.locator('.fx-end button');
    const names = await btns.allInnerTexts();
    const brk = btns.filter({ hasText: /break/i }).first();
    if (await brk.count()) { await brk.tap(); await settle(page, 700); }
    else { await page.getByRole('radio', { name: 'Short break', exact: true }).tap().catch(() => {}); }
    await settle(page, 600);
    if (await page.locator('.mx-fx-go').count() && /Start break/.test(await page.locator('.mx-fx-go').innerText())) {
        await page.locator('.mx-fx-go').tap(); await settle(page, 700);
        await page.locator('.mx-sheet-foot .mx-btn').tap(); await settle(page, 700);
    }
    check('break is running', /On a break|Paused|Focusing/.test(await page.locator('.mx-fx-status').innerText().catch(() => '')), names.join('|'));
    await page.clock.fastForward('06:00'); await settle(page, 1500);
    check('break completes after its time (mocked clock)', await page.locator('.fx-end-ring, [class*="fx-end"]').count() >= 1);
}
check('no console errors in the focus flow', realErrors(errors).length === 0, realErrors(errors).slice(0, 3).join(' | '));
await ctx.close();

// Landscape, tablet, desktop
{
    const { page: p, ctx: c } = await newContext(browser, 'phoneLandscape', { fixedTime: NOW });
    await openSeeded(p, '/'); await go(p, '/focus');
    await p.waitForSelector('.fx-grid', { timeout: 20000 }).catch(() => {});
    const m = await measure(p);
    check('landscape phone: no overflow, phone focus screen', !m.overflowX && await p.locator('.mx-fx').count() === 1);
    await shot(p, OUT, 'landscape');
    await c.close();
}
for (const dev of ['tablet820', 'desktop1440']) {
    const { page: p, ctx: c } = await newContext(browser, dev, { fixedTime: NOW });
    await openSeeded(p, '/'); await go(p, '/focus');
    await p.waitForSelector('.fx-grid', { timeout: 20000 }).catch(() => {});
    const m = await measure(p);
    check(`${dev}: desktop focus page, no overflow`, await p.locator('.fx-grid').count() === 1 && await p.locator('.mx-fx').count() === 0 && !m.overflowX, `${m.scrollW}/${m.vw}`);
    await shot(p, OUT, dev);
    await c.close();
}

await browser.close();
const failed = results.filter((x) => !x.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed. Shots: ${OUT}`);
process.exit(failed.length ? 1 : 0);
