// GAME-8 G-A check: Shuuchuu Garden rules (src/utils/gardenFields.js, gardenLife.js, gardenEssence.js) and the species catalog.
// Plain Node. Run: node scripts/check-garden-life.mjs
import * as S from '../src/data/gardenSpecies.js';
import * as F from '../src/utils/gardenFields.js';
import * as L from '../src/utils/gardenLife.js';
import * as E from '../src/utils/gardenEssence.js';
import * as C from '../src/utils/gardenCamera.js';
import * as T from '../src/utils/gardenTools.js';
import * as K from '../src/utils/gardenTank.js';
import { SPECIES as OLD } from '../src/data/gardenItems.js';
import * as R from '../src/utils/gardenRelax.js';
import { DECOR } from '../src/data/gardenDecor.js';
import * as N from '../src/utils/navSignals.js';

let failed = 0;
const eq = (a, b, what) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { failed++; console.log(`FAIL  ${what}\n      got  ${JSON.stringify(a)}\n      want ${JSON.stringify(b)}`); } };
const ok = (c, what) => { if (!c) { failed++; console.log(`FAIL  ${what}`); } };
const near = (a, b, what, tol = 1e-6) => ok(Math.abs(a - b) <= tol, `${what}: got ${a}, want ${b}`);

const H = L.HOUR;
const T0 = new Date('2026-12-22T08:00:00.000Z');
const at = (h) => new Date(T0.getTime() + h * H);
const iso = (h) => at(h).toISOString();
const plant = (species, o = {}) => ({ id: `p-${species}`, species, planted_at: iso(0), watered_at: iso(0), growth_ms: 0, last_tick: iso(0), bloomed_at: null, full_at: null, returned_at: null, variant: null, ...o });

/* ---- catalog ---- */
eq(S.SPECIES.length, 19, '10 flowers, 4 shrubs, 5 trees');
eq(['flower', 'shrub', 'tree'].map(k => S.speciesOfKind(k).length), [10, 4, 5], 'kinds');
ok(new Set(S.SPECIES.map(s => s.id)).size === S.SPECIES.length, 'species ids are unique');
for (const o of OLD) {
    const n = S.SPECIES_BY_ID[o.id];
    ok(n && n.kind === 'flower', `old flower ${o.id} is kept`);
    if (n) { eq([n.name, n.growHours, n.look.petal, n.look.center, n.look.stem, n.fact], [o.name, o.growHours, o.petal, o.center, o.stem, o.fact], `${o.id} keeps its name, grow time, colours and fact`); }
}
const RANGE = { flower: { grow: [24, 72], full: 48, ess: [5, 15] }, shrub: { grow: [72, 120], full: 72, ess: [20, 35] }, tree: { grow: [120, 240], full: 96, ess: [50, 120] } };
for (const s of S.SPECIES) {
    const r = RANGE[s.kind];
    ok(s.growHours >= r.grow[0] && s.growHours <= r.grow[1], `${s.id}: grow time in the brief range`);
    eq(s.fullHours, r.full, `${s.id}: full window`);
    ok(s.essence >= r.ess[0] && s.essence <= r.ess[1] && s.essence <= E.capacityAt(1), `${s.id}: essence in range and fits the first tank`);
    eq(s.kind === 'tree' ? [2, 2] : [1, 1], [s.footprint.w, s.footprint.d], `${s.id}: footprint`);
    eq(s.waterSpanHours, s.kind === 'tree' ? 12 : 24, `${s.id}: water span`);
    ok(s.thirstHours > 0 && s.thirstHours < s.waterSpanHours && s.unlockLevel >= 1 && s.unlockLevel <= E.MAX_LEVEL && s.fact && s.emoji, `${s.id}: thirst, unlock level, fact`);
    ok(s.look && (s.kind === 'tree' ? s.look.leaf && s.look.trunk && s.look.crown : s.look.petal || s.look.leaf), `${s.id}: look hints`);
}
eq(S.SPECIES.filter(s => s.unlockLevel === 1).length >= 6, true, 'six seeds are free to use at level 1');

/* ---- fields ---- */
eq(F.allFields().length, 9, 'nine fields');
eq(F.allFields().map(f => f.id).slice(0, 4), ['f0_0', 'f1_0', 'f2_0', 'f0_1'], 'field ids in map order');
eq(F.CENTRE_ID, 'f1_1', 'centre field id');
eq(F.parseFieldId('f2_0'), { fx: 2, fz: 0 }, 'parse field id');
eq(F.parseFieldId('x'), null, 'bad field id');
eq(F.tileId('f1_1', 3, 4), 'f1_1:3:4', 'tile id');
eq(F.tileId({ fx: 0, fz: 2 }, 0, 0), 'f0_2:0:0', 'tile id from a field');
eq(F.parseTileId('f1_1:3:4'), { field_id: 'f1_1', x: 3, z: 4 }, 'parse tile id');
eq(F.parseTileId('f1_1:3'), null, 'bad tile id');
eq(F.fieldTiles(1, 1).length, 25, '25 tiles in a field');
eq(F.allFields().length * F.fieldTiles(0, 0).length, 225, '225 tiles on the map');
ok(new Set(F.fieldTiles(1, 1).map(t => t.id)).size === 25, 'tile ids are unique');
eq(F.fieldTiles(1, 1)[7], F.fieldTiles(1, 1)[7], 'tiles are deterministic');
eq(F.fieldTiles(1, 1).map(t => t.wild_kind), F.fieldTiles(1, 1).map(t => t.wild_kind), 'wild kinds are deterministic');
ok(F.fieldTiles(0, 0).every(t => F.WILD_KINDS.includes(t.wild_kind) && t.soil === 'wild'), 'wild tiles by default');
eq(F.fieldTiles(1, 1, (x, z) => (x === 2 && z === 2 ? 'tilled' : 'cleared')).filter(t => t.soil === 'tilled').length, 1, 'soilFor sets the start soil');
eq(F.neighbours(1, 1).map(n => n.id), ['f1_0', 'f2_1', 'f1_2', 'f0_1'], 'centre has four neighbours');
eq(F.neighbours(0, 0).map(n => n.dir), ['east', 'south'], 'a corner has two');
eq(F.neighbour(2, 1, 'east'), null, 'no field beyond the edge');
eq(F.neighbour(1, 1, 'north').id, 'f1_0', 'north of the centre');
eq(F.stepByKey(1, 1, 'ArrowLeft'), { fx: 0, fz: 1 }, 'arrow left');
eq(F.stepByKey(1, 1, 'w'), { fx: 1, fz: 0 }, 'W goes north');
eq(F.stepByKey(0, 0, 'a'), { fx: 0, fz: 0 }, 'edge stays');
eq(F.stepByKey(1, 1, 'x'), { fx: 1, fz: 1 }, 'other keys do nothing');
eq(F.OPEN_ORDER.length, 8, 'eight wild fields open in order');
eq(new Set(F.OPEN_ORDER.map(f => f.id)).size, 8, 'open order has no repeats');
ok(!F.OPEN_ORDER.some(f => f.id === F.CENTRE_ID), 'open order excludes the centre');
eq(F.OPEN_ORDER.slice(0, 4).map(f => f.id), ['f1_0', 'f2_1', 'f1_2', 'f0_1'], 'the four sides open first');
eq(F.inField(4, 4) && !F.inField(5, 0) && !F.inField(-1, 0), true, 'inField');

// trees: 2 x 2
eq(F.treeTiles(1, 2), [{ x: 1, z: 2 }, { x: 2, z: 2 }, { x: 1, z: 3 }, { x: 2, z: 3 }], 'a tree covers four tiles');
eq([F.fits(3, 3, { w: 2, d: 2 }), F.fits(4, 0, { w: 2, d: 2 }), F.fits(0, 4, { w: 2, d: 2 }), F.fits(4, 4), F.fits(5, 0)], [true, false, false, true, false], 'a tree fits only where all four tiles are in the field');
const soilMap = { '1,1': 'tilled', '2,1': 'tilled', '1,2': 'rich', '2,2': 'tilled', '0,0': 'cleared', '3,3': 'wild' };
const soilOf = (x, z) => soilMap[`${x},${z}`] || 'cleared';
eq(F.canPlantAt({ x: 1, z: 1, footprint: { w: 2, d: 2 }, soilOf }).ok, true, 'tree on tilled and rich soil');
eq(F.canPlantAt({ x: 0, z: 0, footprint: { w: 2, d: 2 }, soilOf }).reason, 'Till the soil first', 'cleared tile under a tree');
eq(F.canPlantAt({ x: 3, z: 3, soilOf }).reason, 'Clear the land first', 'wild tile');
eq(F.canPlantAt({ x: 1, z: 1, soilOf, occupied: new Set(['1,1']) }).reason, 'Something is already growing here', 'occupied');
eq(F.canPlantAt({ x: 1, z: 1, footprint: { w: 2, d: 2 }, soilOf, occupied: F.occupiedTiles([{ x: 2, z: 2 }]) }).ok, false, 'a flower on one corner blocks the tree');
eq(F.canPlantAt({ x: 4, z: 4, footprint: { w: 2, d: 2 }, soilOf }).ok, false, 'a tree cannot hang over the edge');
eq(F.canPlantAt({ x: 1, z: 1, soilOf, fieldOpen: false }).ok, false, 'a wild field takes no seeds');
eq(F.occupiedTiles([{ species: 'maple', x: 0, z: 0 }], (p) => S.SPECIES_BY_ID[p.species].footprint).size, 4, 'occupiedTiles counts the footprint');

// camera framing
const c11 = F.fieldFraming(1, 1);
eq(c11.centre, { x: 0, z: 0 }, 'centre field is at the origin');
near(c11.size, F.FIELD_SIZE + F.FIELD_MARGIN * 2, 'framing size is the field plus margin');
ok(c11.distance > 0, 'framing distance');
const fE = F.fieldFraming(2, 1);
eq([fE.centre.x, fE.centre.z], [F.FIELD_PITCH, 0], 'east field centre is a pitch away');
ok(F.fieldFraming(1, 1, { aspect: 0.5 }).distance > F.fieldFraming(1, 1, { aspect: 2 }).distance, 'a narrower window sits further back');
ok(F.mapFraming().size > F.fieldFraming(1, 1).size * 2, 'the map view shows far more');
eq(F.tileWorld(1, 1, 0, 0), { x: -2, z: -2 }, 'top-left tile of the centre field');
eq(F.tileWorld(1, 1, 4, 4), { x: 2, z: 2 }, 'bottom-right tile of the centre field');
eq(F.footprintWorld(1, 1, 1, 1, { w: 2, d: 2 }), { x: -0.5, z: -0.5 }, 'a tree sits on the shared corner of its tiles');
eq(F.clampField(5, -3), { fx: 2, fz: 0 }, 'clampField');

/* ---- stages ---- */
eq([0, 0.09, 0.1, 0.34, 0.35, 0.64, 0.65, 0.99, 1].map(L.stageFor), ['seed', 'seed', 'sprout', 'sprout', 'young', 'young', 'mature', 'mature', 'full'], 'stage by fraction');
eq(L.STAGES, ['seed', 'sprout', 'young', 'mature', 'full', 'returned'], 'six stages');

/* ---- growth tick ---- */
{
    const p = plant('sunflower'); // 24 h, span 24 h
    let t = L.tick(p, at(6));
    eq(t.growth_ms, 6 * H, 'six hours watered is six hours grown');
    t = L.tick(p, at(30));
    eq([t.growth_ms, t.full_at, t.bloomed_at], [24 * H, iso(24), iso(24)], 'full at exactly the grow time, not at the check time');
    // a plant with more grow time than one watering: growth pauses when the span ends
    const d = plant('lavender'); // 60 h
    eq(L.tick(d, at(40)).growth_ms, 24 * H, 'growth stops 24 h after watering (the pause)');
    eq(L.tick(d, at(40)).full_at, null, 'not full while paused');
    const w2 = { ...d, ...L.tick(d, at(40)), watered_at: iso(40) };
    eq(L.tick(w2, at(50)).growth_ms, 34 * H, 'watering again restarts growth');
    // nothing counts before watering
    eq(L.tick(plant('daisy', { watered_at: null }), at(10)).growth_ms, 0, 'never watered: no growth');
    // growth never goes down, last_tick never goes back
    eq(L.tick(plant('daisy', { growth_ms: 5 * H, last_tick: iso(5), watered_at: iso(0) }), at(2)).last_tick, iso(5), 'last_tick does not go back');
    // trees: 12 h span
    const tr = plant('maple'); // 168 h
    eq(L.tick(tr, at(20)).growth_ms, 12 * H, 'a tree grows only 12 h per watering');
    const tr2 = { ...tr, ...L.tick(tr, at(12)), watered_at: iso(12) };
    eq(L.tick(tr2, at(24)).growth_ms, 24 * H, 'two waterings of 12 h make 24 h');
    // compost
    const rich = plant('sunflower', { variant: 'rich' });
    near(L.tick(rich, at(10)).growth_ms, 11.5 * H, 'compost: +15 % growth', 2);
    eq(L.tick(rich, at(30)).full_at, new Date(T0.getTime() + (24 / 1.15) * H).toISOString(), 'compost: full sooner (exact time)');
    // old bloomed rows are full
    eq(L.tick(plant('tulip', { bloomed_at: iso(-1), growth_ms: 36 * H }), at(5)).full_at, iso(-1), 'an old bloomed row keeps its time as full_at');
    // returned plants do not move
    eq(L.tick(plant('sunflower', { returned_at: iso(1), growth_ms: 24 * H, full_at: iso(0) }), at(5)).growth_ms, 24 * H, 'a returned plant stays');
    // sunshine
    eq(L.withSunshine(plant('sunflower', { growth_ms: 5 * H }), at(1)).growth_ms, 8 * H, 'sunshine is +3 h');
    eq(L.withSunshine(plant('sunflower', { growth_ms: 22 * H }), at(1)).full_at, iso(1), 'sunshine can make it full');
    eq(L.withSunshine(plant('sunflower', { growth_ms: 24 * H, full_at: iso(0) }), at(1)).growth_ms, 24 * H, 'sunshine does not push past full');
}

/* ---- view: thirsty, dry, full, waiting ---- */
{
    const p = plant('sunflower');
    eq([L.view(p, at(2)).thirsty, L.view(p, at(6)).thirsty], [false, true], 'thirsty after six hours');
    eq([L.view(p, at(23)).dry, L.view(plant('lavender'), at(25)).dry], [false, true], 'dry once the water span is over');
    eq(L.view(plant('lavender'), at(25)).etaText, 'Waiting for a drink', 'dry text');
    eq(L.view(plant('maple'), at(5)).thirsty, true, 'trees get thirsty sooner (5 h)');
    eq(L.view(p, at(1)).stage, 'seed', 'seed stage');
    eq(L.view(p, at(4)).stage, 'sprout', 'sprout stage');
    eq(L.view(p, at(10)).stage, 'young', 'young stage');
    eq(L.view(p, at(20)).stage, 'mature', 'mature stage');
    const f = L.view(p, at(30));
    eq([f.stage, f.full, f.leaving], ['full', true, false], 'full stage');
    eq(L.view(p, at(30)).etaText, 'At its fullest', 'full text');
    ok(L.view(p, at(30)).returnAt.getTime() === at(24 + 48).getTime(), 'return time is full_at plus the full window');
    const late = L.view(p, at(80), { waiting: true });
    eq([late.leaving, late.waiting, late.etaText], [true, true, 'Waiting for room in the tank'], 'full window over and the tank is full');
    eq(L.view(plant('sunflower', { returned_at: iso(50), full_at: iso(24), growth_ms: 24 * H }), at(80)).stage, 'returned', 'returned stage');
    ok(L.view(plant('sunflower'), at(1)).eta instanceof Date, 'a watered plant has an eta');
    eq(L.view(plant('lavender'), at(1)).eta, null, 'no honest eta when the water will run out first');
}

/* ---- the full window and the return ---- */
{
    const p = plant('sunflower', { growth_ms: 24 * H, full_at: iso(0), bloomed_at: iso(0), essence: 6 });
    eq([L.windowOver(p, at(47)), L.windowOver(p, at(48))], [false, true], 'a flower is full for 48 h');
    eq(L.windowOver(plant('maple', { growth_ms: 168 * H, full_at: iso(0) }), at(95)), false, 'a tree is full for 96 h');
    eq(L.windowOver(plant('maple', { growth_ms: 168 * H, full_at: iso(0) }), at(96)), true, 'a tree returns after 96 h');
    eq(L.windowOver(plant('sunflower'), at(500)), false, 'a growing plant never returns');
    eq(L.windowOver({ ...p, returned_at: iso(49) }, at(60)), false, 'a returned plant does not return twice');
    eq(L.essenceOf(p), 6, 'stored essence');
    eq(L.essenceOf(plant('maple')), 70, 'species essence when none stored');
    // room in the tank
    const a = plant('sunflower', { id: 'a', growth_ms: 24 * H, full_at: iso(0), essence: 6 });
    const b = plant('daisy', { id: 'b', growth_ms: 24 * H, full_at: iso(1), essence: 5 });
    const c = plant('poppy', { id: 'c', growth_ms: 48 * H, full_at: iso(2), essence: 10 });
    const grow = plant('tulip', { id: 'g' });
    let r = L.planReturns([c, b, a, grow], at(100), 100);
    eq(r.returning.map(x => x.id), ['a', 'b', 'c'], 'all three return in order of time when there is room');
    eq([r.waiting, r.room], [[], 79], 'room left');
    r = L.planReturns([c, b, a], at(100), 11);
    eq([r.returning.map(x => x.id), r.waiting], [['a', 'b'], ['c']], 'plants wait at full when the tank has no room');
    eq(r.room, 0, 'room used');
    r = L.planReturns([c, b, a], at(100), 0);
    eq([r.returning.length, r.waiting], [0, ['a', 'b', 'c']], 'a full tank returns nothing and loses nothing');
    r = L.planReturns([c, b, a], at(100), 5);
    eq(r.returning.map(x => x.id), ['b'], 'a smaller one slips in when the bigger one does not fit');
    eq(L.planReturns([c, b, a], at(40), 100).returning.length, 0, 'nothing is due before the window is over');
    const s = L.summarize([a, b, grow], at(100), 0);
    eq([s.count, s.full, s.waiting, s.returning], [3, 2, 2, 0], 'summary counts waiting plants');
    eq(L.summarize([a, { ...b, returned_at: iso(60) }], at(100), 100).count, 1, 'returned plants are not live');
}

/* ---- soil state machine ---- */
eq(['wild', 'cleared', 'tilled', 'rich'].map(s => L.nextSoil(s, 'clear')), ['cleared', null, null, null], 'clear: wild -> cleared');
eq(['wild', 'cleared', 'tilled', 'rich'].map(s => L.nextSoil(s, 'till')), [null, 'tilled', null, null], 'till: cleared -> tilled');
eq(['wild', 'cleared', 'tilled', 'rich'].map(s => L.nextSoil(s, 'compost')), [null, null, 'rich', null], 'compost: tilled -> rich');
eq(['wild', 'cleared', 'tilled', 'rich'].map(s => L.nextSoil(s, 'plant')), [null, null, 'tilled', 'tilled'], 'plant: tilled or rich only, the compost is used up');
eq(['wild', 'cleared', 'tilled', 'rich'].map(s => L.nextSoil(s, 'return')), [null, null, 'cleared', 'cleared'], 'return: back to cleared, you till again');
eq(L.nextSoil('wild', 'nope'), null, 'unknown action');
eq([L.plantVariantFor(['tilled', 'rich']), L.plantVariantFor(['tilled'])], ['rich', null], 'any rich tile gives the compost bonus');
eq(F.CLEAR_CLICKS.stump > F.CLEAR_CLICKS.grass, true, 'stumps take a few clicks');

/* ---- essence, tank, levels ---- */
eq([1, 2, 3, 4, 5].map(E.capacityAt), [100, 150, 220, 300, 400], 'tank capacity 100, 150, 220 ...');
ok(Array.from({ length: 14 }, (_, i) => E.capacityAt(i + 1)).every((v, i, a) => i === 0 || v > a[i - 1]), 'capacity always grows');
eq(E.LEVELS[1].capacity, 100, 'level 1 tank');
eq(E.unlocksAt(2).field, 'f1_0', 'level 2 opens the first wild field');
eq(E.unlocksAt(1).field, null, 'level 1 has no new field');
eq(E.unlockedAt(1).fields, ['f1_1'], 'level 1: only the centre field');
eq(E.unlockedAt(E.MAX_LEVEL).fields.length, 9, 'all nine fields by the top level');
eq(E.unlockedAt(3).fields, ['f1_1', 'f1_0', 'f2_1'], 'level 3: two neighbours');
eq(E.unlockedAt(E.MAX_LEVEL).species.length, S.SPECIES.length, 'every species is unlocked by the top level');
ok(E.unlockedAt(1).species.every(id => S.SPECIES_BY_ID[id].unlockLevel === 1), 'level 1 species');
ok(E.toolUnlocked('sprinkler', 5) && !E.toolUnlocked('sprinkler', 4) && E.toolUnlocked('wheelbarrow', 8), 'tools unlock by level');
eq([E.speciesUnlocked('maple', 5), E.speciesUnlocked('maple', 6), E.speciesUnlocked('nope', 9)], [false, true, false], 'speciesUnlocked');
eq(E.levelNeeded({ species: ['sunflower'], openFields: 0 }), 1, 'a new garden needs level 1');
eq(E.levelNeeded({ species: ['hydrangea'], openFields: 1 }), 3, 'an old garden with hydrangea and one patch lands on level 3');
eq(E.levelNeeded({ species: [], openFields: 4 }), 5, 'four opened patches need level 5');

eq(E.tankAmount([{ amount: 6 }, { amount: 70 }, { amount: -76 }, { amount: 5 }]), 5, 'the tank is the sum of the ledger');
eq(E.tankAmount([{ amount: -10 }]), 0, 'never below zero');
eq(E.addEssence(90, 6, 100), { amount: 96, added: 6, overflow: 0 }, 'add essence');
eq(E.addEssence(98, 6, 100), { amount: 100, added: 2, overflow: 4 }, 'add essence with a cap');
eq(E.roomLeft(30, 100), 70, 'room left');
near(E.fillRatio(50, 100), 0.5, 'fill ratio');
eq(E.fillRatio(500, 100), 1, 'fill ratio is capped');
eq(E.returnRow({ id: 'x1' }, 12, 'T'), { id: 'return:x1', amount: 12, kind: 'return', created_at: 'T' }, 'return ledger row has a unique key per plant');
eq(E.canPour({ amount: 99, level: 1 }), false, 'a tank that is not full cannot be poured');
eq(E.canPour({ amount: 100, level: 1 }), true, 'a full tank can be poured');
eq(E.canPour({ amount: 85, level: 1, waiting: 2 }), true, 'a nearly full tank with plants waiting can be poured');
eq(E.canPour({ amount: 50, level: 1, waiting: 2 }), false, 'a half tank cannot, even when plants wait');
eq(E.canPour({ amount: 5000, level: E.MAX_LEVEL }), false, 'no pouring past the top level');
{
    const r = E.pour({ amount: 100, level: 1 }, 'T');
    eq([r.level, r.amount, r.capacity], [2, 0, 150], 'pour: level up, tank empties, capacity grows');
    eq(r.row, { id: 'pour:2', amount: -100, kind: 'pour', created_at: 'T' }, 'pour row empties the whole tank');
    eq(E.tankAmount([{ amount: 100 }, r.row]), 0, 'ledger after a pour is empty');
    eq(r.unlocks.field, 'f1_0', 'pour unlocks the next field');
    eq(E.pour({ amount: 10, level: 1 }), null, 'pour refuses a low tank');
    const r3 = E.pour({ amount: 150, level: 2 }, 'T');
    eq([r3.level, r3.row.id], [3, 'pour:3'], 'the next pour has its own unique id');
}

/* ---- G-B: camera, glide and map badges (src/utils/gardenCamera.js) ---- */
{
    near(C.easeInOut(0), 0, 'ease starts at 0'); near(C.easeInOut(1), 1, 'ease ends at 1'); near(C.easeInOut(0.5), 0.5, 'ease is symmetric');
    ok(C.easeInOut(0.25) < 0.25 && C.easeInOut(0.75) > 0.75, 'ease is slow at the ends');
    eq([C.glideT(0), C.glideT(C.GLIDE_MS), C.glideT(C.GLIDE_MS * 5)], [0, 1, 1], 'a glide goes 0 to 1 and stops');
    eq(C.glideT(10, 0), 1, 'reduced motion jumps');
    eq([C.glideMs(false), C.glideMs(true)], [600, 0], 'about 0.6 s, none with reduced motion');
    eq(C.clampLook({ az: 9, polar: -9, zoom: 99 }), { az: C.LOOK_LIMITS.az, polar: -C.LOOK_LIMITS.polar, zoom: C.LOOK_LIMITS.zoomMax }, 'the look stays inside its allowance');
    eq(C.clampLook({ zoom: 0.01 }).zoom, C.LOOK_LIMITS.zoomMin, 'zoom floor');
    eq(C.isNeutralLook(C.NEUTRAL_LOOK), true, 'neutral look');
    // Field pose: straight over the field centre, far enough to fit it
    const p = C.poseFor({ mode: 'field', fx: 1, fz: 1, aspect: 16 / 9 });
    near(p.target[0], 0, 'field view looks at the centre field (x)'); near(p.target[2], 0, 'field view looks at the centre field (z)');
    near(p.position[0], 0, 'straight on: no sideways offset'); ok(p.position[2] > 0 && p.position[1] > p.position[2], 'camera is above and a little in front');
    const q = C.poseFor({ mode: 'field', fx: 2, fz: 0, aspect: 16 / 9 });
    near(q.target[0], F.FIELD_PITCH, 'east field centre'); near(q.target[2], -F.FIELD_PITCH, 'north field centre');
    near(q.position[0] - q.target[0], 0, 'every field is framed the same way'); near(q.position[1], p.position[1], 'same height for every field');
    // The whole field is inside the view
    {
        const vFov = (C.FOV * Math.PI) / 180, halfH = Math.tan(vFov / 2);
        const fits = (aspect) => { const pose = C.poseFor({ mode: 'field', fx: 1, fz: 1, aspect }); const d = Math.hypot(pose.position[1] - pose.target[1], pose.position[2] - pose.target[2]); return d * Math.min(halfH, halfH * aspect) >= F.FIELD_SIZE / 2; };
        ok(fits(16 / 9) && fits(4 / 3) && fits(1), 'the 5 x 5 tiles fit the view at wide, standard and square windows');
    }
    const m = C.poseFor({ mode: 'map', aspect: 16 / 9 });
    ok(m.distance > p.distance * 2.4, 'map view is much farther out than a field view'); near(m.target[0], 0, 'map view looks at the middle of the map');
    ok(C.poseFor({ mode: 'field', look: { zoom: 1.3 } }).distance > p.distance, 'zoom out moves the camera back');
    ok(Math.abs(C.poseFor({ mode: 'field', look: { az: 0.4 } }).position[0]) > 0.5, 'turning moves the camera sideways');
    ok(C.poseFor({ mode: 'field', look: { az: 99 } }).position[0] < C.poseFor({ mode: 'field', look: { az: 0.5 } }).position[0] + 1e-9, 'the look is clamped before it moves the camera');
    const mid = C.mixPose(p, q, 0.5);
    near(mid.target[0], F.FIELD_PITCH / 2, 'a glide passes halfway between two fields'); eq(C.mixPose(p, q, 1).target, q.target, 'a glide ends on the goal'); eq(C.mixPose(p, q, 0).position, p.position, 'a glide starts on the start');
    eq([C.fieldName(1, 1), C.fieldName(1, 0), C.fieldName(0, 2)], ['Home field', 'North field', 'South-west field'], 'field names');
    eq(F.allFields().every(f => C.fieldName(f.fx, f.fz) !== 'Field'), true, 'every field has a name');
    eq(C.fieldCoords(0, 0), 'column 1 of 3, row 1 of 3', 'field coordinates'); eq(C.fieldChip(1, 1), 'Home field (2, 2)', 'field chip');

    // Badges per field from fields, plants, tiles and level
    const fields = F.allFields().map(f => ({ ...f, state: f.id === 'f1_1' || f.id === 'f1_0' ? 'open' : 'wild' }));
    const tiles = [...F.fieldTiles(1, 1, (x, z) => (z === 0 ? 'tilled' : 'cleared')), ...F.fieldTiles(1, 0, () => 'wild')];
    const sun = plant('sunflower', { id: 'a', field_id: 'f1_1', x: 0, z: 0, watered_at: iso(-10), planted_at: iso(-10), last_tick: iso(-10) });     // thirsty after 6 h, growing
    const full = plant('daisy', { id: 'b', field_id: 'f1_1', x: 1, z: 0, full_at: iso(-2), bloomed_at: iso(-2), growth_ms: 24 * H, watered_at: iso(-3) });
    const gone = plant('tulip', { id: 'c', field_id: 'f1_1', x: 2, z: 0, returned_at: iso(-1) });
    const cherry = plant('cherry-blossom', { id: 'd', field_id: 'f1_1', x: 3, z: 0 });
    const B = C.fieldBadges({ fields, plants: [sun, full, gone, cherry], tiles, level: 3, now: at(0) });
    eq(Object.keys(B).length, 9, 'a badge entry for every field');
    eq([B.f1_1.thirsty, B.f1_1.ready, B.f1_1.growing], [1, 1, 2], 'thirsty, ready and growing plants of the home field (returned ones do not count)');
    eq(B.f1_1.free, 1, 'free tilled tiles: a row of five, minus two flowers and a tree that covers two of them');
    eq([B.f1_1.open, B.f1_1.wild, B.f1_1.locked], [true, false, false], 'the home field is open');
    eq([B.f1_0.open, B.f1_0.locked], [true, false], 'an opened field');
    eq([B.f2_1.wild, B.f2_1.locked], [true, false], 'level 3 unlocks the second wild field, which is still wild');
    eq([B.f1_2.wild, B.f1_2.locked, B.f0_0.locked], [true, true, true], 'wild fields above the level are locked');
    eq(C.fieldBadges({ fields, plants: [], tiles: [], level: 10, now: at(0) }).f0_0.locked, false, 'every field is unlocked at the top level');
    eq(C.badgeChips(B.f1_1).map(c => c.kind), ['thirsty', 'ready'], 'chips: thirsty first, then ready');
    eq(C.badgeChips(B.f1_2), [{ kind: 'locked', n: 0, label: 'Opens at level 4' }], 'a locked field says the level it opens at');
    eq(C.badgeChips(B.f2_1), [{ kind: 'openable', n: 0, label: 'Ready to open' }], 'an unlocked wild field says it is ready to open');
    eq(C.badgeChips({ ...B.f1_0, free: 4 }).map(c => c.kind), ['free'], 'a quiet open field with free soil shows the free count');
    eq(C.badgeChips(undefined), [], 'no badge, no chips');
    ok(C.fieldSummary(B.f1_1).includes('water'), 'the field summary mentions thirst');
    // Sky follows the time of day
    eq(['morning', 'day', 'evening'].map(ph => C.gardenSkyId(ph, new Date(2026, 11, 22, 10))), ['morning', 'day', 'sunset'], 'sky for a phase');
    eq([C.gardenSkyId('evening', new Date(2026, 11, 22, 22)), C.gardenSkyId('evening', new Date(2026, 11, 22, 2)), C.gardenSkyId('evening', new Date(2026, 11, 22, 19))], ['night', 'night', 'sunset'], 'night after 21:00 and before 05:00');
}

/* ---- G-C: tools, sweeps, the can ---- */
{
    eq(T.TOOLS.map(t => t.key), ['1', '2', '3', '4', '5', '6', '7', '8'], 'eight tools on keys 1 to 8');
    eq(T.TOOLS.map(t => t.id), ['hands', 'clear', 'till', 'compost', 'seeds', 'water', 'sun', 'decor'], 'tool order');
    eq([T.toolByKey('5').id, T.toolByKey('9'), T.toolByKey('0')], ['seeds', null, null], 'keys map to tools');
    eq([T.clampCan(99), T.clampCan(-3), T.clampCan('4'), T.clampCan(undefined)], [T.CAN_MAX, 0, 4, 0], 'the can level is kept inside 0..max');
    eq(T.canText(7), `7 of ${T.CAN_MAX}`, 'can text');
    eq([T.growText(24), T.growText(36), T.growText(72), T.growText(216)], ['1 day', '2 days', '3 days', '9 days'], 'grow time as people say it');
    eq(T.lockedText(4), 'Opens at level 4', 'locked seed text');

    const soils = (map) => (x, z) => map[`${x},${z}`] || 'wild';
    const cell = (o = {}) => ({ x: 1, z: 1, soil: 'wild', fieldOpen: true, locked: false, occupied: new Set(), plant: null, soilOf: () => 'wild', ...o });
    // soil tools follow the soil state machine
    eq([T.checkTool('clear', cell({ soil: 'wild' })).ok, T.checkTool('clear', cell({ soil: 'cleared' })).ok, T.checkTool('clear', cell({ soil: 'tilled' })).ok], [true, false, false], 'clear only works on wild land');
    eq([T.checkTool('till', cell({ soil: 'cleared' })).ok, T.checkTool('till', cell({ soil: 'wild' })).hint, T.checkTool('till', cell({ soil: 'tilled' })).hint], [true, 'Clear the land first.', 'Already tilled.'], 'till only works on cleared ground');
    eq([T.checkTool('compost', cell({ soil: 'tilled' })).ok, T.checkTool('compost', cell({ soil: 'cleared' })).hint, T.checkTool('compost', cell({ soil: 'rich' })).hint], [true, 'Till the soil first.', 'Already rich soil.'], 'compost only works on tilled soil');
    eq(T.checkTool('clear', cell({ soil: 'wild', plant: { id: 'a', full: false } })).hint, 'Something is growing there.', 'a plant blocks the soil tools');
    eq(T.checkTool('till', cell({ soil: 'cleared', locked: true })).hint, T.NO_ROOM, 'a locked field says it is still wild');
    eq(T.checkTool('hands', cell({ soil: 'wild' })), { ok: false, hint: '' }, 'hands never act');
    // soil tools agree with the soil rules of gardenLife
    for (const soil of F.SOILS) for (const [tool, action] of [['clear', 'clear'], ['till', 'till'], ['compost', 'compost']]) {
        eq(T.checkTool(tool, cell({ soil })).ok, L.nextSoil(soil, action) !== null, `${tool} on ${soil} agrees with nextSoil`);
    }
    // seeds: pouch, supply, footprint
    const tilled = soils({ '1,1': 'tilled', '2,1': 'tilled', '1,2': 'tilled', '2,2': 'tilled', '4,4': 'tilled' });
    const sc = (x, z, o = {}) => cell({ x, z, soil: tilled(x, z), soilOf: tilled, ...o });
    eq(T.checkTool('seeds', sc(1, 1), { species: 'daisy', seedCount: 2 }).ok, true, 'a flower goes on tilled soil');
    eq(T.checkTool('seeds', sc(1, 1), { species: null, seedCount: 0 }).hint, 'Open the seed pouch and pick a seed first.', 'seeds need a pick');
    eq(T.checkTool('seeds', sc(1, 1), { species: 'daisy', seedCount: 0 }).hint, 'You are out of daisy seeds.', 'seeds run out');
    eq(T.checkTool('seeds', sc(0, 0), { species: 'daisy', seedCount: 1 }).hint, 'Clear the land first.', 'wild land says clear first');
    eq(T.checkTool('seeds', sc(1, 1, { occupied: new Set(['1,1']) }), { species: 'daisy', seedCount: 1 }).hint, 'Something is already growing here.', 'an occupied tile does not take a seed');
    eq(T.checkTool('seeds', sc(1, 1), { species: 'cherry-blossom', seedCount: 1 }).ok, true, 'a tree fits on a free 2 by 2 of tilled soil');
    eq(T.checkTool('seeds', sc(1, 1, { occupied: new Set(['2,2']) }), { species: 'cherry-blossom', seedCount: 1 }).ok, false, 'a tree does not fit over a plant');
    eq(T.checkTool('seeds', sc(4, 4), { species: 'cherry-blossom', seedCount: 1 }).ok, false, 'a tree at the edge does not fit inside the field');
    eq(T.checkTool('seeds', sc(1, 1, { fieldOpen: false }), { species: 'daisy', seedCount: 1 }).ok, false, 'a wild field takes no seeds');
    // water and sunshine
    const grown = { id: 'p1', full: false };
    eq(T.checkTool('water', cell({ plant: grown }), { can: 3 }).ok, true, 'water a growing plant');
    eq(T.checkTool('water', cell({ plant: grown }), { can: 0 }).hint, 'The can is empty. Refill it at the well.', 'an empty can says where to refill');
    eq(T.checkTool('water', cell(), { can: 3 }).hint, 'Nothing to water here.', 'no plant, no water');
    eq(T.checkTool('water', cell({ plant: { id: 'p1', full: true } }), { can: 3 }).ok, false, 'a full plant needs no water');
    eq(T.checkTool('sun', cell({ plant: grown }), { sun: 1 }).ok, true, 'sunshine on a growing plant');
    eq(T.checkTool('sun', cell({ plant: grown }), { sun: 0 }).ok, false, 'no sunshine held');
    eq(T.checkTool('sun', cell({ plant: { id: 'p1', full: true } }), { sun: 2 }).ok, false, 'a full plant takes no sunshine');

    // a sweep acts once per tile and stops when the supply ends
    const tile = (x, z, o = {}) => ({ id: F.tileId('f1_1', x, z), fieldId: 'f1_1', x, z, ...o });
    const mapCell = (soilMap, plants = {}) => (t, taken = new Set()) => {
        const occ = new Set(taken.size ? [...taken].map(k => k.split('|')[1]) : []);
        return { x: t.x, z: t.z, soil: soilMap(t.x, t.z), soilOf: soilMap, occupied: occ, fieldOpen: true, locked: false, plant: plants[`${t.x},${t.z}`] || null };
    };
    const row = [0, 1, 2, 3, 4].map(x => tile(x, 2));
    const wildRow = T.planSweep('clear', [...row, ...row], mapCell(() => 'wild'), {});
    eq(wildRow.act.length, 5, 'a sweep over five wild tiles clears five, once each (duplicates are skipped)');
    eq(T.planSweep('till', row, mapCell(soils({ '1,2': 'cleared', '3,2': 'cleared' })), {}).act.map(t => t.x), [1, 3], 'a sweep skips tiles the tool does not apply to');
    const none = T.planSweep('till', row, mapCell(() => 'wild'), {});
    eq([none.act.length, none.hint], [0, 'Clear the land first.'], 'a sweep that does nothing gives the first gentle hint');
    const plantRow = T.planSweep('seeds', row, mapCell(() => 'tilled'), { species: 'daisy', seedCount: 3 });
    eq([plantRow.act.map(t => t.x), plantRow.stoppedBy], [[0, 1, 2], 'seeds'], 'seeds stop when the seeds run out');
    const trees = T.planSweep('seeds', [tile(0, 0), tile(1, 0), tile(2, 0), tile(3, 0)], mapCell(() => 'tilled'), { species: 'pine', seedCount: 9 });
    eq(trees.act.map(t => t.x), [0, 2], 'trees in a sweep never overlap: a tree at x=0 takes x=1, the next fits at x=2');
    const plants = { '0,2': { id: 'a', full: false }, '1,2': { id: 'b', full: false }, '2,2': { id: 'c', full: false }, '3,2': { id: 'd', full: true } };
    const w = T.planSweep('water', row, mapCell(() => 'tilled', plants), { can: 2 });
    eq([w.act.map(t => t.x), w.stoppedBy], [[0, 1], 'can'], 'watering stops at the can level');
    eq(T.planSweep('water', row, mapCell(() => 'tilled', plants), { can: 0 }).hint, 'The can is empty. Refill it at the well.', 'an empty can gives the refill hint');
    const sunny = T.planSweep('sun', row, mapCell(() => 'tilled', plants), { sun: 1 });
    eq([sunny.act.length, sunny.stoppedBy], [1, 'sun'], 'sunshine stops when the drops are gone');
    const tree2 = { ...tile(1, 1), plantId: 't1' };
    eq(T.planSweep('water', [tree2, { ...tile(2, 1), plantId: 't1' }, { ...tile(2, 2), plantId: 't1' }], mapCell(() => 'tilled', { '1,1': { id: 't1', full: false }, '2,1': { id: 't1', full: false }, '2,2': { id: 't1', full: false } }), { can: 5 }).act.length, 1, 'one tree is watered once however many of its tiles the sweep crosses');

    // a fast drag never skips a tile
    eq(T.lineTiles({ x: 0, z: 0 }, { x: 0, z: 0 }), [{ x: 0, z: 0 }], 'a line from a tile to itself is that tile');
    eq(T.lineTiles({ x: 0, z: 2 }, { x: 4, z: 2 }).map(p => p.x), [0, 1, 2, 3, 4], 'a straight drag covers every tile');
    eq(T.lineTiles({ x: 4, z: 0 }, { x: 0, z: 0 }).map(p => p.x), [4, 3, 2, 1, 0], 'a drag backwards too');
    const diag = T.lineTiles({ x: 0, z: 0 }, { x: 4, z: 3 });
    ok(diag.length >= 5 && diag[0].x === 0 && diag.at(-1).x === 4 && diag.at(-1).z === 3, 'a diagonal drag ends where it started to point');
    ok(diag.every((p, i) => i === 0 || Math.abs(p.x - diag[i - 1].x) <= 1 && Math.abs(p.z - diag[i - 1].z) <= 1), 'a diagonal drag has no gaps');
    eq(T.sweepAdd([tile(1, 1)], tile(1, 1)).length, 1, 'sweepAdd keeps a tile once');
    eq(T.sweepAdd([], null), [], 'sweepAdd ignores nothing');

    // the hover card's next line
    const young = L.view(plant('sunflower', { watered_at: iso(-10), planted_at: iso(-10), last_tick: iso(-10) }), at(0));
    ok(T.nextLine(young, { can: 3 }).includes('give it a drink'), 'a thirsty plant says to water it');
    ok(T.nextLine(young, { can: 0 }).includes('well'), 'with an empty can it says where to refill');
    ok(T.nextLine(L.view(plant('daisy', { full_at: iso(-3), bloomed_at: iso(-3), growth_ms: 24 * H, watered_at: iso(-3) }), at(0)), {}).includes('return to essence'), 'a full plant says it will return');
    ok(T.nextLine(L.view(plant('daisy', { full_at: iso(-60), bloomed_at: iso(-60), growth_ms: 24 * H }), at(0), { waiting: true }), {}).includes('room in your tank'), 'a plant waiting for the tank says so');
    ok(T.nextLine(young, { tool: 'sun', sun: 1 }).includes('sunshine'), 'with sunshine in hand the card offers it');
}

/* ---- G-D: tank animation rules, pour, next unlock, field state, stumps, golden hour ---- */
{
    // when the liquid may move
    eq(K.liquidAnimates({}), true, 'the liquid animates when visible, awake and not reduced');
    eq([{ reduced: true }, { tabVisible: false }, { focusing: true }, { inView: false }, { ready: false }].map(o => K.liquidAnimates(o)), [false, false, false, false, false], 'reduced motion, a hidden tab, a focus session, out of view, not ready: still');
    eq([K.tankInView('map', { fx: 0, fz: 0 }), K.tankInView('field', { fx: 1, fz: 1 }), K.tankInView('field', { fx: 2, fz: 1 })], [true, true, false], 'the tank is in view on the map and beside the home field only');
    eq([K.LIQUID_FPS, K.frameDue(0, 40), K.frameDue(0, 50), K.frameDue(0, 16)], [20, false, true, false], 'the liquid alone is capped near 20 fps');
    // fill easing
    near(K.easeFill(0.5, 0.5, 0.1), 0.5, 'no change when level');
    ok(K.easeFill(0.2, 0.8, 0.1) > 0.2 && K.easeFill(0.2, 0.8, 0.1) < 0.8, 'the fill moves toward its target');
    eq(K.easeFill(0.7995, 0.8, 0.1), 0.8, 'the fill snaps when it is close');
    near(E.fillRatio(64, 100), 0.64, 'fill height is the tank ratio');
    // slosh
    ok(K.sloshAmp(0) > K.sloshAmp(1500) && K.sloshAmp(1500) > 0, 'the slosh fades');
    eq([K.sloshAmp(K.SLOSH_MS), K.sloshAmp(99999), K.sloshAmp(-5)], [0, 0, 0], 'the slosh is gone after its time');
    // count up
    eq([K.countUp(56, 64, 0), K.countUp(56, 64, K.COUNT_MS), K.countUp(56, 64, 99999)], [56, 64, 64], 'the number counts from the old to the new value');
    ok(K.countUp(0, 100, 450) > 0 && K.countUp(0, 100, 450) < 100, 'the number is in between half way');
    // pour
    const p0 = K.pourPhase(0), pm = K.pourPhase(K.POUR_MS * 0.5), pe = K.pourPhase(K.POUR_MS);
    eq([p0.drain, p0.glow, p0.done], [0, 0, false], 'a pour starts still');
    ok(pm.glow > 0.6 && pm.drain > 0.3 && pm.drain < 1, 'half way the shrine glows and the tank is draining');
    eq([pe.done, pe.drain, pe.glow], [true, 1, 0], 'a pour ends with an empty tank and a quiet shrine');
    eq(K.pourFill(0.8, K.pourPhase(K.POUR_MS)), 0, 'the tank is empty at the end of a pour');
    eq(K.pourPhase(K.POUR_MS * 0.2).streamOn && !K.pourPhase(K.POUR_MS * 0.9).streamOn, true, 'the stream runs early in the pour only');
    eq(K.pourState({ amount: 100, level: 1 }).can, true, 'a full tank can be poured');
    eq(K.pourState({ amount: 64, level: 1 }).can, false, 'a 64 % tank cannot');
    eq(K.pourState({ amount: 85, level: 1, waiting: 2 }).can, true, 'an 80 %+ tank with plants waiting can (G-A rule)');
    eq(K.pourState({ amount: 1200, level: 10 }).can, false, 'the top level cannot be poured');
    // words
    eq(K.essenceText(64, 100), '64 / 100', 'essence text');
    eq(K.nextUnlockText(1), 'Next: North field opens and lavender seeds', 'the next unlock names the field and the seeds');
    ok(K.nextUnlockText(4).startsWith('Next: '), 'every next unlock starts with Next:');
    eq(K.nextUnlockText(E.MAX_LEVEL), 'Your garden is fully grown', 'the top level has nothing next');
    eq(Array.from({ length: 9 }, (_, i) => K.nextUnlockText(i + 1)).every(t => t.length > 8), true, 'every level below the top has a next line');
    const m = K.levelMoment(E.unlocksAt(2), ['lavender']);
    eq(m.title, 'Garden level 2', 'moment title');
    ok(m.line.includes('Lavender') && m.line.includes('north field') && m.line.includes('150'), 'the moment lists seeds, the field and the bigger tank');
    ok(!/coin/i.test(m.line) && !/coin/i.test(K.nextUnlockText(1)), 'no coin talk anywhere in essence copy');
    ok(K.levelMoment(E.unlocksAt(5), []).line.includes('prinkler'), 'a tool level names the tool');
    // field open state
    eq([E.fieldOpenLevel('f1_1'), E.fieldOpenLevel('f1_0'), E.fieldOpenLevel('f2_1'), E.fieldOpenLevel('f0_0'), E.fieldOpenLevel('nope')], [1, 2, 3, 9, null], 'the level that opens each field follows OPEN_ORDER');
    const fb = C.fieldBadges({ fields: F.allFields().map(f => ({ ...f, state: f.id === 'f1_1' ? 'open' : 'wild' })), plants: [], tiles: [], level: 2, now: at(0) });
    eq([K.fieldState(fb.f1_1), K.fieldState(fb.f1_0), K.fieldState(fb.f2_1)], ['open', 'ready', 'locked'], 'field states: open, ready to open, locked');
    eq([K.fieldStateText(fb.f1_1), K.fieldStateText(fb.f1_0), K.fieldStateText(fb.f2_1)], ['Open', 'Ready to open', 'Opens at level 3'], 'field state words');
    // stumps take three clears
    eq([F.clearStep('stump', 0), F.clearStep('stump', 1), F.clearStep('stump', 2)].map(r => [r.hits, r.cleared, r.left]), [[1, false, 2], [2, false, 1], [3, true, 0]], 'a stump takes three clears');
    eq([F.clearStep('grass', 0).cleared, F.clearStep('stone', 0).cleared], [true, true], 'grass and stones clear at once');
    // the golden hour keeps the garden green (no red-brown): warm, but red does not run away from green
    const { GOLDEN_HOUR, SKIES } = await import('../src/data/cornerDecor.js');
    const hex = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    const lightSun = hex(GOLDEN_HOUR.light.sun), hemi = hex(GOLDEN_HOUR.light.hemi[0]), tint = hex(GOLDEN_HOUR.dusk);
    ok(GOLDEN_HOUR.tint <= 0.15 && tint[1] >= 200, 'the golden hour tint on the land is light, so greens stay green');
    ok(lightSun[0] > lightSun[2] + 40 && lightSun[1] >= 170, 'the golden sun is warm yellow-gold, not red');
    ok(hemi[1] >= 220 && !SKIES.some(s => s.id === GOLDEN_HOUR.id), 'the sky light is soft cream and golden hour is not a Corners sky');
}

/* ---- G-E: decor, sprinkler, wheelbarrow, relax layer, drift, breathe ---- */
{
    eq(DECOR.map(d => d.id), ['lantern', 'sprinkler', 'bench', 'birdbath'], 'four decor items');
    eq(DECOR.map(d => [d.id, R.decorUnlocked(d.id, d.unlockLevel), R.decorUnlocked(d.id, d.unlockLevel - 1)]), [['lantern', true, false], ['sprinkler', true, false], ['bench', true, false], ['birdbath', true, false]], 'every decor item unlocks at its level and not before');
    eq(Array.from({ length: 10 }, (_, i) => E.unlocksAt(i + 1)).flatMap(u => [...u.tools, ...u.decor]).sort(), ['bench', 'birdbath', 'lantern', 'sprinkler', 'wheelbarrow'], 'the level cards promise exactly what exists');
    eq(R.parseDecorId(R.decorRowId('f1_1', 2, 3)), { field_id: 'f1_1', x: 2, z: 3 }, 'decor row id round trips');
    eq(R.parseDecorId('return:x'), null, 'a non-decor id is not decor');
    const cell = (o = {}) => ({ x: 2, z: 2, soil: 'cleared', fieldOpen: true, plantHere: false, itemHere: false, countInField: {}, ...o });
    ok(R.canPlaceDecor('lantern', 4, cell()).ok, 'a lantern stands on cleared ground at level 4');
    ok(!R.canPlaceDecor('lantern', 3, cell()).ok, 'a lantern is locked below level 4');
    ok(!R.canPlaceDecor('bench', 6, cell({ soil: 'tilled' })).ok && !R.canPlaceDecor('bench', 6, cell({ soil: 'wild' })).ok, 'decor needs cleared ground');
    ok(!R.canPlaceDecor('bench', 6, cell({ plantHere: true })).ok && !R.canPlaceDecor('bench', 6, cell({ itemHere: true })).ok, 'no decor on a plant or on other decor');
    ok(!R.canPlaceDecor('bench', 6, cell({ fieldOpen: false })).ok, 'no decor on a wild field');
    ok(!R.canPlaceDecor('sprinkler', 5, cell({ countInField: { sprinkler: 2 } })).ok && R.canPlaceDecor('sprinkler', 5, cell({ countInField: { sprinkler: 1 } })).ok, 'two sprinklers a field');
    // sprinkler
    eq(R.sprinklerTiles(2, 2).length, 9, 'a sprinkler in the middle reaches 9 tiles (itself and the 8 around it)');
    eq(R.sprinklerTiles(0, 0).length, 4, 'a sprinkler in a corner is cut to the field');
    const pl = (id, species, x, z, o = {}) => ({ id, species, field_id: 'f1_1', x, z, full_at: null, returned_at: null, ...o });
    eq(R.sprinklerTargets([{ field_id: 'f1_1', x: 2, z: 2 }], [pl('a', 'daisy', 1, 1), pl('b', 'daisy', 3, 3), pl('c', 'daisy', 4, 4), pl('d', 'daisy', 2, 1, { full_at: 'x' }), pl('e', 'daisy', 2, 2, { field_id: 'f0_1' }), pl('t', 'maple', 3, 3)]).sort(), ['a', 'b', 't'], 'the sprinkler waters plants in reach, not full ones, not other fields');
    eq(R.sprinklerTargets([{ field_id: 'f1_1', x: 0, z: 0 }], [pl('t', 'maple', 1, 1)]), ['t'], 'a tree is watered when any of its tiles is in reach');
    eq(R.sprinklerTargets([{ field_id: 'f1_1', x: 2, z: 2 }, { field_id: 'f1_1', x: 3, z: 2 }], [pl('a', 'daisy', 2, 2)]), ['a'], 'two sprinklers never water a plant twice in a plan');
    eq(R.localDay(new Date(2026, 11, 5, 23, 30)), '2026-12-05', 'the sprinkler day is the local date');
    // wheelbarrow
    eq(R.brushTiles(1, 1).map(t => `${t.x},${t.z}`), ['1,1', '2,1', '1,2', '2,2'], 'a brush is 2 x 2 from the hovered tile');
    eq(R.brushTiles(4, 4).map(t => `${t.x},${t.z}`), ['3,3', '4,3', '3,4', '4,4'], 'a brush at the edge is pulled back inside the field');
    eq(R.brushAnchor(4, 0), { x: 3, z: 0 }, 'brush anchor');
    // creatures
    eq([R.fireflyCount('day'), R.fireflyCount('morning'), R.fireflyCount('sunset') > 0, R.fireflyCount('night') > R.fireflyCount('sunset')], [0, 0, true, true], 'fireflies: none by day, a few at dusk, many at night');
    ok(R.fireflyCount('night') <= R.FIREFLY_MAX, 'the firefly count fits the instanced mesh');
    const views = [
        { row: pl('f1', 'daisy', 0, 0), v: { full: true } }, { row: pl('f2', 'sunflower', 1, 0), v: { full: false } }, { row: pl('r1', 'rose-bush', 2, 0), v: { full: true } },
        { row: pl('t1', 'maple', 0, 2), v: { full: true } }, { row: pl('t2', 'pine', 3, 2), v: { full: false } },
    ];
    eq(R.butterflyPlants(views, 'day').map(r => r.id), ['f1'], 'butterflies only over full flowers, not shrubs');
    eq(R.butterflyPlants(views, 'night'), [], 'no butterflies at night');
    eq(R.leafTrees(views).map(r => r.id), ['t1'], 'leaves only from full trees');
    ok(R.butterflyPlants(Array.from({ length: 20 }, (_, i) => ({ row: pl(`m${i}`, 'daisy', 0, 0), v: { full: true } })), 'day').length <= 6, 'at most six butterflies');
    eq(R.leafColor('maple'), '#e8a23a', 'maple leaves fall in autumn colour');
    // ambient mix
    eq([R.ambientMix('day').birds, R.ambientMix('day').crickets, R.ambientMix('night').birds, R.ambientMix('night').crickets], [1, 0, 0, 1], 'birds by day, crickets at night');
    eq(['day', 'morning', 'sunset', 'night'].map(R.ambientPhase), ['day', 'day', 'dusk', 'night'], 'ambient phase by sky');
    // drift
    const box = { minX: 0, maxX: 2, minZ: 0, maxZ: 2 };
    let inside = true, stepMax = 0, prev = R.driftAt(0, box);
    for (let t = 0; t < 1200; t += 0.5) {
        const d = R.driftAt(t, box);
        if (d.fx < 0 || d.fx > 2 || d.fz < 0 || d.fz > 2 || Math.abs(d.look.az) > C.LOOK_LIMITS.az || Math.abs(d.look.polar) > C.LOOK_LIMITS.polar || d.look.zoom < C.LOOK_LIMITS.zoomMin || d.look.zoom > C.LOOK_LIMITS.zoomMax) inside = false;
        stepMax = Math.max(stepMax, Math.abs(d.fx - prev.fx), Math.abs(d.fz - prev.fz));
        prev = d;
    }
    ok(inside, 'the drift stays on the map and inside the camera look allowance for twenty minutes');
    ok(stepMax < 0.1, `the drift is slow (largest half-second step ${stepMax.toFixed(3)} fields)`);
    eq(R.driftAt(5, { minX: 1, maxX: 1, minZ: 1, maxZ: 1 }).fx > 0.8 && R.driftAt(5, { minX: 1, maxX: 1, minZ: 1, maxZ: 1 }).fx < 1.2, true, 'with one open field the drift stays over it');
    eq(R.openBox([{ fx: 1, fz: 1, state: 'open' }, { fx: 2, fz: 1, state: 'open' }, { fx: 0, fz: 0, state: 'wild' }]), { minX: 1, maxX: 2, minZ: 1, maxZ: 1 }, 'the drift box is the open fields');
    // breathe
    eq([0, 3.9, 4, 7.9, 8, 13.9, 14].map(t => R.breatheAt(t).phase), ['in', 'in', 'hold', 'hold', 'out', 'out', 'in'], 'breathe: in 4, hold 4, out 6');
    eq([R.breatheAt(60).phase, R.breatheAt(59).phase !== 'done'], ['done', true], 'the guide lasts one minute');
    ok(R.breatheAt(0).size < R.breatheAt(3.9).size && R.breatheAt(5).size === 1 && R.breatheAt(13.9).size < 0.6, 'the ring grows on the in-breath, rests, and shrinks on the out-breath');
    // tools
    eq(T.toolByKey('8').id, 'decor', 'key 8 is Decor');
    const dc = { x: 2, z: 2, soil: 'cleared', fieldOpen: true, locked: false, plant: null, item: null, itemCounts: {} };
    ok(T.checkTool('decor', dc, { decor: 'lantern', level: 4 }).ok && !T.checkTool('decor', dc, { level: 4 }).ok && !T.checkTool('decor', dc, { decor: 'bench', level: 4 }).ok, 'the Decor tool needs a picked, unlocked item');
    ok(!T.checkTool('till', { ...dc, item: { id: 'x' } }, {}).ok && /Pick it up/.test(T.checkTool('till', { ...dc, item: { id: 'x' } }, {}).hint), 'a tile with decor cannot be tilled');
    // nav dot: tank full or a field ready lights the Momentum dot, with calm words
    const nm = N.momentumSignal({ enabled: true, tankFull: true, fieldReady: true });
    ok(nm && nm.count === 2 && /tank is full/.test(nm.reason) && /ready to open/.test(nm.reason), 'a full tank and a ready field are in the Momentum signal');
    eq(N.momentumSignal({ enabled: true }), null, 'no signal when nothing waits');
    eq(N.navSignals({ quietNow: true, momentum: { enabled: true, tankFull: true } }), {}, 'quiet hours silence the dot');
    eq(N.navSignals({ focusSession: true, momentum: { enabled: true, tankFull: true } }), {}, 'a focus session silences the dot');
    ok(L.dailySeedSpecies('2026-12-22') && S.GIFT_SPECIES.includes(L.dailySeedSpecies('2026-12-22')), 'the daily seed is a common flower');
    ok(!/coin/i.test(JSON.stringify(DECOR)), 'no coin talk in decor');
}

if (failed) { console.log(`\n${failed} check(s) failed`); process.exit(1); }
console.log('garden life checks passed');
