// WP-0 shell flow: tabs, More tiles, palette, sheets, modals, Android back, rotate/resize, overflow, light/dark shots.
// Usage: MX_BASE=http://localhost:5181 node scripts/mobile-flows/shell.mjs [--out dir]
import path from 'path';
import { launch, newContext, openSeeded, openApp, measure, assertClean, shotBoth, goBack, hashRoute, realErrors, OUT_DEFAULT, PHONE_WIDTHS } from './_helpers.mjs';

const oi = process.argv.indexOf('--out');
const OUT = path.resolve(oi > -1 ? process.argv[oi + 1] : path.join(OUT_DEFAULT, 'shell'));
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`); };

const browser = await launch();
const { page, errors } = await newContext(browser, 'phone390');
await openSeeded(page, '/');
const tab = (t) => page.locator('.mx-tab', { hasText: t }).first();
const route = async () => `${await hashRoute(page)}`;

for (const t of ['Tasks', 'Focus', 'Calendar', 'More', 'Today']) {
    await tab(t).tap(); await page.waitForTimeout(700);
    const r = await route();
    check(`tab ${t} navigates`, await page.locator('.mx-tab.is-on', { hasText: t }).count() === 1, r);
    const m = await measure(page, { within: '.mx-tabbar' });
    check(`tab bar targets >= 44 (${t})`, m.small.length === 0);
}
await tab('More').tap(); await page.waitForTimeout(600);
await shotBoth(page, OUT, 'more');
for (const label of ['Goals', 'Habits', 'Notes', 'Diary', 'Wellness', 'Momentum', 'Extensions']) {
    await page.locator('.mx-tile', { hasText: label }).first().tap(); await page.waitForTimeout(900);
    check(`More > ${label} opens with back arrow`, await page.locator('.mx-appbar-back').count() >= 1, await route());
    // Some desktop pages open an intro modal on first visit (Habits): back closes it first, then the screen.
    if (await page.locator('.modal-overlay').count()) { await goBack(page); check(`${label}: back closed its intro modal first`, await page.locator('.modal-overlay').count() === 0 && (await route()) !== '/?more=1'); }
    await goBack(page);
    check(`back from ${label} returns to More`, await page.locator('.mx-tile', { hasText: 'Goals' }).count() === 1);
}

// Palette closes with back before navigating anywhere
await tab('Tasks').tap(); await page.waitForTimeout(600);
const before = await route();
await page.locator('[data-tour="search"]').first().tap(); await page.waitForTimeout(600);
check('palette opens', await page.locator('.hd-cp').count() === 1);
await shotBoth(page, OUT, 'palette');
await goBack(page);
check('back closes palette first', await page.locator('.hd-cp').count() === 0 && (await route()) === before);

// Sheet (notifications) closes with back
await tab('More').tap(); await page.waitForTimeout(500);
await page.locator('.mx-row', { hasText: 'Notifications' }).first().tap(); await page.waitForTimeout(600);
check('notification sheet opens', await page.locator('.mx-sheet').count() === 1);
await shotBoth(page, OUT, 'sheet');
await goBack(page);
await page.waitForTimeout(400);
check('back closes sheet first', await page.locator('.mx-sheet').count() === 0 && await page.locator('.mx-tile').count() > 0);
const idx = () => page.evaluate(() => history.state?.idx);
const idx0 = await idx();
await page.locator('.mx-row', { hasText: 'Notifications' }).first().tap(); await page.waitForTimeout(600);
check('opening a sheet adds one history entry', (await idx()) === idx0 + 1);
await page.locator('.mx-sheet-x').tap(); await page.waitForTimeout(700);
check('sheet X closes and pops its history entry', await page.locator('.mx-sheet').count() === 0 && (await idx()) === idx0);

// Legacy modal as sheet + back
await openApp(page, '/tasks');
await page.getByRole('button', { name: /new task/i }).first().tap(); await page.waitForTimeout(700);
check('modal opens as sheet', await page.locator('.modal-overlay .modal-content').count() === 1);
await shotBoth(page, OUT, 'modal');
await goBack(page);
check('back closes modal first', await page.locator('.modal-overlay').count() === 0 && (await route()).startsWith('/tasks'));

// overflow at 320 + the phone widths
for (const dev of ['phone320', ...PHONE_WIDTHS]) {
    const c = await newContext(browser, dev);
    await openSeeded(c.page, '/');
    await c.page.locator('.mx-tab', { hasText: 'More' }).tap(); await c.page.waitForTimeout(600);
    const m = await measure(c.page);
    check(`no overflow on More at ${dev}`, !m.overflowX && m.offenders.length === 0, JSON.stringify(m.offenders.slice(0, 2)));
    await c.ctx.close();
}

// rotate to landscape stays phone; resize to tablet switches shell; back to phone
await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(500);
check('landscape stays phone', await page.evaluate(() => document.body.dataset.device) === 'phone');
await page.setViewportSize({ width: 820, height: 1180 }); await page.waitForTimeout(800);
check('820 wide is tablet (desktop layout)', await page.evaluate(() => document.body.dataset.device) === 'tablet' && await page.locator('.layout').count() === 1);
await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(800);
check('back to 390 is phone shell', await page.locator('.mx-root').count() === 1);

const errs = realErrors(errors);
check('no console errors', errs.length === 0, errs.slice(0, 2).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed. Screenshots: ${OUT}`);
process.exit(failed.length ? 1 : 0);
