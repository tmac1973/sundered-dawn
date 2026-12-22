import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';
import '../tools/fixture.mjs';
import '../tools/bot.mjs';
const DC = globalThis.DC, { Game, T, idx, W, H } = DC, LIVE = DC.BRANCHES;
function arena(opts = {}) {
  const g = new Game({ seed: 5, ...opts }), l = g.lv;
  l.t = l.t.map((_, i) => (DC.inside(i % W, (i / W) | 0) ? T.FLOOR : T.WALL)); l.mons = []; l.items = []; l.clouds = []; l.corpses = []; l.exits = [{ at: idx(3, 3), dir: 'up', to: null }]; l.t[idx(3, 3)] = T.UP; g.floods = {};
  Object.assign(g.p, { x: 30, y: 20, str: 60, lvl: 17 }); g.p.hp = g.maxHp(); g.look(); return g;
}
const add = (g, k, x, y, extra = {}) => { const m = g.makeMon(k, x, y, { state: 'hunt', D: 14, ...extra }); g.lv.mons.push(m); g.look(); return m; };
// A game that stands in one branch, whether or not its seed has it.
const visit = (id, n = 3, opts = {}) => { const g = DC.fixture({ seed: 7, ...opts }); g.plan = { ...g.plan, branches: [{ id, from: 12 }], needs: 1, arts: { [id]: { guard: Object.keys(DC.ARTIFACTS).find(k => DC.ARTIFACTS[k].branch === id), vault: Object.keys(DC.ARTIFACTS).filter(k => DC.ARTIFACTS[k].branch === id)[1] } } }; g.enter(`${id}:${n}`); return g; };

test('1,000 floors of every branch layout hold together, over real slides on ice', async () => {
  const jobs = LIVE.flatMap(id => DC.PLACES[id].floors === 3 ? [1, 2, 3].map(n => `${id}:${n}`) : []), parts = jobs.flatMap(p => [[p, 0, 500], [p, 500, 1000]]), n = 8, lots = Array.from({ length: n }, (_, i) => parts.filter((_, k) => k % n === i)).filter(l => l.length);
  const bad = await Promise.all(lots.map(workerData => new Promise((ok, no) => { const w = new Worker(new URL('./branch-worker.mjs', import.meta.url), { workerData }); w.on('message', b => { ok(b); w.terminate(); }); w.on('error', no); })));
  assert.deepEqual(bad.flat().slice(0, 20), []);
});
test('200 seeds: entrances are on different floors, reachable, and the danger follows the rule', () => {
  const seen = {};
  for (let seed = 1; seed <= 200; seed++) {
    const p = DC.pickBranches(seed); assert.equal(p.branches.length, Math.min(4, LIVE.length)); assert.equal(p.needs, Math.min(3, p.branches.length)); assert.equal(new Set(p.branches.map(b => b.from)).size, p.branches.length);
    for (const { id, from } of p.branches) {
      seen[id] = (seen[id] || 0) + 1; for (const n of [1, 2, 3]) assert.equal(DC.dangerOf(p, `${id}:${n}`), from + n); assert.notEqual(p.arts[id].guard, p.arts[id].vault);
      if (seed <= 50) { const l = DC.generate(seed, `main:${from}`, { finale: 'deep', ...p }), up = l.exits[0].at, d = DC.flood(l.t, up % W, (up / W) | 0), e = l.exits.find(e => e.dir === 'branch'); assert.equal(e.to, `${id}:1`); assert.ok(d[e.at] >= 10); assert.equal(l.t[e.at], T.BRANCH); }
    }
  }
  if (LIVE.length === 6) for (const id of LIVE) assert.ok(seen[id] >= 110 && seen[id] <= 160, `${id} in ${seen[id]} of 200`); else assert.equal(Object.keys(seen).length, LIVE.length);
});
test('the rune door opens for good when the guardian dies, by any hand', () => {
  for (const id of LIVE) for (const how of ['player', 'ally', 'poison']) {
    let g = visit(id); const door = g.lv.hall.door, m = g.lv.mons.find(m => m.k === DC.PLACES[id].guard); assert.equal(g.lv.t[door], T.SEALED); assert.equal(DC.defAt(m.k, m.D).hd, 18, 'hit dice are the entrance floor plus 6');
    m.hp = 1; g.p.hp = 9999; if (how === 'poison') { m.st.pois = 9; g.tick(); } else g.hurt(m, 99, 'arcane', how === 'ally' ? g.ally('wolf', 9, { ahd: 5 }) : g.p);
    assert.equal(g.lv.t[door], T.OPEN, `${id} ${how}`); assert.equal(g.lv.items.filter(o => o.item.fix === g.plan.arts[id].guard).length, 1); g = Game.load(g.save()); assert.equal(g.lv.t[door], T.OPEN);
    const r = g.lv.items.find(o => o.item.k === 'rune'); g.lv.mons = []; g.p.x = r.x; g.p.y = r.y; const s = g.score(); g.pickup(); assert.deepEqual(g.quest.runes, [id]); assert.equal(g.score(), s + 1500); assert.equal(g.runesLeft(), 0);
  }
});
test('each branch gives its second artifact exactly once, by floor 2', () => {
  for (const id of LIVE) for (let seed = 1; seed <= 12; seed++) {
    const g = visit(id, 1, { seed }), want = g.plan.arts[id].vault, on = pl => { const l = g.levels[pl]; return l.items.filter(o => o.item.fix === want).length + Object.values(l.prize || {}).filter(k => k === want).length; };
    g.enter(`${id}:2`); assert.equal(on(`${id}:1`) + on(`${id}:2`), 1, `${id} ${seed}`); if (g.lv.prize) assert.equal(g.lv.t[+Object.keys(g.lv.prize)[0]], T.CHEST);
  }
});
test('every branch vault turns up', () => {
  const seen = new Set(); for (const id of LIVE) for (let s = 1; s <= 60; s++) for (const n of [1, 2]) for (const v of DC.generate(s, `${id}:${n}`, { branches: [{ id, from: 12 }] }).vaults) seen.add(v.id);
  assert.deepEqual(DC.VAULTS.filter(v => LIVE.includes(v.places[0]) && !seen.has(v.id)).map(v => v.id), []);
});
test('every fixed artifact can be made, named, read and worn', () => {
  for (const id of LIVE) assert.equal(Object.values(DC.ARTIFACTS).filter(a => a.branch === id).length, 3);
  for (const k in DC.ARTIFACTS) { const g = arena(), it = g.makeArt(k); assert.ok(DC.ITEMS[it.k], k); assert.match(g.itemName(it), new RegExp(DC.ARTIFACTS[k].art)); assert.ok(g.itemInfo(it).length); g.p.equip = {}; g.p.inv = [it]; assert.ok(g.equip(it)); assert.ok(g.worn(k)); for (const s in it.props || {}) assert.ok(DC.PROPS[s], s); }
});
test('a step on ice slides until something stops it', () => {
  const g = arena(); for (let x = 31; x < 36; x++) g.lv.t[idx(x, 20)] = T.ICE; g.move(1, 0); assert.equal(g.p.x, 36, 'slides to the first dry tile');
  const wolf = add(g, 'glasswolf', 33, 20, { state: 'sleep' }); g.move(-1, 0); assert.equal(g.p.x, 34, 'stops against a monster'); g.lv.mons = [];
  g.lv.t[idx(36, 20)] = T.WATER; g.move(1, 0); assert.equal(g.p.x, 35, 'never into deep water'); g.lv.t[idx(36, 20)] = T.FLOOR;
  g.p.equip.ring = g.makeArt('stillwater'); g.move(-1, 0); assert.equal(g.p.x, 34, 'the ring stops it');
  const o = add(g, 'ogre', 30, 24); for (let x = 31; x < 36; x++) g.lv.t[idx(x, 24)] = T.ICE; g.step(o, [31, 24]); assert.equal(o.x, 36); g.step(wolf, [33, 20]); assert.equal(wolf.x, 33);
  g.dropAt(33, 24, g.makeItem('p_heal')); const d = g.lv.items.at(-1); assert.notEqual(g.tile(d.x, d.y), T.ICE);
});
test('random walks on ice never leave the world, and explore finishes', () => {
  for (let seed = 1; seed <= 6; seed++) { const g = visit('rime', 1, { seed }); g.lv.mons = []; let n = 0; while (n++ < 2500) { g.lv.mons = []; g.p.hp = g.maxHp(); if (g.explore() !== 'moved') break; assert.ok(DC.walkable(g.tile(g.p.x, g.p.y))); } assert.ok(n < 2500, `seed ${seed} walks in circles`); assert.ok(g.lv.seen[g.exit('down').at], `seed ${seed} never saw the stairs`); }
});
test('Old Father Hoar: ice and walls come, keep the way open, and go', () => {
  const g = visit('rime'), m = g.lv.mons.find(m => m.k === 'hoar'); g.lv.mons = [m]; m.state = 'hunt'; g.p.x = 30; g.p.y = 15; const first = g.lv.t.slice(); let walls = 0, ice = 0;
  for (let i = 0; i < 160; i++) { g.p.hp = 9999; g.p.st = {}; g.wait(); walls = Math.max(walls, g.lv.t.filter(v => v === T.ICEWALL).length); ice = Math.max(ice, g.lv.t.filter(v => v === T.ICE).length); const up = g.exit('up').at; assert.ok(DC.flood(g.lv.t, g.p.x, g.p.y)[up] >= 0, 'walled in'); }
  assert.ok(walls > 0 && ice > first.filter(v => v === T.ICE).length); m.hp = 1; g.hurt(m, 99, 'arcane', g.p); first[g.lv.hall.door] = T.OPEN; assert.deepEqual(g.lv.t, first);
});
test('Queen Amberthrace calls drones only while a royal sac is whole', () => {
  const g = visit('hive'), q = g.lv.mons.find(m => m.k === 'amberthrace'), sacs = g.lv.mons.filter(m => m.k === 'queensac'); assert.equal(sacs.length, 3); g.lv.mons = [q, ...sacs]; q.state = 'hunt'; g.p.x = 30; g.p.y = 15;
  const run = n => { let c = 0; for (let i = 0; i < n; i++) { g.p.hp = 9999; g.wait(); c += g.lv.mons.filter(m => m.k === 'drone').length; } return c; };
  assert.ok(run(30) > 0); for (const s of sacs) g.hurt(s, 9999, 'phys', g.p); g.lv.mons = [q]; assert.equal(run(40), 0);
});
test('branch monsters use their tricks', () => {
  const run = (k, check, n = 60) => { const g = arena(); add(g, k, 34, 20); for (let i = 0; i < n; i++) { if (check(g)) return true; g.p.hp = 9999; g.wait(); } return false; };
  assert.ok(run('spitter', g => g.p.st.pois)); assert.ok(run('honeyooze', g => g.p.st.slow)); assert.ok(run('lancer', g => g.log.some(m => /dives at you/.test(m.txt)))); assert.ok(run('seer', g => g.p.st.slow));
  const g = arena(), s = add(g, 'sac', 32, 20); g.hurt(s, 9999, 'phys', g.p); assert.equal(g.lv.mons.filter(m => m.k === 'drone').length, 2);
  const z = add(g, 'sleeper', 34, 24, { state: 'sleep' }); g.act(z); assert.equal(z.state, 'sleep'); z.x = 31; z.y = 21; g.look(); g.act(z); assert.equal(z.state, 'hunt');
});
test('the tide turns, warns, spares whoever stands in it, and always drains fully', () => {
  const g = visit('temple', 1), q = g.lv.tide, low = g.lv.t.slice(); g.lv.mons = []; assert.ok(q.cells.length > 20); g.p.x = q.cells[0] % W; g.p.y = (q.cells[0] / W) | 0; const o = q.cells.find(i => i !== q.cells[0]), m = add(g, 'ogre', o % W, (o / W) | 0); m.st.stun = 999; g.floods = {};
  for (let i = 0; i < 61; i++) { g.lv.mons = [m]; g.p.hp = 9999; g.wait(); } assert.ok(q.high); assert.ok(g.log.some(m => /5 turns the tide comes in/.test(m.txt)));
  assert.equal(g.lv.t[q.cells[0]], T.SHALLOW); assert.equal(g.lv.t[o], T.SHALLOW); assert.ok(q.cells.filter(i => g.lv.t[i] === T.WATER).length >= q.cells.length - 2);
  for (let i = 0; i < 60; i++) { g.lv.mons = []; g.p.hp = 9999; g.wait(); } assert.ok(!q.high); assert.deepEqual(g.lv.t, low);
});
test('Ithmaal keeps to tidal water: safe at high tide, open at low tide on every tile', () => {
  const g = visit('temple'), m = g.lv.mons.find(m => m.k === 'ithmaal'), q = g.lv.tide; g.lv.mons = [m]; m.state = 'hunt'; g.p.x = 30; g.p.y = 7; g.floods = {}; g.look();
  for (let i = 0; i < 120; i++) { g.p.hp = 9999; g.p.st = {}; g.wait(); assert.ok(q.cells.includes(idx(m.x, m.y)), 'left the tide'); const hp = m.hp; g.hurt(m, 5, 'arcane', g.p); assert.equal(m.hp < hp, g.lv.t[idx(m.x, m.y)] !== T.WATER); m.hp = m.max; if (!q.high) for (const i of q.cells) assert.equal(g.lv.t[i], T.SHALLOW); }
});
test('the Pearl of Breath walks through water, not lava', () => {
  const g = arena(); g.lv.t[idx(31, 20)] = T.WATER; g.lv.t[idx(32, 20)] = T.LAVA; assert.equal(g.move(1, 0), false); g.p.equip.amulet = g.makeArt('pearl'); assert.ok(g.move(1, 0)); assert.equal(g.p.x, 31); assert.equal(g.move(1, 0), false); assert.equal(g.unequip('amulet'), false, 'not while the water is over your head'); const other = g.makeItem('amulet'); g.p.inv.push(other); assert.equal(g.equip(other), false); g.move(-1, 0); assert.ok(g.unequip('amulet'));
});
test('each trap works, is noticed, and is walked around', () => {
  for (const kind in DC.TRAPS) {
    const g = arena(); g.lv.traps = [{ at: idx(31, 20), kind }]; g.lv.t[idx(35, 20)] = T.DOOR; const o = add(g, 'ogre', 45, 30, { state: 'sleep' }); g.p.hp = 9999; g.move(1, 0); assert.ok(g.lv.traps[0].seen);
    if (kind === 'dart' || kind === 'blade') assert.ok(g.p.hp < 9999); if (kind === 'dart') assert.ok(g.p.st.pois); if (kind === 'alarm') assert.notEqual(o.state, 'sleep');
    if (kind === 'gate') { assert.equal(g.lv.t[idx(35, 20)], T.SEALED); for (let i = 0; i < 16; i++) g.wait(); assert.equal(g.lv.t[idx(35, 20)], T.DOOR); }
  }
  const g = arena(); g.lv.traps = [{ at: idx(33, 20), kind: 'blade' }]; for (let i = 0; i < 60 && !g.lv.traps[0].seen; i++) g.wait(); assert.ok(g.lv.traps[0].seen); g.lv.seen.fill(1); let n = 0; while (g.p.x !== 36 && n++ < 20) { g.travel(36, 20); assert.notEqual(idx(g.p.x, g.p.y), idx(33, 20)); } assert.equal(g.p.x, 36);
  for (let y = 0; y < 40; y++) if (y !== 20) g.lv.t[idx(33, y)] = T.WALL; g.floods = {}; assert.equal(g.travel(30, 20), false); assert.match(g.log.at(-1).txt, /over a trap/);
  for (let seed = 1; seed <= 20; seed++) { const v = visit('clock', 1 + (seed % 3), { seed }); assert.ok(v.lv.traps.length >= 6 && v.lv.traps.length <= 10); for (const q of v.lv.traps) for (const e of v.lv.exits) assert.ok(Math.max(Math.abs(q.at % W - e.at % W), Math.abs(((q.at / W) | 0) - ((e.at / W) | 0))) > 1); }
});
test('clockwork tricks: the shield has a front, beetles blow up late, the Regulator keeps time', () => {
  let g = arena(), m = add(g, 'shieldauto', 31, 20); g.act(m); assert.ok(g.softened(m, 'phys', g.p) < 1); assert.equal(g.softened(m, 'phys', { x: 32, y: 20 }), 1);
  g = arena(); m = add(g, 'beetle', 31, 20); g.hurt(m, 9999, 'phys', g.p); assert.equal(g.telegraphs.length, 1); g.p.hp = 60; g.lv.mons = []; g.wait(); g.wait(); g.wait(); assert.ok(g.p.hp < 58);
  g = arena(); m = add(g, 'regulator', 33, 20, { D: 14 }); const beats = []; for (let i = 0; i < 12; i++) { g.p.hp = 9999; g.act(m); beats.push(m.beat); } assert.deepEqual(beats, [0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5]); assert.equal(g.softened(m, 'phys', g.p), 1.75);
});
test('a save with every floor visited is small and quick, and loads the same', () => {
  const g = DC.fixture({ seed: 11 }); for (let n = 1; n <= 15; n++) g.enter(`main:${n}`); for (const b of g.plan.branches) for (let n = 1; n <= 3; n++) g.enter(`${b.id}:${n}`); assert.equal(Object.keys(g.levels).length, 15 + 3 * g.plan.branches.length); for (const l of Object.values(g.levels)) l.seen = l.seen.map((_, i) => (i * 7) % 3 ? 1 : 0);
  g.save(); const at = performance.now(), s = g.save(), took = performance.now() - at; assert.ok(s.length < 4e6, `${s.length} bytes`); assert.ok(took < 50, `${took} ms`); const b = Game.load(s); assert.deepEqual(b.lv.t, g.lv.t); for (const k in g.levels) { assert.deepEqual(b.levels[k].t, g.levels[k].t); if (k !== g.place) assert.deepEqual(b.levels[k].seen, g.levels[k].seen); assert.equal(b.levels[k].mons.length, g.levels[k].mons.length); }
  const plain = JSON.parse(s); for (const k in plain.levels) { plain.levels[k].t = g.levels[k].t; plain.levels[k].seen = g.levels[k].seen; } assert.deepEqual(Game.load(JSON.stringify(plain)).lv.t, g.lv.t, 'older saves hold plain lists');
});
test('journeys cross floors, and a game from before the branches needs no runes', () => {
  const g = DC.fixture({ seed: 9 }); g.enter('main:12'); g.lv.mons = []; g.levels['main:11'].mons = []; for (const l of Object.values(g.levels)) l.seen.fill(1); g.look();
  g.levels['main:10'] ||= g.stock('main:10'); let n = 0; while (g.place !== 'main:11' && n++ < 300) { g.lv.mons = []; g.p.hp = 9999; assert.ok(g.journey('main:11')); } assert.equal(g.place, 'main:11');
  const old = new Game({ seed: 3 }); old.plan.branches = []; old.plan.needs = 0; delete old.plan.arts; const back = Game.load(old.save()); assert.equal(back.runesLeft(), 0); back.enter('main:12'); assert.ok(!back.lv.exits.some(e => e.dir === 'branch'));
});
