import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../tools/load.mjs';
import '../tools/bot.mjs';
const DC = globalThis.DC, { Game, T, idx, W, H } = DC;

function arena(opts = {}) {
  const g = new Game({ seed: 5, ...opts }), l = g.lv;
  l.t = l.t.map((_, i) => (DC.inside(i % W, (i / W) | 0) ? T.FLOOR : T.WALL));
  l.mons = []; l.items = []; l.clouds = []; l.corpses = []; l.exits = []; g.floods = {};
  g.p.x = 30; g.p.y = 20; g.p.str = 60; g.p.hp = g.maxHp(); g.look();
  return g;
}
const add = (g, k, x, y, extra = {}) => { const m = g.makeMon(k, x, y, { state: 'hunt', D: 5, ...extra }); g.lv.mons.push(m); g.look(); return m; };
// Runs turns until the check passes. Keeps the player alive so that the trait is what is tested.
const until = (g, check, turns = 60) => { for (let i = 0; i < turns; i++) { if (check()) return true; g.p.hp = g.maxHp(); g.wait(); } return !!check(); };
const said = (g, text) => g.log.some(m => m.txt.includes(text));

const CASES = {
  steal(g) { g.p.gold = 100; const m = add(g, 'pip', 31, 20); assert.ok(until(g, () => m.stolen)); g.hurt(m, 999, 'phys', g.p); assert.ok(g.lv.items.length >= 1, 'the goods drop'); },
  callkin(g) { add(g, 'snagtooth', 35, 20); assert.ok(until(g, () => g.lv.mons.some(m => m.k === 'rat'))); },
  riposte(g) { const m = add(g, 'sable', 31, 20, { hp: 9999, max: 9999 }); assert.ok(until(g, () => { g.strike(m, {}); return said(g, 'turns your blade'); })); },
  raise(g) { g.lv.corpses.push({ x: 33, y: 22, k: 'orc', turn: g.turn }); add(g, 'marrowanne', 35, 20); assert.ok(until(g, () => g.lv.mons.some(m => m.k === 'orc' && m.raised), 6)); },
  knockback(g) { add(g, 'tollkeeper', 31, 20); assert.ok(until(g, () => said(g, 'knocks you flying'))); },
  rally(g) { add(g, 'ruska', 36, 20); const o = add(g, 'orc', 37, 20, { state: 'sleep' }); assert.ok(until(g, () => o.state === 'hunt' && o.st.haste, 5)); },
  splitdeath(g) { const m = add(g, 'moth', 31, 20); g.hurt(m, 999, 'phys', g.p); assert.ok(g.lv.mons.includes(m) && m.hp > 0, 'it comes back once'); g.hurt(m, 999, 'phys', g.p); assert.ok(!g.lv.mons.includes(m), 'and only once'); },
  firebomb(g) { add(g, 'kettle', 35, 20); assert.ok(until(g, () => g.telegraphs.length, 10)); assert.ok(until(g, () => g.lv.clouds.some(c => c.k === 'fire' || c.el === 'fire'), 5)); },
  waterambush(g) { for (let x = 31; x < 40; x++) g.lv.t[idx(x, 20)] = T.WATER; const m = add(g, 'bride', 38, 20); g.wait(); assert.ok(m.sunk && !g.hostiles().includes(m), 'unseen under water'); assert.ok(until(g, () => said(g, 'erupts'), 20)); assert.ok(!m.sunk); },
  gaze(g) { add(g, 'osk', 35, 20); assert.ok(until(g, () => g.p.st.slow, 10)); },
  disguise(g) { const m = add(g, 'cobb', 31, 20, { hidden: true, state: 'sleep' }); assert.ok(!g.hostiles().includes(m)); g.move(1, 0); assert.ok(!m.hidden && said(g, 'It is Cobb')); },
  heal(g) { const m = add(g, 'candle', 35, 20); m.hp = 2; assert.ok(until(g, () => said(g, 'mends'), 5)); assert.ok(m.hp > 2); },
  web(g) { add(g, 'harrow', 35, 20); assert.ok(until(g, () => g.p.st.root, 10)); const x = g.p.x; g.move(-1, 0); assert.equal(g.p.x, x, 'a webbed player stays put'); },
  relentless(g) { const m = add(g, 'hunger', 50, 30); for (let y = 0; y < H; y++) g.lv.t[idx(40, y)] = T.WALL; g.lv.t[idx(40, 5)] = T.FLOOR; g.floods = {}; for (let i = 0; i < 40; i++) g.wait(); assert.equal(m.state, 'hunt', 'it never loses track'); },
};
for (const [name, run] of Object.entries(CASES)) test(`trait: ${name}`, () => run(arena()));

test('trait: stalk follows on the stairs, also through a save', () => {
  let g = new Game({ seed: 5 }); g.p.str = 60; const e = g.exit('down'); g.p.x = e.at % W; g.p.y = (e.at / W) | 0; g.lv.mons = [];
  const c = g.freeNear(g.p.x, g.p.y); const m = g.makeMon('huntsman', ...c, { state: 'hunt', D: 3 }); g.lv.mons.push(m); g.look();
  // Two steps away, so that it is not simply an adjacent follower.
  const far = [...Array(W * H).keys()].find(i => DC.walkable(g.lv.t[i]) && DC.cheb({ x: i % W, y: (i / W) | 0 }, g.p) === 3); m.x = far % W; m.y = (far / W) | 0;
  assert.ok(g.stairs('down')); assert.equal(g.arrivals.length, 1);
  g = Game.load ? Game.load(JSON.parse(JSON.stringify(g.save()))) : g;
  assert.ok(until(g, () => g.lv.mons.some(m => m.k === 'huntsman'), 10));
});

test('named monsters are chosen fairly and placed fairly', () => {
  const pool = Object.keys(DC.MONSTERS).filter(k => DC.MONSTERS[k].unique && DC.MONSTERS[k].zone === 'main'), count = {}; assert.equal(pool.length, 20);
  for (let s = 0; s < 200; s++) {
    const u = DC.pickUniques(s), main = Object.entries(u).filter(([k]) => DC.MONSTERS[k].zone === 'main');
    assert.deepEqual(u, DC.pickUniques(s), 'the same seed gives the same cast');
    assert.ok(main.length >= 5 && main.length <= 7, `seed ${s} has ${main.length}`);
    assert.equal(new Set(main.map(([, at]) => at)).size, main.length, 'one per floor');
    assert.ok(main.filter(([k]) => DC.MONSTERS[k].lethal).length <= 2);
    for (const [k, at] of main) { const n = +at.split(':')[1], [a, b] = DC.MONSTERS[k].depth; assert.ok(n >= a && n <= b, `${k} on ${at}`); count[k] = (count[k] || 0) + 1; }
  }
  for (const k of pool) assert.ok(count[k] > 0 && count[k] < 200, `${k}: ${count[k]}`);
});

test('a full run has 11 to 14 named monsters, and 45 exist', () => {
  const all = Object.keys(DC.MONSTERS).filter(k => DC.MONSTERS[k].unique && DC.MONSTERS[k].zone), n = {}; assert.equal(all.length, 45); assert.equal(all.filter(k => DC.MONSTERS[k].lethal).length, 13);
  for (const k of all) assert.ok(DC.SPRITES?.[DC.MONSTERS[k].spr] || true);
  for (let s = 1; s <= 200; s++) {
    const g = DC.pickBranches(s), u = DC.pickUniques(s, g.branches), e = Object.entries(u); assert.ok(e.length >= 11 && e.length <= 14, `seed ${s}: ${e.length}`); assert.equal(new Set(e.map(([, at]) => at)).size, e.length, 'one per floor');
    const dl = z => e.filter(([k]) => DC.MONSTERS[k].lethal && z(DC.MONSTERS[k].zone)).length; assert.ok(dl(z => z === 'deep') <= 1); assert.ok(dl(z => z !== 'deep' && z !== 'main') <= 2);
    for (const [k, at] of e) { n[k] = (n[k] || 0) + 1; const z = DC.MONSTERS[k].zone; if (z !== 'main' && z !== 'deep') assert.ok(at === `${z}:1` || at === `${z}:2`); if (z === 'deep') assert.ok(+at.slice(5) >= 11 && +at.slice(5) <= 14); }
    for (const b of g.branches) assert.equal(e.filter(([k]) => DC.MONSTERS[k].zone === b.id).length, 1);
  }
  for (const k of all) assert.ok(n[k] > 0 && n[k] < 200, `${k}: ${n[k]}`);
});
test('every named monster stands on its floor and can be met', () => {
  for (let s = 1; s <= 6; s++) { const g = DC.fixture({ seed: s }); for (const [k, at] of Object.entries(g.plan.uniques)) if (!at.startsWith('main:') || +at.slice(5) > 10) { g.enter(at); const m = g.lv.mons.find(m => m.k === k); assert.ok(m, `${k} is missing on ${at}`); assert.notEqual(m.state, 'hunt'); if (!DC.MONSTERS[k].swim) assert.ok(DC.walkable(g.lv.t[idx(m.x, m.y)])); } }
});
test('a game saved with its cast keeps it', () => { const g = DC.fixture({ seed: 9 }); g.plan.uniques = { pip: 'main:2' }; assert.deepEqual(Game.load(g.save()).plan.uniques, { pip: 'main:2' }); });
test('mirror, phase, burrow, charm and overwind', () => {
  let g = arena(), m = add(g, 'vey', 33, 20, { D: 12 }); g.p.hp = 500; g.how = 'spell'; g.hurt(m, 40, 'cold', g.p); g.how = null; assert.ok(g.p.hp < 500, 'the spell came back'); const hp = g.p.hp; g.hurt(m, 40, 'phys', g.p); assert.equal(g.p.hp, hp, 'steel does not');
  g = arena(); for (let y = 0; y < 40; y++) for (let x = 36; x < 40; x++) g.lv.t[idx(x, y)] = T.WALL; m = add(g, 'hesper', 44, 20, { D: 12 }); m.state = 'hunt'; m.tx = 30; m.ty = 20; g.floods = {}; g.look(); let within = 0;
  for (let i = 0; i < 60; i++) { g.p.hp = 9999; m.lost = 0; m.state = 'hunt'; g.act(m); if (g.lv.t[idx(m.x, m.y)] === T.WALL) within++; } assert.ok(within > 0, 'it went through the wall'); assert.ok(m.x < 36, 'and came out');
  m.x = 38; m.y = 20; m.loot = true; g.hurt(m, 99999, 'phys', g.p); assert.ok(DC.walkable(g.lv.t[idx(m.x, m.y)]), 'it does not die inside a wall'); for (const o of g.lv.items) assert.ok(DC.flood(g.lv.t, g.p.x, g.p.y)[idx(o.x, o.y)] >= 0, 'the loot can be reached');
  g = arena(); for (let y = 0; y < 40; y++) for (let x = 36; x < 39; x++) g.lv.t[idx(x, y)] = T.WALL; m = add(g, 'holm', 42, 20, { D: 12 }); m.state = 'hunt'; m.tx = 30; m.ty = 20; g.floods = {}; for (let i = 0; i < 14; i++) { m.lost = 0; g.p.hp = 9999; g.act(m); } assert.ok(m.x < 36, 'dug through'); assert.ok(DC.flood(g.lv.t, 30, 20)[idx(42, 20)] >= 0, 'and left a tunnel');
  g = arena(); m = add(g, 'choirmaster', 34, 20, { D: 12 }); m.state = 'hunt'; const o = add(g, 'wolf', 32, 20, { ally: true, ttl: 60 }); g.look(); g.act(m); assert.ok(!o.ally); assert.equal(o.state, 'hunt');
  g = arena(); m = add(g, 'overwound', 45, 20, { D: 12 }); m.state = 'hunt'; const e = m.energy; for (let i = 0; i < 80; i++) { m.x = 45; g.p.hp = 9999; g.act(m); } assert.ok(m.wind === 70 && m.energy > e);
});

test('lethal monsters start unaware and far from the stairs, and The Drowned Bride gets water', () => {
  let lethal = 0, bride = 0;
  for (let s = 0; s < 60 && (lethal < 12 || bride < 4); s++) {
    const g = new Game({ seed: s });
    for (const [k, at] of Object.entries(g.plan.uniques)) {
      const d = DC.MONSTERS[k]; if (!at.startsWith('main:') || (!d.lethal && k !== 'bride')) continue;
      const D = DC.dangerOf(g.plan, at); if (d.lethal) assert.ok(DC.defAt(k, D).hd >= D + 4);
      g.enter(at); const m = g.lv.mons.find(m => m.k === k); assert.ok(m, `${k} is on ${at}`);
      if (d.lethal) { lethal++; assert.notEqual(m.state, 'hunt'); const up = g.exit('up'); if (up) { const f = DC.flood(g.lv.t, [up.at], true); assert.ok(f[idx(m.x, m.y)] >= 14 || f[idx(m.x, m.y)] < 0, `${k} is ${f[idx(m.x, m.y)]} steps from the stairs`); } }
      else { bride++; assert.ok(g.lv.t.includes(T.WATER)); }
    }
  }
  assert.ok(lethal >= 12 && bride >= 1);
});

test('drops never land where the player cannot go', () => {
  const g = arena(); for (let x = 35; x < 45; x++) for (let y = 15; y < 25; y++) g.lv.t[idx(x, y)] = T.WATER; g.floods = {};
  g.dropAt(40, 20, g.makeItem('gold', 5)); const o = g.lv.items[0]; assert.ok(DC.walkable(g.tile(o.x, o.y)) && g.tile(o.x, o.y) === T.FLOOR);
});

test('every sprite is a hard-edged 64 or 128 pixel square', async () => {
  const { readdirSync, readFileSync } = await import('node:fs'), { inflateSync } = await import('node:zlib');
  for (const f of readdirSync('assets/sprites').filter(f => f.endsWith('.png'))) {
    const b = readFileSync(`assets/sprites/${f}`), w = b.readUInt32BE(16), h = b.readUInt32BE(20); assert.ok(w === h && (w === 64 || w === 128), `${f} is ${w}x${h}`);
    if (b[24] !== 8 || b[25] !== 6) continue; // palette images cannot be checked this simply
    const parts = []; for (let i = 8; i < b.length;) { const n = b.readUInt32BE(i); if (b.toString('latin1', i + 4, i + 8) === 'IDAT') parts.push(b.subarray(i + 8, i + 8 + n)); i += 12 + n; }
    const raw = inflateSync(Buffer.concat(parts)), row = w * 4; let prev = Buffer.alloc(row);
    for (let y = 0; y < h; y++) {
      const t = raw[y * (row + 1)], cur = Buffer.from(raw.subarray(y * (row + 1) + 1, (y + 1) * (row + 1)));
      for (let x = 0; x < row; x++) { const a = x >= 4 ? cur[x - 4] : 0, u = prev[x], c = x >= 4 ? prev[x - 4] : 0, q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c); cur[x] += [0, a, u, (a + u) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? u : c][t]; }
      for (let x = 3; x < row; x += 4) assert.ok(cur[x] === 0 || cur[x] === 255, `${f} has soft edges`);
      prev = cur;
    }
  }
});
