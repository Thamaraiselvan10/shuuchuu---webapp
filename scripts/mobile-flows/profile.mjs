// WP-4 Profile flow (phone): identity, edit sheet (save, back), year strip (tap day -> calendar), stats, widths, light/dark.
// Usage: MX_BASE=http://localhost:5185 node scripts/mobile-flows/profile.mjs [--out dir]
import path from 'path';
import { launch, newContext, openSeeded, measure, shotBoth, shot, goBack, centre, realErrors, OUT_DEFAULT, PHONE_WIDTHS, hashRoute } from './_helpers.mjs';

const oi = process.argv.indexOf('--out');
const OUT = path.resolve(oi > -1 ? process.argv[oi + 1] : path.join(OUT_DEFAULT, 'profile'));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`); };
const go = async (page, r) => { await page.evaluate((x) => { location.hash = x; }, r); await page.reload({ waitUntil: 'load', timeout: 45000 }); await page.waitForTimeout(1600); };
const clean = async (page, label, within) => {
    const m = await measure(page, within ? { within } : {});
    check(`${label}: no horizontal overflow`, !m.overflowX && m.offenders.length === 0, JSON.stringify(m.offenders.slice(0, 2)));
    check(`${label}: all targets >= 44`, m.small.length === 0, m.small.slice(0, 4).map((s) => `${s.el} ${s.w}x${s.h}`).join('; '));
};

const browser = await launch();
for (const dev of PHONE_WIDTHS) {
    const c = await newContext(browser, dev);
    await openSeeded(c.page, '/');
    await go(c.page, '/profile'); await clean(c.page, `${dev} profile`);
    await c.ctx.close();
}
const { page, errors } = await newContext(browser, 'phone390');
await openSeeded(page, '/');
await go(page, '/profile');
check('identity hero, year, story, why and friends sections render', await page.locator('.mx-pf-hero').count() === 1 && await page.locator('.mx-pf-year').count() === 1 && await page.locator('.pf-story').count() === 1 && await page.locator('.pf-why').count() === 1 && await page.locator('.pf-soon').count() === 1);
check('year strip scrolls inside its box, page does not', await page.evaluate(() => { const e = document.querySelector('.mx-pf-year-scroll'); return e.scrollWidth > e.clientWidth + 100 && document.documentElement.scrollWidth <= innerWidth; }));
await shotBoth(page, OUT, 'profile');

// tap a day with activity -> info + open in calendar
const hit = page.locator('.mx-pf-year-hit');
const box = await hit.boundingBox();
await page.touchscreen.tap(box.x + box.width - 12, box.y + 20); await page.waitForTimeout(400);
check('tapping a day shows its summary', await page.locator('.mx-pf-day-text').count() === 1);
await shot(page, OUT, 'year-day');
await page.locator('.mx-pf-day .mx-btn', { hasText: 'Open day' }).tap(); await page.waitForTimeout(1000);
check('"Open day" goes to /calendar?day=', /^\/calendar\?day=\d{4}-\d{2}-\d{2}/.test(await hashRoute(page)), await hashRoute(page));
await goBack(page);
check('back returns to profile', (await hashRoute(page)) === '/profile');

// edit profile sheet
await page.locator('.mx-pf-hero-actions .mx-btn-primary').tap(); await page.waitForTimeout(700);
check('Edit opens the edit sheet', await page.locator('.pf-sheet').count() === 1);
const ms = await measure(page, { within: '.pf-sheet' });
check('edit sheet targets >= 44', ms.small.length === 0, ms.small.slice(0, 5).map((s) => `${s.el} ${s.w}x${s.h}`).join('; '));
await shotBoth(page, OUT, 'edit-sheet');
await page.fill('#pf-name', 'Ana'); await page.fill('#pf-about', 'Small steps, big views'); await page.fill('#pf-why', 'To feel calm');
await page.fill('.pf-value-add input', 'Curiosity'); await page.keyboard.press('Enter');
check('live preview: hero shows the draft name', (await page.locator('.mx-pf-name').innerText()) === 'Ana');
await goBack(page);
check('Android back closes the sheet without saving', await page.locator('.pf-sheet').count() === 0 && (await page.locator('.mx-pf-name').innerText()).includes('Tell Shuuchuu'));
await page.locator('.mx-pf-hero-actions .mx-btn-primary').tap(); await page.waitForTimeout(600);
await page.fill('#pf-name', 'Ana'); await page.fill('#pf-about', 'Small steps, big views'); await page.fill('#pf-why', 'To feel calm');
await page.getByRole('button', { name: 'Save profile' }).tap(); await page.waitForTimeout(900);
check('saved profile shows name, bio and why', (await page.locator('.mx-pf-name').innerText()) === 'Ana' && (await page.locator('.mx-pf-about').innerText()).includes('big views') && (await page.locator('.pf-why').innerText()).includes('feel calm'));
await shotBoth(page, OUT, 'profile-filled');
await page.reload({ waitUntil: 'load', timeout: 45000 }); await page.waitForTimeout(1500);
check('profile persists after reload', (await page.locator('.mx-pf-name').innerText()) === 'Ana');
await clean(page, 'profile filled');
// settings button
await page.locator('.mx-pf-hero-actions .mx-btn-ghost').tap(); await page.waitForTimeout(900);
check('Settings button navigates to /settings', (await hashRoute(page)).startsWith('/settings'));
check('no console errors', realErrors(errors).length === 0, realErrors(errors).slice(0, 3).join(' | '));
await browser.close();
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);
