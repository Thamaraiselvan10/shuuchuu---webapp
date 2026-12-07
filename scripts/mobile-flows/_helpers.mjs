// Shared helpers for the phone/tablet UX flow scripts (web only). See src/web/mobile/README.md.
//
// Needs playwright-core: set PLAYWRIGHT_CORE=<path> (fallback D:/unknown/shuuchuu-app/node_modules/playwright-core).
// Needs a dev server: set MX_BASE (default http://localhost:5181). Never use the port the user works on.
//
//   import { launch, newContext, seed, openApp, measure, shotBoth, goBack, swipe, tap, longPress, DEVICES } from './_helpers.mjs';
//   const browser = await launch();
//   const { ctx, page, errors } = await newContext(browser, 'phone390');
//   await openApp(page, '/tasks');
//
// Everything here is pure test plumbing: it never imports app code except `platform.dbQuery` for seeding.
import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';

const require = createRequire(import.meta.url);
export const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'D:/unknown/shuuchuu-app/node_modules/playwright-core');

export const BASE = process.env.MX_BASE || 'http://localhost:5181';
export const OUT_DEFAULT = path.join(os.tmpdir(), 'shuuchuu-mobile-flows');

/** Device presets. `touch: true` = isMobile + hasTouch (coarse pointer). */
export const DEVICES = {
    phone320: { width: 320, height: 640, dpr: 3, touch: true },
    phone360: { width: 360, height: 780, dpr: 3, touch: true },
    phone375: { width: 375, height: 812, dpr: 3, touch: true },
    phone390: { width: 390, height: 844, dpr: 3, touch: true },
    phone412: { width: 412, height: 915, dpr: 3, touch: true },
    phoneLandscape: { width: 844, height: 390, dpr: 3, touch: true },
    tablet820: { width: 820, height: 1180, dpr: 2, touch: true },
    tabletLandscape: { width: 1180, height: 820, dpr: 2, touch: true },
    tablet1024: { width: 1024, height: 768, dpr: 2, touch: true },
    desktop1440: { width: 1440, height: 900, dpr: 1, touch: false },
};
export const PHONE_WIDTHS = ['phone360', 'phone375', 'phone390', 'phone412'];

/** Chrome first, then Edge. */
export async function launch() {
    for (const channel of ['chrome', 'msedge']) {
        try { return await chromium.launch({ channel, headless: true }); } catch { /* try the next one */ }
    }
    throw new Error('Neither Chrome nor Edge could be launched (set PLAYWRIGHT_CORE / install a channel).');
}

/**
 * A fresh browser context (empty storage => empty database).
 * opts: { theme: 'dark'|'light', fixedTime: Date|string, clock: bool }
 * Returns { ctx, page, errors } where `errors` collects page errors and console errors (array, live).
 */
export async function newContext(browser, device = 'phone390', opts = {}) {
    const d = typeof device === 'string' ? DEVICES[device] : device;
    if (!d) throw new Error(`Unknown device ${device}`);
    const ctx = await browser.newContext({
        viewport: { width: d.width, height: d.height },
        deviceScaleFactor: d.dpr || 1,
        isMobile: !!d.touch,
        hasTouch: !!d.touch,
        colorScheme: opts.theme === 'light' ? 'light' : 'dark',
        reducedMotion: opts.reducedMotion ? 'reduce' : 'no-preference',
    });
    if (opts.theme) await ctx.addInitScript((t) => { try { localStorage.setItem('theme', t); } catch { /* ignore */ } }, opts.theme);
    const page = await ctx.newPage();
    page.setDefaultTimeout(5000);
    if (opts.fixedTime) await page.clock.install({ time: new Date(opts.fixedTime) });
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text().slice(0, 300)}`); });
    return { ctx, page, errors };
}

/** Navigate (hash router) and wait for the app to settle. */
export async function openApp(page, route = '/', { wait = 900, query = '' } = {}) {
    const url = `${BASE}/${query ? `?${query}` : ''}#${route}`;
    await page.goto(url, { waitUntil: 'load' });
    // A hash-only change does not reload; make sure the router sees it.
    await page.evaluate((r) => { if (location.hash !== `#${r}`) location.hash = r; }, route);
    await page.waitForTimeout(wait);
}

export const hashRoute = (page) => page.evaluate(() => location.hash.slice(1) || '/');

/** Seed tasks, goals, habits, events, notes, a diary entry and focus sessions through the real database layer. */
export async function seed(page) {
    await page.evaluate(async () => {
        const { dbQuery } = await import('/src/platform/index.js');
        const now = new Date();
        const D = (n, h = 10) => { const d = new Date(now); d.setDate(d.getDate() + n); d.setHours(h, 0, 0, 0); return d.toISOString(); };
        const run = (s, p) => dbQuery(s, p).catch((e) => console.warn('seed', s.slice(0, 40), e.message));
        const cats = ['Work', 'Study', 'Home', 'Health'];
        let n = 0;
        for (const c of cats) {
            for (let i = 0; i < 4; i++) {
                await run('INSERT OR REPLACE INTO tasks (id,title,description,category,priority,is_today_focus,status,due_at,estimated_minutes,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
                    [`t${++n}`, `${c} task ${i + 1} with a reasonably long title to test wrapping`, 'Some description', c, i % 3, i === 0 ? 1 : 0, i === 3 ? 'completed' : 'pending', D(i - 1), 25 * (i + 1), D(-3), D(-1)]);
            }
        }
        await run("INSERT OR REPLACE INTO subtasks (id,task_id,title,is_done) VALUES ('s1','t1','Sub one',0),('s2','t1','Sub two',1)");
        await run("INSERT OR REPLACE INTO goals (id,title,description,category,priority,deadline,status,created_at,updated_at) VALUES ('g1','Launch my portfolio site','Ship it','Work',1,?,'active',?,?),('g2','Run a half marathon','Train','Health',0,?,'active',?,?)", [D(40), D(-10), D(-1), D(90), D(-10), D(-1)]);
        for (let i = 0; i < 4; i++) {
            await run('INSERT OR REPLACE INTO goal_phases (id,goal_id,title,description,start_date,deadline,status,order_index,is_completed,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)', [`p${i}`, 'g1', `Milestone ${i + 1}: something meaningful`, 'desc', D(i * 8), D(i * 8 + 7), i === 0 ? 'completed' : 'pending', i, i === 0 ? 1 : 0, D(-10), D(-1)]);
            for (let j = 0; j < 3; j++) await run('INSERT OR REPLACE INTO goal_steps (id,goal_id,phase_id,title,done,estimate_minutes,order_index,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)', [`st${i}${j}`, 'g1', `p${i}`, `Step ${j + 1} of milestone ${i + 1}`, i === 0 ? 1 : 0, 30, j, D(-9), D(-1)]);
        }
        for (const [i, h] of ['Drink water', 'Read 20 pages', 'Morning run', 'Meditate'].entries()) {
            await run('INSERT OR REPLACE INTO habits (id,title,category,created_at) VALUES (?,?,?,?)', [`h${i + 1}`, h, 'Health', D(-30)]);
            for (let d = 0; d < 12; d++) if ((d + i) % 3) await run('INSERT OR REPLACE INTO habit_logs (id,habit_id,completed_at) VALUES (?,?,?)', [`hl${i}${d}`, `h${i + 1}`, D(-d, 8)]);
        }
        const ev = [['Team standup', 0, 9, 1], ['Dentist', 0, 14, 1], ['Lunch with Sam', 1, 12, 1], ['Review', 2, 16, 2], ['Birthday', 3, 0, 0], ['Gym', 0, 18, 1], ['Planning', 0, 9, 2], ['Call', 0, 9, 1]];
        for (const [i, [t, d, h, dur]] of ev.entries()) {
            const s = new Date(D(d, h)); const e = new Date(s.getTime() + dur * 3600e3);
            await run('INSERT OR REPLACE INTO events (id,title,start_at,end_at,all_day,place,color,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)', [`e${i}`, t, s.toISOString(), e.toISOString(), h === 0 ? 1 : 0, 'Office', ['#7c5cff', '#22c55e', '#f59e0b'][i % 3], D(-2), D(-2)]);
        }
        for (let i = 0; i < 6; i++) await run('INSERT OR REPLACE INTO notes (id,title,content,created_at,updated_at) VALUES (?,?,?,?,?)', [`n${i}`, `Note ${i + 1} about ideas`, `<p>Some <b>rich</b> content for note ${i + 1}. Lorem ipsum dolor sit amet.</p>`, D(-i), D(-i)]);
        await run("INSERT OR REPLACE INTO diary_entries (id,title,content,mood,created_at,updated_at) VALUES ('d1','A good day','Today I shipped the thing and went for a walk.','happy',?,?)", [D(0, 8), D(0, 8)]);
        for (let i = 0; i < 6; i++) await run('INSERT OR REPLACE INTO pomodoro_sessions (id,task_id,start_at,end_at,duration_minutes,interrupted,type) VALUES (?,?,?,?,?,?,?)', [`ps${i}`, 't1', D(-i, 9), D(-i, 10), 25, 0, 'focus']);
    });
}

/** Open the app on a fresh profile, seed it, reload so every context picks the data up. */
export async function openSeeded(page, route = '/', opts = {}) {
    await openApp(page, '/', { wait: 1800 });
    await seed(page);
    await page.waitForTimeout(800);
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(1800);
    if (route !== '/') await openApp(page, route, opts);
}

/** Stop animations/transitions/carets so screenshots can be compared. */
export async function freeze(page) {
    await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}' });
}

/**
 * Measure the current screen: horizontal overflow, elements poking out of the viewport, interactive
 * elements under 44x44 (hit area incl. a ::before/::after inset or a padded parent label) and text under 11px.
 * Returns { vw, scrollW, overflowX, offenders[], small[], tiny[] }.
 */
export async function measure(page, { min = 44, within = null } = {}) {
    return page.evaluate(({ min, within }) => {
        const root = within ? document.querySelector(within) : document.body;
        const vw = window.innerWidth;
        const out = { vw, scrollW: document.documentElement.scrollWidth, overflowX: document.documentElement.scrollWidth > vw + 1, offenders: [], small: [], tiny: [] };
        const sel = (el) => {
            let s = el.tagName.toLowerCase();
            if (el.id) s += `#${el.id}`;
            const c = (typeof el.className === 'string' ? el.className : '').trim().split(/\s+/).filter(Boolean).slice(0, 3).join('.');
            return s + (c ? `.${c}` : '');
        };
        const visible = (r, cs) => r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05;
        const clipped = (el) => {
            for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
                const o = getComputedStyle(p);
                if (/(hidden|auto|scroll|clip)/.test(o.overflowX)) return true;
            }
            return false;
        };
        const seen = new Set();
        for (const el of (root || document.body).querySelectorAll('*')) {
            const cs = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            if (!visible(r, cs)) continue;
            if ((r.right > vw + 1 || r.left < -1) && !clipped(el) && out.offenders.length < 25) {
                const k = sel(el);
                if (!seen.has(k)) { seen.add(k); out.offenders.push({ el: k, left: Math.round(r.left), right: Math.round(r.right) }); }
            }
            const interactive = el.matches('button,a[href],[role=button],[role=tab],[role=radio],[role=switch],[role=menuitem],input:not([type=hidden]),select,textarea,summary');
            if (!interactive || el.disabled) continue;
            // Hit area = element box grown by a pseudo-element inset (the `inset:-Npx` pattern used by mx- components).
            let w = r.width; let h = r.height;
            for (const pseudo of ['::before', '::after']) {
                const pc = getComputedStyle(el, pseudo);
                if (pc.content === 'none' || pc.position !== 'absolute') continue;
                const grow = (v) => { const n = parseFloat(v); return Number.isFinite(n) && n < 0 ? -n : 0; };
                const gx = Math.max(grow(pc.left), grow(pc.right));
                const gy = Math.max(grow(pc.top), grow(pc.bottom));
                w = Math.max(w, r.width + gx * 2); h = Math.max(h, r.height + gy * 2);
            }
            if ((w < min - 0.5 || h < min - 0.5) && r.bottom > 0 && r.top < innerHeight * 1.2 && out.small.length < 60) {
                const k = `${sel(el)}|${Math.round(w)}x${Math.round(h)}`;
                if (!seen.has(k)) {
                    seen.add(k);
                    out.small.push({ el: sel(el), w: Math.round(w), h: Math.round(h), txt: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24) });
                }
            }
            if (el.childNodes.length && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(cs.fontSize) < 11 && out.tiny.length < 30) {
                const k = `T${sel(el)}${cs.fontSize}`;
                if (!seen.has(k)) { seen.add(k); out.tiny.push({ el: sel(el), fs: cs.fontSize, txt: el.textContent.trim().slice(0, 24) }); }
            }
        }
        return out;
    }, { min, within });
}

/** Throws a readable message when a measurement has overflow or too-small hit areas. Returns the measurement. */
export function assertClean(label, m, { allowSmall = 0 } = {}) {
    const problems = [];
    if (m.overflowX) problems.push(`horizontal overflow (scrollWidth ${m.scrollW} > ${m.vw})`);
    if (m.offenders.length) problems.push(`offscreen: ${m.offenders.slice(0, 4).map((o) => o.el).join(', ')}`);
    if (m.small.length > allowSmall) problems.push(`small targets: ${m.small.slice(0, 5).map((s) => `${s.el} ${s.w}x${s.h}`).join(', ')}`);
    if (problems.length) throw new Error(`${label}: ${problems.join(' | ')}`);
    return m;
}

export function setTheme(page, theme) {
    return page.evaluate((t) => { localStorage.setItem('theme', t); document.documentElement.setAttribute('data-theme', t); }, theme);
}

/** Screenshot in dark and light. Files: <dir>/<name>.dark.png and <name>.light.png. Restores dark. */
export async function shotBoth(page, dir, name, opts = {}) {
    fs.mkdirSync(dir, { recursive: true });
    const files = [];
    for (const t of ['dark', 'light']) {
        await setTheme(page, t);
        await page.waitForTimeout(350);
        const file = path.join(dir, `${name}.${t}.png`);
        await page.screenshot({ path: file, ...opts });
        files.push(file);
    }
    await setTheme(page, 'dark');
    return files;
}

export async function shot(page, dir, name, opts = {}) {
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${name}.png`);
    await page.screenshot({ path: file, ...opts });
    return file;
}

/** Android back. Resolves after the router has had time to react. */
export async function goBack(page) {
    await page.goBack();
    await page.waitForTimeout(450);
}

/** Touch tap on a locator centre via the touchscreen (real touch events). */
export async function tap(page, locator) {
    const box = await locator.boundingBox();
    if (!box) throw new Error('tap: element has no box');
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(250);
}

/** CDP touch helpers: swipe(page,{from:[x,y],to:[x,y],steps,hold}) and longPress(page,[x,y],ms). */
export async function swipe(page, { from, to, steps = 12, hold = 0, stepMs = 12 }) {
    const cdp = await page.context().newCDPSession(page);
    const send = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    await send('touchStart', from[0], from[1]);
    if (hold) await page.waitForTimeout(hold);
    for (let i = 1; i <= steps; i++) {
        await send('touchMove', from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps);
        await page.waitForTimeout(stepMs);
    }
    await send('touchEnd', to[0], to[1]);
    await page.waitForTimeout(350);
    await cdp.detach();
}

export async function longPress(page, [x, y], ms = 600) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
    await page.waitForTimeout(ms);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(300);
    await cdp.detach();
}

/** Centre of a locator as [x, y]. */
export async function centre(locator) {
    const b = await locator.boundingBox();
    if (!b) throw new Error('centre: no box');
    return [b.x + b.width / 2, b.y + b.height / 2];
}

/** Fake a software keyboard: shrinks window.visualViewport via CSS-visible event (for --mx-kb tests). */
export async function fakeKeyboard(page, px = 300) {
    await page.evaluate((h) => { window.__mxKb = h; window.dispatchEvent(new CustomEvent('shuuchuu:fake-keyboard', { detail: h })); }, px);
    await page.waitForTimeout(200);
}

/** Group errors, ignoring known-benign noise. */
export function realErrors(errors) {
    return errors.filter((e) => !/Failed to load resource|favicon|ResizeObserver loop|net::ERR/i.test(e));
}

export function ensureDir(dir) { fs.mkdirSync(dir, { recursive: true }); return dir; }
