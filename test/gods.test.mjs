import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../tools/load.mjs';
const DC = globalThis.DC, { Game, T, idx, W } = DC;
function arena(god, opts = {}) {
  const g = new Game({ seed: 5, ...opts }), l = g.lv;
  l.t = l.t.map((_, i) => (DC.inside(i % W, (i / W) | 0) ? T.FLOOR : T.WALL));
  l.mons = []; l.items = []; l.clouds = []; l.corpses = []; l.exits = []; g.floods = {};
  Object.assign(g.p, { x: 30, y: 20, god, piety: 50, lvl: 12, str: 40 }); g.p.hp = g.maxHp(); g.look(); return g;
}
const add = (g, k, x, y, extra = {}) => { const m = g.makeMon(k, x, y, { state: 'hunt', ...extra }); g.lv.mons.push(m); g.look(); return m; };
const kill = (g, how, { k = 'orc', x = 31, el = 'phys', src = g.p } = {}) => { const m = add(g, k, x, 20), b = g.p.piety; g.how = how; g.hurt(m, 9999, el, src); g.how = null; return g.p.piety - b; };

test('every god is complete, and suits somebody', () => {
  assert.equal(Object.keys(DC.GODS).length, 10);
  for (const [k, d] of Object.entries(DC.GODS)) for (const f of ['name', 'passive', 'power', 'desc', 'big', 'bigDesc', 'like', 'dislike', 'suits', 'small', 'large', 'kill']) assert.ok(d[f], `${k}.${f}`);
  for (const bg of Object.keys(DC.BACKGROUNDS)) assert.ok(DC.GOD_FOR[bg]?.every(k => DC.GODS[k]), `${bg} has a god`);
});
for (const god of Object.keys(DC.GODS)) test(`${god}: both powers work, at the right price`, () => {
  for (const large of [false, true]) {
    const g = arena(god, { bg: 'ranger' }); for (const x of [31, 33, 35]) add(g, 'orc', x, 20); g.p.piety = large ? 69 : 24; assert.equal(g.invoke(large), false, 'too little piety');
    g.p.piety = 100; assert.ok(g.invoke(large)); assert.ok(g.p.piety >= (large ? 50 : 75) - 1 && g.p.piety <= 100);
    const json = g.save(), a = Game.load(json); assert.equal(a.p.god, god); for (let i = 0; i < 40 && !a.over; i++) { a.p.hp = a.maxHp(); a.wait(); }
  }
});
test('likes and dislikes', () => {
  let g = arena('kharos'); const base = kill(g, 'melee'); g.p.hp = 5; assert.ok(Math.abs(kill(g, 'melee') - 2 * base) < 1e-9, 'kharos'); g.p.piety = 50; g.p.hp = 5; g.p.skills.fighting = 20; for (let i = 0; i < 3; i++) g.rest(250); assert.ok(g.p.piety < 50, 'kharos hates long rests');
  g = arena('lumenna'); assert.equal(kill(g, 'melee', { k: 'skeleton' }), 2 * (1 + 3 * 0.25)); g.p.skills.necro = 9; g.p.skills.spellcasting = 27; g.p.mp = 50; g.p.equip = {}; g.lv.corpses.push({ x: 33, y: 20, k: 'orc', turn: g.turn }); let b = g.p.piety; for (let i = 0; i < 9 && g.lv.corpses.length; i++) { g.p.mp = 50; g.cast('raise'); } assert.equal(g.p.piety, b - 5);
  g = arena('nyxoth'); g.p.equip = {}; assert.ok(Math.abs(kill(g, 'spell') - 2 * kill(g, 'melee')) < 1e-9); 
  g = arena('zimbel'); assert.ok(kill(g, 'melee') > 0); g.p.gold = 400; assert.equal(kill(g, 'melee'), 0); b = g.p.piety; delete g.known.p_might; const it = g.makeItem('p_might'); g.p.inv.push(it); g.use(it); assert.equal(g.p.piety, b + 4);
  g = arena('vesk'); assert.ok(Math.abs(kill(g, 'stab') - 2 * kill(g, 'melee')) < 1e-9); b = g.p.piety; g.p.god = 'vesk'; const m = add(g, 'orc', 33, 20, { state: 'wander' }); for (let i = 0; i < 60 && m.state !== 'hunt'; i++) g.wait(); assert.ok(g.p.piety < b);
  g = arena('orumai'); const a = g.ally('wolf', 40, { ahd: 5 }); assert.ok(Math.abs(kill(g, 'other', { src: a, x: 35 }) - 2 * kill(g, 'melee', { x: 35 })) < 1e-9); b = g.p.piety; g.hurt(a, 9999, 'phys', null); assert.equal(g.p.piety, b - 1);
  g = arena('ashael'); assert.ok(Math.abs(kill(g, 'spell', { el: 'fire' }) - 4 * kill(g, 'melee')) < 1e-9);
  g = arena('brannoc'); const o = add(g, 'orc', 31, 20); b = g.p.piety; g.move(-1, 0); assert.equal(g.p.piety, b - 1); g = arena('brannoc'); g.p.equip.body.plus = 60; add(g, 'rat', 31, 20); b = g.p.piety; for (let i = 0; i < 20; i++) g.wait(); assert.ok(g.p.piety > b, 'absorbed blows please him');
  g = arena('isfara'); assert.equal(kill(g, 'melee'), 0); assert.ok(Math.abs(kill(g, 'shot', { x: 35 }) - 2 * kill(g, 'shot')) < 1e-9);
  g = arena('quillith'); const first = kill(g, 'melee'); assert.ok(Math.abs(first - kill(g, 'melee') - 3) < 1e-9); b = g.p.piety; g.p.novel = g.turn - 500; g.wait(); assert.equal(g.p.piety, b - 1);
});
test('passives reach their promised size', () => {
  const at = (god, f, n = 100) => { const g = arena(god); g.p.piety = n; return f(g); };
  assert.equal(Math.round(at('vesk', g => g.stealth()) - at('vesk', g => g.stealth(), 0)), 10); assert.equal(at('brannoc', g => g.ac()) - at('brannoc', g => g.ac(), 0), 8);
  assert.equal(Math.round(at('isfara', g => g.attackStats(true).acc) - at('isfara', g => g.attackStats(true).acc, 0)), 6); assert.equal(at('isfara', g => g.sight()), 10);
  assert.equal(at('ashael', g => g.hurt(add(g, 'ogre', 33, 20), 100, 'fire', g.p)), 120); const w = n => at('orumai', g => g.ally('wolf', 9, { ahd: 8 }).max, n); assert.equal(w(100), Math.round(w(0) * 1.5));
});
test('the large powers do what they say', () => {
  let g = arena('kharos'); g.p.st.redhour = 10; g.p.hp = 20; const t = g.time, m = add(g, 'rat', 31, 20); for (let i = 0; i < 20 && m.hp > 0; i++) { m.hp = 1; const b = g.time; g.move(1, 0); if (m.hp <= 0) assert.equal(g.time, b, 'a kill costs no time'); } assert.ok(g.p.hp > 20);
  g = arena('lumenna'); g.p.st.daybreak = 20; g.hurt(g.p, 9999, 'phys', null); assert.ok(!g.over && g.p.hp > 0); g.hurt(g.p, 9999, 'phys', null); assert.ok(g.over, 'only once');
  g = arena('brannoc'); g.p.st.bulwark = 5; assert.equal(g.move(1, 0), false); const h = g.p.hp; g.hurt(g.p, 20, 'phys', null); assert.equal(h - g.p.hp, 10);
  g = arena('isfara', { bg: 'ranger' }); g.p.st.perfect = 10; g.p.dex = 80; const a = [add(g, 'ogre', 32, 20, { state: 'sleep' }), add(g, 'ogre', 34, 20, { state: 'sleep' })]; g.fire(32, 20); assert.ok(a.every(m => m.hp < m.max), 'the shot passes through');
  g = arena('vesk', { bg: 'rogue' }); const o = add(g, 'orc', 32, 20); g.invoke(); const hp = g.p.hp; for (let i = 0; i < 4; i++) g.wait(); assert.equal(g.p.hp, hp, 'nothing finds you'); assert.notEqual(o.state, 'hunt');
});
test('Quillith gives lasting mutations and takes them back', () => {
  const g = arena('quillith'); g.p.piety = 29; g.piety(1); assert.equal(g.p.muts.length, 1); g.p.piety = 10; g.piety(0); assert.equal(g.p.muts.length, 1); g.piety(90); assert.equal(g.p.muts.length, 3); assert.equal(new Set(g.p.muts).size, 3);
  const old = [...g.p.muts]; g.invoke(true); assert.ok(g.p.muts.length >= 3 && g.p.muts.every(k => !old.includes(k)));
  for (const k of Object.keys(DC.MUTATIONS)) { const a = arena('quillith'); a.p.muts = [k]; add(a, 'orc', 31, 20); for (let i = 0; i < 5; i++) { a.p.hp = a.maxHp(); a.move(1, 0); } a.p.muts = []; a.p.shape = k; a.p.st.reshape = 3; for (let i = 0; i < 5; i++) { a.p.hp = a.maxHp(); a.wait(); } }
  const i = idx(30, 20); g.lv.mons = []; g.lv.t[i] = T.ALTAR; g.lv.altars[i] = 'vesk'; g.pray(); assert.equal(g.p.muts.length, 0);
});
test('altars offer every god before repeating one', () => {
  for (let s = 0; s < 100; s++) { const a = DC.pickAltars(s, Array.from({ length: 25 }, (_, i) => [`x:${i}`, true])), v = Object.values(a.at); assert.equal(new Set(v.slice(0, 10)).size, 10); assert.equal(new Set(v.slice(10, 20)).size, 10); }
  const g = new Game({ seed: 4 }); for (const [place, god] of Object.entries(g.plan.altars.at)) { g.enter(place); assert.ok(Object.values(g.lv.altars).includes(god), place); }
});
test('an older save with a god keeps the god and the piety', () => {
  const g = arena('kharos'); const o = JSON.parse(g.save()); delete o.plan.altars; delete o.p.muts; o.p.piety = 43; const a = Game.load(JSON.stringify(o)); assert.equal(a.p.god, 'kharos'); assert.equal(a.p.piety, 43); a.enter('main:2'); a.wait();
});
