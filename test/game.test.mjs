import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { play } from '../tools/bot.mjs';
const DC = globalThis.DC, { Game, T, idx, W, H } = DC;

// An empty lit room with the player in the middle, for testing one rule at a time.
function arena(opts = {}) {
  const g = new Game({ seed: 5, ...opts }), l = g.lv;
  l.t = l.t.map((_, i) => (DC.inside(i % W, (i / W) | 0) ? T.FLOOR : T.WALL));
  l.mons = []; l.items = []; l.clouds = []; l.exits = []; g.floods = {};
  g.p.x = 30; g.p.y = 20; g.p.hp = g.maxHp(); g.look();
  return g;
}
const add = (g, k, x, y, extra = { state: 'hunt' }) => { const m = g.makeMon(k, x, y, extra); g.lv.mons.push(m); g.look(); return m; };

test('every race and background starts alive, armed as promised, and has art', () => {
  for (const race of Object.keys(DC.RACES)) for (const bg of Object.keys(DC.BACKGROUNDS)) {
    const g = new Game({ seed: 3, race, bg });
    for (const k of DC.BACKGROUNDS[bg].gear) assert.equal(g.p.equip[DC.ITEMS[k].slot]?.k, k, `${race} ${bg} should start with ${k}`);
    assert.ok(g.p.hp > 5 && g.maxMp() > 0 && g.ac() >= 0, `${race} ${bg}`);
    if (['pyromancer', 'cryomancer', 'necromancer', 'arcanist'].includes(bg)) assert.ok(g.spells().length >= 2, `${race} ${bg} knows spells`);
  }
  const names = [...Object.values(DC.RACES), ...Object.values(DC.MONSTERS), ...Object.values(DC.ITEMS)].map(o => o.spr).filter(Boolean);
  for (const n of [...names, 'f_altar', 'f_chest', 'i_potion', 'i_scroll']) assert.ok(existsSync(`assets/sprites/${n}.png`), n);
  const packed = readFileSync('src/sprites.js', 'utf8');
  for (const n of names) assert.ok(packed.includes(readFileSync(`assets/sprites/${n}.png`).toString('base64')), `${n} is stale: npm run sprites`);
});

test('a seed gives the same stocked dungeon however you got there', () => {
  const a = new Game({ seed: 11 }), b = new Game({ seed: 11, race: 'elf', bg: 'rogue' });
  for (let i = 0; i < 40; i++) a.rng.next();
  const shape = g => JSON.stringify([g.stock('main:4').mons.map(m => [m.k, m.x, m.y]), g.stock('main:5').items.map(o => [o.x, o.y, o.item.k, o.item.plus])]);
  assert.equal(shape(a), shape(b));
});

test('save and load round-trips and plays on identically', () => {
  const a = new Game({ seed: 21, bg: 'pyromancer' });
  for (let i = 0; i < 60; i++) a.explore();
  const b = Game.load(a.save());
  for (const g of [a, b]) for (let i = 0; i < 30; i++) { g.fx = []; if (g.explore() !== 'moved') g.autofight(); }
  assert.equal(a.save(), b.save());
});

test('a save from before places is refused with OldSave', () => {
  const o = JSON.parse(new Game({ seed: 2 }).save()); o.v = 1;
  assert.throws(() => Game.load(JSON.stringify(o)), DC.OldSave);
});

test('killing gives experience, and armour lowers damage taken', () => {
  const g = arena(), m = add(g, 'rat', 31, 20);
  for (let i = 0; i < 60 && m.hp > 0; i++) g.autofight();
  assert.ok(m.hp <= 0 && g.p.xp > 0 && g.kills === 1);
  const taken = plus => {
    const g = arena({ seed: 9 }); g.p.equip.body.plus = plus; g.p.equip.shield = null; const m = add(g, 'orc', 31, 20); let t = 0;
    for (let i = 0; i < 300; i++) { g.p.hp = 9999; g.monHit(m, g.def(m), g.p); t += 9999 - g.p.hp; m.hp = m.max; }
    return t;
  };
  assert.ok(taken(12) < taken(0) * 0.7);
});

test('stabbing a sleeper hurts far more than an open fight', () => {
  const avg = state => { let t = 0; for (let s = 0; s < 80; s++) { const g = arena({ seed: s, bg: 'rogue' }), m = add(g, 'golem', 31, 20, { state }); t += g.strike(m, { sure: true }); } return t; };
  assert.ok(avg('sleep') > avg('hunt') * 2);
});

test('two-handed weapons and shields exclude each other, and nothing is lost', () => {
  const g = arena(), n = g.p.inv.length, sword = g.makeItem('greatsword'); g.p.inv.push(sword);
  g.use(sword);
  assert.equal(g.p.equip.weapon, sword); assert.equal(g.p.equip.shield, null); assert.equal(g.p.inv.length, n + 2);
  g.use(g.p.inv.find(i => i.k === 'buckler'));
  assert.equal(g.p.equip.weapon, null); assert.equal(g.p.equip.shield.k, 'buckler'); assert.equal(g.p.inv.length, n + 2);
});

test('enchant armour improves the piece you choose, and only pieces that can still improve', () => {
  const g = arena(), e = g.p.equip, read = target => { const it = g.makeItem('s_encha'); g.p.inv.push(it); assert.ok(g.use(it, target)); assert.ok(!g.p.inv.includes(it)); };
  e.helm = g.makeItem('helm'); assert.deepEqual(g.enchantable(), [e.body, e.shield, e.helm]);
  const before = [e.body.plus, e.shield.plus];
  for (let i = 1; i <= 9; i++) { read(e.helm); assert.equal(e.helm.plus, i); }
  assert.deepEqual([e.body.plus, e.shield.plus], before); assert.ok(!g.enchantable().includes(e.helm));
});

test('every potion, scroll, spell and ability runs', () => {
  for (const k of Object.keys(DC.ITEMS).filter(k => ['potion', 'scroll'].includes(DC.ITEMS[k].cat))) { const g = arena(); add(g, 'orc', 33, 20); const it = g.makeItem(k); g.p.inv.push(it); assert.ok(g.use(it), k); assert.ok(g.known[k]); }
  for (const [k, s] of Object.entries(DC.SPELLS)) {
    const g = arena({ bg: 'arcanist' }); for (const x of DC.SCHOOLS) g.p.skills[x] = 20; g.p.skills.spellcasting = 20; g.p.mp = 50; g.p.equip = {};
    const m = add(g, 'troll', s.target === 'self' ? 31 : 33, 20); m.st.stun = 99; if (k === 'raise') g.lv.corpses.push({ x: 28, y: 20, k: 'orc', turn: 0 });
    for (let i = 0; i < 12; i++) { g.p.mp = 50; g.p.hp = 500; assert.ok(g.cast(k, m.x, m.y) || k === 'raise', k); if (['bolt', 'beam', 'ball'].includes(s.target) && m.hp < m.max) break; }
    if (s.target !== 'self') assert.ok(m.hp < m.max, `${k} should hurt`);
    if (k === 'raise') assert.ok(g.lv.mons.some(m => m.ally));
  }
  for (const race of Object.keys(DC.RACES)) { const g = arena({ race }), m = add(g, 'ogre', 31, 20); m.max = m.hp = 500; g.p.hp = 5; g.p.hp = g.maxHp(); assert.ok(g.ability(31, 20), race); assert.ok(g.p.cd > 0); }
  for (const god of Object.keys(DC.GODS)) { const g = arena({ bg: 'ranger' }); add(g, 'skeleton', 33, 20); g.p.god = god; g.p.piety = 50; assert.ok(g.invoke(), god); }
});

test('a bolt always hits a sleeping target', () => {
  for (let s = 0; s < 60; s++) { const g = arena({ seed: s, bg: 'pyromancer' }), m = add(g, 'bat', 33, 20, { state: 'sleep' }); m.hp = m.max = 99; g.p.skills.spellcasting = 27; g.cast('flamedart', 33, 20); assert.ok(m.hp < 99, `seed ${s}`); }
});

test('worship, offerings and changing gods', () => {
  const g = arena(), p = g.p, i = idx(30, 20); g.lv.t[i] = T.ALTAR; g.lv.altars[i] = 'nyxoth';
  g.pray(); assert.equal(p.god, 'nyxoth'); assert.equal(p.piety, 25);
  p.gold = 50; g.pray(); assert.equal(p.gold, 10); assert.equal(p.piety, 40);
  assert.equal(g.pray(), false); assert.equal(p.gold, 10);
  g.lv.altars[i] = 'zimbel'; g.pray(); assert.equal(p.god, 'zimbel'); assert.equal(p.piety, 25);
  for (const d of Object.values(DC.GODS)) for (const k of ['name', 'suits', 'passive', 'power', 'desc']) assert.ok(d[k], k);
});

test('resistance halves, immunity stops, weakness adds', () => {
  const g = arena(), dmg = (k, el) => { const m = add(g, k, 33, 20); const n = g.hurt(m, 20, el, null); g.lv.mons = []; return n; };
  assert.equal(dmg('skeleton', 'cold'), 10); assert.equal(dmg('salamander', 'fire'), 0); assert.equal(dmg('salamander', 'cold'), 30);
});

test('auto-attack walks round a corner that blocks the shot', () => {
  const g = arena({ bg: 'ranger' }), m = add(g, 'ogre', 34, 20); m.state = 'sleep'; g.lv.t[idx(32, 20)] = T.PILLAR; g.floods = {}; g.look(); g.vis[idx(34, 20)] = 1; const y = g.p.y, x = g.p.x; g.autofight(); assert.ok(g.p.x !== x || g.p.y !== y);
});
test('an old game still ends on floor 10', () => {
  const g = arena(); g.plan.finale = 'floor10'; g.levels['main:10'] = g.lv; g.place = 'main:10';
  const lich = add(g, 'lich', 33, 20); add(g, 'phylactery', 40, 25);
  g.dropAt(30, 20, g.makeItem('orb')); g.pickup(); assert.equal(g.over, null);
  g.hurt(lich, 9999, 'phys', g.p);
  assert.ok(lich.hp > 0 && g.lv.mons.includes(lich), 'rises from his phylactery'); assert.ok(!g.lv.mons.some(m => m.k === 'phylactery'));
  g.hurt(lich, 9999, 'phys', g.p); assert.ok(g.lichDead);
  g.pickup(); assert.ok(g.over.win);
});

test('a grave-circle can be walked out of, and hurts if you stay', () => {
  for (const flee of [true, false]) {
    const g = arena(), m = add(g, 'lich', 30, 13); m.cool = 0; g.p.hp = g.maxHp();
    assert.ok(DC.TRAITS.lichking.onTurn(g, m, {}, g.p)); g.lv.mons = []; g.tick(); // the rest of the turn it was cast on
    for (let i = 0; i < 3; i++) flee ? g.move(1, 0) : g.wait();
    assert.equal(g.telegraphs.length, 0); assert.equal(g.p.hp === g.maxHp(), flee);
  }
});

test('taking the stairs down and up returns you to the same floor', () => {
  const g = new Game({ seed: 4 }), l = g.lv, down = g.exit('down').at; g.p.x = down % W; g.p.y = (down / W) | 0;
  assert.ok(g.stairs('down')); assert.equal(g.depth, 2); assert.ok(g.stairs('up')); assert.equal(g.lv, l); assert.equal(idx(g.p.x, g.p.y), down);
});

test('whole games run to an end without breaking the rules of the world', () => {
  let i = 0;
  for (const race of Object.keys(DC.RACES)) {
    const g = play({ race, bg: Object.keys(DC.BACKGROUNDS)[i++], seed: 500 + i });
    assert.ok(g.over, `${race} got stuck on ${g.place}`);
    for (const l of Object.values(g.levels)) { const at = l.mons.map(m => idx(m.x, m.y)); assert.equal(new Set(at).size, at.length, 'two monsters share a tile'); for (const m of l.mons) assert.ok(DC.walkable(l.t[idx(m.x, m.y)], true), `${m.k} in a wall`); }
    assert.ok(g.p.inv.length <= DC.BAG && g.p.hp <= g.maxHp() && g.p.mp <= g.maxMp());
  }
});
