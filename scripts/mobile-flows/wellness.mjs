// WP-3 Wellness flow (phone + tablet fallback): check-in, suggestion, practice player, deep links, evening routine, settings, library, reader.
// Usage: MX_BASE=http://localhost:5184 node scripts/mobile-flows/wellness.mjs [--out dir]
import path from 'path';
import { goBack, launch, newContext, openApp, measure, shotBoth, hashRoute, realErrors, OUT_DEFAULT, PHONE_WIDTHS } from './_helpers.mjs';

const oi = process.argv.indexOf('--out');
const OUT = path.resolve(oi > -1 ? process.argv[oi + 1] : path.join(OUT_DEFAULT, 'wellness'));
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`); };
const wait = (page, ms = 350) => page.waitForTimeout(ms);
const back = async (page) => { await goBack(page); await wait(page, 1300); };

async function fresh(browser, device, route = '/wellness') {
    const c = await newContext(browser, device);
    // A fresh page opened straight on the deep link (a hash change inside a loaded app is not a real entry point).
    try { await openApp(c.page, route, { wait: 2500 }); } catch { await c.page.waitForTimeout(2500); }
    return c;
}
const audit = async (page, label) => {
    const m = await measure(page);
    check(`${label}: no horizontal overflow`, !m.overflowX && m.offenders.length === 0, JSON.stringify(m.offenders.slice(0, 2)));
    check(`${label}: touch targets >= 44`, m.small.length === 0, JSON.stringify(m.small.slice(0, 4)));
};
const browser = await launch();

{
    const { page, errors } = await fresh(browser, 'phone390');
    await page.waitForSelector('.wl-tool', { timeout: 8000 }).catch(() => {});
    check('wellness screen renders', await page.locator('.mx-wl-checkin').count() === 1 && await page.locator('.wl-tool').count() >= 6, `${await page.locator('.wl-tool').count()} tools`);
    await audit(page, 'practices');
    await shotBoth(page, OUT, 'practices');

    // check-in
    check('no suggestion before check-in', await page.locator('.mx-wl-start').count() === 0);
    await page.getByRole('radio', { name: /low|tired/i }).first().tap(); await wait(page);
    await page.getByRole('radio').nth(3).tap(); await wait(page);
    check('check-in suggests a practice', await page.locator('.mx-wl-start').count() === 1);
    await shotBoth(page, OUT, 'checkin');
    await page.locator('.mx-wl-start').tap(); await wait(page, 700);
    check('Start opens the player', await page.locator('.wl-player').count() === 1);
    await shotBoth(page, OUT, 'player');
    await back(page);
    check('Back closes the player first', await page.locator('.wl-player').count() === 0 && (await hashRoute(page)) === '/wellness');
    await page.locator('.wl-tool').first().tap(); await wait(page, 600);
    check('toolkit tile opens player', await page.locator('.wl-player').count() === 1);
    await page.getByRole('button', { name: 'Close', exact: true }).tap(); await wait(page, 500);
    check('Close button closes the player', await page.locator('.wl-player').count() === 0);

    // settings
    const bsw = page.getByRole('switch', { name: 'Break reminders' });
    const before = await bsw.getAttribute('aria-checked');
    await bsw.scrollIntoViewIfNeeded(); await bsw.tap(); await wait(page);
    check('break switch toggles', (await bsw.getAttribute('aria-checked')) !== before);
    await bsw.tap(); await wait(page);
    const wsw = page.getByRole('switch', { name: 'Wind-down' });
    const wb = await wsw.getAttribute('aria-checked');
    await wsw.tap(); await wait(page);
    check('wind-down switch toggles', (await wsw.getAttribute('aria-checked')) !== wb);
    await shotBoth(page, OUT, 'settings');

    // evening routine
    await page.getByText('Evening routine now').scrollIntoViewIfNeeded();
    await page.getByText('Evening routine now').tap(); await wait(page, 700);
    check('evening routine opens', await page.locator('.mx-sheet, .modal-overlay, [role=dialog]').count() >= 1);
    await shotBoth(page, OUT, 'evening');
    await back(page);
    check('Back closes the routine', await page.locator('.mx-sheet:visible').count() === 0 && (await hashRoute(page)) === '/wellness');

    // library
    await page.getByRole('radio', { name: 'Read' }).or(page.getByRole('button', { name: 'Read', exact: true })).first().tap(); await wait(page, 500);
    check('Read tab shows articles', await page.locator('.mx-wl-article').count() >= 3);
    await audit(page, 'library');
    await shotBoth(page, OUT, 'library');
    await page.locator('.mx-wl-search input').fill('sleep'); await wait(page);
    const nS = await page.locator('.mx-wl-article').count();
    check('search filters', nS >= 1 && nS < 40, `${nS}`);
    await page.locator('button[aria-label="Clear search"]').tap(); await wait(page);
    const mark = page.locator('.mx-wl-mark').first();
    await mark.tap(); await wait(page);
    check('bookmark toggles', (await mark.getAttribute('aria-pressed')) === 'true');
    await page.locator('.mx-wl-article-main').first().tap(); await wait(page, 800);
    check('reader opens', /article=/.test(await hashRoute(page)) && await page.locator('.wl-reader, .mx-wl-readerscreen').count() >= 1);
    await audit(page, 'reader');
    await shotBoth(page, OUT, 'reader');
    await back(page);
    await wait(page, 600);
    check('Back returns to library', (await hashRoute(page)) === '/wellness' && await page.locator('.mx-wl-article').count() >= 3, `${await hashRoute(page)} ${await page.locator('.mx-wl-article').count()}`);
    check('no console errors', realErrors(errors).length === 0, realErrors(errors)[0] || '');
    await page.context().close();
}

// deep links
for (const [q, sel, label] of [['?practice=eyes', '.wl-player', '?practice='], ['?winddown=1', '.mx-sheet, [role=dialog]', '?winddown=']]) {
    const { page } = await fresh(browser, 'phone390', `/wellness${q}`);
    await wait(page, 600);
    check(`${label} deep link opens`, await page.locator(sel).count() >= 1);
    check(`${label} param consumed`, (await hashRoute(page)) === '/wellness', await hashRoute(page));
    await page.context().close();
}

// widths
for (const d of PHONE_WIDTHS) {
    const { page, errors } = await fresh(browser, d);
    await audit(page, `${d} practices`);
    await page.getByRole('radio', { name: 'Read' }).or(page.getByRole('button', { name: 'Read', exact: true })).first().tap(); await wait(page, 500);
    await audit(page, `${d} library`);
    await shotBoth(page, OUT, `${d}-library`);
    check(`${d}: no console errors`, realErrors(errors).length === 0, realErrors(errors)[0] || '');
    await page.context().close();
}

// tablet fallback
{
    const { page, errors } = await fresh(browser, 'tablet820');
    check('tablet: desktop page renders', await page.locator('main, .layout-main, body').count() >= 1 && (await page.locator('body').innerText()).length > 100);
    const m = await measure(page);
    check('tablet: no overflow', !m.overflowX, JSON.stringify(m.offenders.slice(0, 2)));
    await shotBoth(page, OUT, 'tablet');
    check('tablet: no console errors', realErrors(errors).length === 0, realErrors(errors)[0] || '');
    await page.context().close();
}

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) { console.log('FAILED:\n' + failed.map((f) => ` - ${f.name}`).join('\n')); process.exit(1); }
