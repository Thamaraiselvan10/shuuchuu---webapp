// Reusable mobile audit (web-only). Needs playwright-core: set PLAYWRIGHT_CORE=<path> (fallback D:/unknown/shuuchuu-app/node_modules/playwright-core).
// Output goes to the OS temp dir (shuuchuu-mobile-audit) unless --out is given. --desktop = 1440x900 non-mobile context.
// Usage: node scripts/mobile-audit.mjs [--desktop] [--base http://localhost:5173] [--out shots] [--vp 375x812,390x844,360x740,768x1024] [--routes all|/tasks,/goals]
// Seeds data via platform.dbQuery, screenshots every route, writes report.json + report.md (overflow, small tap targets, small text).
import { createRequire } from 'module';
import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'D:/unknown/shuuchuu-app/node_modules/playwright-core');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > -1 ? process.argv[i + 1] : d; };
const BASE = arg('base', 'http://localhost:5173');
const OUT = path.resolve(arg('out', path.join(os.tmpdir(), 'shuuchuu-mobile-audit')));
const DESKTOP = process.argv.includes('--desktop');
const VPS = arg('vp', DESKTOP ? '1440x900' : '375x812,390x844,360x740,768x1024').split(',').map(s => s.split('x').map(Number));
const ROUTES_ARG = arg('routes', 'all');
fs.mkdirSync(OUT, { recursive: true });
const ALL = ['/', '/tasks', '/goals', '/goals/g1', '/calendar', '/diary', '/focus', '/habits', '/habits/h1', '/notes', '/wellness', '/settings', '/profile', '/extensions', '/momentum', '/momentum/room', '/momentum/garden'];
const ROUTES = ROUTES_ARG === 'all' ? ALL : ROUTES_ARG.split(',').map(r => r.startsWith('/') ? r : '/' + r);

async function launch() {
  for (const channel of ['chrome', 'msedge']) { try { return await chromium.launch({ channel, headless: true }); } catch (e) { } }
  throw new Error('no chrome/edge');
}
const iso = (d) => d.toISOString();
async function seed(page) {
  await page.evaluate(async () => {
    const { dbQuery } = await import('/src/platform/index.js');
    const now = new Date(); const D = (n, h = 10) => { const d = new Date(now); d.setDate(d.getDate() + n); d.setHours(h, 0, 0, 0); return d.toISOString(); };
    const run = (s, p) => dbQuery(s, p).catch(e => console.warn('seed', s.slice(0, 40), e.message));
    const cats = ['Work', 'Study', 'Home', 'Health'];
    let n = 0;
    for (const c of cats) for (let i = 0; i < 4; i++) {
      await run(`INSERT OR REPLACE INTO tasks (id,title,description,category,priority,is_today_focus,status,due_at,estimated_minutes,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        [`t${++n}`, `${c} task ${i + 1} with a reasonably long title to test wrapping`, 'Some description', c, i % 3, i === 0 ? 1 : 0, i === 3 ? 'completed' : 'pending', D(i - 1), 25 * (i + 1), D(-3), D(-1)]);
    }
    await run(`INSERT OR REPLACE INTO subtasks (id,task_id,title,is_done) VALUES ('s1','t1','Sub one',0),('s2','t1','Sub two',1)`);
    await run(`INSERT OR REPLACE INTO goals (id,title,description,category,priority,deadline,status,created_at,updated_at) VALUES ('g1','Launch my portfolio site','Ship it','Work',1,?,'active',?,?),('g2','Run a half marathon','Train','Health',0,?,'active',?,?)`, [D(40), D(-10), D(-1), D(90), D(-10), D(-1)]);
    for (let i = 0; i < 4; i++) {
      await run(`INSERT OR REPLACE INTO goal_phases (id,goal_id,title,description,start_date,deadline,status,order_index,is_completed,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`, [`p${i}`, 'g1', `Milestone ${i + 1}: something meaningful`, 'desc', D(i * 8), D(i * 8 + 7), i === 0 ? 'completed' : 'pending', i, i === 0 ? 1 : 0, D(-10), D(-1)]);
      for (let j = 0; j < 3; j++) await run(`INSERT OR REPLACE INTO goal_steps (id,goal_id,phase_id,title,done,estimate_minutes,order_index,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)`, [`st${i}${j}`, 'g1', `p${i}`, `Step ${j + 1} of milestone ${i + 1}`, i === 0 ? 1 : 0, 30, j, D(-9), D(-1)]);
    }
    for (const [i, h] of ['Drink water', 'Read 20 pages', 'Morning run', 'Meditate'].entries()) {
      await run(`INSERT OR REPLACE INTO habits (id,title,category,created_at) VALUES (?,?,?,?)`, [`h${i + 1}`, h, 'Health', D(-30)]);
      for (let d = 0; d < 12; d++) if ((d + i) % 3) await run(`INSERT OR REPLACE INTO habit_logs (id,habit_id,completed_at) VALUES (?,?,?)`, [`hl${i}${d}`, `h${i + 1}`, D(-d, 8)]);
    }
    const ev = [['Team standup', 0, 9, 1], ['Dentist', 0, 14, 1], ['Lunch with Sam', 1, 12, 1], ['Review', 2, 16, 2], ['Birthday', 3, 0, 0], ['Gym', 0, 18, 1], ['Planning', 0, 9, 2], ['Call', 0, 9, 1]];
    for (const [i, [t, d, h, dur]] of ev.entries()) {
      const s = new Date(D(d, h)); const e = new Date(s.getTime() + dur * 3600e3);
      await run(`INSERT OR REPLACE INTO events (id,title,start_at,end_at,all_day,place,color,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)`, [`e${i}`, t, s.toISOString(), e.toISOString(), h === 0 ? 1 : 0, 'Office', ['#7c5cff', '#22c55e', '#f59e0b'][i % 3], D(-2), D(-2)]);
    }
    for (let i = 0; i < 6; i++) await run(`INSERT OR REPLACE INTO notes (id,title,content,created_at,updated_at) VALUES (?,?,?,?,?)`, [`n${i}`, `Note ${i + 1} about ideas`, `<p>Some <b>rich</b> content for note ${i + 1}. Lorem ipsum dolor sit amet.</p>`, D(-i), D(-i)]);
    await run(`INSERT OR REPLACE INTO diary_entries (id,title,content,mood,created_at,updated_at) VALUES ('d1','A good day','Today I shipped the thing and went for a walk.','happy',?,?)`, [D(0, 8), D(0, 8)]);
    for (let i = 0; i < 6; i++) await run(`INSERT OR REPLACE INTO pomodoro_sessions (id,task_id,start_at,end_at,duration_minutes,interrupted,type) VALUES (?,?,?,?,?,?,?)`, [`ps${i}`, 't1', D(-i, 9), D(-i, 10), 25, 0, 'focus']);
  });
}

const MEASURE = () => {
  const vw = window.innerWidth, out = { vw, docScrollW: document.documentElement.scrollWidth, bodyScrollW: document.body.scrollWidth, overflowX: document.documentElement.scrollWidth > vw + 1 || (document.querySelector('.page-content') ? document.querySelector('.page-content').scrollWidth > document.querySelector('.page-content').clientWidth + 1 : false), pageScrollW: document.querySelector('.page-content')?.scrollWidth, pageClientW: document.querySelector('.page-content')?.clientWidth, offenders: [], small: [], tiny: [] };
  const sel = (el) => { let s = el.tagName.toLowerCase(); if (el.id) s += '#' + el.id; const c = (typeof el.className === 'string' ? el.className : '').trim().split(/\s+/).filter(Boolean).slice(0, 3).join('.'); return s + (c ? '.' + c : ''); };
  const vis = (el, r, cs) => r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05;
  const clipped = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p); if (/(hidden|auto|scroll|clip)/.test(o.overflowX)) { const pr = p.getBoundingClientRect(); const r = el.getBoundingClientRect(); if (r.right > pr.right + 1 || r.left < pr.left - 1) return 'clipped-by:' + sel(p); return null; } } return null; };
  const seen = new Set();
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); if (!vis(el, r, cs)) continue;
    if (cs.position === 'fixed' && r.right > vw + 1 || r.right > vw + 1 || r.left < -1) {
      if (!clipped(el) && out.offenders.length < 25) { const k = sel(el); if (!seen.has(k)) { seen.add(k); out.offenders.push({ el: k, left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width) }); } }
    }
    const interactive = el.matches('button,a[href],[role=button],input:not([type=hidden]),select,textarea,[onclick],[tabindex="0"],summary,label[for]');
    if (interactive && (r.width < 40 || r.height < 40) && r.bottom > 0 && r.top < innerHeight * 3 && out.small.length < 60) {
      const k = sel(el) + '|' + Math.round(r.width) + 'x' + Math.round(r.height); if (!seen.has(k)) { seen.add(k); out.small.push({ el: sel(el), w: Math.round(r.width), h: Math.round(r.height), txt: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24) }); }
    }
    if (el.childNodes.length && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(cs.fontSize) < 12 && out.tiny.length < 30) {
      const k = 'T' + sel(el) + cs.fontSize; if (!seen.has(k)) { seen.add(k); out.tiny.push({ el: sel(el), fs: cs.fontSize, txt: el.textContent.trim().slice(0, 24) }); }
    }
  }
  return out;
};

const browser = await launch();
const report = {};
for (const [w, h] of VPS) {
  const vp = `${w}x${h}${DESKTOP ? '_desktop' : ''}`; report[vp] = {};
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: DESKTOP ? 1 : 2, isMobile: !DESKTOP, hasTouch: !DESKTOP });
  const page = await ctx.newPage(); page.setDefaultTimeout(4000); page.on('console', m => { if (m.text().startsWith('seed')) console.log(m.text().slice(0,160)); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(BASE + '/#/', { waitUntil: 'load' }); await page.waitForTimeout(2500);
  await seed(page); await page.waitForTimeout(1500); await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(2500);
  const snap = async (name, route) => {
    await page.waitForTimeout(700);
    const m = await page.evaluate(MEASURE); m.errors = errs.splice(0);
    report[vp][name] = m; await page.screenshot({ path: path.join(OUT, `${vp}_${name}.png`) });
    // full scroll height of the page-content scroller
    return m;
  };
  for (const r of ROUTES) {
    const name = r === '/' ? 'dashboard' : r.slice(1).replace(/\//g, '-');
    await page.goto(`${BASE}/#${r}`); await page.waitForTimeout(1200);
    await snap(name, r);
    // full-page content screenshot of the scroller (expanded)
    try {
      const sh = await page.evaluate(() => { const s = document.querySelector('.page-content'); return s ? [s.scrollHeight, s.clientHeight] : null; });
      if (sh && sh[0] > sh[1] + 50 && w === 375 && !DESKTOP) { await page.setViewportSize({ width: w, height: Math.min(sh[0] + 120, 4000) }); await page.waitForTimeout(500); await page.screenshot({ path: path.join(OUT, `${vp}_${name}_full.png`) }); await page.setViewportSize({ width: w, height: h }); }
    } catch (e) { }
  }
  // extra states
  const tryStep = async (name, fn) => { try { await fn(); await snap(name); } catch (e) { report[vp][name] = { error: e.message.slice(0, 120) }; } };
  if (ROUTES_ARG === 'all') {
    await tryStep('drawer', async () => { await page.goto(BASE + '/#/'); await page.waitForTimeout(800); await page.locator('.header button').first().tap(); await page.waitForTimeout(600); });
    await page.keyboard.press('Escape'); await page.goto(BASE + '/#/'); await page.waitForTimeout(500);
    for (const v of ['day', 'week', 'month', 'agenda']) await tryStep('calendar-' + v, async () => { await page.goto(BASE + '/#/calendar'); await page.waitForTimeout(900); await page.getByRole('radio', { name: new RegExp('^' + v, 'i') }).first().tap(); });
    await tryStep('new-task-modal', async () => { await page.goto(BASE + '/#/tasks'); await page.waitForTimeout(900); await page.getByRole('button', { name: /new task|add task|\+/i }).first().tap(); await page.waitForTimeout(500); });
    await tryStep('command-palette', async () => { await page.goto(BASE + '/#/'); await page.waitForTimeout(500); await page.keyboard.press('Control+K'); await page.waitForTimeout(500); });
    await tryStep('goal-wizard', async () => { await page.goto(BASE + '/#/goals'); await page.waitForTimeout(900); await page.getByText(/new goal/i).first().tap(); await page.waitForTimeout(500); });
    await tryStep('habit-builder', async () => { await page.goto(BASE + '/#/habits'); await page.waitForTimeout(900); await page.getByText(/new habit|add habit|first habit/i).first().tap(); await page.waitForTimeout(500); });
    await tryStep('account-sheet', async () => { await page.goto(BASE + '/#/'); await page.waitForTimeout(700); await page.locator('.hd-me').first().tap(); await page.waitForTimeout(500); });
  }
  await ctx.close();
}
await browser.close();
fs.writeFileSync(path.join(OUT, `report_${VPS.map(v=>v.join('x')).join('_')}.json`), JSON.stringify(report, null, 2));
let md = '# Mobile audit\n';
for (const [vp, pages] of Object.entries(report)) {
  md += `\n## ${vp}\n`;
  for (const [n, m] of Object.entries(pages)) {
    if (m.error) { md += `- ${n}: STEP ERROR ${m.error}\n`; continue; }
    md += `- **${n}** overflowX=${m.overflowX} (doc ${m.docScrollW}/${m.vw}, page-content ${m.pageScrollW}/${m.pageClientW}) offenders=${m.offenders.length} smallTargets=${m.small.length} tinyText=${m.tiny.length} errors=${m.errors.length}\n`;
    for (const o of m.offenders.slice(0, 6)) md += `    - overflow ${o.el} L${o.left} R${o.right}\n`;
  }
}
fs.writeFileSync(path.join(OUT, `report_${VPS.map(v=>v.join('x')).join('_')}.md`), md);
console.log(md);
