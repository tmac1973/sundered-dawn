import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';
import '../tools/fixture.mjs';
import '../tools/bot.mjs';
const DC = globalThis.DC, { Game, T, idx, W, H } = DC;
function arena(opts = {}) {
  const g = new Game({ seed: 5, ...opts }), l = g.lv;
  l.t = l.t.map((_, i) => (DC.inside(i % W, (i / W) | 0) ? T.FLOOR : T.WALL)); l.mons = []; l.items = []; l.clouds = []; l.corpses = []; g.floods = {};
  Object.assign(g.p, { x: 30, y: 20, str: 60, lvl: 17 }); g.p.hp = g.maxHp(); g.look(); return g;
}
const add = (g, k, x, y, extra = {}) => { const m = g.makeMon(k, x, y, { state: 'hunt', ...extra }); g.lv.mons.push(m); g.look(); return m; };
const goTo = (g, i) => { g.p.x = i % W; g.p.y = (i / W) | 0; g.floods = {}; g.look(); };

test('the key drops exactly once, however Vorthas dies', () => {
  for (const how of ['player', 'ally', 'poison', 'water']) {
    const g = arena(), m = add(g, 'lich', 33, 20); m.hp = 1;
    if (how === 'water') { for (let x = 32; x < 36; x++) for (let y = 18; y < 23; y++) g.lv.t[idx(x, y)] = T.WATER; g.floods = {}; }
    if (how === 'poison') { m.st.pois = 9; g.tick(); } else g.hurt(m, 999, 'phys', how === 'ally' ? g.ally('wolf', 9, { ahd: 5 }) : g.p);
    const keys = g.lv.items.filter(o => o.item.k === 'key'); assert.equal(keys.length, 1, how); const o = keys[0]; assert.ok(DC.walkable(g.tile(o.x, o.y)), how);
    g.p.x = o.x; g.p.y = o.y; g.pickup(); assert.ok(g.quest.key); assert.ok(!g.p.inv.some(i => i.k === 'key'), 'it is not a thing that can be stolen');
  }
});
test('the gate refuses without the key', () => {
  const g = new Game({ seed: 8 }); g.enter('main:10'); const e = g.exit('down'); assert.equal(g.lv.t[e.at], T.GATE); assert.ok(!g.lv.items.some(o => o.item.k === 'orb'));
  goTo(g, e.at); g.lv.mons = []; assert.equal(g.stairs('down'), false); assert.equal(g.place, 'main:10'); g.quest.key = true; assert.ok(g.stairs('down')); assert.equal(g.place, 'main:11'); assert.ok(g.stairs('up')); assert.equal(g.place, 'main:10');
});
test('floor 15: the rune door is the only way in, on 1,000 maps', async () => {
  const src = `const { parentPort, workerData } = require('node:worker_threads'); import(workerData.url).then(() => { const DC = globalThis.DC, { T, W } = DC, bad = [];
    for (let s = workerData.from; s < workerData.from + 250; s++) { const l = DC.generate(s, 'main:15', { finale: 'deep' }), h = l.extra.hall, inside = i => i % W >= h.x && i % W < h.x + h.w && ((i / W) | 0) >= h.y && ((i / W) | 0) < h.y + h.h, up = l.exits[0].at;
      let d = DC.flood(l.t, up % W, (up / W) | 0, true); if (d.some((v, i) => v >= 0 && inside(i))) bad.push(s + ' open'); if (l.t.filter(v => v === T.RUNEDOOR).length !== 1) bad.push(s + ' doors');
      for (let i = 0; i < l.t.length; i++) if (inside(i)) for (const [a, b] of DC.DIRS) { const n = i + a + b * W; if (!inside(n) && ![T.SEALED, T.RUNEDOOR].includes(l.t[n])) bad.push(s + ' weak wall'); }
      l.t[l.extra.door] = T.OPEN; d = DC.flood(l.t, up % W, (up / W) | 0); if (l.t.some((v, i) => DC.walkable(v) && d[i] < 0)) bad.push(s + ' cut off'); }
    parentPort.postMessage(bad); });`;
  const bad = await Promise.all([0, 250, 500, 750].map(from => new Promise((ok, no) => { const w = new Worker(src, { eval: true, workerData: { from, url: new URL('../tools/load.mjs', import.meta.url).href } }); w.on('message', b => { ok(b); w.terminate(); }); w.on('error', no); })));
  assert.deepEqual(bad.flat(), []);
});
test('nothing carries you through the shut door', () => {
  const g = DC.fixture({ seed: 2, bg: 'arcanist', race: 'minotaur' }); g.plan.needs = 3; g.enter('main:15'); const h = g.lv.hall, inside = () => g.p.x >= h.x && g.p.x < h.x + h.w && g.p.y >= h.y && g.p.y < h.y + h.h;
  const x = h.door % W, y = (h.door / W) | 0; g.p.skills.arcane = 27; g.p.skills.spellcasting = 27; g.p.equip = {}; g.lv.mons = g.lv.mons.filter(m => m.k === 'eclipse');
  for (let i = 0; i < 40; i++) { g.p.x = x; g.p.y = y + 1; g.floods = {}; g.look(); g.p.mp = 99; g.p.hp = g.maxHp(); if (i % 4 === 0) g.cast('sundering', x, y); else if (i % 4 === 1) g.cast('blink'); else if (i % 4 === 2) g.teleport(g.p, 14, 99); else { g.p.cd = 0; g.ability(x, y - 3); } assert.ok(!inside()); }
  assert.equal(g.lv.t[h.door], T.RUNEDOOR); goTo(g, h.door + W); assert.equal(g.move(0, -1), false); g.quest.runes = ['a', 'b', 'c']; assert.ok(g.move(0, -1)); assert.equal(g.lv.t[h.door], T.OPEN); assert.equal(Game.load(g.save()).lv.t[h.door], T.OPEN);
});
test('a master necromancer hurts the undead for half, a novice not at all', () => {
  for (const [skill, hurts] of [[11, false], [12, true]]) { const g = DC.fixture({ seed: 4, bg: 'necromancer' }), p = g.p; g.lv.mons = []; p.skills.necro = skill; p.skills.spellcasting = 25; const i = DC.DIRS.map(([a, b]) => [p.x + a, p.y + b]).find(([x, y]) => DC.walkable(g.tile(x, y))), m = g.makeMon('zombie', ...i, { state: 'sleep', hp: 900, max: 900 }); g.lv.mons.push(m); g.look(); for (let k = 0; k < 6 && m.hp === 900; k++) { p.hp = 999; p.mp = 40; g.cast('drainlife', ...i); } assert.equal(m.hp < 900, hurts, `skill ${skill}`); }
});
test('the Eclipse breaks into shards, and they must fall together', () => {
  const g = arena(); g.levels['main:15'] = g.lv; g.place = 'main:15'; const m = add(g, 'eclipse', 33, 20); g.dropAt(30, 20, g.makeItem('orb')); g.pickup(); assert.ok(!g.quest.orb, 'not yet');
  g.hurt(m, 99999, 'phys', g.p); let s = g.lv.mons.filter(m => m.k === 'eclipseshard'); assert.equal(s.length, 3); g.hurt(s[0], 99999, 'phys', g.p); assert.equal(g.lv.mons.filter(m => m.k === 'eclipseshard').length, 2);
  for (let i = 0; i < 16; i++) { g.p.hp = 9999; g.wait(); } s = g.lv.mons.filter(m => m.k === 'eclipseshard'); assert.equal(s.length, 3, 'the fallen one came back'); assert.ok(Math.min(...s.map(m => m.max)) < Math.max(...s.map(m => m.max)), 'and it came back weaker');
  const back = Game.load(g.save()); for (const q of [g, back]) { for (const x of q.lv.mons.filter(m => m.k === 'eclipseshard')) q.hurt(x, 99999, 'phys', q.p); assert.ok(q.quest.boss); q.p.x = 30; q.p.y = 20; q.pickup(true); assert.ok(q.quest.orb && !q.over); }
});
test('beams warn three turns ahead and can be left', () => {
  for (const flee of [true, false]) { const g = arena(), m = add(g, 'eclipse', 34, 24); m.st = {}; for (let i = 0; i < 9 && !g.telegraphs.length; i++) DC.TRAITS.eclipse.onTurn(g, m, {}, g.p); assert.ok(g.telegraphs.length); g.lv.mons = []; g.p.hp = g.maxHp(); g.tick(); for (let i = 0; i < 3; i++) flee ? g.move(...(i ? [0, 0] : [1, 1])) || g.wait() : g.wait(); assert.equal(g.telegraphs.length, 0); assert.equal(g.p.hp === g.maxHp(), flee); }
});
test('the escape: hunters, no way down, no rest, and the gate wins, also after a save', () => {
  let g = DC.fixture({ seed: 4, bg: 'fighter' }); g.enter('main:15'); g.quest.boss = true; g.takeOrb(); g.p.hp = 99999; assert.equal(g.rest(), false); let met = 0;
  for (const n of [15, 14, 13, 12, 11]) {
    if (n < 15) assert.equal(g.place, `main:${n}`); for (let i = 0; i < 60; i++) { g.p.hp = 99999; g.lv.mons = g.lv.mons.filter(m => m.k === 'hunter'); g.wait(); } const h = g.lv.mons.filter(m => m.k === 'hunter').length; met += h; assert.ok(h <= 5, `${h} hunters`);
    if (n === 13) g = Game.load(g.save()); if (n < 15) { goTo(g, g.exit('down').at); assert.equal(g.stairs('down'), false); } goTo(g, g.exit('up').at); assert.ok(g.stairs('up')); g.p.hp = 99999;
  }
  assert.ok(met > 5); assert.ok(g.over?.win); assert.ok(g.score() > 13000);
});
test('Deep monsters: dimming, pulling, silence, and the brand of your own weapon', () => {
  const run = (k, check, n = 40) => { const g = arena(); g.p.equip.weapon.brand = 'venom'; add(g, k, 34, 20, { D: 13 }); for (let i = 0; i < n; i++) { if (check(g)) return true; g.p.hp = 9999; g.wait(); } return false; };
  assert.ok(run('lighteater', g => g.sight() === 5)); assert.ok(run('gwisp', g => g.p.x !== 30)); assert.ok(run('choir', g => g.p.st.mute)); assert.ok(run('mirrorshade', g => g.p.st.pois));
});
test('floors 1 to 10 never see a monster from the Deep', () => {
  const g = new Game({ seed: 1 }), R = new DC.Rng(3), old = new Set(); for (let n = 1; n <= 10; n++) for (let i = 0; i < 400; i++) old.add(g.pickMon(R, `main:${n}`)); for (const k of old) assert.ok(DC.MONSTERS[k].depth[0] <= 10, k);
  const low = new Set(); for (let n = 11; n <= 15; n++) for (let i = 0; i < 400; i++) low.add(g.pickMon(R, `main:${n}`)); for (const k of ['pilgrim', 'shardhound', 'lighteater', 'unmade', 'gwisp', 'mirrorshade', 'choir', 'colossus']) assert.ok(low.has(k), k);
});

test('the game stays quick: a crowded turn under 30 ms, a new floor under 300 ms', () => {
  const g = DC.fixture({ seed: 8 }), p = g.p, mid = a => a.sort((x, y) => x - y)[a.length >> 1], t = [], f = []; g.enter('main:12'); for (let y = 8; y < 32; y++) for (let x = 15; x < 45; x++) g.lv.t[DC.idx(x, y)] = DC.T.FLOOR;
  p.x = 30; p.y = 20; g.lv.mons = []; const kinds = ['pilgrim', 'lighteater', 'shardhound', 'gwisp', 'unmade']; for (let i = 0; i < 22; i++) g.lv.mons.push(g.makeMon(kinds[i % 5], 25 + (i % 11), i < 11 ? 16 : 24, { state: 'hunt' })); g.floods = {}; g.look(); assert.equal(g.threats().length, 22);
  for (let i = 0; i < 25; i++) { p.hp = 9999; const a = performance.now(); g.wait(); t.push(performance.now() - a); } assert.ok(mid(t) < 30, `${mid(t).toFixed(1)} ms a turn`);
  for (const b of g.plan.branches) for (let n = 1; n <= 3; n++) { const a = performance.now(); g.enter(`${b.id}:${n}`); f.push(performance.now() - a); } assert.ok(mid(f) < 300, `${mid(f).toFixed(1)} ms a floor`); console.log(`turn ${mid(t).toFixed(1)} ms, floor ${mid(f).toFixed(1)} ms, slowest floor ${Math.max(...f).toFixed(1)} ms`);
});
