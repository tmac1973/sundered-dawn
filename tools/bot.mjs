// A competent but unimaginative player, for balance runs and for shaking out crashes.
// Usage: node tools/bot.mjs [games per combo]
import '../src/data.js';
import '../src/dungeon.js';
import '../src/game.js';
const DC = globalThis.DC, { cheb, idx } = DC;
if (process.env.TUNE) DC.TUNE = JSON.parse(process.env.TUNE); // e.g. TUNE='{"hp":0.06}'

const value = (g, it) => {
  const d = DC.ITEMS[it.k], p = g.p, props = Object.values(it.props || {}).reduce((a, b) => a + Math.min(4, Math.abs(b)), 0);
  if (d.slot === 'weapon') {
    const s = p.skills[d.skill], caster = p.skills.spellcasting >= 3;
    if (caster && d.skill !== 'staves' && d.skill !== 'short') return -1;
    return (d.dmg * (1 + s * 0.055) + it.plus) / (Math.max(d.delay * 0.55, d.delay - s * 2.5) / 100) * (it.brand ? 1.3 : 1) * (s < Math.max(p.skills.long, p.skills.axes, p.skills.maces, p.skills.short, p.skills.bows, p.skills.unarmed) - 2 ? 0.5 : 1) + (caster ? (d.props?.power || 0) : 0) + props;
  }
  if (d.slot === 'ring') return props;
  const heavy = p.skills.spellcasting >= 3 || p.skills.dodging > p.skills.armour + 1;
  return d.ac + it.plus + props - (d.enc || 0) * (heavy ? 2.5 : 0.4);
};

export function botTurn(g) {
  const p = g.p, hp = p.hp / g.maxHp(), foes = g.threats(), awake = foes.filter(m => m.state !== 'sleep'), inv = k => p.inv.find(i => i.k === k);
  while (p.statPts) g.raiseStat(p.skills.spellcasting >= 3 ? 'int' : ['short', 'bows'].includes(g.weapon().skill) ? 'dex' : 'str');
  const doom = g.telegraphs.find(t => t.cells.some(([a, b]) => a === p.x && b === p.y));
  if (doom) {
    const o = DC.DIRS.map(([a, b]) => [a, b, cheb({ x: p.x + a, y: p.y + b }, doom)]).filter(([a, b]) => DC.walkable(g.tile(p.x + a, p.y + b)) && !g.monAt(p.x + a, p.y + b)).sort((a, b) => b[2] - a[2])[0];
    if (o && g.move(o[0], o[1])) return;
  }
  if (awake.length) {
    if (hp < 0.4) {
      if (inv('p_heal')) return g.use(inv('p_heal'));
      if (p.god && p.piety >= 25) return g.invoke();
      if (['secondwind', 'siphon', 'stoneskin', 'blink'].includes(DC.RACES[p.race].ability) && !p.cd && g.ability()) return;
      if (inv('s_tele')) return g.use(inv('s_tele'));
      if (inv('s_blink')) return g.use(inv('s_blink'));
      const unk = p.inv.find(i => !g.known[i.k] && ['potion', 'scroll'].includes(DC.ITEMS[i.k].cat)); if (unk) return g.use(unk);
    }
    const danger = awake.reduce((a, m) => a + g.def(m).hd, 0) > p.lvl * 1.3;
    if (danger) {
      if (p.god && p.piety >= 60) return g.invoke();
      for (const k of ['p_might', 'p_haste', 'p_stone', 'p_brill']) if (inv(k) && !p.st[k.slice(2)]) return g.use(inv(k));
    }
    if (!p.cd && ['charge', 'breath', 'scurry', 'spores'].includes(DC.RACES[p.race].ability)) { const m = g.nearest(); if (g.ability(m.x, m.y)) return; }
  }
  if (foes.length) {
    const m = g.nearest(), known = g.spells().filter(k => g.failChance(k) < 25 && DC.SPELLS[k].mp <= p.mp);
    if (known.includes('raise') && g.raisable().length && awake.length && p.mp > 5) { if (g.cast('raise')) return; }
    const at = known.filter(k => DC.SPELLS[k].target !== 'self' && !(DC.SPELLS[k].target === 'ball' && cheb(m, p) <= DC.SPELLS[k].rad)).sort((a, b) => DC.SPELLS[b].tier - DC.SPELLS[a].tier);
    if (at.length && p.skills.spellcasting >= 2) { const big = awake.length > 1 || g.def(m).hd > 5; if (g.cast(big ? at[0] : at[at.length - 1], m.x, m.y)) return; }
    if (g.autofight()) return;
    return g.wait();
  }
  if (hp < 0.75 || (p.skills.spellcasting >= 3 && p.mp < g.maxMp() * 0.7) || p.st.pois) { const t = g.turn; g.rest(); if (g.turn > t) return; }
  for (const it of p.inv.slice()) {
    const d = DC.ITEMS[it.k];
    if (d.slot && DC.RACES[p.race].noSlot === d.slot) return g.drop(it);
    if (d.slot) {
      const cur = p.equip[d.slot];
      if (d.hands === 2 && p.equip.shield && value(g, it) < value(g, p.equip.weapon || it) * 1.7) continue;
      if (d.slot === 'shield' && p.equip.weapon && DC.ITEMS[p.equip.weapon.k].hands) continue;
      if (d.slot === 'weapon' && !cur && p.skills.unarmed >= 4) continue;
      if (value(g, it) > (cur ? value(g, cur) : 0) + 0.5) return g.equip(it);
      return g.drop(it);
    }
    if (it.k === 'tome') return p.skills[it.school] || p.skills.spellcasting >= 3 ? g.use(it) : g.drop(it);
    if (['s_enchw', 's_encha', 'p_xp', 's_acq', 's_map'].includes(it.k) || (!g.known[it.k] && hp > 0.9)) return g.use(it);
  }
  const r = g.explore();
  if (r === 'moved') return;
  if (r === 'done') {
    const l = g.lv;
    if (l.down >= 0) { if (idx(p.x, p.y) === l.down) return g.stairs('down'); if (g.travel(l.down % DC.W, (l.down / DC.W) | 0)) return; }
    const orb = l.items.find(o => o.item.k === 'orb');
    if (orb && Math.max(Math.abs(p.x - orb.x), Math.abs(p.y - orb.y)) > 2 && g.travel(orb.x, orb.y + 2)) return;
    const inert = l.mons.find(m => g.def(m).inert); // last floor: break phylacteries
    if (inert && g.sees(inert)) { if (g.autofight()) return; }
  }
  g.wait();
}

export function play(opts, maxSteps = 14000) {
  const g = new DC.Game(opts);
  let n = 0;
  while (!g.over && n++ < maxSteps) { botTurn(g); g.fx.length = 0; }
  return g;
}

if (process.argv[1]?.endsWith('bot.mjs')) {
  const N = +process.argv[2] || 4, by = { race: {}, bg: {} }, deaths = {}, causes = {}, lv = {};
  let tot = 0, wins = 0, stuck = 0;
  for (const race of Object.keys(DC.RACES)) for (const bg of Object.keys(DC.BACKGROUNDS)) for (let s = 0; s < N; s++) {
    const g = play({ race, bg, seed: 1000 + s * 77 + tot }); tot++;
    const win = g.over?.win; if (win) wins++; if (!g.over) { stuck++; console.log('STUCK', race, bg, g.seed, 'depth', g.depth, 'turn', g.turn); }
    if (g.over && !win) { deaths[g.depth] = (deaths[g.depth] || 0) + 1; causes[g.over.cause] = (causes[g.over.cause] || 0) + 1; }
    (lv[g.depth] ??= []).push(g.p.lvl);
    for (const [k, v] of [['race', race], ['bg', bg]]) { const o = (by[k][v] ??= { depth: 0, wins: 0, n: 0 }); o.depth += g.depth; o.n++; if (win) o.wins++; }
  }
  console.log({ tot, wins, stuck, deaths });
  for (const k of ['race', 'bg']) console.log(Object.entries(by[k]).map(([n, o]) => `${n}: ${(o.depth / o.n).toFixed(1)} (${o.wins}w)`).join('  '));
  console.log('avg level at end by depth', Object.entries(lv).map(([d, a]) => `${d}:${(a.reduce((x, y) => x + y) / a.length).toFixed(1)}`).join(' '));
  console.log(Object.entries(causes).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([c, n]) => `${n} ${c}`).join('; '));
}
