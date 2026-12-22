import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../tools/load.mjs';
const DC = globalThis.DC, { Game, T, idx, W } = DC;
function arena(opts = {}) {
  const g = new Game({ seed: 5, ...opts }), l = g.lv;
  l.t = l.t.map((_, i) => (DC.inside(i % W, (i / W) | 0) ? T.FLOOR : T.WALL));
  l.mons = []; l.items = []; l.clouds = []; l.corpses = []; l.exits = []; g.floods = {};
  Object.assign(g.p, { x: 30, y: 20, lvl: 12, str: 30, int: 30, dex: 30 }); g.p.hp = g.maxHp(); g.look(); return g;
}
const add = (g, k, x, y, extra = {}) => { const m = g.makeMon(k, x, y, { state: 'hunt', ...extra }); g.lv.mons.push(m); g.look(); return m; };
const wield = (g, k) => { const it = g.makeItem(k); if (DC.ITEMS[k].hands === 2) g.p.equip.shield = null; g.p.equip[DC.ITEMS[k].slot] = it; return it; };
const wear = (g, am) => (g.p.equip.amulet = Object.assign(g.makeItem('amulet'), { am, props: { ...DC.AMULETS[am].props } }));
const mage = school => { const g = arena({ bg: 'arcanist' }); g.p.equip = {}; g.p.skills[school] = 20; g.p.skills.spellcasting = 27; g.p.mp = 99; return g; };
const cast = (g, k, x, y) => { for (let i = 0; i < 20; i++) { const n = g.log.length; g.p.mp = 99; g.cast(k, x, y); if (!g.log.slice(n).some(m => m.txt.includes('fumble'))) return; } assert.fail('always fumbled ' + k); };

test('a spear hits at two tiles, but not through a wall or at three', () => {
  for (const k of ['spear', 'glaive', 'sarissa', 'cometlance']) { const g = arena(); wield(g, k); const m = add(g, 'golem', 32, 20, { state: 'sleep' }); assert.ok(g.canReach(m)); g.autofight(); assert.ok(m.hp < m.max); assert.equal(g.p.x, 30, 'without a step'); }
  const g = arena(); wield(g, 'spear'); const m = add(g, 'golem', 32, 20, { state: 'sleep' }); g.lv.t[idx(31, 20)] = T.PILLAR; g.floods = {}; g.look(); assert.ok(!g.canReach(m)); g.lv.t[idx(31, 20)] = T.FLOOR; m.x = 33; g.look(); assert.ok(!g.canReach(m));
});
test('thrown weapons need no ammunition and keep their strength in melee', () => {
  const g = arena(); wield(g, 'hatchet'); const m = add(g, 'golem', 34, 20, { state: 'sleep' }), n = g.p.inv.length; m.hp = m.max = 9999;
  for (let i = 0; i < 10; i++) { m.state = 'sleep'; m.x = 34; assert.ok(g.fire(34, 20)); } assert.ok(m.hp < m.max && g.p.equip.weapon.k === 'hatchet' && g.p.inv.length === n);
  m.x = 36; g.look(); assert.equal(g.fire(36, 20), false, 'too far'); assert.equal(g.attackStats().base, 11, 'full damage in melee'); wield(g, 'longbow'); assert.equal(g.attackStats().base, 5);
});
test('the fifth tier of spells', () => {
  let g = mage('fire'), m = add(g, 'troll', 34, 20, { state: 'sleep' }); m.st.stun = 99; cast(g, 'sunfall', 34, 20); assert.equal(m.hp, m.max, 'not yet'); g.wait(); assert.ok(m.hp < m.max, 'now');
  g = mage('ice'); m = add(g, 'troll', 34, 20); const u = add(g, 'hodge', 26, 20), k = add(g, 'lich', 30, 26); m.hp = u.hp = k.hp = 9999; cast(g, 'abszero'); assert.ok(m.st.stun >= 3 && u.st.stun <= 1 && !k.st.stun, JSON.stringify([m.st, u.st, k.st]));
  g = mage('necro'); g.p.mp = 99; g.p.st.lichdom = 5; const hp = g.p.hp; g.hurt(g.p, 50, 'phys', null); assert.equal(g.p.hp, hp); assert.equal(g.p.mp, 49); g.hurt(g.p, 60, 'phys', null); assert.equal(g.p.hp, hp - 11);
  g = mage('arcane'); for (let x = 32; x < 60; x++) g.lv.t[idx(x, 20)] = T.WALL; g.look(); for (let y = 20, i = 0; i < 9; i++) { g.p.x = Math.min(56, 30 + i * 7); g.look(); cast(g, 'sundering', g.p.x + 1, y); } assert.equal(g.lv.t[idx(33, 20)], T.FLOOR); assert.equal(g.lv.t[idx(59, 20)], T.WALL, 'the border stands');
});
test('storm magic', () => {
  let g = mage('storm'), m = add(g, 'ogre', 31, 20); m.hp = m.max = 9999; g.p.hp = 9999; cast(g, 'static'); const a = m.hp; for (let i = 0; i < 5; i++) { g.p.hp = 9999; g.wait(); } assert.ok(m.hp < a, 'shocked');
  g = mage('storm'); m = add(g, 'ogre', 35, 20); m.hp = 9999; m.st.stun = 99; cast(g, 'thunderhead', 35, 20); const b = m.hp; g.wait(); g.wait(); assert.ok(m.hp < b); for (let i = 0; i < 6; i++) g.wait(); assert.equal(g.lv.clouds.length, 0);
  g = mage('storm'); m = add(g, 'ogre', 35, 20); m.hp = 9999; cast(g, 'tempest'); const c = m.hp; g.wait(); assert.ok(m.hp < c);
  g = mage('arcane'); m = add(g, 'ogre', 32, 20, { state: 'sleep' }); m.hp = 9999; m.st.stun = 99; cast(g, 'lance', 32, 20); assert.equal(m.x, 34, 'pushed two tiles');
});
test('at most six allies, and the newest replaces the oldest', () => {
  const g = mage('summon'); cast(g, 'wildpack'); const first = g.lv.mons.filter(m => m.ally).map(m => m.id); assert.equal(first.length, 4); cast(g, 'blades'); const now = g.lv.mons.filter(m => m.ally); assert.equal(now.length, 6); assert.ok(!now.some(m => m.id === Math.min(...first)));
  for (const k of ['whelp', 'warbear', 'avatar']) { const a = mage('summon'); cast(a, k); assert.ok(a.lv.mons.some(m => m.ally), k); }
});
test('amulets', () => {
  let g = arena(); const hit = () => { const h = g.p.hp = g.maxHp(); g.hurt(g.p, 20, 'phys', null); return h - g.p.hp; }; assert.equal(hit(), 20); wear(g, 'warding'); assert.equal(hit(), 18);
  const heal = () => { g.p.hp = 1; g.heal(30); return g.p.hp - 1; }; g = arena(); assert.equal(heal(), 30); wear(g, 'the healer'); assert.equal(heal(), 40);
  g = arena(); wear(g, 'clarity'); g.afflict(g.p, 'conf', 5); assert.ok(!g.p.st.conf);
  g = arena(); wear(g, 'the anchor'); g.shovePlayer({ x: 29, y: 20, k: 'orc' }, 3); assert.equal(g.p.x, 30);
  g = arena(); wear(g, 'last breath'); g.hurt(g.p, 9999, 'phys', null); assert.ok(!g.over && g.p.hp > 0 && !g.p.equip.amulet); g.hurt(g.p, 9999, 'phys', null); assert.ok(g.over);
  g = arena(); const w = g.ally('wolf', 9, { ahd: 8 }).max; wear(g, 'the beastmaster'); assert.equal(g.ally('wolf', 9, { ahd: 8 }).max, Math.round(w * 1.33));
  g = arena({ bg: 'ranger' }); const a = g.attackStats(true); wear(g, 'the archer'); assert.ok(g.attackStats(true).mult > a.mult * 1.19);
  g = arena(); wear(g, 'the leech'); const m = add(g, 'ogre', 31, 20); m.hp = m.max = 9999; g.p.hp = 10; g.strike(m, { sure: true }); assert.ok(g.p.hp > 10);
});
test('amulets start at danger 4 and the top tier at 11', () => {
  const g = new Game({ seed: 1 }), R = new DC.Rng(9), roll = (d, q = 0) => Array.from({ length: 1500 }, () => DC.ITEMS[g.randomGear(R, d, q).k]);
  assert.ok(!roll(3, 2).some(d => d.slot === 'amulet')); assert.ok(roll(4).some(d => d.slot === 'amulet')); assert.ok(!roll(10, 2).some(d => d.min === 11));
  const top = new Set(roll(12).filter(d => d.min === 11).map(d => d.name)); assert.equal(top.size, 13, [...top].join());
});
test('an older save that knew Chain Lightning gets half its skill in Storm, once', () => {
  const g = new Game({ seed: 3, bg: 'arcanist' }); g.p.skills.arcane = 9; const o = JSON.parse(g.save()); for (const k of ['storm', 'summon', 'polearms', 'throwing']) for (const q of ['skills', 'sxp', 'use']) delete o.p[q][k]; o.p.quick = 'chain';
  let a = Game.load(JSON.stringify(o)); assert.equal(a.p.skills.storm, 4); assert.equal(a.p.skills.polearms, 0); assert.ok(!a.spells().includes('chain')); assert.ok(a.spells().includes(a.p.quick)); a.p.skills.storm = 2; a = Game.load(a.save()); assert.equal(a.p.skills.storm, 2); a.gainXp(50);
});
