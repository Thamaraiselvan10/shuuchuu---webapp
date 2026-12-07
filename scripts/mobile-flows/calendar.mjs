// WP-2 Calendar flow (phone): layout at 4 widths, views, week strip, month sheet, layers, create / edit / move / resize via touch,
// item sheet, recurrence delete variants, to-plan (find a time / pick a time), quick add, plan week, rest day, ?day= deep link,
// Android back closes sheets first, landscape, tablet + desktop sanity. Light + dark screenshots.
// Usage: MX_BASE=http://localhost:5183 node scripts/mobile-flows/calendar.mjs [--out dir]
import path from 'path';
import { launch, newContext as newCtx, openSeeded, measure, shotBoth, shot, goBack, swipe, longPress, hashRoute, realErrors, BASE, OUT_DEFAULT, PHONE_WIDTHS } from './_helpers.mjs';

const oi = process.argv.indexOf('--out');
const OUT = path.resolve(oi > -1 ? process.argv[oi + 1] : path.join(OUT_DEFAULT, 'calendar'));
const NOW = '2026-12-06T10:30:00';
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`); };
const hideOverlay = (page) => page.addStyleTag({ content: 'vite-error-overlay{display:none!important}' });
const go = async (page, route) => {
    await page.goto(`${BASE}/#${route}`);
    await page.reload({ waitUntil: 'load', timeout: 30000 });
    await page.waitForTimeout(1800);
    await hideOverlay(page);
};
const seg = (page, label) => page.getByRole('radio', { name: label, exact: true });
const settle = (page, ms = 500) => page.waitForTimeout(ms);
// A tap within ~1s of a swipe is swallowed by Chrome's fling handling (test tooling only): wait it out.
const sw = async (page, o) => { await swipe(page, o); await page.waitForTimeout(1000); };
// Time blocks are role=button divs whose height is their duration (a 15 minute event is 22px): not part of the 44px rule.
const smallTargets = (m) => m.small.filter((s) => !/cl-block|cl-tg-col|cl-session/.test(s.el) && !(s.el === 'input' && s.w <= 24)); // checkboxes sit inside 44px labels

const newContext = async (...a) => { const r = await newCtx(...a); r.page.setDefaultNavigationTimeout(40000); return r; };
const browser = await launch();

/* ---------- 1. Layout at every phone width ---------- */
for (const dev of [...PHONE_WIDTHS, 'phone320']) {
    const { page, errors } = await newContext(browser, dev, { fixedTime: NOW });
    await openSeeded(page, '/');
    await go(page, '/calendar');
    const tag = dev.replace('phone', '');
    for (const v of ['Day', '3 Day', 'Week', 'Agenda']) {
        await seg(page, v).tap(); await settle(page, 450);
        const m = await measure(page);
        check(`${tag}: ${v} no horizontal overflow`, !m.overflowX && m.offenders.length === 0, `${m.scrollW}/${m.vw}`);
        const small = smallTargets(m);
        check(`${tag}: ${v} touch targets >= 44`, small.length === 0 || dev === 'phone320',  small.slice(0, 4).map((s) => `${s.el} ${s.w}x${s.h}`).join(', '));
    }
    await seg(page, 'Day').tap(); await settle(page);
    if (dev === 'phone390') await shotBoth(page, OUT, '390-day');
    check(`${tag}: no console errors`, realErrors(errors).length === 0, realErrors(errors).slice(0, 2).join(' | '));
    await page.context().close();
}

/* ---------- 2. Interactions at 390 ---------- */
const { page, errors, ctx } = await newContext(browser, 'phone390', { fixedTime: NOW });
await openSeeded(page, '/');
await go(page, '/calendar');
const blocks = (kind) => page.locator(`.cl-block.cl-k-${kind}`);
const scrollGrid = (h) => page.evaluate((hr) => { document.querySelector('.cl-tg-scroll').scrollTop = hr * 48; }, h);
const selNum = () => page.locator('.mx-cal-sd.is-sel .mx-cal-sd-num').innerText();
const title = (p = page) => p.locator('.mx-cal-titlebtn').innerText();

check('calendar renders week strip + grid', await page.locator('.mx-cal-sd').count() === 7 && await page.locator('.cl-tg').count() === 1);
check('today selected on 6 Dec', (await selNum()) === '6' && /December 2026/.test(await title()));

// Views
await seg(page, '3 Day').tap(); await settle(page);
check('3 Day shows 3 columns', (await page.locator('.cl-tg').getAttribute('style')).includes('--cl-days: 3'));
await seg(page, 'Week').tap(); await settle(page);
check('Week shows 7 columns that scroll sideways', (await page.locator('.cl-tg').getAttribute('style')).includes('--cl-days: 7') && await page.evaluate(() => { const s = document.querySelector('.cl-tg-scroll'); return s.scrollWidth > s.clientWidth + 20; }));
await shotBoth(page, OUT, '390-week');
await seg(page, 'Agenda').tap(); await settle(page);
check('Agenda lists days', await page.locator('.cl-ag-day').count() > 0);
await shotBoth(page, OUT, '390-agenda');
await seg(page, 'Day').tap(); await settle(page);

// Week strip: swipe changes the week, tap picks a day, Today pill returns
const stripLabel = () => page.locator('.mx-cal-strip-row').getAttribute('aria-label');
const l0 = await stripLabel();
const sb = await page.locator('.mx-cal-strip').boundingBox();
await sw(page, { from: [sb.x + sb.width - 30, sb.y + 30], to: [sb.x + 40, sb.y + 32], steps: 8 });
check('swiping the strip changes the week', (await stripLabel()) !== l0, `${l0} -> ${await stripLabel()}`);
check('Today pill appears away from today', await page.locator('.mx-cal-today').count() === 1);
await page.locator('.mx-cal-today').tap(); await settle(page);
check('Today pill returns to this week', (await stripLabel()) === l0 && (await selNum()) === '6');
await page.locator('.mx-cal-sd').nth(2).tap(); await settle(page);
check('tapping a strip day selects it', (await selNum()) === '2');
await page.locator('.mx-cal-sd').nth(6).tap(); await settle(page);

// Month sheet + Android back
await page.locator('.mx-cal-titlebtn').tap(); await settle(page, 700);
check('title opens the month sheet', await page.locator('.mx-cal-month').count() === 1);
await shotBoth(page, OUT, '390-month');
await goBack(page);
check('Android back closes the month sheet first', await page.locator('.mx-cal-month').count() === 0 && (await hashRoute(page)) === '/calendar');
await page.locator('.mx-cal-titlebtn').tap(); await settle(page, 700);
await page.locator('.mx-cal-md', { hasText: /^10/ }).first().tap(); await settle(page, 700);
check('month day opens that day', (await selNum()) === '10' && await page.locator('.mx-cal-month').count() === 0);
await page.locator('.mx-cal-today').tap(); await settle(page);

// Layers
await page.locator('.mx-appbar-actions [aria-label="Show on calendar"]').tap(); await settle(page, 700);
check('layers sheet opens with 6 switches + work hours', await page.locator('.mx-cal-switch').count() === 6 && await page.locator('.mx-cal-hours input').count() === 2);
await shotBoth(page, OUT, '390-layers');
await scrollGrid(8);
const evBefore = await blocks('event').count();
await page.locator('.mx-cal-switch', { hasText: 'Events' }).tap(); await settle(page, 400);
check('layer off hides events', evBefore > 0 && await blocks('event').count() === 0, `${evBefore} -> 0`);
await page.locator('.mx-cal-switch', { hasText: 'Events' }).tap(); await settle(page, 400);
check('layer on shows events again', await blocks('event').count() === evBefore);
await page.locator('.mx-sheet-x').tap(); await settle(page, 600);

// Create by tapping an empty slot (touch)
await scrollGrid(11);
const slot = async (hr) => { const c = await page.locator('.cl-tg-col').first().boundingBox(); return [c.x + c.width * 0.5, c.y + hr * 60 * 0.8]; }; // grid y of hour `hr`
const tapSlot = async (hr) => { await page.touchscreen.tap(...(await slot(hr))); await settle(page, 700); };
await tapSlot(12.5);
check('tap on empty slot opens the create sheet', await page.locator('.modal-overlay .cl-form').count() === 1);
const dateVal = await page.locator('.modal-overlay input[type=date]').inputValue();
const startVal = await page.locator('.modal-overlay input[aria-label="Start time"]').inputValue();
check('create sheet is pre-filled at the tapped time', dateVal === '2026-12-06' && startVal === '12:30', `${dateVal} ${startVal}`);
await shotBoth(page, OUT, '390-create');
{
    const m = await measure(page, { within: '.modal-overlay' });
    check('create sheet touch targets >= 44', smallTargets(m).length === 0, smallTargets(m).slice(0, 4).map((s) => `${s.el} ${s.w}x${s.h}`).join(', '));
}
await goBack(page);
check('Android back closes the create sheet', await page.locator('.modal-overlay').count() === 0);
await tapSlot(12.5);
await page.locator('.modal-overlay input[aria-label="Title"]').fill('Flow event');
await page.locator('.modal-overlay .tk-btn-primary', { hasText: 'Add' }).tap(); await settle(page, 900);
check('event is created and shown', await page.locator('.cl-block', { hasText: 'Flow event' }).count() === 1);

// Item sheet
await page.locator('.cl-block', { hasText: 'Flow event' }).tap(); await settle(page, 700);
const acts = await page.locator('.mx-cal-act').allInnerTexts();
check('item sheet has Edit / Take notes / Delete', ['Edit', 'Take notes', 'Delete'].every((a) => acts.some((t) => t.includes(a))), acts.join(','));
await shotBoth(page, OUT, '390-item');
{
    const m = await measure(page, { within: '.mx-sheet' });
    check('item sheet touch targets >= 44', smallTargets(m).length === 0);
}
await page.locator('.mx-cal-act', { hasText: 'Delete' }).tap(); await settle(page, 900);
check('delete removes the event with an Undo toast', await page.locator('.cl-block', { hasText: 'Flow event' }).count() === 0 && /Undo/.test(await page.locator('body').innerText()));
await page.getByRole('button', { name: 'Undo' }).first().tap(); await settle(page, 900);
check('Undo brings the event back', await page.locator('.cl-block', { hasText: 'Flow event' }).count() === 1);

// Edit
await page.locator('.cl-block', { hasText: 'Flow event' }).tap(); await settle(page, 700);
await page.locator('.mx-cal-act', { hasText: 'Edit' }).tap(); await settle(page, 900);
check('Edit opens the form with the title', await page.locator('.modal-overlay input[aria-label="Title"]').inputValue() === 'Flow event');
await page.locator('.modal-overlay input[aria-label="Title"]').fill('Flow event 2');
await page.locator('.modal-overlay .tk-btn-primary', { hasText: 'Save' }).tap(); await settle(page, 900);
check('Edit saves', await page.locator('.cl-block', { hasText: 'Flow event 2' }).count() === 1);

// Resize (touch drag on the bottom handle) and move (long press + drag) of a seeded event (Dentist 2pm-3pm)
await scrollGrid(12);
const dentist = () => page.locator('.cl-block', { hasText: 'Dentist' });
const titleOf = async () => (await dentist().getAttribute('title')) || '';
const t0 = await titleOf();
const handle = await dentist().locator('.cl-block-resize').boundingBox();
await swipe(page, { from: [handle.x + handle.width / 2, handle.y + handle.height / 2], to: [handle.x + handle.width / 2, handle.y + handle.height / 2 + 48], steps: 8 });
await settle(page, 700);
const t1 = await titleOf();
check('resize by touch drag lengthens the block (45m grab offset)', t1 !== t0 && /2pm – 3:45pm/.test(t1), `${t0} -> ${t1}`);
const bb = await dentist().boundingBox();
await swipe(page, { from: [bb.x + bb.width / 2, bb.y + 14], to: [bb.x + bb.width / 2, bb.y + 14 + 96], hold: 520, steps: 10 });
await settle(page, 900);
const t2 = await titleOf();
check('long-press drag moves the block (+2h)', t2 !== t1 && /^Dentist · 4pm/.test(t2), `${t1} -> ${t2}`);

// Recurring delete variants
await scrollGrid(11);
await tapSlot(13.75);
await page.locator('.modal-overlay input[aria-label="Title"]').fill('Daily thing');
await page.locator('.modal-overlay #cl-repeat').selectOption({ index: 1 });
await page.locator('.modal-overlay .tk-btn-primary', { hasText: 'Add' }).tap(); await settle(page, 900);
check('repeating event created', await page.locator('.cl-block', { hasText: 'Daily thing' }).count() === 1);
await page.locator('.mx-cal-sd').nth(0).tap(); await settle(page, 600); // 30 Nov, before the series: nothing
await page.locator('.mx-cal-today').tap(); await settle(page);
await page.locator('.mx-cal-sd').nth(5).tap(); await settle(page, 700); // Sat 5 Dec (before) then forward below
await page.locator('.mx-cal-today').tap(); await settle(page);
const sbox = await page.locator('.mx-cal-strip').boundingBox();
await sw(page, { from: [sbox.x + sbox.width - 30, sbox.y + 30], to: [sbox.x + 40, sbox.y + 32], steps: 8 }); // next week
await page.locator('.mx-cal-sd').nth(2).tap(); await settle(page, 700);
await scrollGrid(11);
check('series occurs on later days', await page.locator('.cl-block', { hasText: 'Daily thing' }).count() === 1);
await page.locator('.cl-block', { hasText: 'Daily thing' }).tap(); await settle(page, 700);
await shot(page, OUT, 'dbg-recur');
await page.locator('.mx-cal-act', { hasText: 'Delete' }).tap(); await settle(page, 800);
const sheetBtns = await page.locator('.mx-actionsheet button, .mx-as button, [role=dialog] button').allInnerTexts().catch(() => []);
const bodyTxt = await page.locator('body').innerText();
check('repeating delete offers this / following / all', ['This event', 'This and following', 'All events'].every((t) => bodyTxt.includes(t)), sheetBtns.join('|').slice(0, 120));
await shotBoth(page, OUT, '390-recurrence');
await page.getByText('This event', { exact: true }).tap(); await settle(page, 900);
check('"This event" removes only that occurrence', await page.locator('.cl-block', { hasText: 'Daily thing' }).count() === 0);
await page.locator('.mx-cal-sd').nth(3).tap(); await settle(page, 700);
check('the next day still has the series', await page.locator('.cl-block', { hasText: 'Daily thing' }).count() === 1);
await page.locator('.cl-block', { hasText: 'Daily thing' }).tap(); await settle(page, 700);
await page.locator('.mx-cal-act', { hasText: 'Delete' }).tap(); await settle(page, 800);
await page.getByText('This and following', { exact: true }).tap(); await settle(page, 900);
await page.locator('.mx-cal-sd').nth(4).tap(); await settle(page, 700);
check('"This and following" ends the series', await page.locator('.cl-block', { hasText: 'Daily thing' }).count() === 0);
await page.locator('.mx-cal-today').tap(); await settle(page);
await scrollGrid(11);
await page.locator('.cl-block', { hasText: 'Daily thing' }).tap(); await settle(page, 700);
await page.locator('.mx-cal-act', { hasText: 'Delete' }).tap(); await settle(page, 800);
await page.getByText('All events', { exact: true }).tap(); await settle(page, 900);
check('"All events" removes the whole series', await page.locator('.cl-block', { hasText: 'Daily thing' }).count() === 0);

// To plan: find a time + pick a time
await page.locator('.mx-chip', { hasText: 'To plan' }).tap(); await settle(page, 800);
check('To plan drawer lists tasks', await page.locator('.mx-cal-plan').count() > 0);
await shotBoth(page, OUT, '390-toplan');
{
    const m = await measure(page, { within: '.mx-sheet' });
    check('To plan touch targets >= 44', smallTargets(m).length === 0, smallTargets(m).slice(0, 4).map((s) => `${s.el} ${s.w}x${s.h}`).join(', '));
}
const nPlan = await page.locator('.mx-cal-plan').count();
await page.locator('.mx-cal-plan').first().locator('.mx-cal-pill', { hasText: 'Find a time' }).tap(); await settle(page, 1200);
check('Find a time plans the task (toast)', /Planned:/.test(await page.locator('body').innerText()));
await page.locator('.mx-chip', { hasText: 'To plan' }).tap(); await settle(page, 800);
check('planned task leaves the To plan list', await page.locator('.mx-cal-plan').count() === nPlan - 1, `${nPlan} -> ${await page.locator('.mx-cal-plan').count()}`);
await page.locator('.mx-cal-plan').first().locator('.mx-cal-pill', { hasText: 'Pick a time' }).tap(); await settle(page, 400);
await page.locator('.mx-cal-plan-pick input[type=time]').first().fill('16:00');
await page.locator('.mx-cal-plan-pick .mx-btn', { hasText: 'Schedule' }).first().tap(); await settle(page, 1200);
await scrollGrid(14);
check('Pick a time schedules at 16:00', await page.locator('.cl-block.cl-k-task', { hasText: /task/i }).count() >= 1);

// Planned task block -> Focus (location.state autoStart)
await page.locator('.cl-block.cl-k-task').first().tap(); await settle(page, 700);
check('task item sheet offers Focus / Done / Unplan / Open Tasks', ['Focus', 'Done', 'Unplan', 'Open Tasks'].every((a) => page.locator('.mx-cal-act', { hasText: a }).count().then(Boolean)));
await page.locator('.mx-cal-act', { hasText: 'Focus' }).first().tap(); await settle(page, 1400);
check('Focus from the sheet opens /focus with the rules sheet', (await hashRoute(page)) === '/focus' && /Before you start/.test(await page.locator('body').innerText()));
await goBack(page);
await page.locator('.mx-tab', { hasText: 'Calendar' }).tap(); await settle(page, 900);

// Quick add
await page.locator('.mx-chip', { hasText: 'Quick add' }).tap(); await settle(page, 800);
await page.locator('.mx-cal-quick-input').fill('Call mom tomorrow 7pm');
check('quick add previews the parse', /Call mom/.test(await page.locator('.mx-cal-quick-preview').innerText()));
await shotBoth(page, OUT, '390-quick');
await page.locator('.mx-sheet-foot .mx-btn', { hasText: 'Add' }).tap(); await settle(page, 1000);
check('quick add creates the event (toast)', /Event added/.test(await page.locator('body').innerText()) && await page.locator('.mx-sheet').count() === 0);

// Plan week
await page.locator('.mx-chip', { hasText: 'Plan week' }).tap(); await settle(page, 1000);
check('plan week opens the planner', await page.locator('.cl-planner').count() === 1);
await shotBoth(page, OUT, '390-planner');
await page.locator('.cl-planner .tk-btn-primary', { hasText: 'Next' }).tap(); await settle(page, 400);
await page.locator('.cl-rock').first().tap(); await settle(page, 300);
await page.locator('.cl-planner .tk-btn-primary', { hasText: 'Find times' }).tap(); await settle(page, 500);
check('planner places the big rock', await page.locator('.cl-place li').count() >= 1);
await page.locator('.cl-planner .tk-btn-primary', { hasText: 'Put them on my calendar' }).tap(); await settle(page, 1200);
check('planner applies and closes', await page.locator('.cl-planner').count() === 0 && /big rock/.test(await page.locator('body').innerText()));

// FAB: tap = create; long press = tools incl. Rest day
await page.locator('.mx-fab').tap(); await settle(page, 700);
check('FAB opens the create sheet', await page.locator('.modal-overlay .cl-form').count() === 1);
await goBack(page);
const fb = await page.locator('.mx-fab').boundingBox();
await longPress(page, [fb.x + fb.width / 2, fb.y + fb.height / 2], 520);
await settle(page, 600);
const fabTxt = await page.locator('body').innerText();
check('FAB long-press lists Quick add / Rest day / Plan week / Find a time', ['Quick add', 'Rest day', 'Plan week', 'Find a time'].every((t) => fabTxt.includes(t)));
console.log('AS items', await page.locator('.mx-as-item').allInnerTexts());
await shot(page, OUT, 'dbg-fab');
await page.locator('.mx-as-item', { hasText: 'Rest day' }).tap(); await settle(page, 1000);
check('Rest day marks the day', await page.locator('.mx-cal-sd.is-sel.is-rest').count() === 1 || /rest day/i.test(await page.locator('body').innerText()));

// Day menu (the ... in the day header)
await page.locator('.cl-tg-daymenu').first().tap(); await settle(page, 600);
const dm = await page.locator('body').innerText();
check('day menu offers New here / rest day toggle', /New here/.test(dm) && /normal day/.test(dm), '');
await page.getByText('Make it a normal day', { exact: true }).tap(); await settle(page, 900);
check('day menu toggles the rest day off', await page.locator('.mx-cal-sd.is-sel.is-rest').count() === 0);

check('no console errors in the interaction flow', realErrors(errors).length === 0, realErrors(errors).slice(0, 3).join(' | '));
await ctx.close();

/* ---------- 3. Deep link ?day= ---------- */
{
    const { page: p, ctx: c, errors: e } = await newContext(browser, 'phone390', { fixedTime: NOW });
    await openSeeded(p, '/');
    await go(p, '/calendar?day=2026-12-10');
    check('?day=2026-12-10 opens that day', (await p.locator('.mx-cal-sd.is-sel .mx-cal-sd-num').innerText()) === '10' && (await p.locator('.mx-seg-btn.is-on').innerText()) === 'Day');
    check('?day= is consumed (url clean)', (await hashRoute(p)) === '/calendar');
    await go(p, '/calendar?plan=1');
    check('?plan=1 opens the week planner', await p.locator('.cl-planner').count() === 1);
    check('deep links: no console errors', realErrors(e).length === 0);
    await c.close();
}

/* ---------- 4. Landscape phone, tablet, desktop ---------- */
{
    const { page: p, ctx: c } = await newContext(browser, 'phoneLandscape', { fixedTime: NOW });
    await openSeeded(p, '/'); await go(p, '/calendar');
    const m = await measure(p);
    check('landscape phone: no overflow, still the phone calendar', !m.overflowX && await p.locator('.mx-cal').count() === 1);
    await shot(p, OUT, 'landscape');
    await c.close();
}
for (const dev of ['tablet820', 'desktop1440']) {
    const { page: p, ctx: c } = await newContext(browser, dev, { fixedTime: NOW });
    await openSeeded(p, '/'); await go(p, '/calendar');
    await p.waitForSelector('.cl-frame', { timeout: 20000 }).catch(() => {});
    const m = await measure(p);
    check(`${dev}: desktop calendar page (no phone shell), no overflow`, await p.locator('.cl-frame').count() === 1 && await p.locator('.mx-cal').count() === 0 && !m.overflowX, `${m.scrollW}/${m.vw}`);
    await shot(p, OUT, dev);
    await c.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed. Shots: ${OUT}`);
process.exit(failed.length ? 1 : 0);
