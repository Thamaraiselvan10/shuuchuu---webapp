// DASH-4 check: Living sky rules (src/utils/daySky.js). Plain Node. Run: node scripts/check-day-sky.mjs
import { SKY_PHASES, skyPhase, dayArc, hourLabelOf } from '../src/utils/daySky.js';

let failed = 0;
const eq = (a, b, what) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { failed++; console.log(`FAIL  ${what}\n      got  ${JSON.stringify(a)}\n      want ${JSON.stringify(b)}`); } };
const ok = (c, what) => { if (!c) { failed++; console.log(`FAIL  ${what}`); } };
const near = (a, b, what, tol = 0.005) => ok(Math.abs(a - b) <= tol, `${what}: got ${a}, want about ${b}`);

const at = (hm) => { const [h, m] = hm.split(':').map(Number); return new Date(2026, 11, 23, h, m, 0); };

/* ---- phases ---- */
eq(SKY_PHASES, ['dawn', 'day', 'dusk', 'night'], 'four phases');
eq(['04:59', '05:00', '07:59', '08:00', '17:29', '17:30', '20:59', '21:00', '00:00', '23:59'].map(t => skyPhase(at(t))),
    ['night', 'dawn', 'dawn', 'day', 'day', 'dusk', 'dusk', 'night', 'night', 'night'], 'skyPhase boundaries');

/* ---- arc, default 09:00 to 18:00 ---- */
{
    const a = dayArc({ now: at('08:00') });
    ok(!a.inWork, '08:00 is rest');
    near(a.p, 840 / 900, '08:00 rest progress');
    eq(a.body, 'sun', '08:00 shows the sun');
}
{
    const a = dayArc({ now: at('09:00') });
    ok(a.inWork, '09:00 is work'); eq(a.p, 0, '09:00 p 0');
    eq([a.startMin, a.endMin, a.startLabel, a.endLabel], [540, 1080, '9a', '6p'], 'default labels');
}
{
    const a = dayArc({ now: at('13:30') });
    ok(a.inWork, '13:30 is work'); near(a.p, 0.5, '13:30 halfway');
}
{
    const a = dayArc({ now: at('18:00') });
    ok(!a.inWork, '18:00 is rest'); eq(a.p, 0, '18:00 rest p 0');
}
eq(dayArc({ now: at('22:00') }).body, 'moon', 'night shows the moon');
eq(dayArc({ now: at('13:30'), hour12: false }).startLabel, '09', '24 h label');

/* ---- no or bad working hours fall back to 09:00 to 18:00 ---- */
{
    const a = dayArc({ now: at('13:30'), workStart: '', workEnd: 'nope' });
    eq([a.startMin, a.endMin, a.inWork], [540, 1080, true], 'empty hours fall back');
    near(a.p, 0.5, 'fallback progress');
}

/* ---- TASK-24: 09:00 to 01:00 runs past midnight ---- */
{
    const w = { workStart: '09:00', workEnd: '01:00' };
    const a = dayArc({ now: at('00:30'), ...w });
    ok(a.inWork, '00:30 is still work'); near(a.p, 930 / 960, '00:30 near the end');
    eq([a.endMin, a.endLabel, a.body], [1500, '1a', 'moon'], '00:30 end and moon');
    const b = dayArc({ now: at('01:30'), ...w });
    ok(!b.inWork, '01:30 is rest'); near(b.p, 30 / 480, '01:30 rest progress');
    const c = dayArc({ now: at('23:00'), ...w });
    ok(c.inWork, '23:00 is work'); near(c.p, 840 / 960, '23:00 progress');
}

/* ---- start equal to end: a 24 h day ---- */
for (const t of ['00:00', '08:59', '09:00', '18:00', '23:59']) {
    const a = dayArc({ now: at(t), workStart: '09:00', workEnd: '09:00' });
    ok(a.inWork && Number.isFinite(a.p) && a.p >= 0 && a.p <= 1, `24 h day at ${t}: work, no NaN (p ${a.p})`);
}

/* ---- labels ---- */
eq([0, 540, 720, 1080, 1500].map(m => hourLabelOf(m, true)), ['12a', '9a', '12p', '6p', '1a'], '12 h labels');
eq([0, 540, 1080, 1440].map(m => hourLabelOf(m, false)), ['00', '09', '18', '00'], '24 h labels');

if (failed) { console.log(`\n${failed} check(s) failed`); process.exit(1); }
console.log('day sky checks passed');
