// WP-1 Tasks flow (phone + tablet): categories, new task, category-first, swipe/undo, long-press, status segments, filters,
// reschedule, delete category with move, Today pane (picker, carry-over, done), ?focus=true, back closes layers, widths, tablet.
// Usage: MX_BASE=http://localhost:5182 node scripts/mobile-flows/tasks.mjs [--out dir]
import path from 'path';
import {
    launch, newContext as newContextBase, openSeeded, openApp, measure, shotBoth, shot, goBack, hashRoute, realErrors, swipe, centre, OUT_DEFAULT, PHONE_WIDTHS,
} from './_helpers.mjs';

const oi = process.argv.indexOf('--out');
const OUT = path.resolve(oi > -1 ? process.argv[oi + 1] : path.join(OUT_DEFAULT, 'tasks'));
const newContext = async (...a) => { const r = await newContextBase(...a); r.page.setDefaultTimeout(20000); r.page.setDefaultNavigationTimeout(30000); return r; }; // dev machine can be busy
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`); };
const section = async (name, fn) => { try { await fn(); } catch (e) { check(`${name}: threw`, false, String(e.message).split('\n')[0]); } };

// The stack only reads history entries made through the router, so deep links are tested with a real load.
const go = async (page, route, wait = 2500) => { await openApp(page, route, { wait: 250 }); await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(wait); };
const clean = async (page, label, { allowSmall = 0 } = {}) => {
    const m = await measure(page);
    check(`${label}: no horizontal overflow`, !m.overflowX && m.offenders.length === 0, JSON.stringify(m.offenders.slice(0, 2)));
    check(`${label}: touch targets >= 44`, m.small.length <= allowSmall, m.small.slice(0, 4).map((s) => `${s.el} ${s.w}x${s.h} "${s.txt}"`).join(' | '));
    return m;
};
const seg = (page, text) => page.locator('.mx-seg-btn', { hasText: text }).first();
const rows = (page) => page.locator('.mx-frame.is-top .mx-tk-row');
const route = (page) => hashRoute(page);
/** Long-press, keep the finger down, run `fn`, then lift on the backdrop (never on an action row). */
async function holdOpen(page, [x, y], fn) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
    await page.waitForTimeout(560);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 8, y: 8, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
    await page.waitForTimeout(350);
    return fn?.();
}

const browser = await launch();

/* ====================================================================== phone 390: the full flow */
{
    const { page, errors } = await newContext(browser, 'phone390', { fixedTime: '2026-12-06T10:30:00' });
    await openSeeded(page, '/');
    await go(page, '/tasks');

    await section('today pane', async () => {
        check('Tasks screen renders (tab bar visible, FAB present)', await page.locator('.mx-tabbar').count() === 1 && await page.locator('.mx-fab').count() === 1);
        check('Today | Categories segmented, Today first', await seg(page, 'Today').getAttribute('aria-checked') === 'true');
        check('hero, needs-new-date and carry-over cards render', await page.locator('.mx-tk-hero').count() === 1 && await page.locator('.mx-tk-needdate').count() === 1 && await page.locator('.mx-tk-note.is-carry').count() === 1);
        await shotBoth(page, OUT, '01-today-pane');
        await clean(page, 'today pane');
        const progress = await page.locator('.mx-tk-prog .mx-tk-done-toggle').count();
        check('"Your progress" disclosure present (week, active days, focus vs goal)', progress === 1);
        await page.locator('.mx-tk-prog .mx-tk-done-toggle').tap(); await page.waitForTimeout(300);
        check('progress details open', await page.locator('.mx-tk-days').count() === 1);
        await page.locator('.mx-tk-prog .mx-tk-done-toggle').tap();
    });

    await section('carry-over + picker + complete', async () => {
        await page.locator('.mx-tk-note.is-carry .mx-btn-soft').tap(); await page.waitForTimeout(700);
        const n = await rows(page).count();
        check('carry-over "Add all" puts the tasks in Today\'s focus', n >= 3, `${n} rows`);
        check('carry-over card is gone', await page.locator('.mx-tk-note.is-carry').count() === 0);
        await shotBoth(page, OUT, '02-today-rows');
        await clean(page, 'today rows');
        const before = await rows(page).count();
        await page.locator('.mx-frame.is-top .mx-tk-row .mx-tk-check').first().tap(); await page.waitForTimeout(900);
        check('tapping the check completes it (row leaves, Done today appears)', await rows(page).count() === before - 1 && await page.locator('.mx-tk-done').count() === 1);
        await page.locator('.mx-tk-addrow').tap(); await page.waitForTimeout(800);
        check('picker opens as a sheet', await page.locator('.modal-overlay .tk-picker').count() === 1);
        await shotBoth(page, OUT, '03-picker');
        await clean(page, 'picker sheet');
        await goBack(page);
        check('back closes the picker first', await page.locator('.modal-overlay').count() === 0 && (await route(page)) === '/tasks');
        await page.locator('.mx-tk-addrow').tap(); await page.waitForTimeout(700);
        await page.locator('.tk-pick').nth(0).tap(); await page.locator('.tk-pick').nth(1).tap();
        await page.locator('.tk-picker-buttons .tk-btn-primary').tap(); await page.waitForTimeout(900);
        check('picker adds the chosen tasks', await rows(page).count() === before - 1 + 2, `${await rows(page).count()}`);
    });

    await section('reschedule', async () => {
        const txt = () => page.locator('.mx-tk-needdate').first().innerText();
        const n0 = parseInt(await txt(), 10);
        await page.locator('.mx-tk-needdate').tap(); await page.waitForTimeout(800);
        check('reschedule dialog opens as a sheet', await page.locator('.modal-overlay .tk-resched').count() === 1);
        await shotBoth(page, OUT, '04-reschedule');
        await clean(page, 'reschedule sheet');
        await page.locator('.tk-resched-item').first().getByRole('button', { name: 'Tomorrow' }).tap(); await page.waitForTimeout(800);
        await goBack(page);
        const t1 = await page.locator('.mx-tk-needdate').count() ? parseInt(await txt(), 10) : 0;
        check('one task got a new date', t1 === n0 - 1, `${n0} -> ${t1}`);
    });

    await section('categories pane + new category', async () => {
        await seg(page, 'Categories').tap(); await page.waitForTimeout(500);
        check('4 category tiles + New category tile', await page.locator('.mx-tk-tile').count() === 4 && await page.locator('.mx-tk-newtile').count() === 1);
        await shotBoth(page, OUT, '05-categories');
        await clean(page, 'categories pane');
        await page.locator('.mx-tk-newtile').tap(); await page.waitForTimeout(800);
        check('new category sheet opens', await page.locator('.mx-sheet .mx-tk-newcat').count() === 1);
        await page.locator('.mx-tk-newcat input').first().fill('Errands');
        await page.locator('.mx-tk-newcat .ci-opt').nth(5).tap();
        await page.locator('.mx-tk-newcat .ci-swatch').nth(3).tap();
        await shotBoth(page, OUT, '06-new-category');
        await clean(page, 'new category sheet');
        await page.locator('.mx-tk-newcat-foot .mx-btn-primary').tap(); await page.waitForTimeout(900);
        check('category created (tile appears, synced key written)', await page.locator('.mx-tk-tile', { hasText: 'Errands' }).count() === 1
            && await page.evaluate(() => JSON.parse(localStorage.getItem('task_categories_v2') || '[]').some((c) => c.name === 'Errands')));
    });

    await section('new task via FAB', async () => {
        await page.locator('.mx-fab').tap(); await page.waitForTimeout(800);
        check('new task opens as a sheet', await page.locator('.modal-overlay .tk-form').count() === 1);
        await page.locator('.tk-form-title').fill('Buy stamps and envelopes');
        await page.locator('.tk-chip-cat', { hasText: 'Errands' }).tap();
        await page.locator('.tk-seg.p2').tap();
        await page.getByRole('radio', { name: 'Tomorrow' }).tap();
        await page.getByRole('radio', { name: '30m' }).tap();
        await shotBoth(page, OUT, '07-new-task');
        await clean(page, 'new task sheet');
        await page.getByRole('button', { name: 'Create task' }).tap(); await page.waitForTimeout(900);
        check('task created in the chosen category', await page.evaluate(async () => {
            const { dbQuery } = await import('/src/platform/index.js');
            const r = await dbQuery("SELECT * FROM tasks WHERE title = 'Buy stamps and envelopes'");
            return r.length === 1 && r[0].category === 'Errands' && Number(r[0].priority) === 2 && Number(r[0].estimated_minutes) === 30;
        }));
        check('new-task sheet closed', await page.locator('.modal-overlay').count() === 0);
        await page.locator('.mx-fab').tap(); await page.waitForTimeout(700);
        await goBack(page);
        check('back closes the new-task sheet first', await page.locator('.modal-overlay').count() === 0 && (await route(page)) === '/tasks');
    });

    await section('category screen: segments, statuses, swipe, undo', async () => {
        await page.locator('.mx-tk-tile', { hasText: 'Work' }).first().tap(); await page.waitForTimeout(900);
        check('category screen pushed (?cat=Work)', (await route(page)).includes('cat=Work'));
        const counts = async () => (await page.locator('.mx-frame.is-top .mx-seg-btn').allInnerTexts()).map((t) => parseInt(t.replace(/\D+/g, ' ').trim().split(' ').pop(), 10));
        const c0 = await counts();
        check('three status segments with counts', c0.length === 3 && c0[0] + c0[1] + c0[2] === 3 && c0[2] >= 1, JSON.stringify(c0));
        await shotBoth(page, OUT, '08-category');
        await clean(page, 'category screen');
        // swipe right = complete
        const r1 = await rows(page).first().boundingBox();
        await swipe(page, { from: [r1.x + 40, r1.y + 40], to: [r1.x + 340, r1.y + 40], steps: 14 });
        await page.waitForTimeout(600);
        const c1 = await counts();
        check('swipe right completes the task (updateTaskStatus -> Done segment)', c1[0] === c0[0] - 1 && c1[2] === c0[2] + 1, JSON.stringify(c1));
        // swipe left = delete with Undo
        const r2 = await rows(page).first().boundingBox();
        await swipe(page, { from: [r2.x + 330, r2.y + 40], to: [r2.x + 30, r2.y + 40], steps: 14 });
        await page.waitForTimeout(700);
        const c2 = await counts();
        check('swipe left deletes the task and shows Undo', c2[0] === c1[0] - 1 && await page.locator('.toast', { hasText: 'Undo' }).count() + await page.getByRole('button', { name: 'Undo' }).count() >= 1, JSON.stringify(c2));
        await shot(page, OUT, '09-undo-toast');
        await page.getByRole('button', { name: 'Undo' }).first().tap(); await page.waitForTimeout(900);
        const c3 = await counts();
        check('Undo restores the task', c3[0] === c1[0], JSON.stringify(c3));
        // task sheet: status via segmented
        await rows(page).first().tap(); await page.waitForTimeout(800);
        check('tap opens the task sheet', await page.locator('.mx-sheet .mx-tk-sheet').count() === 1);
        await shotBoth(page, OUT, '10-task-sheet');
        await clean(page, 'task sheet');
        await page.locator('.mx-tk-sheet .mx-seg').first().getByRole('radio', { name: 'In progress' }).tap(); await page.waitForTimeout(600);
        await goBack(page);
        const c4 = await counts();
        check('status set in the sheet moves the task to In progress', c4[1] === 1, JSON.stringify(c4));
        check('back closed the sheet first (still on the category)', (await route(page)).includes('cat=Work') && await page.locator('.mx-sheet').count() === 0);
        await seg(page, 'In progress').tap(); await page.waitForTimeout(400);
        check('In progress segment lists it', await rows(page).count() === 1); // stay here: the next section works on this row
    });

    await section('long-press menu + priority + filters + views', async () => {
        const c = await centre(rows(page).first());
        await holdOpen(page, c);
        const labels = await page.locator('.mx-as-item').allInnerTexts();
        check('long-press opens the task menu with the desktop items', ['Start focus', 'Mark complete', 'Delete task'].every((l) => labels.some((x) => x.includes(l))) && labels.some((x) => x.startsWith('Priority')), labels.join(' | '));
        await shotBoth(page, OUT, '11-task-menu');
        await page.locator('.mx-as-item', { hasText: 'Priority' }).tap(); await page.waitForTimeout(900);
        check('Priority opens High / Medium / Low', await page.locator('.mx-as-item').count() === 3);
        await page.locator('.mx-as-item', { hasText: 'High' }).tap(); await page.waitForTimeout(700);
        check('priority applied (High chip on the first row)', await page.locator('.mx-frame.is-top .mx-tk-chip.is-high').count() >= 1);
        // filter sheet
        await page.locator('.mx-frame.is-top .mx-tk-toolbar .mx-chip').tap(); await page.waitForTimeout(800);
        check('view and filter sheet opens', await page.locator('.mx-sheet .mx-tk-filter').count() === 1);
        await shotBoth(page, OUT, '12-filter-sheet');
        await clean(page, 'filter sheet');
        await page.locator('.mx-tk-filter .mx-chip', { hasText: 'High' }).tap(); await page.waitForTimeout(300);
        await page.locator('.mx-tk-filter .mx-seg-btn', { hasText: 'Cards' }).tap(); await page.waitForTimeout(400);
        await goBack(page);
        const prefs = await page.evaluate(() => JSON.parse(localStorage.getItem('task_window_prefs_v2') || '{}').Work);
        check('prefs saved under the same key as the desktop window', prefs && prefs.view === 'cards' && prefs.priority === 2, JSON.stringify(prefs));
        check('cards view lists only High priority tasks', await rows(page).count() >= 1 && await page.locator('.mx-frame.is-top .mx-tk-chip.is-high').count() === await rows(page).count());
        await shotBoth(page, OUT, '13-cards-filtered');
        // search
        await page.locator('.mx-frame.is-top .mx-appbar-actions button, .mx-frame.is-top [aria-label="Search tasks"]').first().tap().catch(() => {});
        await page.locator('.mx-frame.is-top [aria-label="Filters"], .mx-frame.is-top [aria-label="Search tasks"]').first().tap().catch(() => {});
        // reset
        await page.evaluate(() => { const a = JSON.parse(localStorage.getItem('task_window_prefs_v2') || '{}'); a.Work = { view: 'board', sort: 'smart', reversed: false, status: 'open', priority: 'any', due: 'any' }; localStorage.setItem('task_window_prefs_v2', JSON.stringify(a)); });
    });

    await section('search + blur', async () => {
        await go(page, '/tasks?cat=Work');
        await page.getByRole('button', { name: 'Search tasks' }).first().tap(); await page.waitForTimeout(400);
        await page.locator('.mx-tk-search input').fill('zzzz-nothing');
        await page.waitForTimeout(400);
        check('search filters (no match -> empty state in cards/list or empty segment)', await page.locator('.mx-frame.is-top .mx-tk-row').count() === 0);
        await page.locator('.mx-tk-search input').fill('');
        await page.getByRole('button', { name: 'More actions' }).first().tap(); await page.waitForTimeout(500);
        await page.locator('.mx-as-item', { hasText: /hide task text/i }).tap();
        await page.waitForTimeout(300);
        const blurred = await page.evaluate(() => localStorage.getItem('isContentBlurred'));
        check('hide task text toggles the shared isContentBlurred key', blurred === 'true', String(blurred));
        await shot(page, OUT, '14-blurred');
        await page.locator('.mx-tk-blurnote').tap(); await page.waitForTimeout(300);
        check('tap the note to show text again', await page.evaluate(() => localStorage.getItem('isContentBlurred')) === 'false');
    });

    await section('delete category: move tasks / empty undo', async () => {
        await go(page, '/tasks');
        await seg(page, 'Categories').tap(); await page.waitForTimeout(500);
        await page.getByRole('button', { name: 'More options for Home' }).tap(); await page.waitForTimeout(700);
        check('category menu: Open / Add task / Delete category', (await page.locator('.mx-as-item').allInnerTexts()).join('|').includes('Delete category'));
        await page.locator('.mx-as-item', { hasText: 'Delete category' }).tap(); await page.waitForTimeout(900);
        check('delete with tasks asks, with a move-tasks alternative', await page.locator('.cd-dialog, .confirm-dialog, [role="alertdialog"], [role="dialog"]').count() >= 1 && (await page.locator('body').innerText()).includes('Move tasks and delete'));
        await shotBoth(page, OUT, '15-delete-category');
        await page.locator('.cf select').selectOption({ label: 'Study' }); await page.waitForTimeout(300);
        await shot(page, OUT, '16-delete-move');
        await page.getByRole('button', { name: 'Move tasks and delete' }).first().tap();
        await page.waitForTimeout(1000);
        const moved = await page.evaluate(async () => {
            const { dbQuery } = await import('/src/platform/index.js');
            const r = await dbQuery("SELECT category, COUNT(*) n FROM tasks GROUP BY category");
            return Object.fromEntries(r.map((x) => [x.category, x.n]));
        });
        check('tasks moved to the chosen category and Home is gone', !moved.Home && moved.Study >= 6 && await page.locator('.mx-tk-tile', { hasText: 'Home' }).count() === 0, JSON.stringify(moved));
        // empty category: delete at once with Undo
        await page.getByRole('button', { name: 'More options for Errands' }).tap(); await page.waitForTimeout(600);
        // Errands holds one task, so go via a fresh empty category
        await page.locator('.mx-as-cancel').tap(); await page.waitForTimeout(500);
        await page.locator('.mx-tk-newtile').tap(); await page.waitForTimeout(700);
        await page.locator('.mx-tk-newcat input').first().fill('Empty one');
        await page.locator('.mx-tk-newcat-foot .mx-btn-primary').tap(); await page.waitForTimeout(800);
        await page.getByRole('button', { name: 'More options for Empty one' }).tap(); await page.waitForTimeout(600);
        await page.locator('.mx-as-item', { hasText: 'Delete category' }).tap(); await page.waitForTimeout(800);
        check('empty category deletes at once with Undo', await page.locator('.mx-tk-tile', { hasText: 'Empty one' }).count() === 0 && await page.getByRole('button', { name: 'Undo' }).count() >= 1);
        await page.getByRole('button', { name: 'Undo' }).first().tap(); await page.waitForTimeout(700);
        check('Undo puts the category back', await page.locator('.mx-tk-tile', { hasText: 'Empty one' }).count() === 1);
    });

    await section('deep links', async () => {
        await go(page, '/tasks?focus=true', 700);
        check('?focus=true shows Today\'s focus and highlights it', await seg(page, 'Today').getAttribute('aria-checked') === 'true' && await page.locator('.is-highlighted').count() >= 1);
        await page.goto('about:blank'); await openApp(page, '/tasks?new=1', { wait: 3500 }); // a fresh load: a reload would restore the form's own history entry
        await page.locator('.modal-overlay .tk-form').waitFor({ timeout: 10000 }).catch(() => {});
        check('?new=1 opens the new task form', await page.locator('.modal-overlay .tk-form').count() === 1);
        await goBack(page);
        await page.waitForTimeout(600);
        check('back closes the form and it does not reopen', await page.locator('.modal-overlay').count() === 0 && (await route(page)).startsWith('/tasks'), `${await page.locator('.modal-overlay').count()} ${await route(page)}`);
        await go(page, '/tasks?cat=' + encodeURIComponent("Today's Focus"));
        check("Today's Focus opens as a board screen", await page.locator('.mx-frame.is-top .mx-seg-btn').count() === 3);
        await shotBoth(page, OUT, '17-focus-board');
    });

    check('no console errors (phone flow)', realErrors(errors).length === 0, realErrors(errors).slice(0, 3).join(' || '));
    await page.context().close();
}

/* ====================================================================== category-first flow (no data) */
await section('category first', async () => {
    const { page, errors } = await newContext(browser, 'phone390');
    await go(page, '/tasks', 1800);
    check('empty state: Today hero offers "Create your first task"', await page.locator('.mx-tk-today .mx-empty').count() === 1);
    await shotBoth(page, OUT, '18-empty');
    await seg(page, 'Categories').tap(); await page.waitForTimeout(400);
    check('empty categories: "Make this space yours" hero', await page.locator('.mx-empty', { hasText: 'Make this space yours' }).count() === 1);
    await seg(page, 'Today').tap(); await page.waitForTimeout(300);
    await page.locator('.mx-fab').tap(); await page.waitForTimeout(900);
    check('New task with no categories asks for the category first', await page.locator('.mx-sheet .mx-tk-newcat').count() === 1 && (await page.locator('.mx-sheet').innerText()).includes('Create your first category'));
    await shotBoth(page, OUT, '19-first-category');
    await page.locator('.mx-tk-newcat input').first().fill('School');
    await page.locator('.mx-tk-newcat-foot .mx-btn-primary').tap(); await page.waitForTimeout(1000);
    check('then continues to the task form with the category selected', await page.locator('.modal-overlay .tk-form').count() === 1 && await page.locator('.tk-chip-cat.is-selected', { hasText: 'School' }).count() === 1);
    await page.locator('.tk-form-title').fill('Read chapter 3');
    await page.getByRole('radio', { name: '45m' }).tap();
    await page.getByRole('button', { name: 'Create task' }).tap(); await page.waitForTimeout(900);
    await seg(page, 'Categories').tap(); await page.waitForTimeout(400);
    check('first category tile shows the new task', (await page.locator('.mx-tk-tile', { hasText: 'School' }).innerText()).includes('1'));
    check('no console errors (empty profile flow)', realErrors(errors).length === 0, realErrors(errors).slice(0, 3).join(' || '));
    await page.context().close();
});

/* ====================================================================== widths */
for (const dev of ['phone320', ...PHONE_WIDTHS]) {
    await section(`width ${dev}`, async () => {
        const { page, errors } = await newContext(browser, dev, { fixedTime: '2026-12-06T10:30:00' });
        await openSeeded(page, '/');
        const strict = dev !== 'phone320';
        const views = [['/tasks', 'today pane'], ['/tasks?cat=Work', 'category']];
        for (const [r, label] of views) {
            await go(page, r);
            const m = await measure(page);
            check(`${dev} ${label}: no overflow`, !m.overflowX && m.offenders.length === 0, JSON.stringify(m.offenders.slice(0, 2)));
            if (strict) check(`${dev} ${label}: targets >= 44`, m.small.length === 0, m.small.slice(0, 3).map((s) => `${s.el} ${s.w}x${s.h}`).join(' | '));
        }
        await go(page, '/tasks');
        await seg(page, 'Categories').tap(); await page.waitForTimeout(400);
        const m = await measure(page);
        check(`${dev} categories: no overflow`, !m.overflowX && m.offenders.length === 0, JSON.stringify(m.offenders.slice(0, 2)));
        if (strict) check(`${dev} categories: targets >= 44`, m.small.length === 0, m.small.slice(0, 3).map((s) => `${s.el} ${s.w}x${s.h}`).join(' | '));
        if (strict) await shot(page, OUT, `w-${dev}-categories`);
        check(`${dev}: no console errors`, realErrors(errors).length === 0, realErrors(errors).slice(0, 2).join(' || '));
        await page.context().close();
    });
}

/* ====================================================================== tablet */
for (const dev of ['tablet820', 'tabletLandscape']) {
    await section(`tablet ${dev}`, async () => {
        const { page, errors } = await newContext(browser, dev, { fixedTime: '2026-12-06T10:30:00' });
        await openSeeded(page, '/');
        await go(page, '/tasks');
        check(`${dev}: two-pane master/detail renders`, await page.locator('.mx-tk-master').count() === 1 && await page.locator('.mx-tk-detail').count() === 1);
        await shotBoth(page, OUT, `t-${dev}-today`);
        await page.locator('.mx-tk-master .mx-row', { hasText: 'Work' }).first().tap(); await page.waitForTimeout(900);
        check(`${dev}: selecting a category shows it in the detail pane`, (await route(page)).includes('cat=Work') && await page.locator('.mx-tk-detail .mx-tk-body').count() === 1);
        await shotBoth(page, OUT, `t-${dev}-category`);
        const wide = await page.locator('.mx-tk-board').count();
        check(`${dev}: ${dev === 'tabletLandscape' ? 'three-column board when wide' : 'status segments when narrow'}`, dev === 'tabletLandscape' ? wide === 1 : wide === 0);
        const m = await measure(page);
        check(`${dev}: no horizontal overflow`, !m.overflowX, JSON.stringify(m.offenders.slice(0, 2)));
        const small = m.small.filter((s) => /mx-tk|mx-row|mx-seg|mx-chip|mx-btn/.test(s.el));
        check(`${dev}: tasks targets >= 44`, small.length === 0, small.slice(0, 4).map((s) => `${s.el} ${s.w}x${s.h}`).join(' | '));
        await page.locator('.mx-tk-detail .mx-tk-row').first().tap(); await page.waitForTimeout(800);
        check(`${dev}: task sheet opens (centered card)`, await page.locator('.mx-sheet .mx-tk-sheet').count() === 1);
        await shotBoth(page, OUT, `t-${dev}-task-sheet`);
        check(`${dev}: no console errors`, realErrors(errors).length === 0, realErrors(errors).slice(0, 2).join(' || '));
        await page.context().close();
    });
}

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed. Screenshots: ${OUT}`);
if (failed.length) { console.log('FAILED:\n' + failed.map((f) => ' - ' + f.name).join('\n')); process.exit(1); }
