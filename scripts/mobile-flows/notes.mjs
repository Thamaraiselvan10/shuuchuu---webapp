// NOTE: long-press menus are driven with a right-click (contextmenu): CDP touch release synthesises a click on the menu item that appeared under the finger, which a real phone does not.
// WP-3 Notes flow (phone + tablet): list, capture, labels CRUD, editor + keyboard toolbar, autosave, links, pin/archive/trash/restore,
// sketch, inbox sort, ?note= / ?capture= deep links, back closes layers, overflow + 44px targets at 360/375/390/412, tablet two-pane.
// Usage: MX_BASE=http://localhost:5184 node scripts/mobile-flows/notes.mjs [--out dir]
import path from 'path';
import {
    launch, newContext, openApp, seed, measure, shotBoth, goBack, hashRoute, swipe, longPress, centre, fakeKeyboard, realErrors, OUT_DEFAULT, PHONE_WIDTHS,
} from './_helpers.mjs';

const oi = process.argv.indexOf('--out');
const OUT = path.resolve(oi > -1 ? process.argv[oi + 1] : path.join(OUT_DEFAULT, 'notes'));
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`); };
const wait = (page, ms = 350) => page.waitForTimeout(ms);

/** Open /notes on a fresh profile (does not touch Today), seed the common data plus notes-specific data, reload. */
async function fresh(browser, device, route = '/notes', opts = {}) {
    const c = await newContext(browser, device, opts);
    const { page } = c;
    await openApp(page, route, { wait: 1800 });
    await seed(page);
    await page.evaluate(async () => {
        const { noteService } = await import('/src/services/noteService.js');
        const work = await noteService.createLabel('Work');
        const ideas = await noteService.createLabel('Ideas');
        await noteService.setNoteLabels('n0', [work]);
        await noteService.update('n1', { color: 'amber' }, { touch: false });
        for (const t of ['Buy milk and eggs', 'Call the dentist about Tuesday', 'Idea: a habit tracker for plants']) await noteService.create({ title: t, content: `<p>${t}</p>`, inbox: 1 });
        const tr = await noteService.create({ title: 'Old trashed note', content: '<p>bye</p>' });
        await noteService.trash(tr);
        const ar = await noteService.create({ title: 'Archived reference', content: '<p>keep this</p>' });
        await noteService.update(ar, { archived: 1 }, { touch: false });
        await noteService.create({ title: 'Sketch of the layout', kind: 'sketch', sketch: '[]', content: '' });
        const pin = await noteService.create({ title: 'Pinned plan', content: '<p>The plan.</p>' });
        await noteService.update(pin, { pinned: 1 }, { touch: false });
        window.__ideas = ideas;
    });
    await wait(page, 600);
    await page.reload({ waitUntil: 'load' });
    await wait(page, 1800);
    return c;
}
const dbNotes = (page) => page.evaluate(async () => (await (await import('/src/services/noteService.js')).noteService.getAll()).map((n) => ({ id: n.id, title: n.title, content: n.content, inbox: n.inbox, pinned: n.pinned, archived: n.archived, trashed: !!n.trashed_at, kind: n.kind, sketch: n.sketch, labelIds: n.labelIds, links: n.links, color: n.color })));
const menuItem = (page, name) => page.getByRole('menuitem', { name, exact: false }).first();
const mid = (loc) => loc.evaluate((el) => el.scrollIntoView({ block: 'center' })).then(() => loc.page().waitForTimeout(250));
const rows = (page) => page.locator('.mx-nt-row');
const chip = (page, text) => page.locator('.mx-nt-chips .mx-chip', { hasText: text }).first();
const sheet = (page) => page.locator('.mx-sheet');
const audit = async (page, label, { allowSmall = 0 } = {}) => {
    const m = await measure(page);
    check(`${label}: no horizontal overflow`, !m.overflowX && m.offenders.length === 0, JSON.stringify(m.offenders.slice(0, 2)));
    check(`${label}: touch targets >= 44`, m.small.length <= allowSmall, JSON.stringify(m.small.slice(0, 4)));
    return m;
};

const browser = await launch();

/* ============ Phone 390: the full flow ============ */
{
    const { page, errors } = await fresh(browser, 'phone390');
    const lens = { all: 0 };

    // --- list
    check('list renders notes', (await rows(page).count()) >= 6);
    check('pinned note is first', /Pinned plan/.test(await rows(page).first().innerText()));
    check('colour bar on coloured note', await page.locator('.mx-nt-row.gl-c-amber').count() === 1);
    await audit(page, 'list');
    await shotBoth(page, OUT, 'list');
    check('chips row: Inbox count 3', /3/.test(await chip(page, 'Inbox').innerText()));

    // --- search highlight
    await page.locator('.mx-nt-search input').fill('plan'); await wait(page);
    check('search finds + highlights', (await page.locator('.mx-nt-row mark').count()) >= 1 && (await rows(page).count()) >= 1, `${await rows(page).count()} rows, ${await page.locator('.mx-nt-row mark').count()} marks`);
    await shotBoth(page, OUT, 'search');
    await page.locator('.mx-nt-clear').tap(); await wait(page);
    check('clear search restores list', (await rows(page).count()) >= 6);

    // --- sort
    await page.getByRole('button', { name: /^Sort:/ }).tap(); await wait(page);
    await menuItem(page, 'Title').tap(); await wait(page, 450);
    const firstTitles = await rows(page).locator('.mx-nt-title-line').allInnerTexts();
    const sorted = [...firstTitles.slice(1)].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
    check('sort by title orders rows (after pinned)', JSON.stringify(firstTitles.slice(1)) === JSON.stringify(sorted), firstTitles.slice(0, 3).join(' | '));
    await page.getByRole('button', { name: /^Sort:/ }).tap(); await wait(page);
    await menuItem(page, 'Last edited').tap(); await wait(page, 450);

    // --- board layout
    await page.getByRole('button', { name: 'Show as board' }).tap(); await wait(page, 500);
    check('board layout shows cards', (await page.locator('.mx-nt-card').count()) >= 6);
    await audit(page, 'board');
    await shotBoth(page, OUT, 'board');
    await page.getByRole('button', { name: 'Show as list' }).tap(); await wait(page, 400);

    // --- capture to inbox
    await page.locator('.mx-nt-capture input').fill('Remember the wifi password'); await wait(page, 200);
    await page.getByRole('button', { name: 'Save to Inbox' }).tap(); await wait(page, 600);
    check('capture saves to Inbox (count 4)', /4/.test(await chip(page, 'Inbox').innerText()));
    check('capture box cleared', (await page.locator('.mx-nt-capture input').inputValue()) === '');
    check('voice capture shows Soon (disabled)', await page.locator('.mx-nt-mic').isDisabled());

    // --- inbox view + sort flow
    await chip(page, 'Inbox').tap(); await wait(page, 500);
    check('inbox view lists captures', (await rows(page).count()) === 4);
    check('inbox banner has Sort inbox', await page.getByRole('button', { name: 'Sort inbox' }).count() === 1);
    await shotBoth(page, OUT, 'inbox');
    await page.getByRole('button', { name: 'Sort inbox' }).tap(); await wait(page, 700);
    check('sort inbox opens as sheet', await page.locator('.modal-overlay .nt-sort').count() === 1);
    await audit(page, 'sort inbox sheet');
    await shotBoth(page, OUT, 'sort-inbox');
    const sortBtn = (re) => page.locator('.nt-sort-actions button', { hasText: re });
    await sortBtn(/Keep as note/).tap(); await wait(page, 500);
    await sortBtn(/Turn into task/).tap(); await wait(page, 500);
    await sortBtn(/Archive/).tap(); await wait(page, 500);
    await sortBtn(/Delete/).tap(); await wait(page, 700);
    check('sort flow finishes with Done', await page.locator('.nt-sort-done').count() === 1);
    await goBack(page);
    check('back closes sort sheet', await page.locator('.modal-overlay').count() === 0 && (await hashRoute(page)).startsWith('/notes'));
    let db = await dbNotes(page);
    check('sorting: kept note left the Inbox', db.filter((n) => n.inbox && !n.archived && !n.trashed).length === 0);
    check('sorting: a task was created from a note', await page.evaluate(async () => { const { dbQuery } = await import('/src/platform/index.js'); return (await dbQuery("SELECT id FROM tasks WHERE description LIKE '%wifi%' OR title LIKE 'Buy milk%' OR title LIKE 'Call the dentist%' OR title LIKE 'Idea:%'")).length > 0; }));
    await chip(page, 'All notes').tap(); await wait(page, 400);

    // --- new note via FAB, autosave, keyboard toolbar
    await page.getByRole('button', { name: 'New note' }).tap(); await wait(page, 900);
    check('FAB opens editor (?note=)', /note=/.test(await hashRoute(page)));
    check('tab bar hidden in editor', await page.locator('.mx-root[data-tabbar="0"]').count() === 1);
    await page.locator('.mx-nt-title').tap(); await page.keyboard.type('Weekend trip packing'); await wait(page, 200);
    await page.locator('.ProseMirror').tap(); await page.keyboard.type('Pack the bag'); await wait(page, 200);
    await fakeKeyboard(page, 300); await wait(page, 400);
    const tb = await page.locator('.nt-toolbar').boundingBox();
    const vh = await page.evaluate(() => window.innerHeight);
    check('toolbar docks above the keyboard', tb && Math.abs((tb.y + tb.height) - (vh - 300)) <= 2, `bottom ${Math.round(tb.y + tb.height)} vs ${vh - 300}`);
    check('keyboard flag set (tab bar + FAB hide)', await page.evaluate(() => document.querySelector('.mx-root')?.dataset.kb === '1'));
    await shotBoth(page, OUT, 'editor-keyboard');
    // checklist + send to tasks
    await page.getByRole('button', { name: 'Checklist' }).tap(); await page.keyboard.type('Passport'); await wait(page, 300);
    check('checklist item shows Send to Tasks', await page.getByRole('button', { name: /Send to Tasks/ }).count() === 1);
    await page.getByRole('button', { name: /Send to Tasks/ }).tap(); await wait(page, 700);
    // bold toggle + heading select
    await page.getByRole('button', { name: /^Bold/ }).tap(); await wait(page, 200);
    // slash menu
    await page.keyboard.press('Enter'); await page.keyboard.press('Enter'); await page.keyboard.type('/'); await wait(page, 400);
    const menu = page.locator('.nt-menu');
    check('slash block menu opens', await menu.count() === 1);
    if (await menu.count()) {
        const mb = await menu.boundingBox();
        check('block menu sits above the keyboard', mb.y + mb.height <= vh - 300 + 1, `bottom ${Math.round(mb.y + mb.height)}`);
        await shotBoth(page, OUT, 'slash-menu');
        await page.keyboard.press('Escape'); await wait(page, 200);
    }
    await fakeKeyboard(page, 0); await wait(page, 300);
    await page.waitForTimeout(900);
    db = await dbNotes(page);
    const mine = db.find((n) => n.title === 'Weekend trip packing');
    check('autosave persisted title + body', mine && /Pack the bag/.test(mine.content) && /Passport/.test(mine.content), mine ? mine.content.slice(0, 80) : 'missing');
    check('send to tasks linked a task', mine && mine.links.some((l) => l.target_type === 'task'));
    check('link chip shown for task', await page.locator('.mx-nt-pill.is-link').count() >= 1);
    await audit(page, 'editor');

    // --- labels sheet from the "..." menu
    await page.getByRole('button', { name: 'More actions' }).tap(); await wait(page, 500);
    await shotBoth(page, OUT, 'note-menu');
    await menuItem(page, 'Labels').tap(); await wait(page, 700);
    check('labels sheet lists labels', await sheet(page).locator('.mx-row').count() >= 2);
    await sheet(page).locator('.mx-row', { hasText: 'Work' }).tap(); await wait(page, 500);
    check('label toggles on note', (await dbNotes(page)).find((n) => n.title === 'Weekend trip packing').labelIds.length === 1);
    await sheet(page).getByLabel('New label').fill('Travel'); await sheet(page).getByRole('button', { name: /Add/ }).tap(); await wait(page, 600);
    check('create label from sheet attaches it', (await dbNotes(page)).find((n) => n.title === 'Weekend trip packing').labelIds.length === 2);
    await audit(page, 'labels sheet');
    await shotBoth(page, OUT, 'labels-sheet');
    await goBack(page);
    check('back closes labels sheet only', await sheet(page).count() === 0 && /note=/.test(await hashRoute(page)));
    check('label pills shown under title', await page.locator('.mx-nt-pill:has(svg)').count() >= 2);

    // --- colour
    await page.getByRole('button', { name: 'More actions' }).tap(); await wait(page, 400);
    await menuItem(page, 'Colour').tap(); await wait(page, 600);
    await page.getByRole('radio', { name: 'violet' }).tap(); await wait(page, 500);
    check('colour set', (await dbNotes(page)).find((n) => n.title === 'Weekend trip packing').color === 'violet');

    // --- link to goal
    await page.getByRole('button', { name: 'More actions' }).tap(); await wait(page, 400);
    await menuItem(page, 'Link to a goal').tap(); await wait(page, 700);
    await shotBoth(page, OUT, 'link-sheet');
    await sheet(page).locator('.mx-row', { hasText: 'Launch my portfolio site' }).tap(); await wait(page, 600);
    check('goal link added', (await dbNotes(page)).find((n) => n.title === 'Weekend trip packing').links.some((l) => l.target_type === 'goal'));
    await page.getByRole('button', { name: 'Remove link' }).last().tap(); await wait(page, 600);
    check('link removed with Undo toast', await page.locator('.toast, [class*="toast"]').filter({ hasText: /Link removed/ }).count() >= 1);

    // --- pin
    await page.getByRole('button', { name: 'Pin to top' }).tap(); await wait(page, 500);
    check('pin set', (await dbNotes(page)).find((n) => n.title === 'Weekend trip packing').pinned === 1);

    // --- focus mode
    await page.getByRole('button', { name: 'More actions' }).tap(); await wait(page, 400);
    await menuItem(page, 'Focus mode').tap(); await wait(page, 500);
    check('focus mode hides the bar', await page.locator('.mx-nt-bar').count() === 0 && await page.getByRole('button', { name: 'Exit focus mode' }).count() === 1);
    await shotBoth(page, OUT, 'focus-mode');
    await page.getByRole('button', { name: 'Exit focus mode' }).tap(); await wait(page, 400);

    // --- back to list: pinned first, edits visible
    await page.getByRole('button', { name: 'Back to notes' }).tap(); await wait(page, 700);
    check('back returns to the list', (await hashRoute(page)) === '/notes');
    check('new pinned note shown in list (order by pin then edited)', await rows(page).first().innerText().then((t) => /Weekend trip packing|Pinned plan/.test(t)));
    check('list shows label of edited note', await rows(page).filter({ hasText: 'Weekend trip packing' }).locator('.mx-nt-labels span').count() === 2);

    // --- an untouched new note disappears again
    const before = (await dbNotes(page)).length;
    await page.getByRole('button', { name: 'New note' }).tap(); await wait(page, 900);
    await page.getByRole('button', { name: 'Back to notes' }).tap(); await wait(page, 900);
    check('empty note is removed when you leave it', (await dbNotes(page)).length === before);

    // --- swipe: archive (trailing), trash with Undo, restore
    const target = rows(page).filter({ hasText: 'Note 3 about ideas' }).first();
    await mid(target);
    let [cx, cy] = await centre(target);
    await swipe(page, { from: [cx + 120, cy], to: [cx - 110, cy] }); await wait(page, 400);
    const sw = (title, btn) => page.locator('.mx-swipe', { hasText: title }).locator('.mx-swipe-btn', { hasText: btn }).first();
    check('swipe left reveals Trash + Archive', await sw('Note 3 about ideas', 'Archive').isVisible());
    await shotBoth(page, OUT, 'swipe');
    await sw('Note 3 about ideas', 'Archive').tap(); await wait(page, 900);
    db = await dbNotes(page);
    check('swipe archive archived the note', db.find((n) => n.title === 'Note 3 about ideas').archived === 1);
    const t4 = rows(page).filter({ hasText: 'Note 4 about ideas' }).first();
    await mid(t4);
    [cx, cy] = await centre(t4);
    await swipe(page, { from: [cx + 120, cy], to: [cx - 110, cy] }); await wait(page, 400);
    await sw('Note 4 about ideas', 'Trash').tap(); await wait(page, 900);
    check('swipe trash moved to Trash', (await dbNotes(page)).find((n) => n.title === 'Note 4 about ideas').trashed);
    const undo = page.getByRole('button', { name: 'Undo' }).first();
    check('trash shows an Undo toast', await undo.count() >= 1);
    await undo.tap(); await wait(page, 800);
    check('Undo restores the note', !(await dbNotes(page)).find((n) => n.title === 'Note 4 about ideas').trashed);
    // swipe right = pin
    const t5 = rows(page).filter({ hasText: 'Note 5 about ideas' }).first();
    await mid(t5);
    [cx, cy] = await centre(t5);
    await swipe(page, { from: [cx - 120, cy], to: [cx + 100, cy] }); await wait(page, 400);
    await sw('Note 5 about ideas', 'Pin').tap(); await wait(page, 700);
    check('swipe right pins', (await dbNotes(page)).find((n) => n.title === 'Note 5 about ideas').pinned === 1);

    // --- long-press menu
    const t6 = rows(page).filter({ hasText: 'Note 6 about ideas' }).first();
    await mid(t6);
    await t6.click({ button: 'right' }); await wait(page, 500);
    check('long-press opens the note action sheet', await menuItem(page, 'Move to Trash').count() === 1);
    for (const n of ['Pin to top', 'Labels', 'Colour', 'Link to a goal', 'Archive']) check(`long-press has "${n}"`, await menuItem(page, n).count() === 1);
    await shotBoth(page, OUT, 'longpress');
    await goBack(page);
    check('back closes the action sheet', await page.locator('.mx-as').count() === 0);

    // --- archive view + trash view
    await chip(page, 'Archive').tap(); await wait(page, 500);
    check('archive lists archived notes', (await rows(page).count()) >= 2);
    await chip(page, 'Trash').tap(); await wait(page, 500);
    check('trash lists trashed notes + banner', (await rows(page).count()) >= 1 && await page.getByRole('button', { name: 'Empty trash' }).count() >= 1);
    await shotBoth(page, OUT, 'trash');
    await rows(page).first().tap(); await wait(page, 900);
    check('trashed note shows Restore / Delete forever', await page.getByRole('button', { name: /Restore/ }).count() >= 1 && await page.getByRole('button', { name: /Delete forever/ }).count() >= 1);
    await shotBoth(page, OUT, 'trashed-note');
    await page.locator('.mx-nt-trashbar').getByRole('button', { name: /Restore/ }).tap(); await wait(page, 700);
    check('restore from the editor', (await dbNotes(page)).filter((n) => n.trashed).length >= 0 && await page.locator('.mx-nt-trashbar').count() === 0);
    await page.getByRole('button', { name: 'Back to notes' }).tap(); await wait(page, 700);
    // delete forever confirm
    await chip(page, 'Trash').tap(); await wait(page, 500);
    const trashedCount = (await dbNotes(page)).filter((n) => n.trashed).length;
    if (trashedCount) {
        await page.getByRole('button', { name: 'Empty trash' }).first().tap(); await wait(page, 600);
        const dlg = page.locator('.modal-overlay');
        check('empty trash asks for confirmation', await dlg.count() === 1);
        await page.getByRole('button', { name: 'Empty trash' }).last().tap(); await wait(page, 800);
        check('trash emptied', (await dbNotes(page)).filter((n) => n.trashed).length === 0);
    }
    await chip(page, 'All notes').tap(); await wait(page, 300);

    // --- labels CRUD in the manage sheet + chip long-press
    await page.getByRole('button', { name: 'More actions' }).first().tap(); await wait(page, 500);
    await menuItem(page, 'Manage labels').tap(); await wait(page, 700);
    check('manage labels sheet', await sheet(page).locator('.mx-row').count() >= 2);
    await shotBoth(page, OUT, 'manage-labels');
    await sheet(page).locator('.mx-row', { hasText: 'Ideas' }).tap(); await wait(page, 700);
    await page.getByRole('textbox', { name: 'Name' }).fill('Big ideas'); await page.getByRole('button', { name: 'Save' }).tap(); await wait(page, 700);
    check('rename label', (await page.evaluate(async () => (await (await import('/src/services/noteService.js')).noteService.getLabels()).map((l) => l.name))).includes('Big ideas'));
    await goBack(page); await wait(page, 300);
    await page.locator('.mx-nt-chips .mx-chip', { hasText: 'Work' }).first().scrollIntoViewIfNeeded();
    await page.locator('.mx-nt-chips .mx-chip', { hasText: 'Work' }).first().click({ button: 'right' }); await wait(page, 500);
    check('label chip long-press: rename/delete menu', await menuItem(page, 'Delete label').count() === 1);
    await menuItem(page, 'Delete label').tap(); await wait(page, 900);
    check('delete label (with Undo toast)', !(await page.evaluate(async () => (await (await import('/src/services/noteService.js')).noteService.getLabels()).map((l) => l.name))).includes('Work'));
    await page.getByRole('button', { name: 'Undo' }).first().tap(); await wait(page, 800);
    check('undo restores the label', (await page.evaluate(async () => (await (await import('/src/services/noteService.js')).noteService.getLabels()).map((l) => l.name))).includes('Work'));
    // new label chip
    await page.locator('.mx-nt-chips .mx-chip', { hasText: 'Label' }).last().tap().catch(async () => { await page.getByRole('button', { name: 'New label' }).tap(); });
    await wait(page, 700);
    await page.getByRole('textbox', { name: 'Name' }).fill('Home'); await page.getByRole('button', { name: 'Create label' }).tap(); await wait(page, 800);
    check('create label from the chip row + opens its view', /Home/.test(await page.locator('.mx-nt-chips .mx-chip.is-on').innerText().catch(() => '')));
    await chip(page, 'All notes').tap(); await wait(page, 300);

    // --- sketch via FAB long-press
    const fab = page.locator('.mx-fab');
    await fab.click({ button: 'right' }); await wait(page, 500);
    await menuItem(page, 'Sketch').tap(); await wait(page, 1000);
    check('sketch note opens a pad', await page.locator('canvas.nt-canvas').count() === 1, await hashRoute(page));
    await shotBoth(page, OUT, 'sketch-dbg');
    const cv = await page.locator('canvas.nt-canvas').boundingBox();
    await swipe(page, { from: [cv.x + 30, cv.y + 40], to: [cv.x + cv.width - 40, cv.y + cv.height - 40], steps: 16 }); await wait(page, 1000);
    const sk = (await dbNotes(page)).find((n) => n.kind === 'sketch' && JSON.parse(n.sketch || '[]').length > 0);
    check('sketch strokes autosaved', !!sk);
    await audit(page, 'sketch');
    await shotBoth(page, OUT, 'sketch');
    await page.getByRole('button', { name: 'Back to notes' }).tap(); await wait(page, 700);

    // --- template sheet
    await page.getByRole('button', { name: 'More actions' }).first().tap(); await wait(page, 500);
    await menuItem(page, 'New from a template').tap(); await wait(page, 700);
    await shotBoth(page, OUT, 'templates');
    await sheet(page).locator('.mx-row', { hasText: 'Meeting notes' }).tap(); await wait(page, 1000);
    check('template creates a note with content', /note=/.test(await hashRoute(page)) && /Agenda/.test((await page.locator('.ProseMirror').innerText())));
    await page.getByRole('button', { name: 'Back to notes' }).tap(); await wait(page, 700);

    // --- deep links
    await openApp(page, `/notes?note=${(await dbNotes(page))[0].id}`, { wait: 1500 });
    check('?note= deep link opens that note', await page.locator('.mx-nt-title').count() === 1);
    await page.getByRole('button', { name: 'Back to notes' }).tap(); await wait(page, 900);
    check('back from a deep-linked note lands on the list', (await hashRoute(page)).startsWith('/notes') && await page.locator('.mx-nt-list').count() >= 1);
    await openApp(page, '/notes?capture=1', { wait: 600 });
    await page.reload({ waitUntil: 'load' }); await wait(page, 2200);
    check('?capture=1 focuses the capture box', await page.evaluate(() => document.activeElement?.getAttribute('aria-label')) === 'Quick capture');
    check('?capture=1 param is consumed', (await hashRoute(page)) === '/notes');

    const errs = realErrors(errors);
    check('no console errors across the phone flow', errs.length === 0, errs.slice(0, 2).join(' || '));
    await page.context().close();
}

/* ============ Widths: overflow + targets on list, editor, sheets ============ */
for (const dev of PHONE_WIDTHS) {
    const { page, errors } = await fresh(browser, dev);
    await audit(page, `${dev} list`);
    await rows(page).first().tap(); await wait(page, 900);
    await audit(page, `${dev} editor`);
    await page.getByRole('button', { name: 'More actions' }).tap(); await wait(page, 400);
    await menuItem(page, 'Labels').tap(); await wait(page, 700);
    await audit(page, `${dev} labels sheet`);
    await shotBoth(page, path.join(OUT, dev), 'labels');
    await goBack(page);
    await page.getByRole('button', { name: 'Back to notes' }).tap(); await wait(page, 700);
    await shotBoth(page, path.join(OUT, dev), 'list');
    check(`${dev}: no console errors`, realErrors(errors).length === 0, realErrors(errors)[0] || '');
    await page.context().close();
}

/* ============ Tablet 820x1180: two panes ============ */
{
    const { page, errors } = await fresh(browser, 'tablet820');
    check('tablet: two-pane layout', await page.locator('.mx-nt-pane-list').count() === 1 && await page.locator('.mx-nt-pane-detail').count() === 1);
    check('tablet: placeholder when nothing selected', await page.locator('.mx-nt-pane-detail .mx-empty').count() === 1);
    const target = rows(page).filter({ hasText: 'Note 2 about ideas' }).first();
    await target.tap(); await wait(page, 900);
    check('tablet: selecting shows the editor next to the list', await page.locator('.mx-nt-pane-detail .ProseMirror').count() === 1 && await rows(page).count() >= 6);
    check('tablet: selected row highlighted', await page.locator('.mx-nt-row.is-selected').count() === 1);
    const m = await measure(page, { within: '.mx-nt-tablet' });
    check('tablet: no overflow', !m.overflowX, JSON.stringify(m.offenders.slice(0, 2)));
    check('tablet: touch targets >= 44 in notes panes', m.small.length === 0, JSON.stringify(m.small.slice(0, 4)));
    await shotBoth(page, OUT, 'tablet');
    await page.locator('.ProseMirror').tap(); await page.keyboard.type(' tablet typing'); await wait(page, 1000);
    check('tablet: autosave', /tablet typing/.test((await dbNotes(page)).find((n) => n.title === 'Note 2 about ideas').content));
    await page.getByRole('button', { name: 'New', exact: true }).tap(); await wait(page, 500);
    check('tablet: New menu', await menuItem(page, 'Blank note').count() === 1);
    await menuItem(page, 'Blank note').tap(); await wait(page, 900);
    check('tablet: new note selected', /note=/.test(await hashRoute(page)));
    check('tablet: no console errors', realErrors(errors).length === 0, realErrors(errors)[0] || '');
    await page.context().close();
}

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) { console.log('FAILED:\n' + failed.map((f) => ` - ${f.name}`).join('\n')); process.exit(1); }
