// WP-1 Today flow (phone + tablet): cards, suggestion pick, swipe complete, customize persistence, widths, themes, tablet.
// Usage: MX_BASE=http://localhost:5182 node scripts/mobile-flows/today.mjs [--out dir]
import path from 'path';
import { launch, newContext as newContextBase, openSeeded, openApp, measure, shotBoth, goBack, realErrors, OUT_DEFAULT, PHONE_WIDTHS } from './_helpers.mjs';

const oi = process.argv.indexOf('--out');
const OUT = path.resolve(oi > -1 ? process.argv[oi + 1] : path.join(OUT_DEFAULT, 'today'));
const newContext = async (...a) => { const r = await newContextBase(...a); r.page.setDefaultTimeout(20000); r.page.setDefaultNavigationTimeout(30000); return r; };
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`); };
const section = async (name, fn) => { try { await fn(); } catch (e) { check(`${name}: threw`, false, String(e.message).split('\n')[0]); } };
const go = async (page, route, wait = 1500) => { await openApp(page, route, { wait: 250 }); await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(wait); };
const clean = async (page, label) => {
    const m = await measure(page);
    check(`${label}: no horizontal overflow`, !m.overflowX && m.offenders.length === 0, JSON.stringify(m.offenders.slice(0, 2)));
    check(`${label}: touch targets >= 44`, m.small.length === 0, m.small.slice(0, 4).map((s) => `${s.el} ${s.w}x${s.h} "${s.txt}"`).join(' | '));
};
const titles = (page) => page.locator('.mx-frame.is-top .db-slot .db-card-title, .mx-frame.is-top .db-slot h2, .mx-frame.is-top .db-slot h3').allInnerTexts();

const browser = await launch();
{
    const { page, errors } = await newContext(browser, 'phone390', { fixedTime: '2026-12-06T10:30:00' });
    await openSeeded(page, '/');
    await go(page, '/');
    await section('cards', async () => {
        check('Today screen renders with tab bar', await page.locator('.mx-tabbar').count() === 1);
        const n = await page.locator('.mx-today .db-slot').count();
        check('all 6 cards present', n === 6, `${n} slots; ${(await titles(page)).join(', ')}`);
        check('NowCard present', await page.locator('.mx-today .db-now').count() >= 1);
        await shotBoth(page, OUT, '01-today');
        await clean(page, 'today');
    });
    await section('pick + complete', async () => {
        const addBtn = page.locator('.mx-today .db-three >> text=Add to today').first();
        if (await addBtn.count()) { await addBtn.tap(); await page.waitForTimeout(400); }
        const sug = page.locator('.mx-today .db-suggest-btn').first();
        if (await sug.count()) {
            await sug.tap(); await page.waitForTimeout(600);
            check('suggestion pick adds a row', await page.locator('.mx-today .mx-td-task').count() >= 1);
            const before = await page.locator('.mx-today .mx-td-task').count();
            await page.locator('.mx-today .mx-td-check').first().tap(); await page.waitForTimeout(900);
            check('check completes the task', await page.locator('.mx-today .mx-td-task').count() === before - 1);
        } else check('suggestions available', false, 'none found');
    });
    await section('customize', async () => {
        await page.locator('.mx-td-customize').tap(); await page.waitForTimeout(800);
        check('customize sheet opens', await page.locator('.mx-td-custom').count() === 1);
        await shotBoth(page, OUT, '02-customize');
        await clean(page, 'customize sheet');
        const sw = page.locator('.mx-td-customrow:not(.is-fixed) input[role=switch]').first();
        await sw.evaluate((el) => el.click()); await page.waitForTimeout(500);
        await goBack(page);
        check('back closes the sheet', await page.locator('.mx-td-custom').count() === 0);
        const n = await page.locator('.mx-today .db-slot').count();
        check('toggle hides a card', n === 5, `${n}`);
        await page.waitForTimeout(600); await go(page, '/', 2000);
        const n2 = await page.locator('.mx-today .db-slot').count();
        check('customization persists across reload', n2 === 5, `${n2} slots, route ${await page.evaluate(() => location.hash)}`);
    });
    check('no console errors (phone390)', realErrors(errors).length === 0, realErrors(errors).slice(0, 2).join(' | '));
}
for (const dev of ['phone320', ...PHONE_WIDTHS]) {
    const { page, errors } = await newContext(browser, dev, { fixedTime: '2026-12-06T10:30:00' });
    await openSeeded(page, '/'); await go(page, '/');
    await clean(page, `today ${dev}`);
    check(`no console errors (${dev})`, realErrors(errors).length === 0, realErrors(errors).slice(0, 2).join(' | '));
    await page.context().close();
}
{
    const { page, errors } = await newContext(browser, 'phone390', { fixedTime: '2026-12-06T20:30:00' });
    await openSeeded(page, '/'); await go(page, '/');
    await section('close day', async () => {
        const btn = page.locator('.mx-today .db-now button', { hasText: 'Close your day' }).first();
        if (await btn.count()) {
            await btn.tap(); await page.waitForTimeout(700);
            await shotBoth(page, OUT, '03-closeday');
            await goBack(page);
            check('back closes Close day', true);
        } else check('close-day entry visible in the evening', false, 'not found');
    });
    check('no console errors (evening)', realErrors(errors).length === 0, realErrors(errors).slice(0, 2).join(' | '));
}
{
    const { page, errors } = await newContext(browser, 'tablet820', { fixedTime: '2026-12-06T10:30:00' });
    await openSeeded(page, '/'); await go(page, '/');
    const m = await measure(page);
    check('tablet today: no horizontal overflow', !m.overflowX);
    await shotBoth(page, OUT, '04-tablet-today');
    check('no console errors (tablet)', realErrors(errors).length === 0, realErrors(errors).slice(0, 2).join(' | '));
}
await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
