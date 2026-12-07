// WP-5 Settings flow (phone). Usage: MX_BASE=http://localhost:5186 node scripts/mobile-flows/settings.mjs [--out dir]
// Every group renders every desktop row (same ids), search, ?group= / ?row= deep links (cold + in-app), switch/segmented/theme,
// reset section + Undo, per-row reset, account row, 44px targets + no overflow at 360/375/390/412, light/dark shots, tablet fallback.
import path from 'path';
import { launch, newContext, openSeeded, go, cold, measure, assertClean, shotBoth, goBack, hashRoute, realErrors, OUT_DEFAULT, PHONE_WIDTHS } from './_wp5-lib.mjs';

const oi = process.argv.indexOf('--out');
const OUT = path.resolve(oi > -1 ? process.argv[oi + 1] : path.join(OUT_DEFAULT, 'settings'));
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`); };
const tolerate = (label, m, n = 0) => { try { assertClean(label, m, { allowSmall: n }); check(label, true); } catch (e) { check(label, false, e.message.slice(0, 500)); } };
const GROUPS = ['general', 'account', 'focus', 'notifications', 'sections', 'keyboard', 'ai', 'data', 'help'];

const browser = await launch();

// ---- Desktop reference: the ids of every row, per group
const desk = await newContext(browser, 'desktop1440');
await openSeeded(desk.page, '/');
await go(desk.page, '/settings', 1500);
const deskIds = {};
const labels = await desk.page.locator('.st-group span').allInnerTexts();
for (let i = 0; i < labels.length; i++) {
    await desk.page.locator('.st-group').nth(i).click(); await desk.page.waitForTimeout(300);
    deskIds[GROUPS[i]] = await desk.page.locator('li.st-row').evaluateAll(els => els.map(e => e.id.replace(/^st-/, '')));
}
const deskTotal = Object.values(deskIds).flat().length;
await desk.ctx.close();
console.log(`desktop: ${deskTotal} rows in ${labels.length} groups`);

// ---- Phone
const { page, errors } = await newContext(browser, 'phone390');
await openSeeded(page, '/');
await go(page, '/settings', 1500);
const route = () => hashRoute(page);

check('root lists every group', (await page.locator('.mx-row[data-group]').count()) === labels.length, `${labels.length}`);
check('profile card present', (await page.locator('body').innerText()).includes('View profile'));
await shotBoth(page, OUT, 'root');
tolerate('root: overflow + targets (390)', await measure(page));

let phoneTotal = 0; let idsOk = true;
for (const g of GROUPS) {
    await page.locator(`.mx-row[data-group="${g}"]`).tap(); await page.waitForTimeout(1100);
    check(`${g}: pushed subpage ?group=${g}`, (await route()) === `/settings?group=${g}` && await page.locator('.mx-tabbar.is-hidden').count() === 1);
    const ids = await page.locator('li.mx-st-row').evaluateAll(els => els.map(e => e.id.replace(/^st-/, '')));
    phoneTotal += ids.length;
    const same = JSON.stringify(ids) === JSON.stringify(deskIds[g]);
    if (!same) idsOk = false;
    check(`${g}: renders all ${deskIds[g].length} registry rows in desktop order`, same, same ? '' : `phone=${ids.join(',')} desktop=${deskIds[g].join(',')}`);
    if (['general', 'focus', 'notifications', 'sections', 'keyboard', 'ai', 'data', 'help', 'account'].includes(g)) await shotBoth(page, OUT, `group-${g}`);
    const m = await measure(page);
    tolerate(`${g}: overflow + targets (390)`, m, g === 'keyboard' ? 0 : 0);
    await goBack(page);
    check(`${g}: back returns to the list`, (await route()) === '/settings');
}
check(`phone row count (${phoneTotal}) equals desktop buildRows count (${deskTotal})`, phoneTotal === deskTotal && idsOk);

// ---- Search
await page.locator('.mx-st-search input').fill('sound'); await page.waitForTimeout(400);
let ids = await page.locator('li.mx-st-row').evaluateAll(els => els.map(e => e.id));
check('search "sound" finds the Sounds + Volume rows', ids.includes('st-sound') && ids.includes('st-volume'), ids.join(','));
await shotBoth(page, OUT, 'search');
await page.locator('.mx-st-search input').fill('backup'); await page.waitForTimeout(400);
ids = await page.locator('li.mx-st-row').evaluateAll(els => els.map(e => e.id));
check('search "backup" finds the data row', ids.includes('st-data'), ids.join(','));
await page.locator('.mx-st-search input').fill('zzzzqq'); await page.waitForTimeout(300);
check('empty search shows a friendly message', (await page.locator('body').innerText()).includes('No setting matches'));
await page.locator('.mx-st-search input').fill('');

// ---- Controls: switch (tap row), segmented theme, saved tick, reset
await page.locator('.mx-row[data-group="general"]').tap(); await page.waitForTimeout(1000);
const soundOn = () => page.locator('#st-sound input[type=checkbox]').isChecked();
const before = await soundOn();
await page.locator('#st-sound').tap(); await page.waitForTimeout(500);
check('tapping a switch row toggles it', (await soundOn()) === !before);
check('"Saved" tick appears beside the row', await page.locator('#st-sound .st-tick').count() === 1);
check('changed row is marked', await page.locator('#st-sound .mx-st-dot').count() === 1);
await page.locator('#st-sound .mx-st-more').tap(); await page.waitForTimeout(450);
check('row "..." offers Reset to default', await page.locator('.mx-as').getByText('Reset to default').count() === 1);
await page.locator('.mx-as').getByText('Reset to default').tap(); await page.waitForTimeout(600);
check('per-row reset restores the default', (await soundOn()) === before);
await page.locator('#st-theme').getByRole('radio', { name: 'Light' }).tap(); await page.waitForTimeout(600);
check('theme Light applies (data-theme)', await page.evaluate(() => document.documentElement.getAttribute('data-theme')) === 'light');
await shotBoth(page, OUT, 'general-light-theme');
check('section bar offers Reset this section', await page.getByRole('button', { name: /reset this section/i }).count() === 1);
await page.getByRole('button', { name: /reset this section/i }).tap(); await page.waitForTimeout(700);
check('reset section returns theme to dark + shows Undo toast', await page.evaluate(() => document.documentElement.getAttribute('data-theme')) === 'dark' && (await page.locator('body').innerText()).includes('Undo'));
await page.getByRole('button', { name: 'Undo' }).tap(); await page.waitForTimeout(600);
check('Undo restores the light theme', await page.evaluate(() => document.documentElement.getAttribute('data-theme')) === 'light');
await page.locator('#st-theme').getByRole('radio', { name: 'Dark' }).tap(); await page.waitForTimeout(400);

// number field + select
await goBack(page);
await page.locator('.mx-row[data-group="focus"]').tap(); await page.waitForTimeout(1000);
await page.locator('#st-focus-len input').fill('40'); await page.waitForTimeout(500);
check('number field edits (focus session 40)', await page.locator('#st-focus-len input').inputValue() === '40');
await page.locator('#st-focus-len input').fill('25');
await goBack(page);

// ---- Account row
await page.locator('.mx-row[data-group="account"]').tap(); await page.waitForTimeout(1000);
const accTxt = await page.locator('#st-account').innerText();
const signIn = page.locator('#st-account').getByRole('button', { name: /sign in/i });
if (await signIn.count()) {
    await signIn.tap(); await page.waitForTimeout(900);
    check('account sheet (sign in) opens as a sheet', await page.locator('.modal-overlay').count() >= 1);
    await shotBoth(page, OUT, 'account-sheet');
    await goBack(page);
    check('back closes the account sheet', await page.locator('.modal-overlay').count() === 0 && (await route()).startsWith('/settings?group=account'));
} else {
    check('account row renders (sign-in unavailable in this browser build)', accTxt.length > 0, accTxt.replace(/\n/g, ' '));
}
await goBack(page);

// ---- Deep links
await cold(page, '/settings?group=focus');
check('cold ?group=focus opens Focus & breaks', (await page.locator('.mx-appbar-title').allInnerTexts()).join('|').includes('Focus & breaks') && await page.locator('#st-focus-len').count() === 1, await route());
await goBack(page).catch(() => {});
await cold(page, '/settings?row=quiet', 600);
const flashSeen = await page.evaluate(() => new Promise((res) => {
    let n = 0; const t = setInterval(() => { if (document.querySelector('#st-quiet.is-flash')) { clearInterval(t); res(true); } if (++n > 40) { clearInterval(t); res(false); } }, 50);
}));
check('cold ?row=quiet opens Notifications, scrolls to + flashes the row', (await route()) === '/settings?group=notifications' && flashSeen, await route());
await go(page, '/settings', 800);
await go(page, '/settings?row=shortcuts', 1500);
check('in-app ?row=shortcuts lands in Keyboard', (await route()) === '/settings?group=keyboard' && await page.locator('#st-shortcuts').count() === 1, await route());
await go(page, '/settings?group=nope', 900);
check('unknown ?group= falls back to the list', await page.locator('.mx-row[data-group]').count() === labels.length);

check('no console errors', realErrors(errors).length === 0, realErrors(errors).slice(0, 3).join(' | '));
await page.context().close();

// ---- Widths
for (const dev of PHONE_WIDTHS) {
    const c = await newContext(browser, dev);
    await openSeeded(c.page, '/');
    await go(c.page, '/settings', 1400);
    tolerate(`${dev}: root overflow + targets`, await measure(c.page));
    for (const g of GROUPS) {
        await go(c.page, `/settings?group=${g}`, 700);
        tolerate(`${dev}: ${g} overflow + targets`, await measure(c.page));
    }
    check(`${dev}: no console errors`, realErrors(c.errors).length === 0, realErrors(c.errors).slice(0, 2).join(' | '));
    await c.ctx.close();
}

// ---- Tablet (desktop page + touch CSS) still works
const t = await newContext(browser, 'tablet820');
await openSeeded(t.page, '/');
await go(t.page, '/settings', 3000);
check('tablet: settings renders', await t.page.locator('li.st-row').count() > 5);
const tm = await measure(t.page);
check('tablet: no horizontal overflow', !tm.overflowX, tm.overflowX ? `${tm.scrollW}>${tm.vw}` : '');
await shotBoth(t.page, OUT, 'tablet');
check('tablet: no console errors', realErrors(t.errors).length === 0, realErrors(t.errors).slice(0, 2).join(' | '));
await t.ctx.close();

await browser.close();
const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed. Screenshots: ${OUT}`);
process.exit(failed.length ? 1 : 0);
