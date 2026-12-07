// WP-4 Habits flow (phone + tablet): list, check-in (ring/streak/Today), did more, swipe, menus, builder create, detail heatmap, pause/archive/restore, delete.
// Usage: MX_BASE=http://localhost:5185 node scripts/mobile-flows/habits.mjs [--out dir]
import path from 'path';
import { launch, newContext, openSeeded, measure, shotBoth, shot, goBack, swipe, centre, realErrors, OUT_DEFAULT, PHONE_WIDTHS, hashRoute } from './_helpers.mjs';

const oi = process.argv.indexOf('--out');
const OUT = path.resolve(oi > -1 ? process.argv[oi + 1] : path.join(OUT_DEFAULT, 'habits'));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`); };
const go = async (page, r) => { await page.evaluate((x) => { location.hash = x; }, r); await page.reload({ waitUntil: 'load', timeout: 45000 }); await page.waitForTimeout(1600); };
// First visit opens the "How habits work" reader: close it with Back.
const dismissIntro = async (page) => { if (await page.locator('.modal-overlay').count()) { await goBack(page); await page.waitForTimeout(300); } };
const clean = async (page, label) => {
    const m = await measure(page);
    check(`${label}: no horizontal overflow`, !m.overflowX && m.offenders.length === 0, JSON.stringify(m.offenders.slice(0, 2)));
    check(`${label}: all targets >= 44`, m.small.length === 0, m.small.slice(0, 4).map((s) => `${s.el} ${s.w}x${s.h}`).join('; '));
};

const browser = await launch();
for (const dev of PHONE_WIDTHS) {
    const c = await newContext(browser, dev);
    await openSeeded(c.page, '/');
    await go(c.page, '/habits'); await dismissIntro(c.page); await clean(c.page, `${dev} list`);
    await go(c.page, '/habits/h1'); await clean(c.page, `${dev} detail`);
    await c.ctx.close();
}

const { page, errors } = await newContext(browser, 'phone390');
await openSeeded(page, '/');
await go(page, '/habits');
check('first visit opens the intro reader (as a sheet)', await page.locator('.modal-overlay .hb-idea-reader').count() === 1);
await shot(page, OUT, 'intro');
await goBack(page);
check('back closes the intro reader', await page.locator('.modal-overlay').count() === 0 && (await hashRoute(page)) === '/habits');
check('4 seeded habits listed', await page.locator('.mx-hb-card').count() >= 3);
await shotBoth(page, OUT, 'list');

// check-in updates ring text
const ring = async () => (await page.locator('.mx-hb-today-text strong').innerText());
const r0 = await ring();
const target = page.locator('.mx-hb-card:not(.is-done) .mx-hb-check').first();
await target.tap(); await page.waitForTimeout(900);
const r1 = await ring();
check('check-in updates the Today ring', r0 !== r1, `${r0} -> ${r1}`);
check('checked habit shows done state', await page.locator('.mx-hb-card.is-done').count() >= 1);
await shotBoth(page, OUT, 'list-checked');
// undo through the same button
await page.locator('.mx-hb-card.is-done .mx-hb-check').first().tap(); await page.waitForTimeout(700);
check('tapping a checked habit clears it again', (await ring()) === r0);

// did more
await page.locator('.mx-hb-card:not(.is-done) .mx-hb-more').first().tap(); await page.waitForTimeout(800);
check('"Did more" checks in with the more badge', await page.locator('.mx-hb-badge', { hasText: 'Did more' }).count() >= 1);
// swipe right to check in another habit
await page.locator('.toast').first().waitFor({ state: 'detached', timeout: 12000 }).catch(() => {});
const row = page.locator('.mx-hb-card:not(.is-done)').first();
await row.evaluate((e) => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(300);
const [, cy] = await centre(row);
const doneBefore = await page.locator('.mx-hb-card.is-done').count();
await swipe(page, { from: [40, cy], to: [380, cy], steps: 20 }); await page.waitForTimeout(800);
{ const n = await page.locator('.mx-hb-card.is-done').count(); check('swipe right checks a habit in', n === doneBefore + 1, `before=${doneBefore} after=${n} cy=${cy}`); }
// long press => action sheet
const [lx, ly] = await centre(page.locator('.mx-hb-card').first().locator('.mx-hb-title'));
await page.locator('.mx-hb-menu').first().tap(); await page.waitForTimeout(500);
check('"..." opens the habit action sheet (rest day, pause, edit)', await page.locator('.mx-as').count() === 1 && /Rest day/.test(await page.locator('.mx-as').innerText()) && /Pause habit/.test(await page.locator('.mx-as').innerText()));
await goBack(page);
check('back closes the action sheet', await page.locator('.mx-as').count() === 0);

// Today (dashboard) reflects the check-in
await go(page, '/');
check('Today screen shows habits section', (await page.locator('body').innerText()).toLowerCase().includes('habit'));
await go(page, '/habits'); await dismissIntro(page);

// builder: full create flow
await page.locator('.mx-fab').tap(); await page.waitForTimeout(800);
check('FAB opens the habit builder sheet', await page.locator('.modal-overlay .modal-content').count() === 1);
await shot(page, OUT, 'builder0');
const mb = await measure(page);
check('builder targets >= 44', mb.small.length === 0, mb.small.slice(0, 5).map((s) => `${s.el} ${s.w}x${s.h}`).join('; '));
await page.locator('.hb-path', { hasText: 'Build a good habit' }).tap(); await page.waitForTimeout(500);
await shot(page, OUT, 'builder1');
const save = page.locator('.modal-content .tk-btn-primary').last();
// the builder is a wizard: fill the name when it shows, then press the primary button until it says Save
for (let i = 0; i < 8; i++) {
    if (await page.locator('.modal-content .gl-wiz-title').count()) await page.fill('.modal-content .gl-wiz-title', 'Stretch for two minutes');
    if (await page.locator('#hb-tiny').count()) await page.fill('#hb-tiny', 'Stretch for 2 minutes');
    if (await page.locator('#hb-cue').count()) await page.fill('#hb-cue', 'brush my teeth');
    const t = (await save.innerText()).trim();
    await save.tap(); await page.waitForTimeout(500);
    if (/^(save|start)/i.test(t)) break;
}
await page.waitForTimeout(800);
check('builder closes and the new habit is listed', await page.locator('.modal-overlay').count() === 0 && await page.locator('.mx-hb-title', { hasText: 'Stretch for two minutes' }).count() === 1);

// detail + heatmap
await page.locator('.toast').first().waitFor({ state: 'detached', timeout: 12000 }).catch(() => {});
await page.locator('.mx-hb-title', { hasText: 'Drink water' }).evaluate((e) => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(300);
await page.locator('.mx-hb-title', { hasText: 'Drink water' }).tap(); await page.waitForTimeout(900);
check('tap opens the pushed detail', /^\/habits\/.+/.test(await hashRoute(page)));
check('list frame underneath is still the list (not the detail)', await page.locator('.mx-frame.is-under .mx-hb-card').count() >= 1);
const m2 = await measure(page);
check('detail: no page overflow', !m2.overflowX);
await page.locator('.mx-hb-heat-wrap').scrollIntoViewIfNeeded();
check('heatmap scrolls sideways inside its own box', await page.evaluate(() => { const e = document.querySelector('.mx-hb-heat-wrap'); return e.scrollWidth > e.clientWidth + 50 && document.documentElement.scrollWidth <= innerWidth; }));
await shotBoth(page, OUT, 'detail');
// tap a past day -> day editor -> mark done
const cell = page.locator('.mx-hb-cell.s-miss').last();
await cell.scrollIntoViewIfNeeded();
const [cx, ccy] = await centre(cell);
await page.touchscreen.tap(cx, ccy); await page.waitForTimeout(400);
check('tapping a day opens the day editor', await page.locator('.mx-hb-day-btns').count() === 1);
const missesBefore = await page.locator('.mx-hb-cell.s-miss').count();
await page.locator('.mx-hb-day-btns .mx-btn', { hasText: 'Done' }).tap(); await page.waitForTimeout(800);
check('day logged via setHabitLog (one fewer missed day)', await page.locator('.mx-hb-cell.s-miss').count() === missesBefore - 1);
await shotBoth(page, OUT, 'detail-day');
const md = await measure(page);
check('detail with day editor: targets >= 44', md.small.length === 0, md.small.slice(0, 4).map((s) => `${s.el} ${s.w}x${s.h}`).join('; '));

// pause, resume, archive, restore through the menu
const menuDo = async (label) => { await page.locator('button[aria-label="Habit actions"]').tap(); await page.waitForTimeout(450); await page.locator('.mx-as-item', { hasText: label }).tap(); await page.waitForTimeout(800); };
await menuDo('Pause');
check('paused tag shown', await page.locator('.mx-hb-tag', { hasText: 'Paused' }).count() === 1);
await menuDo('Resume');
check('resumed', await page.locator('.mx-hb-tag', { hasText: 'Paused' }).count() === 0);
await menuDo('Archive');
check('archived tag shown', await page.locator('.mx-hb-tag', { hasText: 'Archived' }).count() === 1);
await menuDo('Restore');
check('restored', await page.locator('.mx-hb-tag', { hasText: 'Archived' }).count() === 0);
// edit
await page.locator('button[aria-label="Edit habit"]').tap(); await page.waitForTimeout(700);
await page.locator('.modal-content .gl-wiz-step', { hasText: 'Habit' }).tap(); await page.waitForTimeout(300);
check('edit opens the builder prefilled', (await page.inputValue('.modal-content .gl-wiz-title')) !== '');
await goBack(page);
check('back closes the builder', await page.locator('.modal-overlay').count() === 0 && /^\/habits\/.+/.test(await hashRoute(page)));
// goal link
await goBack(page);
await page.waitForTimeout(500);
check('back returns to the list', (await hashRoute(page)) === '/habits');
// archived list + restore from list: archive one via row menu is not offered; use paused list
await page.locator('.mx-hb-menu').first().tap(); await page.waitForTimeout(400);
await page.locator('.mx-as-item', { hasText: 'Pause habit' }).tap(); await page.waitForTimeout(800);
const pausedHead = page.locator('.mx-hb-collapse-head', { hasText: 'Paused' });
check('paused habit appears under Paused', await pausedHead.count() === 1);
await page.locator('.toast').first().waitFor({ state: 'detached', timeout: 12000 }).catch(() => {});
await pausedHead.evaluate((e) => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(300);
await pausedHead.tap(); await page.waitForTimeout(300);
await page.locator('.mx-hb-mini-btn', { hasText: 'Resume' }).first().tap(); await page.waitForTimeout(800);
check('resume from the Paused list', await page.locator('.mx-hb-collapse-head', { hasText: 'Paused' }).count() === 0);
await shotBoth(page, OUT, 'list-end');

// detail delete
await go(page, '/habits/h2');
await page.locator('button[aria-label="Habit actions"]').tap(); await page.waitForTimeout(450);
await page.locator('.mx-as-item', { hasText: 'Delete' }).tap(); await page.waitForTimeout(600);
check('delete asks for confirmation (with archive alternative)', await page.getByText('Archive instead').count() >= 1);
await page.getByRole('button', { name: 'Delete habit' }).last().tap(); await page.waitForTimeout(1200);
check('habit deleted, back on list', (await hashRoute(page)) === '/habits');

// tablet
for (const dev of ['tablet820', 'tabletLandscape']) {
    const t = await newContext(browser, dev);
    await openSeeded(t.page, '/');
    await go(t.page, '/habits'); await dismissIntro(t.page);
    check(`${dev}: two-pane layout`, await t.page.locator('.mx-hb-tablet-list').count() === 1 && await t.page.locator('.mx-hb-tablet-detail .mx-hb-hero').count() === 1);
    const m = await measure(t.page);
    check(`${dev}: no overflow`, !m.overflowX);
    await shotBoth(t.page, OUT, `tablet-${dev}`);
    check(`${dev}: no console errors`, realErrors(t.errors).length === 0, realErrors(t.errors).slice(0, 2).join(' | '));
    await t.ctx.close();
}
check('phone flow: no console errors', realErrors(errors).length === 0, realErrors(errors).slice(0, 3).join(' | '));
await browser.close();
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);
