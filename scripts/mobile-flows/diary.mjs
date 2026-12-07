// WP-5 Diary flow (phone). Usage: MX_BASE=http://localhost:5186 node scripts/mobile-flows/diary.mjs [--out dir]
// PIN setup + ciphertext at rest, lock/unlock/recover on touch, auto-lock on visibility, new entry (all formats), mood, sticker, export,
// insights, ?new=evening deep link, Android back closes layers first, overflow + 44px targets at 360/375/390/412, light/dark shots.
import path from 'path';
import { launch, newContext, openSeeded, go, measure, assertClean, shotBoth, goBack, hashRoute, realErrors, OUT_DEFAULT, PHONE_WIDTHS } from './_wp5-lib.mjs';

const oi = process.argv.indexOf('--out');
const OUT = path.resolve(oi > -1 ? process.argv[oi + 1] : path.join(OUT_DEFAULT, 'diary'));
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`); };
const tolerate = (label, m, n = 0) => { try { assertClean(label, m, { allowSmall: n }); check(label, true); } catch (e) { check(label, false, e.message.slice(0, 400)); } };

const browser = await launch();
const { page, errors } = await newContext(browser, 'phone390');
await openSeeded(page, '/');
await go(page, '/diary', 1500);
const route = () => hashRoute(page);
const menu = async (label) => {
    await page.getByRole('button', { name: 'More actions' }).first().tap(); await page.waitForTimeout(450);
    await page.locator('.mx-as').getByText(label, { exact: true }).first().tap(); await page.waitForTimeout(700);
};
const sheetCount = () => page.locator('.mx-sheet, .mx-actionsheet, .mx-as').count();

check('diary list renders (seeded entry)', await page.locator('.mx-dy-row').count() >= 1);
check('FAB present', await page.locator('.mx-fab').count() === 1);
check('protect banner offered', await page.locator('.mx-dy-protect').count() === 1);
await shotBoth(page, OUT, 'list');
tolerate('list: overflow + targets (390)', await measure(page));

// ---- New entry sheet, all formats + Voice (Soon)
await page.locator('.mx-fab').tap(); await page.waitForTimeout(500);
const names = await page.locator('.mx-actions .mx-action, .mx-as-row, [role="menu"] button, .mx-action').allInnerTexts().catch(() => []);
const body = await page.locator('body').innerText();
check('new-entry action sheet lists every format', ['Free write', 'Daily prompt', 'Gratitude', 'Evening review', 'Quick check-in', 'Voice entry'].every(t => body.includes(t)));
await shotBoth(page, OUT, 'new-sheet');
await goBack(page);
check('back closes the action sheet first', !(await page.locator('body').innerText()).includes('Voice entry') && (await route()) === '/diary');

// ---- Create an evening entry, write, mood, sticker
await page.locator('.mx-fab').tap(); await page.waitForTimeout(400);
await page.getByText('Evening review', { exact: true }).first().tap(); await page.waitForTimeout(1500);
check('entry opens as a pushed screen with the tab bar hidden', (await route()).startsWith('/diary?entry=') && await page.locator('.mx-tabbar.is-hidden').count() === 1);
await page.locator('.mx-dy-title-input').fill('My evening ZZTITLEZZ');
if (await page.locator('.dy-mood').count() === 0) await page.locator('.mx-dy-moodtoggle').tap();
await page.waitForTimeout(250);
await page.locator('.dy-mood').nth(3).tap(); await page.waitForTimeout(250);
check('mood set (summary shows Good)', (await page.locator('.mx-dy-moodsum').innerText()).includes('Good'));
const prose = page.locator('.mx-dy-editor .ProseMirror').first();
await prose.tap(); await page.keyboard.type(' ZZPLAINZZ secret thought.');
await page.waitForTimeout(1200);
check('autosave status shows Saved', (await page.locator('.mx-dy-saved').innerText()).includes('Saved'));
await shotBoth(page, OUT, 'entry');
tolerate('entry: overflow + targets (390)', await measure(page), 2);

await page.getByRole('button', { name: 'Stickers' }).first().tap(); await page.waitForTimeout(600);
check('sticker tray opens as a sheet', await page.locator('.mx-sheet .dy-tray').count() === 1);
await shotBoth(page, OUT, 'stickers');
await page.locator('.mx-sheet .dy-tray-item').first().tap(); await page.waitForTimeout(700);
check('sticker placed on the entry', await page.locator('.mx-dy-editor [class*="dy-st"]').count() >= 1);
check('sticker sheet closed after pick', await page.locator('.mx-sheet').count() === 0);
await goBack(page); await page.waitForTimeout(500);
check('back from entry returns to list', (await route()) === '/diary');
check('list shows the new entry', (await page.locator('.mx-dy-row').allInnerTexts()).some(t => t.includes('ZZTITLEZZ')));

// ---- Protect with a PIN
await menu('Protect with a PIN');
check('protect opens (modal as sheet)', await page.locator('.modal-overlay').count() === 1);
await page.getByRole('button', { name: /choose a pin/i }).tap(); await page.waitForTimeout(300);
await page.getByLabel('PIN', { exact: true }).fill('2468');
await page.getByLabel('Repeat PIN').fill('2468');
await page.getByRole('button', { name: /lock my diary/i }).tap(); await page.waitForTimeout(2500);
const recovery = (await page.locator('.dy-code-box code').innerText()).trim();
check('recovery code shown once', /^[A-Z0-9-]{10,}$/.test(recovery), recovery);
await shotBoth(page, OUT, 'recovery');
await page.getByLabel(/saved my recovery code/i).check();
await page.getByRole('button', { name: 'Done' }).tap(); await page.waitForTimeout(800);
check('protect banner gone once protected', await page.locator('.mx-dy-protect').count() === 0);

// ciphertext at rest
const rows = await page.evaluate(async () => {
    const { dbQuery } = await import('/src/platform/index.js');
    return JSON.stringify(await dbQuery('SELECT * FROM diary_entries'));
});
check('no plaintext at rest after protecting (ZZPLAINZZ / ZZTITLEZZ absent in the database rows)', !rows.includes('ZZPLAINZZ') && !rows.includes('ZZTITLEZZ'), `${rows.length} bytes`);

// ---- Auto-lock when the app is hidden
await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
await page.waitForTimeout(900);
await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
await page.waitForTimeout(400);
check('hiding the app locks the diary', await page.locator('.dy-lock').count() === 1);
const txt = await page.locator('body').innerText();
check('no plaintext in the DOM while locked', !txt.includes('ZZPLAINZZ') && !txt.includes('ZZTITLEZZ') && await page.locator('.mx-dy-row').count() === 0);
await shotBoth(page, OUT, 'locked');
tolerate('locked: overflow + targets (390)', await measure(page), 0);

// ---- Wrong PIN, right PIN (touch pad)
const pad = async (pin) => { for (const d of pin) await page.locator('.dy-pad button', { hasText: new RegExp(`^${d}$`) }).tap(); };
await pad('1111'); await page.getByRole('button', { name: 'Open' }).tap(); await page.waitForTimeout(900);
check('wrong PIN is refused', (await page.locator('.dy-lock-error').count()) === 1);
await pad('2468'); await page.getByRole('button', { name: 'Open' }).tap(); await page.waitForTimeout(1500);
check('right PIN unlocks, entries visible again', await page.locator('.dy-lock').count() === 0 && (await page.locator('.mx-dy-row').allInnerTexts()).some(t => t.includes('ZZTITLEZZ')));

// ---- Lock now (menu), then recover with the code
await menu('Lock now'); await page.waitForTimeout(300);
check('Lock now locks', await page.locator('.dy-lock').count() === 1);
await page.getByText(/forgot pin/i).tap(); await page.waitForTimeout(300);
await shotBoth(page, OUT, 'recover');
tolerate('recover form: overflow + targets (390)', await measure(page), 0);
await page.locator('.dy-code').fill(recovery);
await page.getByPlaceholder('New PIN', { exact: true }).fill('1357');
await page.getByPlaceholder('Repeat new PIN').fill('1357');
await page.getByRole('button', { name: /reset pin and open/i }).tap(); await page.waitForTimeout(2200);
check('recovery code resets the PIN and opens the diary', await page.locator('.dy-lock').count() === 0 && await page.locator('.mx-dy-row').count() >= 1);

// ---- Privacy settings sheet
await menu('Privacy settings');
check('privacy settings open (auto-lock, change PIN, turn off)', (await page.locator('.modal-overlay').innerText()).includes('Lock automatically after'));
await shotBoth(page, OUT, 'privacy');
await goBack(page);
check('back closes the privacy sheet', await page.locator('.modal-overlay').count() === 0 && (await route()) === '/diary');

// ---- Export
await menu('Export');
check('export sheet opens', (await page.locator('.modal-overlay').innerText()).includes('Export your diary'));
const dl = page.waitForEvent('download', { timeout: 4000 }).catch(() => null);
await page.getByRole('button', { name: /save file/i }).tap();
const download = await dl;
check('export triggers a file download', !!download, download ? download.suggestedFilename() : 'no download');
await page.waitForTimeout(1200);
await shotBoth(page, OUT, 'after-export');

// ---- Insights (pushed)
await page.getByRole('button', { name: 'Insights' }).first().tap(); await page.waitForTimeout(1500);
check('insights opens as a pushed screen', (await route()).includes('view=insights') && await page.locator('.dy-insights').count() === 1);
await shotBoth(page, OUT, 'insights');
tolerate('insights: overflow + targets (390)', await measure(page), 3);
await goBack(page);

// ---- Month sheet + day pick
await page.locator('.mx-dy-month-title').tap(); await page.waitForTimeout(600);
check('month calendar sheet opens', await page.locator('.mx-sheet .mx-dy-cell').count() >= 28);
await shotBoth(page, OUT, 'month');
await goBack(page);
check('back closes the month sheet', await page.locator('.mx-sheet').count() === 0);

// ---- Deep link ?new=evening (after unlock, protected)
await go(page, '/diary?new=evening', 2000);
check('?new=evening opens a new evening entry', (await route()).startsWith('/diary?entry=') && (await page.locator('.mx-dy-format').innerText()).includes('Evening review'), await route());
await goBack(page);

// ---- Swipe/long-press alternatives: row menu delete (confirm)
await page.locator('.mx-dy-row').first().click({ button: 'right' }).catch(() => {});
await page.waitForTimeout(500);
check('row menu (long-press/context) offers Delete entry', (await page.locator('body').innerText()).includes('Delete entry'));
await goBack(page);

check('no console errors', realErrors(errors).length === 0, realErrors(errors).slice(0, 3).join(' | '));
await page.context().close();

// ---- Widths: overflow + 44px targets on list / entry / lock (fresh profile each)
for (const dev of PHONE_WIDTHS) {
    const c = await newContext(browser, dev);
    await openSeeded(c.page, '/');
    await go(c.page, '/diary', 1500);
    tolerate(`${dev}: list overflow + targets`, await measure(c.page));
    await c.page.locator('.mx-dy-row').first().tap(); await c.page.waitForTimeout(1300);
    tolerate(`${dev}: entry overflow + targets`, await measure(c.page), 2);
    await shotBoth(c.page, OUT, `entry-${dev}`);
    check(`${dev}: no console errors`, realErrors(c.errors).length === 0, realErrors(c.errors).slice(0, 2).join(' | '));
    await c.ctx.close();
}

// ---- Tablet: two panes
const t = await newContext(browser, 'tablet820');
await openSeeded(t.page, '/');
await go(t.page, '/diary', 3500);
check('tablet: two-pane diary renders', await t.page.locator('.mx-dy-tablet').count() === 1 && await t.page.locator('.mx-dy-pane-list').count() === 1);
await t.page.locator('.mx-dy-row').first().tap(); await t.page.waitForTimeout(1200);
check('tablet: entry shows next to the list', await t.page.locator('.mx-dy-pane-main .mx-dy-entry').count() === 1);
await shotBoth(t.page, OUT, 'tablet');
tolerate('tablet: overflow', { ...(await measure(t.page)), small: [] });
check('tablet: no console errors', realErrors(t.errors).length === 0, realErrors(t.errors).slice(0, 2).join(' | '));
await t.ctx.close();

await browser.close();
const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed. Screenshots: ${OUT}`);
process.exit(failed.length ? 1 : 0);
