// Builds the kind of character that gets past the Lich King, to test and balance the Deep without playing ten floors first.
import './load.mjs';
const DC = globalThis.DC;
DC.fixture = ({ seed = 1, race = 'human', bg = 'fighter', god = null, lvl = 17, place = 'main:11', name = 'Fixture', diff = 'easy' }) => {
  const g = new DC.Game({ seed, race, bg, name, diff }), p = g.p, R = new DC.Rng(DC.hashSeed(seed, 'fixture')), start = DC.BACKGROUNDS[bg].skills, goal = DC.xpFor(lvl);
  const best = p.skills.spellcasting >= 3 ? 'int' : ['short', 'bows', 'throwing'].includes(g.weapon().skill) ? 'dex' : 'str';
  while (p.xp < goal) { for (const k in start) p.use[k] = start[k] * 3; g.gainXp(Math.max(1, Math.min(goal - p.xp, Math.ceil(goal / 40)))); while (p.statPts) g.raiseStat(best); }
  for (let i = 0; i < 12; i++) {
    const it = g.randomGear(R, R.int(8, 10)), d = DC.ITEMS[it.k], cur = p.equip[d.slot], v = DC.botValue(g, it);
    if (DC.RACES[race].noSlot === d.slot || (d.slot === 'weapon' && !cur) || v <= (cur ? DC.botValue(g, cur) : 0) + 0.5) continue;
    if (d.hands === 2 && p.equip.shield) { if (v < DC.botValue(g, cur) * 1.4) continue; p.equip.shield = null; }
    if (d.slot === 'shield' && p.equip.weapon && DC.ITEMS[p.equip.weapon.k].hands) continue;
    p.equip[d.slot] = it;
  }
  p.inv = [g.makeItem('p_heal', 4)];
  for (let i = 0; i < 6; i++) { const it = g.randomCons(R, 10), same = it.k !== 'tome' && p.inv.find(o => o.k === it.k); if (same) same.n += it.n; else p.inv.push(it); g.known[it.k] = true; }
  if (god) { p.god = god; p.piety = 60; g.piety(0); }
  p.gold = 200; g.lichDead = true; g.quest.key = true; g.log.length = 0; g.enter(place); p.hp = g.maxHp(); p.mp = g.maxMp(); p.quick = g.spells()[0] || null; g.look();
  return g;
};
