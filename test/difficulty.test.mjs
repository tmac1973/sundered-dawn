import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../tools/load.mjs';
const DC = globalThis.DC, LEVELS = ['easy', 'standard', 'hard'];

test('a game keeps its level, and one from before there was a choice is Easy', () => {
  const g = new DC.Game({ seed: 4, diff: 'hard' }); assert.equal(DC.Game.load(g.save()).diff, 'hard');
  const old = JSON.parse(new DC.Game({ seed: 4 }).save()); delete old.diff; assert.equal(DC.Game.load(JSON.stringify(old)).diff, 'easy');
});

test('the first two floors are the same on every level, and the effect grows from there', () => {
  const shape = (diff, f) => JSON.stringify(new DC.Game({ seed: 9, diff }).stock(`main:${f}`).mons.map(m => [m.k, m.x, m.y, m.state, m.hp]));
  for (const f of [1, 2]) assert.equal(shape('hard', f), shape('easy', f));
  for (const k of ['hp', 'dmg', 'mobs']) {
    const v = [2, 4, 6, 8, 10, 12].map(d => DC.harsh('hard', k, d));
    assert.ok(v[0] === 1 && v[1] > v[0] && v[2] > v[1] && v[3] > v[2] && v[4] === v[3] && v[5] > 1 && v[5] < v[4], k);
  }
});

test('harder levels hold more monsters, more of them awake and stronger, and less treasure', () => {
  const sum = diff => {
    const t = { mons: 0, awake: 0, loot: 0 };
    for (let s = 0; s < 40; s++) { const l = new DC.Game({ seed: s, diff }).stock('main:8'); t.mons += l.mons.length; t.awake += l.mons.filter(m => m.state !== 'sleep').length; t.loot += l.items.filter(o => o.item.k !== 'gold').length; }
    return t;
  };
  const [e, s, h] = LEVELS.map(sum);
  assert.ok(s.mons > e.mons * 1.1 && h.mons > s.mons); assert.ok(s.awake > e.awake * 1.2 && h.awake > s.awake * 1.1); assert.ok(s.loot < e.loot);
  const hp = (diff, extra) => new DC.Game({ seed: 1, diff }).makeMon('ogre', 5, 5, extra, 9).hp;
  assert.ok(hp('easy') < hp('standard') && hp('standard') < hp('hard')); assert.equal(hp('hard', { ally: true }), hp('easy'), 'allies are not made stronger');
});

test('a floor with more monsters gives less experience for each', () => {
  const xp = diff => {
    const g = new DC.Game({ seed: 1, diff }); g.enter('main:8'); g.lv.mons = []; const c = g.freeNear(g.p.x, g.p.y), m = g.makeMon('ogre', ...c, { state: 'hunt' }), was = g.p.xp;
    g.lv.mons.push(m); g.hurt(m, 9999, 'phys', g.p); return g.p.xp - was;
  };
  const [e, s, h] = LEVELS.map(xp); assert.ok(e > s && s > h && h > 0); assert.ok(Math.abs(s - e / 1.2) <= 1);
});
