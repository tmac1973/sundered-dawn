import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../tools/load.mjs';
const DC = globalThis.DC, { Game } = DC, text = t => t.map(l => (Array.isArray(l) ? l[0] : l)).join('\n');
const sane = (t, what) => { assert.ok(t.length > 1, `${what} says nothing`); assert.doesNotMatch(text(t), /undefined|NaN|null|\[object/, what); };

test('everything with a name has a tooltip', () => {
  for (const k in DC.PROPS) for (const v of [-1, 1, 2]) assert.match(DC.PROP_INFO[k](v), /\.$/, k);
  for (const k in DC.BRANDS) assert.ok(DC.BRAND_INFO[k], k);
  for (const k in DC.SKILLS) { assert.ok(DC.SKILL_INFO[k], k); assert.doesNotMatch(DC.SKILL_INFO[k], /undefined/); }
  for (const k in DC.RACES) { sane(DC.tip.race(k), k); sane(DC.tip.ability(DC.RACES[k].ability, 0), k); }
  for (const k in DC.BACKGROUNDS) sane(DC.tip.background(k), k);
  for (const k in DC.GODS) sane(DC.tip.god(k), k);
  const g = new Game({ seed: 3, race: 'elf', bg: 'arcanist' });
  for (const k in DC.SPELLS) sane(DC.tip.spell(g, k), k);
  for (const k in DC.SKILLS) sane(DC.tip.skill(g, k), k);
  for (const k in DC.STATUS) { g.p.st = { [k]: 3 }; g.p.shape = 'claws'; sane(DC.tip.status(g, k), k); }
});

test('every item explains itself, and looking changes nothing', () => {
  for (const [race, bg] of [['human', 'fighter'], ['minotaur', 'ranger'], ['drakeling', 'pyromancer']]) {
    const g = new Game({ seed: 4, race, bg }), items = [...Object.keys(DC.ITEMS).filter(k => k !== 'ring' && k !== 'amulet').map(k => Object.assign(g.makeItem(k), k === 'tome' ? { school: 'fire' } : {})), ...Object.keys(DC.ARTIFACTS).map(k => g.makeArt(k)),
      ...DC.RINGS.map(([n, props]) => ({ ...g.makeItem('ring'), ego: 'of ' + n, props })), ...Object.entries(DC.AMULETS).map(([am, a]) => ({ ...g.makeItem('amulet'), am, ego: 'of ' + am, props: a.props }))];
    for (let i = 0; i < 300; i++) items.push(g.randomGear(g.rng, 1 + (i % 15), i % 3));
    const before = JSON.stringify(g.p);
    for (const it of items) if (it.k !== 'gold') sane(DC.tip.item(g, it), g.itemName(it));
    assert.equal(JSON.stringify(g.p), before);
  }
});

test('the ring of embers says what it does', () => {
  const g = new Game({ seed: 5, race: 'human', bg: 'pyromancer' }), [n, props] = DC.RINGS.find(r => r[0] === 'embers'), ring = { ...g.makeItem('ring'), ego: 'of ' + n, props }, t = text(DC.tip.item(g, ring));
  assert.match(t, /Fire resist \+1: fire does 45% less damage/); assert.match(t, /Spell power \+5: all your spells/); assert.match(t, /Fire damage taken 100% → 55%/); assert.match(t, /Fire Magic power \d+ → \d+/);
});

test('the comparison matches what really happens when you put it on', () => {
  for (const k of ['greatsword', 'plate', 'tower', 'longbow', 'archstaff', 'dagger', 'sabatons']) {
    const g = new Game({ seed: 6, race: 'human', bg: 'fighter' }), it = g.makeItem(k); it.plus = 2; g.p.inv.push(it);
    const { rows } = DC.wearing(g, it), ac = rows.find(r => r.name === 'AC'), ev = rows.find(r => r.name === 'EV'), dmg = rows.find(r => r.name === 'Most damage'), was = { ac: g.ac(), ev: g.ev() };
    g.lv.mons = []; assert.ok(g.equip(it), k); const a = g.attackStats(!!g.weapon().range);
    assert.equal(ac ? ac.to : String(was.ac), String(g.ac()), k); assert.equal(ev ? ev.to : String(was.ev), String(g.ev()), k); if (dmg) assert.equal(dmg.to, String(Math.round(a.base * a.mult + a.bonus)), k);
  }
});
