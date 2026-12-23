// A competent but unimaginative player, for balance runs and for shaking out crashes.
// Usage: node tools/bot.mjs [games per combo] [--check] [--new, for the two newest backgrounds] [--deep, for floors 11 and below] [--diff=easy|standard|hard] [--dodge]
import './load.mjs';
import './fixture.mjs';
const DC = globalThis.DC, { cheb, idx } = DC;
if (process.env.TUNE) DC.TUNE = JSON.parse(process.env.TUNE); // e.g. TUNE='{"hp":0.06}'

export const value = (g, it) => {
  const d = DC.ITEMS[it.k], p = g.p, props = Object.values(it.props || {}).reduce((a, b) => a + Math.min(4, Math.abs(b)), 0);
  if (d.slot === 'weapon') {
    const s = p.skills[d.skill], caster = p.skills.spellcasting >= 3;
    if (caster && d.skill !== 'staves' && d.skill !== 'short') return -1;
    return (d.dmg * (1 + s * 0.055) + it.plus) / (Math.max(d.delay * 0.55, d.delay - s * 2.5) / 100) * (it.brand ? 1.3 : 1) * (s < Math.max(p.skills.long, p.skills.axes, p.skills.maces, p.skills.short, p.skills.bows, p.skills.polearms, p.skills.throwing, p.skills.unarmed) - 2 ? 0.5 : 1) + (caster ? (d.props?.power || 0) : 0) + props;
  }
  if (d.slot === 'ring') return props;
  if (d.slot === 'amulet') return 3 + props;
  const heavy = p.skills.spellcasting >= 3 || p.skills.dodging > p.skills.armour + 1;
  return d.ac + it.plus + props - (d.enc || 0) * (heavy ? 2.5 : 0.4);
};

DC.botValue = value;
const memory = new WeakMap(), careful = new WeakSet();
// The first step to the nearest tile that nothing is about to strike.
function safeStep(g) {
  const p = g.p, W = DC.W, hot = new Set(g.telegraphs.flatMap(t => t.mine ? [] : t.cells.map(([a, b]) => idx(a, b)))), s = idx(p.x, p.y), from = new Map([[s, -1]]), q = [s];
  for (const c of q) {
    if (!hot.has(c)) { let a = c; if (a === s) return null; while (from.get(a) !== s) a = from.get(a); return [a % W - p.x, ((a / W) | 0) - p.y]; }
    if (q.length < 150) for (const [dx, dy] of DC.DIRS) { const n = c + dx + dy * W, x = n % W, y = (n / W) | 0; if (!from.has(n) && DC.walkable(g.lv.t[n]) && !g.monAt(x, y)) { from.set(n, c); q.push(n); } }
  }
  return null;
}
// Runs for the gate with the Orb. Fights only what stands in the way.
function flee(g) {
  const p = g.p, up = g.exit('up'); if (idx(p.x, p.y) === up.at) return g.stairs('up');
  const hp = p.hp / g.maxHp(), inv = k => p.inv.find(i => i.k === k); if (hp < 0.4 && inv('p_heal')) return g.use(inv('p_heal')); if (hp < 0.4 && p.god && p.piety >= 25 && (g.invoke(p.piety >= 70) || g.invoke())) return;
  if (!p.st.haste && inv('p_haste')) return g.use(inv('p_haste'));
  const s = g.route(c => c === up.at); if (s && g.move(...s)) return;
  if (g.nearest() && g.autofight()) return; g.wait();
}
// Looks for runes: enters a branch when it finds one, leaves with the rune, and goes to floor 15 once it holds enough.
function questStep(g) {
  const [b, n] = DC.splitPlace(g.place), l = g.lv, q = g.quest, home = id => `main:${g.plan.branches.find(x => x.id === id).from}`; if (!g.deep || !q.key) return false;
  if (b !== 'main') {
    if (q.runes.includes(b)) return g.journey(home(b));
    if (n < DC.PLACES[b].floors) return false; // down as usual
    const x = l.hall.door % DC.W, y = ((l.hall.door / DC.W) | 0) + 3; if (cheb(g.p, { x, y }) > 1 && g.travel(x, y)) return true; g.wait(); return true;
  }
  if (g.runesLeft()) for (const x of [...g.plan.branches].sort((a, c) => a.from - c.from)) if (!q.runes.includes(x.id) && g.levels[`main:${x.from}`] && g.journey(g.levels[`${x.id}:3`] ? `${x.id}:3` : g.levels[`${x.id}:2`] ? `${x.id}:2` : `${x.id}:1`)) return true;
  return false;
}
// Handles a named monster that is far too strong. It walks around the monster to the stairs or to unknown
// ground, and backs away if the monster is close. Returns true if it used the turn.
function avoidHorror(g) {
  const p = g.p, l = g.lv, W = DC.W, memo = memory.get(g) || memory.set(g, { n: {}, at: {} }).get(g);
  for (const m of g.threats()) if (g.def(m).lethal && p.lvl < g.def(m).hd + 2 && m.hp > m.max * 0.35) memo.at[g.place] = { m, turn: g.turn };
  const seen = memo.at[g.place]; if (!seen || seen.m.hp <= 0 || !l.mons.includes(seen.m) || g.turn - seen.turn > 150) return false;
  if ((memo.n[g.place] = (memo.n[g.place] || 0) + 1) > 500) return false;
  const h = seen.m, near = cheb(h, p), hunting = h.state === 'hunt';
  if (g.threats().some(m => m !== h && m.state !== 'sleep' && cheb(m, p) <= 2) && near > 3) return false; // deal with lesser foes first
  if (hunting && near <= 3) for (const k of ['s_tele', 's_blink']) { const it = p.inv.find(i => i.k === k); if (it) { g.use(it); return true; } }
  const here = g.exitHere(); if (here?.to && here.dir === 'down') return g.stairs('down');
  if (here?.to && here.dir === 'up' && hunting && near <= 6) return g.stairs('up');
  const search = (gap, goal) => {
    const from = new Map([[idx(p.x, p.y), -1]]), q = [idx(p.x, p.y)];
    for (const c of q) {
      if (c !== q[0] && goal(c)) { let a = c; while (from.get(a) !== q[0]) a = from.get(a); return [a % W - p.x, ((a / W) | 0) - p.y]; }
      for (const [dx, dy] of DC.DIRS) {
        const x = c % W + dx, y = ((c / W) | 0) + dy, n = idx(x, y);
        if (from.has(n) || !l.seen[n] || !DC.walkable(g.tile(x, y)) || g.tile(x, y) === DC.T.LAVA || g.monAt(x, y) || cheb({ x, y }, h) < Math.min(gap, near + 1)) continue;
        from.set(n, c); q.push(n);
      }
    }
    return null;
  };
  const down = g.exit('down'), up = g.exit('up'), gap = hunting ? 3 : 5;
  const edge = c => DC.DIRS.some(([dx, dy]) => { const x = c % W + dx, y = ((c / W) | 0) + dy; return g.tile(x, y) !== undefined && !l.seen[idx(x, y)]; });
  const step = (down && search(gap, c => c === down.at)) || (hunting && near <= 6 && up?.to && search(gap, c => c === up.at)) || search(gap, edge);
  if (step && g.move(...step)) return true;
  if (!hunting || near > 5) return false;
  const away = DC.DIRS.filter(([a, b]) => DC.walkable(g.tile(p.x + a, p.y + b)) && !g.monAt(p.x + a, p.y + b)).sort((a, b) => cheb({ x: p.x + b[0], y: p.y + b[1] }, h) - cheb({ x: p.x + a[0], y: p.y + a[1] }, h))[0];
  return !!away && cheb({ x: p.x + away[0], y: p.y + away[1] }, h) > near && g.move(...away);
}
export function botTurn(g) {
  const p = g.p, hp = p.hp / g.maxHp(), foes = g.threats(), awake = foes.filter(m => m.state !== 'sleep'), inv = k => p.inv.find(i => i.k === k);
  while (p.statPts) g.raiseStat(p.skills.spellcasting >= 3 ? 'int' : ['short', 'bows', 'throwing'].includes(g.weapon().skill) ? 'dex' : 'str');
  const doom = g.telegraphs.find(t => t.cells.some(([a, b]) => a === p.x && b === p.y));
  if (doom && !p.st.bulwark && !p.st.root) {
    // Floors 1 to 10 keep the simpler dodge below: their goals were set with it, and it is the yardstick for every later change.
    const s = (g.depth > 10 || careful.has(g)) && safeStep(g); if (s && g.move(...s)) return;
    const o = DC.DIRS.map(([a, b]) => [a, b, cheb({ x: p.x + a, y: p.y + b }, doom)]).filter(([a, b]) => DC.walkable(g.tile(p.x + a, p.y + b)) && !g.monAt(p.x + a, p.y + b)).sort((a, b) => b[2] - a[2])[0];
    if (o && g.move(o[0], o[1])) return;
  }
  if (g.quest.orb) return flee(g);
  // Going back and forth, because a foe is in view from one tile and not from the next? Then walk all the way to it.
  const mem = memory.get(g) || memory.set(g, { n: {}, at: {} }).get(g), here = `${g.place} ${p.x} ${p.y}`; mem.trail = [...(mem.trail || []), here].slice(-40); if (foes.length) mem.last = foes[0];
  if (mem.trail.length === 40 && new Set(mem.trail).size <= 4 && g.depth > 10 && mem.last && !mem.chase) mem.chase = 60;
  if (mem.chase) { mem.chase--; const m = mem.last; if (g.lv.mons.includes(m) && cheb(m, p) > 1) { const s = g.route(c => cheb({ x: c % DC.W, y: (c / DC.W) | 0 }, m) <= 1); if (s && g.move(...s)) return; } mem.chase = 0; mem.trail = []; }
  if (avoidHorror(g)) return;
  if (awake.length) {
    if (hp < 0.4) {
      if (inv('p_heal')) return g.use(inv('p_heal'));
      if (p.god && p.piety >= 70 && g.invoke(true)) return;
      if (p.god && p.piety >= 25 && g.invoke()) return;
      if (['secondwind', 'siphon', 'stoneskin', 'blink'].includes(DC.RACES[p.race].ability) && !p.cd && g.ability()) return;
      if (inv('s_tele')) return g.use(inv('s_tele'));
      if (inv('s_blink')) return g.use(inv('s_blink'));
      const unk = p.inv.find(i => !g.known[i.k] && ['potion', 'scroll'].includes(DC.ITEMS[i.k].cat)); if (unk) return g.use(unk);
    }
    const danger = awake.reduce((a, m) => a + g.def(m).hd, 0) > p.lvl * 1.3;
    if (danger) {
      if (p.god && p.piety >= 70 && awake.some(m => g.def(m).boss) && g.invoke(true)) return;
      if (p.god && p.piety >= 60 && g.invoke()) return;
      for (const k of ['p_might', 'p_haste', 'p_stone', 'p_brill']) if (inv(k) && !p.st[k.slice(2)]) return g.use(inv(k));
    }
    if (!p.cd && ['charge', 'breath', 'scurry', 'spores'].includes(DC.RACES[p.race].ability)) { const m = g.nearest(); if (g.ability(m.x, m.y)) return; }
  }
  // Nothing hurts a guardian in deep water: keep off, and wait for the tide.
  if (g.lv.tide && foes.some(m => !g.softened(m, 'phys', p)) && awake.every(m => !g.softened(m, 'phys', p) || cheb(m, p) > 2)) {
    const b = foes.find(m => !g.softened(m, 'phys', p)), o = DC.DIRS.map(([a, c]) => [a, c]).filter(([a, c]) => g.tile(p.x + a, p.y + c) === DC.T.FLOOR && !g.monAt(p.x + a, p.y + c)).sort((a, c) => cheb({ x: p.x + c[0], y: p.y + c[1] }, b) - cheb({ x: p.x + a[0], y: p.y + a[1] }, b))[0];
    if (cheb(b, p) <= 2 && o && g.move(...o)) return; return g.wait();
  }
  if (foes.length) {
    const m = g.nearest(), known = g.spells().filter(k => g.failChance(k) < 25 && DC.SPELLS[k].mp <= p.mp);
    if (known.includes('raise') && g.raisable().length && awake.length && p.mp > 5) { if (g.cast('raise')) return; }
    const allies = g.lv.mons.filter(m => m.ally).length, call = awake.length && known.filter(k => DC.SPELLS[k].call && allies + DC.SPELLS[k].call.n <= 6).pop(); if (call && allies < 4 && g.cast(call)) return;
    if (awake.length) for (const [k, st, n] of [['lichdom', 'lichdom', 1], ['tempest', 'tempest', 2], ['static', 'static', 1], ['abszero', '-', 3]]) if (known.includes(k) && !p.st[st] && awake.length >= n && (k !== 'lichdom' || hp < 0.5) && g.cast(k)) return;
    const down = g.depth > 10, grip = p.skills.necro >= 12, use = k => !down || !(g.def(m).res?.[DC.SPELLS[k].el] >= 2) || (grip && DC.SPELLS[k].el === 'necro'); // floors 1-10 keep the old habits, so their figures can be compared
    if (down && known.includes('bonenova') && awake.some(o => grip || !(g.def(o).res?.necro >= 2)) && g.cast('bonenova')) return;
    const at = known.filter(k => DC.SPELLS[k].target !== 'self' && use(k) && !(DC.SPELLS[k].target === 'ball' && cheb(m, p) <= DC.SPELLS[k].rad)).sort((a, b) => DC.SPELLS[b].tier - DC.SPELLS[a].tier);
    if (at.length && p.skills.spellcasting >= 2) { const big = awake.length > 1 || g.def(m).hd > 5; if (g.cast(big ? at[0] : at[at.length - 1], m.x, m.y)) return; }
    if (g.autofight()) return;
    const wall = foes.find(o => cheb(o, p) === 1); if (wall && wall !== m && g.move(wall.x - p.x, wall.y - p.y)) return; // a sleeper blocks the corridor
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
      if (value(g, it) > (cur ? value(g, cur) : 0) + 0.5) { if (g.equip(it)) return; continue; }
      return g.drop(it);
    }
    if (it.k === 'tome') return p.skills[it.school] || p.skills.spellcasting >= 3 ? g.use(it) : g.drop(it);
    if (['s_enchw', 's_encha', 'p_xp', 's_acq', 's_map'].includes(it.k) || (!g.known[it.k] && hp > 0.9)) return g.use(it);
  }
  // Join a god that suits the background, when it knows where one stands.
  if (!p.god) { const at = Object.entries(g.lv.altars).find(([i, k]) => g.lv.seen[i] && DC.GOD_FOR[p.bg].includes(k)); if (at) { const i = +at[0]; if (idx(p.x, p.y) === i) return g.pray(); if (g.travel(i % DC.W, (i / DC.W) | 0)) return; } }
  const [br] = DC.splitPlace(g.place), leave = g.depth > 10 && (g.quest.runes.includes(br) || g.lv.age > 4000); // the tide can hide and show things for ever
  const r = leave ? 'done' : g.explore();
  if (r === 'moved') return;
  if (r === 'done') {
    const l = g.lv;
    if (questStep(g)) return;
    if (leave && g.explore() === 'moved') return; // the known way home is shut: find another
    const gate = g.exit('down')?.at, down = l.t[gate] === DC.T.GATE && !g.quest.key ? null : gate; if (down == null && gate != null) { const x = gate % DC.W, y = ((gate / DC.W) | 0) + 2; if (cheb(p, { x, y }) > 1 && g.travel(x, y)) return; }
    if (down != null) { if (idx(p.x, p.y) === down) return g.stairs('down'); if (g.travel(down % DC.W, (down / DC.W) | 0)) return; }
    if (g.place === 'main:15' && !g.quest.boss && !g.runesLeft() && l.t[l.hall.door] === DC.T.RUNEDOOR) { if (hp < 0.95 || p.mp < g.maxMp() * 0.9) { const t = g.turn; g.rest(); if (g.turn > t) return; } const s = g.route(c => c === l.hall.door); if (s && g.move(...s)) return; }
    const orb = l.items.find(o => o.item.k === 'orb');
    if (orb && Math.max(Math.abs(p.x - orb.x), Math.abs(p.y - orb.y)) > 2 && g.travel(orb.x, orb.y + 2)) return;
    const inert = l.mons.find(m => g.def(m).inert); // last floor: break phylacteries
    if (inert && g.sees(inert)) { if (g.autofight()) return; }
  }
  g.wait();
}

// until: the place where the run counts as finished, for runs that measure only the upper floors.
// dodge: get out of marked areas on floors 1-10 too, as a careful person does.
export function play({ until, fixture, dodge, ...opts }, maxSteps = 42000) {
  const g = fixture ? DC.fixture(opts) : new DC.Game(opts); if (dodge) careful.add(g);
  let n = 0;
  while (!g.over && g.place !== until && n++ < maxSteps) { botTurn(g); g.fx.length = 0; }
  return g;
}

// The original ten backgrounds, fixed so that later content does not change the comparison.
const CORE_BG = ['fighter', 'reaver', 'acolyte', 'rogue', 'ranger', 'monk', 'pyromancer', 'cryomancer', 'necromancer', 'arcanist'];
const NEW_BG = ['stormcaller', 'summoner'];
const CORE_RACE = ['human', 'dwarf', 'elf', 'minotaur', 'mycon', 'ratkin', 'revenant', 'drakeling'];

export function coreJobs(n = 3, list = CORE_BG) {
  const jobs = []; let tot = 0;
  for (const race of CORE_RACE) for (const bg of list) for (let s = 0; s < n; s++) jobs.push({ race, bg, seed: 1000 + s * 77 + tot++, until: 'main:11' });
  return jobs;
}
function runJob(job) {
  const g = play(job);
  return { ...job, stuck: !g.over && g.place !== job.until, orb: g.quest.orb, runes: g.quest.runes.length, boss: g.quest.boss, god: g.p.god, win: !!g.over?.win, cause: g.over?.cause, place: g.place, depth: g.depth, deepest: Math.max(...Object.keys(g.levels).map(p => DC.dangerOf(g.plan, p))), lvl: g.p.lvl, turn: g.turn, lich: !!g.lichDead, main: Math.max(...Object.keys(g.levels).filter(p => p.startsWith('main:')).map(p => +p.slice(5))), styles: Object.values(g.levels).map(l => l.style), style: g.lv.style };
}
// Plays jobs on several cores. Results come back in job order, so runs are repeatable.
const flag = (name, or) => process.argv.find(a => a.startsWith(`--${name}=`))?.split('=')[1] ?? or;
export async function playAll(jobs) {
  jobs = jobs.map(j => ({ diff: flag('diff', 'easy'), dodge: process.argv.includes('--dodge') || flag('diff', 'easy') !== 'easy', ...j }));
  const { Worker } = await import('node:worker_threads'), os = await import('node:os');
  const n = Math.max(1, Math.min(8, os.availableParallelism() >> 1)), out = new Array(jobs.length); let next = 0;
  await Promise.all(Array.from({ length: n }, () => new Promise((ok, bad) => {
    const w = new Worker(new URL(import.meta.url), { workerData: 'bot' });
    const feed = () => (next < jobs.length ? w.postMessage([next, jobs[next++]]) : (w.terminate(), ok()));
    w.on('message', ([i, r]) => { out[i] = r; feed(); }); w.on('error', bad); feed();
  })));
  return out;
}
// Strong characters that start on floor 11, to measure the Deep on its own.
const DEEP_GOAL = { easy: [2, 10], standard: [2, 8], hard: [0.4, 4] };
// Reached floor 10, killed Vorthas. Easy is measured without --dodge, as it always was; the others with it.
const GOAL = { easy: [40, 55, 3, 10], standard: [22, 40, 7, 18], hard: [12, 28, 2, 8] };
export function deepJobs(n = 20) {
  const jobs = [], bgs = [...CORE_BG, ...NEW_BG], gods = Object.keys(DC.GODS); let i = 0;
  for (let s = 0; s < n; s++) for (const bg of bgs) { jobs.push({ fixture: true, bg, race: CORE_RACE[(i + s) % CORE_RACE.length], god: gods[(i * 3 + s) % gods.length], seed: 5000 + i }); i++; }
  return jobs;
}
// Every background with every race, and the same number of games for each god. Both start on floor 11.
export function wideJobs(n = 3) {
  const jobs = [], gods = Object.keys(DC.GODS); let i = 0;
  for (const bg of [...CORE_BG, ...NEW_BG]) for (const race of CORE_RACE) for (let s = 0; s < n; s++) jobs.push({ fixture: true, bg, race, god: gods[i % gods.length], seed: 20000 + i++ });
  return jobs;
}
export function godJobs(n = 60) {
  const jobs = [], bgs = [...CORE_BG, ...NEW_BG];
  for (const god of Object.keys(DC.GODS)) for (let s = 0; s < n; s++) jobs.push({ fixture: true, bg: bgs[s % bgs.length], race: CORE_RACE[(s + ((s / 12) | 0)) % CORE_RACE.length], god, seed: 30000 + s * 7 });
  return jobs;
}
export function report(rs) {
  const count = (key, list = rs) => Object.entries(list.reduce((o, r) => ((o[r[key]] = (o[r[key]] || 0) + 1), o), {})).sort((a, b) => b[1] - a[1]), dead = rs.filter(r => r.cause && !r.win);
  console.log({ games: rs.length, wins: rs.filter(r => r.win).length, stuck: rs.filter(r => r.stuck).length, avgTurns: Math.round(rs.reduce((a, r) => a + r.turn, 0) / rs.length) });
  for (const r of rs.filter(r => r.stuck)) console.log('STUCK', r.race, r.bg, r.seed, r.place, 'turn', r.turn);
  console.log('deaths by place:', count('place', dead).map(([k, n]) => `${k} ${n}`).join(', '));
  for (const k of ['race', 'bg']) console.log(Object.entries(Object.groupBy(rs, r => r[k])).map(([n, a]) => `${n} ${(a.reduce((x, r) => x + r.deepest, 0) / a.length).toFixed(1)} (${a.filter(r => r.win).length}w)`).join('  '));
  const seen = {}; for (const r of rs) for (const s of r.styles) seen[s] = (seen[s] || 0) + 1;
  console.log('deaths per visit by layout:', count('style', dead).map(([k, n]) => `${k} ${(100 * n / seen[k]).toFixed(0)}%`).join(', '));
  console.log(count('cause', dead).slice(0, 14).map(([c, n]) => `${n} ${c}`).join('; '));
}

const { isMainThread, parentPort, workerData } = await import('node:worker_threads');
if (!isMainThread && workerData === 'bot') parentPort.on('message', ([i, job]) => { try { parentPort.postMessage([i, runJob(job)]); } catch (e) { e.message += ` in ${JSON.stringify(job)}`; throw e; } });
else if (process.argv[1]?.endsWith('bot.mjs')) {
  const level = flag('diff', 'easy');
  if (process.argv.includes('--wide') || process.argv.includes('--gods')) {
    const n = +process.argv.slice(2).find(a => /^\d+$/.test(a)), rs = await playAll(process.argv.includes('--wide') ? wideJobs(n || 3) : godJobs(n || 60)); report(rs);
    const by = key => Object.entries(Object.groupBy(rs, r => r[key])).map(([k, a]) => `${k} ${a.filter(r => r.win).length}/${a.length}`).join('  '), side = rs.filter(r => r.cause && !r.win && !r.place.startsWith('main'));
    console.log('escaped by god:', by('god')); console.log('deaths in branches:', Object.entries(Object.groupBy(side, r => r.place.split(':')[0])).map(([k, a]) => `${k} ${a.length} (${(100 * a.length / side.length).toFixed(0)}%)`).join('  '));
    process.exit();
  }
  if (process.argv.includes('--deep')) {
    const rs = await playAll(deepJobs(+process.argv.slice(2).find(a => /^\d+$/.test(a)) || 20)); report(rs);
    const won = (100 * rs.filter(r => r.win).length) / rs.length, orb = (100 * rs.filter(r => r.orb).length) / rs.length;
    console.log(`Deep: reached`, [12, 13, 14, 15].map(n => `${n}: ${((100 * rs.filter(r => r.main >= n).length) / rs.length).toFixed(0)}%`).join('  '), ` runes: ${(rs.reduce((a, r) => a + r.runes, 0) / rs.length).toFixed(2)}  took the Orb: ${orb.toFixed(1)}%  escaped: ${won.toFixed(1)}% (goal ${DEEP_GOAL[level].join('-')})`);
    if (process.argv.includes('--check') && (won < DEEP_GOAL[level][0] || won > DEEP_GOAL[level][1] || rs.some(r => r.stuck))) { console.error('Outside the agreed range.'); process.exitCode = 1; }
    process.exit();
  }
  const check = process.argv.includes('--check'), n = +process.argv.slice(2).find(a => /^\d+$/.test(a)) || 3;
  const fresh = process.argv.includes('--new'), rs = await playAll(coreJobs(n, fresh ? NEW_BG : CORE_BG)); report(rs);
  const pct = f => (100 * rs.filter(f).length) / rs.length, deep = pct(r => r.deepest >= 10), lich = pct(r => r.lich);
  console.log(`reached floor 10: ${deep.toFixed(1)}% (goal ${GOAL[level].slice(0, 2).join('-')})   killed Vorthas: ${lich.toFixed(1)}% (goal ${GOAL[level].slice(2).join('-')})`);
  if (check && (deep < GOAL[level][0] || deep > GOAL[level][1] || lich < GOAL[level][2] || lich > GOAL[level][3] || rs.some(r => r.stuck))) { console.error('Outside the agreed range.'); process.exitCode = 1; }
}
