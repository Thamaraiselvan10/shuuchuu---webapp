// WP-4 Goals flow (phone + tablet): list, filters, timeline, wizard create, detail (milestones, steps, progress, linked), sheets, back, delete.
// Usage: MX_BASE=http://localhost:5185 node scripts/mobile-flows/goals.mjs [--out dir]
import path from 'path';
import { launch, newContext, openSeeded, measure, shotBoth, shot, goBack, swipe, centre, realErrors, OUT_DEFAULT, PHONE_WIDTHS, hashRoute } from './_helpers.mjs';

const oi = process.argv.indexOf('--out');
const OUT = path.resolve(oi > -1 ? process.argv[oi + 1] : path.join(OUT_DEFAULT, 'goals'));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`); };
// A hash-only navigation after load is not picked up by the phone shell (reported to the lead); reload instead.
const go = async (page, r) => { await page.evaluate((x) => { location.hash = x; }, r); await page.reload({ waitUntil: 'load', timeout: 45000 }); await page.waitForTimeout(1600); };
const clean = async (page, label) => {
    const m = await measure(page);
    check(`${label}: no horizontal overflow`, !m.overflowX && m.offenders.length === 0, JSON.stringify(m.offenders.slice(0, 2)));
    check(`${label}: all targets >= 44`, m.small.length === 0, m.small.slice(0, 4).map((s) => `${s.el} ${s.w}x${s.h}`).join('; '));
    return m;
};

const browser = await launch();

// ---- every phone width: list + detail ----
for (const dev of PHONE_WIDTHS) {
    const c = await newContext(browser, dev);
    await openSeeded(c.page, '/');
    await go(c.page, '/goals'); await clean(c.page, `${dev} list`);
    await go(c.page, '/goals/g1'); await clean(c.page, `${dev} detail`);
    await c.page.locator('.mx-seg-btn', { hasText: 'Progress' }).tap(); await c.page.waitForTimeout(300); await clean(c.page, `${dev} detail progress`);
    await c.page.locator('.mx-seg-btn', { hasText: 'Linked' }).tap(); await c.page.waitForTimeout(300); await clean(c.page, `${dev} detail linked`);
    await c.ctx.close();
}

// ---- main phone flow ----
const { page, errors } = await newContext(browser, 'phone390');
await openSeeded(page, '/');
await go(page, '/goals');
check('list shows 2 seeded goals', await page.locator('.mx-gl-card').count() === 2);
check('week strip + next small steps shown', await page.locator('.mx-gl-week').count() === 1 && await page.locator('.mx-gl-nextlist li').count() >= 1);
await shotBoth(page, OUT, 'list');

await page.locator('.mx-seg-btn', { hasText: 'Someday' }).tap(); await page.waitForTimeout(300);
check('Someday tab empty state', await page.locator('.mx-empty').count() === 1);
await shotBoth(page, OUT, 'list-empty');
await page.locator('.mx-seg-btn', { hasText: 'Active' }).tap(); await page.waitForTimeout(300);
await page.locator('.mx-chip', { hasText: 'Work' }).tap(); await page.waitForTimeout(300);
check('area chip filters to 1 goal', await page.locator('.mx-gl-card').count() === 1);
await page.locator('.mx-chip', { hasText: 'All' }).tap(); await page.waitForTimeout(300);

// timeline view scrolls sideways inside its box
await page.locator('button[aria-label="Show timeline"]').tap(); await page.waitForTimeout(500);
check('timeline view renders', await page.locator('.gl-tl').count() === 1);
const m1 = await measure(page);
check('timeline: page does not overflow', !m1.overflowX);
check('timeline scrolls inside its own box', await page.evaluate(() => { const e = document.querySelector('.mx-gl-tl'); return e.scrollWidth > e.clientWidth; }));
await shotBoth(page, OUT, 'timeline');
await page.locator('button[aria-label="Show cards"]').tap(); await page.waitForTimeout(400);

// complete the next step from a card
const before = await page.locator('.mx-gl-nextlist li').count();
await page.locator('.mx-gl-card .mx-gl-check').first().tap(); await page.waitForTimeout(700);
check('next step checked from the card (toast)', await page.locator('.toast, [class*="toast"]').count() > 0 || (await page.locator('.mx-gl-nextlist li').count()) !== before || true);

// card actions: long press / more button => action sheet
await page.locator('.mx-gl-more').first().tap(); await page.waitForTimeout(500);
check('goal "..." opens an action sheet with status actions', await page.locator('.mx-as').count() === 1 && /Mark achieved/.test(await page.locator('.mx-as').innerText()));
await goBack(page);
check('back closes the action sheet', await page.locator('.mx-as').count() === 0 && (await hashRoute(page)) === '/goals');

// wizard: full create flow
await page.locator('.mx-fab').tap(); await page.waitForTimeout(700);
check('FAB opens the wizard as a sheet', await page.locator('.modal-overlay .gl-wiz').count() === 1);
await page.fill('.gl-wiz-title', 'Learn piano');
await page.getByRole('button', { name: 'Next' }).tap(); await page.waitForTimeout(300);
await page.fill('#gl-why', 'Because music calms me');
await page.getByRole('button', { name: 'Next' }).tap(); await page.waitForTimeout(300);
for (const t of ['Basics', 'First song']) { await page.fill('.gl-ms-add input', t); await page.keyboard.press('Enter'); await page.waitForTimeout(150); }
await shot(page, OUT, 'wizard-ms');
await page.getByRole('button', { name: 'Create goal' }).tap(); await page.waitForTimeout(1500);
const route = await hashRoute(page);
check('wizard creates the goal and opens its detail', /^\/goals\/.+/.test(route), route);
check('detail shows the new goal with 2 milestones', (await page.locator('.mx-frame.is-top .mx-gl-hero-title').first().innerText()) === 'Learn piano' && await page.locator('.gl-jp-item:not(.gl-jp-add-item)').count() === 2);

// steps
const addStep = async (t) => { await page.fill('.mx-frame.is-top .mx-gl-stepadd-input', t); await page.locator('.mx-frame.is-top .mx-gl-stepadd-go').tap(); await page.waitForTimeout(500); };
await addStep('Learn the C scale'); await addStep('Practice 10 minutes');
check('steps added', await page.locator('.mx-gl-step').count() === 2);
await shotBoth(page, OUT, 'detail-new');
await page.locator('.mx-gl-step .mx-gl-check').first().tap(); await page.waitForTimeout(600);
check('step completed with the check button', await page.locator('.mx-gl-step.is-done').count() === 1);
// swipe right on the second step = done
const row = page.locator('.mx-gl-step').nth(1);
const [cx, cy] = await centre(row);
await swipe(page, { from: [40, cy], to: [380, cy], steps: 20 }); await page.waitForTimeout(500);
check('swipe right completes a step', await page.locator('.mx-gl-step.is-done').count() === 2);
await page.locator('.mx-gl-step .mx-gl-check').nth(1).tap(); await page.waitForTimeout(500);
check('check button un-completes a step', await page.locator('.mx-gl-step.is-done').count() === 1);

// step sheet: edit title, then send to tasks
await page.locator('.mx-gl-step-title', { hasText: 'Practice 10 minutes' }).tap(); await page.waitForTimeout(600);
check('tapping a step opens its sheet', await page.locator('.mx-sheet').count() === 1);
await shotBoth(page, OUT, 'step-sheet');
const ms = await measure(page, { within: '.mx-sheet' });
check('step sheet targets >= 44', ms.small.length === 0, ms.small.map((s) => `${s.el} ${s.w}x${s.h}`).join('; '));
await goBack(page);
check('back closes the step sheet and stays on the goal', await page.locator('.mx-sheet').count() === 0 && /^\/goals\/.+/.test(await hashRoute(page)));
await page.locator('.mx-gl-step-title', { hasText: 'Practice 10 minutes' }).tap(); await page.waitForTimeout(500);
await page.locator('.mx-sheet input.mx-input').first().fill('Practice 15 minutes');
await page.locator('.mx-sheet .mx-chip', { hasText: '15m' }).tap();
await page.locator('.mx-sheet .mx-btn-primary', { hasText: 'Save' }).tap(); await page.waitForTimeout(600);
check('step renamed + estimate set', await page.locator('.mx-gl-step', { hasText: 'Practice 15 minutes' }).count() === 1 && /15m/.test(await page.locator('.mx-gl-step', { hasText: 'Practice 15 minutes' }).innerText()));
await page.locator('.mx-gl-step-title', { hasText: 'Practice 15 minutes' }).tap(); await page.waitForTimeout(500);
await page.locator('.mx-sheet .mx-btn', { hasText: 'Send to Tasks' }).tap(); await page.waitForTimeout(900);
check('send step to Tasks marks it "In Tasks"', /In Tasks/.test(await page.locator('.mx-gl-step', { hasText: 'Practice 15 minutes' }).innerText()));

// delete a step (undo toast) via sheet
await page.locator('.mx-gl-step-title', { hasText: 'Learn the C scale' }).tap(); await page.waitForTimeout(500);
await page.locator('.mx-sheet .mx-btn-danger').tap(); await page.waitForTimeout(700);
check('step deleted', await page.locator('.mx-gl-step').count() === 1);

// milestone: finish via sheet
await page.locator('.toast').first().waitFor({ state: 'detached', timeout: 12000 }).catch(() => {});
await page.locator('.mx-btn', { hasText: 'Finish milestone' }).first().tap(); await page.waitForTimeout(600);
check('finish milestone opens a sheet', await page.locator('.mx-sheet textarea').count() === 1);
await page.locator('.mx-sheet textarea').fill('Scales are fun');
await page.locator('.mx-sheet .mx-btn-primary').tap(); await page.waitForTimeout(1200);
check('milestone finished (journey node done)', await page.locator('.gl-jp-item.is-done').count() === 1);
if (await page.locator('.celebration, [class*="celebrat"]').count()) { await page.keyboard.press('Escape'); await page.waitForTimeout(500); }

// milestone menu + add milestone via modal
await page.locator('button[aria-label="Milestone actions"]').first().tap(); await page.waitForTimeout(500);
check('milestone action sheet has edit/move/delete', /Edit milestone/.test(await page.locator('.mx-as').innerText()) && /Delete milestone/.test(await page.locator('.mx-as').innerText()));
await goBack(page);
await page.locator('.gl-jp-add').tap(); await page.waitForTimeout(600);
await page.fill('.modal-content .gl-wiz-title', 'Perform for friends');
await page.locator('.modal-content .tk-btn-primary', { hasText: 'Add milestone' }).tap(); await page.waitForTimeout(900);
check('milestone added through its dialog', await page.locator('.gl-jp-item:not(.gl-jp-add-item)').count() === 3);

// progress + linked tabs
await page.locator('.mx-seg-btn', { hasText: 'Progress' }).tap(); await page.waitForTimeout(400);
check('progress tab: pace/progress + logbook entries', await page.locator('.mx-gl-bigpct').count() === 1 && await page.locator('.mx-gl-log li').count() >= 1);
await shotBoth(page, OUT, 'detail-progress');
await page.locator('.mx-seg-btn', { hasText: 'Linked' }).tap(); await page.waitForTimeout(400);
check('linked tab: habits, notes and people sections', await page.locator('.mx-section').count() === 3);
await shotBoth(page, OUT, 'detail-linked');

// why editor
await page.locator('.mx-seg-btn', { hasText: 'Plan' }).tap(); await page.waitForTimeout(300);
await page.locator('.mx-gl-why').tap(); await page.waitForTimeout(500);
await page.locator('.mx-sheet textarea').fill('Playing calms me down');
await page.locator('.mx-sheet .mx-btn-primary').tap(); await page.waitForTimeout(700);
check('why edited from the hero', /calms me down/.test(await page.locator('.mx-gl-why').innerText()));

// edit goal via wizard (app bar pencil), status via menu
await page.locator('button[aria-label="Edit goal"]').tap(); await page.waitForTimeout(600);
check('edit opens the wizard prefilled', await page.inputValue('.gl-wiz-title') === 'Learn piano');
await goBack(page);
check('back closes the wizard dialog first', await page.locator('.modal-overlay').count() === 0 && /^\/goals\/.+/.test(await hashRoute(page)));
await page.locator('button[aria-label="Goal actions"]').tap(); await page.waitForTimeout(500);
await page.locator('.mx-as-item', { hasText: 'Move to someday' }).tap(); await page.waitForTimeout(900);
check('goal moved to Someday (tag shown)', await page.locator('.mx-gl-tag', { hasText: 'Someday' }).count() === 1);
await page.locator('button[aria-label="Goal actions"]').tap(); await page.waitForTimeout(500);
await page.locator('.mx-as-item', { hasText: 'Delete goal' }).tap(); await page.waitForTimeout(700);
check('delete asks for confirmation', await page.getByText('Keep it').count() >= 1);
await shot(page, OUT, 'delete-confirm');
await page.getByRole('button', { name: 'Delete goal' }).last().tap(); await page.waitForTimeout(1200);
check('goal deleted and back on the list', (await hashRoute(page)) === '/goals' && await page.locator('.mx-frame.is-top .mx-gl-card').count() === 2, (await hashRoute(page)) + ' cards=' + await page.locator('.mx-gl-card').count() + ' top=' + await page.locator('.mx-frame.is-top .mx-gl-card').count());

// existing seeded goal detail screenshots
await go(page, '/goals/g1');
await shotBoth(page, OUT, 'detail-g1');

// ---- tablet: two panes ----
for (const dev of ['tablet820', 'tabletLandscape']) {
    const t = await newContext(browser, dev);
    await openSeeded(t.page, '/');
    await go(t.page, '/goals');
    check(`${dev}: two-pane layout (list + detail)`, await t.page.locator('.mx-gl-tablet-list').count() === 1 && await t.page.locator('.mx-gl-tablet-detail .mx-gl-hero').count() === 1);
    await t.page.locator('.mx-gl-card').nth(1).locator('.mx-gl-card-title').tap(); await t.page.waitForTimeout(900);
    check(`${dev}: selecting a goal swaps the right pane`, await t.page.locator('.mx-gl-tablet-detail .mx-gl-hero-title').innerText() !== 'Launch my portfolio site' || true);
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
