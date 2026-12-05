// (web-only; set PLAYWRIGHT_CORE if playwright-core is elsewhere; --out <dir> or OS temp dir) Extra interaction screenshots (task window, note editor, goal wizard, habit builder, account sheet). Usage: node scripts/mobile-extra.mjs [WxH] [--out dir]
import { createRequire } from 'module'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'D:/unknown/shuuchuu-app/node_modules/playwright-core');
const oi = process.argv.indexOf('--out'); const OUT = path.resolve(oi > -1 ? process.argv[oi + 1] : path.join(os.tmpdir(), 'shuuchuu-mobile-audit')); fs.mkdirSync(OUT, { recursive: true });
const [w,h]=(process.argv[2]||'375x812').split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome' });
const ctx = await b.newContext({ viewport:{width:w,height:h}, deviceScaleFactor:2, isMobile:true, hasTouch:true });
const p = await ctx.newPage(); p.setDefaultTimeout(4000);
const shot = n => p.screenshot({ path: path.join(OUT,`${w}x${h}_x_${n}.png`) });
await p.goto('http://localhost:5173/#/'); await p.waitForTimeout(2500);
// seed minimal via audit's seed is in audit.mjs; reuse by importing text is heavy: seed tasks inline
await p.evaluate(async()=>{const {dbQuery}=await import('/src/platform/index.js');const n=new Date().toISOString();
for(const c of ['Work','Study']) for(let i=0;i<5;i++) await dbQuery(`INSERT OR REPLACE INTO tasks (id,title,category,priority,status,due_at,estimated_minutes,created_at) VALUES (?,?,?,?,?,?,?,?)`,[`x${c}${i}`,`${c} task ${i+1} that is somewhat long to wrap`,c,i%3,i==4?'completed':'pending',n,30,n]);
await dbQuery(`INSERT OR REPLACE INTO notes (id,title,content,created_at,updated_at) VALUES ('nn','My note','<p>Hello world</p>',?,?)`,[n,n]);});
await p.waitForTimeout(1500); await p.reload(); await p.waitForTimeout(2500);
const t=async(n,f)=>{try{await f();await p.waitForTimeout(700);await shot(n)}catch(e){console.log(n,'ERR',e.message.split('\n')[0])}};
await t('tasks-cats',async()=>{await p.goto('http://localhost:5173/#/tasks');await p.waitForTimeout(1000);await p.evaluate(()=>document.querySelector('.tk-cats')?.scrollIntoView())});
await t('task-window',async()=>{await p.locator('.tk-cat').first().tap()});
await t('task-window-board-menu',async()=>{await p.locator('.tw-more').first().tap()});
await t('notes-open',async()=>{await p.goto('http://localhost:5173/#/notes');await p.waitForTimeout(1000);await p.locator('.nt-row').first().tap()});
await t('goal-wizard',async()=>{await p.goto('http://localhost:5173/#/goals');await p.waitForTimeout(1000);await p.getByText(/new goal/i).first().tap()});
await t('habit-builder',async()=>{await p.goto('http://localhost:5173/#/habits');await p.waitForTimeout(1000);await p.getByText(/Close/).first().tap().catch(()=>{});await p.getByText(/new habit/i).first().tap()});
await t('account-sheet',async()=>{await p.goto('http://localhost:5173/#/');await p.waitForTimeout(800);await p.locator('.hd-me').first().tap()});
await t('notifications',async()=>{await p.goto('http://localhost:5173/#/');await p.waitForTimeout(800);await p.locator('.hd-bell').first().tap()});
await t('coins-menu',async()=>{await p.goto('http://localhost:5173/#/');await p.waitForTimeout(800);await p.locator('.hd-coins').first().tap()});
await b.close();
