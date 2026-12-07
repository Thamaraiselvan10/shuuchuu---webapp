// WP-5 Extensions flow (phone). Usage: MX_BASE=http://localhost:5186 node scripts/mobile-flows/extensions.mjs [--out dir]
// Cards, interest toggle (persists), detail sheet + back, add an idea, swipe-to-delete with Undo, 44px targets, overflow, light/dark.
import path from 'path';
import { launch, newContext, openSeeded, go, measure, assertClean, shotBoth, goBack, hashRoute, swipe, centre, realErrors, OUT_DEFAULT, PHONE_WIDTHS } from './_wp5-lib.mjs';

const oi = process.argv.indexOf('--out');
const OUT = path.resolve(oi > -1 ? process.argv[oi + 1] : path.join(OUT_DEFAULT, 'extensions'));
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`); };
const tolerate = (label, m, n = 0) => { try { assertClean(label, m, { allowSmall: n }); check(label, true); } catch (e) { check(label, false, e.message.slice(0, 500)); } };

const browser = await launch();
const { page, errors } = await newContext(browser, 'phone390');
await openSeeded(page, '/');
await go(page, '/extensions', 1500);

const total = await page.locator('.ex-card').count();
check('every extension card renders', total >= 6, `${total}`);
await shotBoth(page, OUT, 'top');
tolerate('overflow + targets (390)', await measure(page));

// interest toggle persists across reload
const sw = page.locator('.ex-card .ex-use').first();
await sw.tap(); await page.waitForTimeout(500);
check('"I\'d use this" toggles', await sw.getAttribute('aria-checked') === 'true');
check('hero counts interest', (await page.locator('.ex-hero-count').innerText()).includes("You'd use 1"));
await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1800);
check('interest survives a reload', await page.locator('.ex-card .ex-use').first().getAttribute('aria-checked') === 'true');

// detail sheet
await page.locator('.ex-card .ex-see').first().tap(); await page.waitForTimeout(800);
check('"See what it adds" opens the detail as a sheet', await page.locator('.modal-overlay .ex-sheet').count() === 1);
await shotBoth(page, OUT, 'detail');
tolerate('detail sheet: targets', await measure(page, { within: '.modal-overlay' }));
await goBack(page);
check('back closes the detail sheet first', await page.locator('.modal-overlay').count() === 0 && (await hashRoute(page)) === '/extensions');

// idea box
await page.locator('.ex-ask-form input').scrollIntoViewIfNeeded();
await page.locator('.ex-ask-form input').fill('A plant care log');
await page.locator('.ex-ask-form button[type=submit]').tap(); await page.waitForTimeout(600);
check('idea saved and listed', (await page.locator('.ex-ideas').innerText()).includes('A plant care log'));
await page.locator('.ex-ask-form input').fill('Second idea'); await page.keyboard.press('Enter'); await page.waitForTimeout(500);
check('second idea added (Enter submits)', await page.locator('.ex-ideas li').count() === 2);
await shotBoth(page, OUT, 'ideas');
tolerate('ideas: overflow + targets', await measure(page));

// swipe delete + Undo
const row = page.locator('.ex-ideas li').first();
const box = await row.boundingBox();
await swipe(page, { from: [box.x + box.width - 20, box.y + box.height / 2], to: [box.x + 10, box.y + box.height / 2], steps: 14 });
await page.waitForTimeout(700);
check('swipe-left removes the idea and offers Undo', await page.locator('.ex-ideas li').count() === 1 && (await page.locator('body').innerText()).includes('Undo'));
await page.getByRole('button', { name: 'Undo' }).tap(); await page.waitForTimeout(700);
check('Undo puts the idea back', await page.locator('.ex-ideas li').count() === 2);
// button alternative (no gesture required)
await page.getByRole('button', { name: /Remove idea: Second idea/ }).tap(); await page.waitForTimeout(600);
check('trash button removes an idea without a gesture', await page.locator('.ex-ideas li').count() === 1);
await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1800);
check('ideas persist across reload', await page.locator('.ex-ideas li').count() === 1);

check('no console errors', realErrors(errors).length === 0, realErrors(errors).slice(0, 3).join(' | '));
await page.context().close();

for (const dev of PHONE_WIDTHS) {
    const c = await newContext(browser, dev);
    await openSeeded(c.page, '/');
    await go(c.page, '/extensions', 1400);
    tolerate(`${dev}: overflow + targets`, await measure(c.page));
    await c.page.locator('.ex-ask').scrollIntoViewIfNeeded();
    tolerate(`${dev}: idea box overflow + targets`, await measure(c.page));
    check(`${dev}: no console errors`, realErrors(c.errors).length === 0, realErrors(c.errors).slice(0, 2).join(' | '));
    await c.ctx.close();
}

const t = await newContext(browser, 'tablet820');
await openSeeded(t.page, '/');
await go(t.page, '/extensions', 1600);
check('tablet: extensions renders', await t.page.locator('.ex-card').count() >= 6);
const tm = await measure(t.page);
check('tablet: no horizontal overflow', !tm.overflowX);
await shotBoth(t.page, OUT, 'tablet');
check('tablet: no console errors', realErrors(t.errors).length === 0);
await t.ctx.close();

await browser.close();
const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed. Screenshots: ${OUT}`);
process.exit(failed.length ? 1 : 0);
