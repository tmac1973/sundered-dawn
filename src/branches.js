// The branches: side dungeons of three floors, entered from main floors 11 to 14. Each holds a rune behind its guardian.
(() => {
  const DC = globalThis.DC, { T, W, idx, walkable } = DC, { ready, name, cheb } = DC.traitTools, M = DC.MONSTERS;
  DC.BRANCHES = []; DC.ARTIFACTS = {};
  const fromOf = (plan, id) => plan?.branches?.find(b => b.id === id)?.from ?? 11;
  // One branch. styles: the layout of each floor. guard: the guardian of floor 3.
  function branch(id, { theme, styles, ...d }) {
    const th = { id, name: DC.traitTools.cap(d.name), gens: [], ...theme }; DC.THEMES.push(th); DC.BRANCHES.push(id);
    DC.PLACES[id] = { floors: styles.length, theme: () => th, style: n => styles[n - 1], danger: (plan, n) => fromOf(plan, id) + n, ...d };
  }
  // A branch monster. Its strength follows the floor it stands on.
  const beast = (id, k, title, role, extra = {}) => DC.addMonster(k, title, 'm_' + k, 'normal', 14, role, { depth: [99, 99], branch: id, ...extra });
  const guardian = (id, k, title, traits, extra = {}) => DC.addMonster(k, title, 'b_' + k, 'guardian', 14, null, { depth: [99, 99], freq: 0, branch: id, unique: true, boss: true, scale: 1.8, traits: { guardian: {}, ...traits }, ...extra });
  const art = (id, k, item, title, plus, props, desc, extra = {}) => { DC.ARTIFACTS[k] = { branch: id, k: item, art: title, plus, props, desc, ...extra }; };
  DC.branchKit = { branch, beast, guardian, art };

  // Which branches a game has, and where. A third rune is always enough.
  DC.pickBranches = (seed, all = DC.BRANCHES) => {
    const R = new DC.Rng(DC.hashSeed(seed, 'branches')), ids = R.shuffle(all.slice()).slice(0, 4), floors = R.shuffle([11, 12, 13, 14]), arts = {};
    for (const id of ids) { const a = R.shuffle(Object.keys(DC.ARTIFACTS).filter(k => DC.ARTIFACTS[k].branch === id)); arts[id] = { guard: a[0], vault: a[1] }; }
    return { branches: ids.map((id, i) => ({ id, from: floors[i] })), needs: Math.min(3, ids.length), arts };
  };
  DC.branchAt = (plan, place) => { const [b, n] = DC.splitPlace(place); return b === 'main' ? plan?.branches?.find(x => x.from === n) : null; };

  // Things that happen where a marked area lands.
  DC.LAND = {
    ice(g, q) {
      const l = g.lv, up = l.exits[0].at, all = q.cells.map(([x, y]) => idx(x, y)), mid = idx(q.x, q.y); let got = [];
      for (const cells of [all.filter(i => i !== mid), all.filter(i => i !== mid && (i + ((i / W) | 0)) % 3), all.filter(i => i !== mid && (i + ((i / W) | 0)) % 2)]) if ((got = DC.freeze(l.t, cells, up, l.hall?.door)).length) break;
      l.frozen = [...(l.frozen || []), ...got]; g.floods = {};
    },
  };
  // A wall of ice behind the player. It melts by itself, and never closes the last way through.
  function iceWall(g, m, foe) {
    const l = g.lv, dx = Math.sign(foe.x - m.x), dy = Math.sign(foe.y - m.y), at = i => ({ x: i % W, y: (i / W) | 0 }), cells = [];
    const before = DC.flood(l.t, g.p.x, g.p.y);
    for (let k = -3; k <= 3; k++) { const x = foe.x + dx * 2 - dy * k, y = foe.y + dy * 2 + dx * k, i = idx(x, y); if (DC.inside(x, y) && [T.FLOOR, T.ICE].includes(l.t[i]) && !g.monAt(x, y) && !l.items.some(o => o.x === x && o.y === y) && cheb(at(i), g.p) > 0) cells.push([i, l.t[i]]); }
    for (const [i] of cells) l.t[i] = T.ICEWALL;
    const after = DC.flood(l.t, g.p.x, g.p.y); g.floods = {};
    if (!cells.length || before.some((v, i) => v >= 0 && after[i] < 0 && l.t[i] !== T.ICEWALL)) { for (const [i, was] of cells) l.t[i] = was; return false; }
    l.melt = [...(l.melt || []), ...cells.map(([i, was]) => ({ i, was, at: g.turn + 10 }))]; g.look();
    g.say('Old Father Hoar lifts a hand. A wall of ice slams up behind you!', 'bad'); g.interrupt = true; return true;
  }
  const thaw = g => { const l = g.lv; for (const { i, was } of l.melt || []) if (l.t[i] === T.ICEWALL) l.t[i] = was; for (const i of l.frozen || []) if (l.t[i] === T.ICE) l.t[i] = T.FLOOR; l.melt = []; l.frozen = []; g.floods = {}; };
  DC.meltTick = g => { const l = g.lv, due = l.melt?.filter(q => g.turn >= q.at); if (!due?.length) return; for (const { i, was, tile = T.ICEWALL } of due) if (l.t[i] === tile) l.t[i] = was; l.melt = l.melt.filter(q => g.turn < q.at); g.floods = {}; };

  Object.assign(DC.TRAITS, {
    // The door of the rune chamber opens for good when its guardian dies, however that happens.
    guardian: {
      onDeath(g, m) {
        const l = g.lv, id = g.def(m).branch, a = g.plan.arts?.[id]?.guard;
        if (l.hall && l.t[l.hall.door] === T.SEALED) l.t[l.hall.door] = T.OPEN; g.floods = {};
        for (const x of l.mons) if (!x.ally && x !== m && x.summoned) x.hp = 0; l.mons = l.mons.filter(x => x.hp > 0 || x === m);
        g.say(DC.PLACES[id].fallen, 'boss'); g.say('Somewhere behind it, a sealed door grinds open.', 'good');
        if (a && !g.quest.arts?.includes(a)) { (g.quest.arts ??= []).push(a); g.dropAt(m.x, m.y, g.makeArt(a)); }
      },
    },
    // Crosses open ground in one turn and strikes hard.
    charge: {
      onTurn(g, m, prm, foe) {
        const d = foe && cheb(m, foe), def = g.def(m); if (!foe || !g.sees(m) || d < 3 || d > (prm.n || 6) || !ready(g, m, 'charge', prm.every || 7)) return false;
        const path = DC.line(g.lv.t, m.x, m.y, foe.x, foe.y).slice(0, -1); if (!path.length || path.some(([x, y]) => !walkable(g.tile(x, y), def.fly) || g.monAt(x, y) || (x === g.p.x && y === g.p.y))) return false;
        g.fx.push({ type: 'step', who: m.id, x: m.x, y: m.y }); [m.x, m.y] = path[path.length - 1]; m.surge = true; g.say(`${name(g, m)} ${prm.say || 'charges'}!`, 'bad'); g.interrupt = true; g.monHit(m, def, foe); return true;
      },
    },
    slowhit: { onHit(g, m, prm, foe) { if (g.isPlayer(foe) && !g.p.st.slow && g.rng.chance(prm.p || 0.6)) { g.afflict(foe, 'slow', prm.n || 4); g.say(prm.say || `${name(g, m)} clings to you. You slow down.`, 'bad'); } } },
    sleeper: {}, // game.js: always asleep at first, and wakes when you come within two steps
  });

  // ---- the Weeping Hive ----
  branch('hive', {
    name: 'the Weeping Hive', rune: 'Amber Rune', color: '#ffb52e', hue: 0, guard: 'amberthrace', styles: ['cells', 'cave', 'hiverune'],
    smell: 'You smell honey and rot. The Weeping Hive opens here.', intro: 'The walls are warm, and they hum.', omen: 'The hum becomes one note. Something very large is listening.',
    fallen: 'Queen Amberthrace folds up like paper. All through the comb, the humming stops.',
    theme: { liquid: 'water', wall: 'rock', floor: 'earth', pal: { wall: [158, 108, 40], top: [70, 46, 20], floor: [146, 116, 62], accent: [240, 180, 60] }, light: '255,210,120', deco: ['pebble', 'moss', 'crack'] },
  });
  beast('hive', 'drone', 'hive drone', 'swarmfast', { fly: true, group: 4, freq: 12, own: {} });
  beast('hive', 'spitter', 'spitter', 'caster', { freq: 9, ranged: { dmg: 4, name: 'gob of venom', color: '#a8e05a', poison: 4 }, res: { pois: 2 } });
  beast('hive', 'nurse', 'nurse wasp', 'caster', { freq: 7, fly: true, traits: { heal: { every: 6 } }, res: { pois: 1 } });
  beast('hive', 'honeyooze', 'honey ooze', 'brute', { freq: 9, traits: { slowhit: { say: 'Honey closes over your legs. You slow down.' } }, res: { pois: 1, elec: -1, cold: -1 } });
  beast('hive', 'lancer', 'wasp lancer', 'fast', { freq: 10, fly: true, poison: 4, traits: { charge: { say: 'dives at you, sting first' } } });
  beast('hive', 'sac', 'larva sac', 'swarm', { freq: 5, inert: true, traits: { splitdeath: { k: 'drone', n: 2 } } });
  beast('hive', 'queensac', 'royal brood sac', null, { spr: 'm_sac', freq: 0, inert: true, scale: 1.3, traits: { broodsac: {} } });
  DC.TRAITS.broodsac = { onDeath(g, m) { const n = g.lv.mons.filter(o => o !== m && o.k === 'queensac').length; g.say(n ? `A royal sac bursts. ${n} left.` : 'The last royal sac bursts. Nobody will answer the queen now.', 'good'); } };
  DC.TRAITS.queen = {
    onSee(g) { g.say('The far wall moves. It was never a wall. Queen Amberthrace turns to face you.', 'boss'); g.say('Behind her, three great sacs twitch. She will never fight alone while they are whole.', 'boss'); return true; },
    onTurn(g, m, prm, foe) {
      if (!foe || !g.sees(m)) return false;
      if (g.lv.mons.some(o => o.k === 'queensac') && ready(g, m, 'brood', 10) && g.summon(m, 'drone', 2, 6, 'A royal sac splits, and drones pour out to defend their mother!', 90)) return true;
      if (g.isPlayer(foe) && ready(g, m, 'honey', 9)) { g.telegraph({ x: foe.x, y: foe.y, turns: 3, rad: 2, cells: g.disc(foe.x, foe.y, 2), share: 0.14, el: 'pois', color: '#ffb52e', afflict: ['slow', 6], cause: 'drowned in honey', what: 'Honey is about to pour down here!', hit: 'A flood of honey comes down on you!' }, 'The ceiling above you bulges, golden and wet. Move!'); return true; }
      return false;
    },
  };
  guardian('hive', 'amberthrace', 'Queen Amberthrace', { queen: {}, charge: { every: 9, say: 'drops on you with all her weight' } }, { fly: true, poison: 6, res: { pois: 2, elec: 1 } });
  art('hive', 'stinger', 'stiletto', 'Stinger of Amberthrace', 6, {}, 'Every hit poisons deeply.', { brand: 'venom' });
  art('hive', 'waxaegis', 'kite', 'Waxen Aegis', 5, { rP: 2 }, 'Warm to the touch, and never dry.');
  art('hive', 'royaljelly', 'amulet', 'Royal Jelly', 0, { regen: 4, hp: 20 }, 'A drop of amber that beats like a heart.', { hue: 280 });

  // ---- the Rimeglass Deep ----
  branch('rime', {
    name: 'the Rimeglass Deep', rune: 'Rimeglass Rune', color: '#8fe0ff', hue: 160, guard: 'hoar', styles: ['icecave', 'islands', 'rimerune'], finish: DC.icePatches,
    smell: 'Your breath turns white. The Rimeglass Deep opens here.', intro: 'Ice covers the floor in sheets. Once you step on it, you will not stop until something stops you.', omen: 'It is so cold here that sound falls to the floor and breaks.',
    fallen: 'Old Father Hoar sits down in the snow, as if he were tired, and does not get up again.',
    theme: { liquid: 'water', wall: 'block', floor: 'slab', pal: { wall: [128, 164, 190], top: [46, 66, 88], floor: [150, 170, 184], accent: [140, 220, 255] }, light: '200,235,255', deco: ['crack', 'pebble', 'bones'] },
  });
  const COLD = { cold: 2, fire: -1 };
  beast('rime', 'iceimp', 'ice imp', 'swarm', { fly: true, group: 3, freq: 11, el: 'cold', res: COLD });
  beast('rime', 'glasswolf', 'glass wolf', 'swarmfast', { group: 4, freq: 11, res: COLD });
  beast('rime', 'frostgiant', 'frost giant', 'brute', { freq: 9, scale: 1.3, el: 'cold', traits: { knockback: { p: 0.35 } }, res: COLD });
  beast('rime', 'seer', 'snowblind seer', 'caster', { freq: 8, spells: ['frostbolt'], traits: { gaze: { el: 'cold', color: '#e8fbff', every: 8 } }, res: COLD });
  beast('rime', 'rimewraith', 'rime wraith', 'caster', { spr: 'm_wraith', tint: M.frostwraith.tint, freq: 9, fly: true, undead: true, spells: ['frostbolt'], el: 'cold', res: { pois: 2, cold: 2, necro: 2, fire: -1, holy: -1 } });
  beast('rime', 'sleeper', 'frozen sleeper', 'guard', { freq: 8, traits: { sleeper: {} }, res: { ...COLD, pois: 1 } });
  DC.TRAITS.hoar = {
    onSee(g) { g.say('What you took for a snowdrift opens two pale eyes. Old Father Hoar stands up, and up.', 'boss'); return true; },
    onTurn(g, m, prm, foe) {
      if (!foe || !g.isPlayer(foe) || !g.sees(m)) return false;
      if (ready(g, m, 'freeze', 7)) { g.telegraph({ x: foe.x, y: foe.y, turns: 3, rad: 2, cells: g.disc(foe.x, foe.y, 2), share: 0.18, el: 'cold', color: '#9fe4ff', land: 'ice', cause: 'frozen solid by Old Father Hoar', what: 'The floor is about to freeze here!', hit: 'The cold closes over you like a fist!' }, 'Frost races across the floor towards you. Move!'); return true; }
      return cheb(m, foe) > 1 && ready(g, m, 'wall', 11) && iceWall(g, m, foe);
    },
    onDeath(g) { thaw(g); },
  };
  guardian('rime', 'hoar', 'Old Father Hoar', { hoar: {} }, { el: 'cold', spells: ['frostbolt'], scale: 1.9, res: COLD });
  art('rime', 'hoarfang', 'broadaxe', 'Hoarfang', 6, {}, 'Every hit slows for 3 turns.', { brand: 'freezing' });
  art('rime', 'longnight', 'robe', 'Mantle of the Long Night', 5, { rC: 2, stealth: 6 }, 'Snow falls from its hem, and never lands.');
  art('rime', 'stillwater', 'ring', 'Ring of Still Water', 0, { mp: 12, power: 15 }, 'You do not slide on ice.', { hue: 190 });

  // ---- the Sunken Temple ----
  // The tide: every shallow tile turns deep, and back. It never takes a tile from someone who would drown.
  DC.tideTick = g => {
    const l = g.lv, q = l.tide; if (!q) return; const left = q.next - g.turn;
    if (left === 5) { g.say(q.high ? 'The water shivers. In 5 turns the tide goes out.' : 'The water shivers. In 5 turns the tide comes in. Find dry stone!', 'warn'); g.interrupt = true; }
    if (left > 0) return;
    q.high = !q.high; q.next = g.turn + q.every;
    for (const i of q.cells) {
      if (!q.high) { if (l.t[i] === T.WATER) l.t[i] = T.SHALLOW; continue; }
      const x = i % W, y = (i / W) | 0, m = g.monAt(x, y); if (l.t[i] === T.SHALLOW && !(g.p.x === x && g.p.y === y) && !(m && !g.def(m).fly && !g.def(m).swim)) l.t[i] = T.WATER;
    }
    g.floods = {}; g.look(); g.say(q.high ? 'The tide comes in. The shallows are deep now.' : 'The tide goes out. The shallows can be crossed.', 'depth'); g.interrupt = true;
  };
  const wet = (g, i) => g.lv.t[i] === T.WATER || g.lv.t[i] === T.SHALLOW;
  branch('temple', {
    name: 'the Sunken Temple', rune: 'Tidal Rune', color: '#3fc9b0', hue: 110, guard: 'ithmaal', styles: ['causeway', 'islands', 'templerune'], finish: DC.temple,
    smell: 'Somewhere below you, a tide goes out. The Sunken Temple opens here.', intro: 'Dark water stands in the halls. It rises and falls, and you can hear when.', omen: 'The water here has a heartbeat.',
    fallen: 'Ithmaal opens his hands, and the sea he was holding runs out between his fingers.',
    stock(g, l, gen) { l.tide = { high: false, every: gen.extra.door ? 22 : 60, next: g.turn + (gen.extra.door ? 22 : 60), cells: [] }; l.t.forEach((v, i) => { if (v === T.SHALLOW) l.tide.cells.push(i); }); },
    theme: { liquid: 'water', wall: 'block', floor: 'tile', pal: { wall: [60, 112, 108], top: [26, 52, 56], floor: [112, 138, 128], accent: [80, 210, 180] }, light: '170,255,235', deco: ['moss', 'crack', 'rune'] },
  });
  beast('temple', 'drowned', 'drowned acolyte', null, { freq: 13, group: 2, undead: true, swim: true, res: { pois: 2, cold: 1, necro: 2, holy: -1 } });
  beast('temple', 'eel', 'temple eel', 'fast', { freq: 9, swim: true, only: wet, traits: { waterambush: {} }, res: { elec: -1, cold: 1 } });
  beast('temple', 'tidepriest', 'tide priest', 'caster', { freq: 8, swim: true, spells: ['waterbolt'], traits: { heal: { every: 7 } } });
  beast('temple', 'coralgolem', 'coral golem', 'guard', { freq: 9, res: { pois: 2, elec: 1, necro: 2 } });
  beast('temple', 'siren', 'siren', 'caster', { freq: 7, swim: true, traits: { pull: { every: 5, n: 4, say: 'The siren sings, and your feet walk towards her!' } }, spells: ['waterbolt'] });
  beast('temple', 'crab', 'deep crab', 'guard', { freq: 9, swim: true, traits: { grab: {} }, res: { cold: 1 } });
  DC.MSPELLS.waterbolt = { dmg: 1.6, el: 'phys', name: 'a spear of water', color: '#5fd8e8' };
  Object.assign(DC.TRAITS, {
    grab: { onHit(g, m, prm, foe) { if (g.isPlayer(foe) && !g.p.st.root && g.rng.chance(0.35)) { g.afflict(foe, 'root', 2); g.say(`${name(g, m)} closes a claw on your leg. You are held!`, 'bad'); } } },
    tidebound: {
      onSee(g) { g.say('The sea stands up. Ithmaal, the Tidebound, wears it like a robe.', 'boss'); g.say('Nothing can hurt him while the water is deep around him. Watch the tide.', 'boss'); return true; },
      soften: (g, m) => (g.tile(m.x, m.y) === T.WATER ? 0 : 1),
      onTurn(g, m, prm, foe) {
        if (!foe || !g.isPlayer(foe) || !g.sees(m)) return false;
        if (ready(g, m, 'wave', 9)) { const across = g.rng.chance(0.5), cells = []; for (const s of [-1, 0, 1]) for (const k of [1, -1]) for (let n = k > 0 ? 0 : 1; n < 12; n++) { const x = foe.x + (across ? n * k : s), y = foe.y + (across ? s : n * k); if (!walkable(g.tile(x, y), true)) break; cells.push([x, y]); } g.telegraph({ x: foe.x, y: foe.y, turns: 3, rad: 1, cells, share: 0.2, el: 'phys', color: '#5fd8e8', cause: 'crushed by a wave', what: 'A wave is about to break here!', hit: 'A wall of water breaks over you!' }, 'The water draws back, and rises. A wave! Get out of its way!'); return true; }
        if (cheb(m, foe) > 2 && ready(g, m, 'drag', 9)) { g.pullPlayer(m, 3, 'A rope of water takes you by the ankle and pulls!'); return true; }
        return false;
      },
    },
  });
  guardian('temple', 'ithmaal', 'Ithmaal, the Tidebound', { tidebound: {} }, { swim: true, spells: ['waterbolt'], only: (g, i) => !g.lv.tide || g.lv.tide.cells.includes(i), res: { cold: 1, pois: 1, elec: -1 } });
  art('temple', 'tidecaller', 'archstaff', 'Tidecaller', 6, { power: 25 }, 'It drips, and the drops fall upwards.', { hue: 60 });
  art('temple', 'pearl', 'amulet', 'Pearl of Breath', 0, {}, 'You can walk through deep water. Lava is still lava.', { hue: 330 });
  art('temple', 'vestment', 'scalemail', 'Scaled Vestment', 7, { ev: 4 }, 'The scales move by themselves, a moment before the blow.');

  // ---- traps ----
  const TRAPS = {
    dart: { name: 'a dart trap', color: '#8fe05a', spring(g) { g.say('A dart bites into your neck!', 'bad'); g.hurt(g.p, g.rng.int(1, g.depth), 'phys', null, 'killed by a dart trap'); if (!g.over) g.poison(g.p, 6); } },
    blade: { name: 'a blade trap', color: '#e8e8f0', spring(g) { g.say('Blades snap out of the floor!', 'bad'); g.hurt(g.p, g.rng.dice(2, g.depth), 'phys', null, 'cut down by a blade trap'); } },
    alarm: { name: 'an alarm', color: '#ffd24a', spring(g) { g.say('A bell begins to ring, and does not stop. Everything here is awake!', 'bad'); for (const m of g.lv.mons) if (!m.ally && !g.def(m).inert && !g.def(m).boss) g.wake(m); } },
    gate: { name: 'a shutter trap', color: '#c98a4a', spring(g) {
      const l = g.lv, shut = []; l.t.forEach((v, i) => { const x = i % W, y = (i / W) | 0; if ((v === T.DOOR || v === T.OPEN) && i !== l.hall?.door && !g.monAt(x, y) && cheb({ x, y }, g.p) > 0 && cheb({ x, y }, g.p) <= 14) shut.push(i); });
      for (const i of shut) l.t[i] = T.SEALED; l.melt = [...(l.melt || []), ...shut.map(i => ({ i, was: T.DOOR, tile: T.SEALED, at: g.turn + 15 }))]; g.floods = {}; g.look(); g.say(shut.length ? 'Iron shutters slam down over the doors!' : 'Something grinds in the walls, and gives up.', 'bad');
    } },
  };
  DC.TRAPS = TRAPS;
  // Traps go only where a way round them exists, and never beside a way out.
  DC.setTraps = (l, gen, R, [lo, hi]) => {
    const t = l.t.map((v, i) => (gen.dist[i] < 0 && walkable(v) ? T.WALL : v)), free = R.shuffle([...t.keys()].filter(i => t[i] === T.FLOOR && gen.dist[i] > 2 && !l.items.some(o => idx(o.x, o.y) === i) && DC.DIRS.every(([a, b]) => ![T.UP, T.DOWN, T.BRANCH, T.SEALED].includes(t[i + a + b * W])))), n = R.int(lo, hi); l.traps = [];
    for (const at of free) { if (l.traps.length >= n) break; if (!l.traps.some(q => cheb({ x: q.at % W, y: (q.at / W) | 0 }, { x: at % W, y: (at / W) | 0 }) < 4) && DC.gen.tryPlace(t, [at], T.PILLAR)) l.traps.push({ at, kind: R.pick(['dart', 'dart', 'blade', 'blade', 'alarm', 'gate']) }); }
  };
  DC.trapTick = g => {
    for (const q of g.lv.traps || []) if (!q.seen && cheb({ x: q.at % W, y: (q.at / W) | 0 }, g.p) <= 3 && g.vis[q.at] && (g.worn('gaugering') || g.rng.chance(0.2 + Math.max(0, g.stat('dex') - 10) * 0.02))) { q.seen = true; g.interrupt = true; g.say(`You notice ${TRAPS[q.kind].name}.`, 'warn'); }
  };
  DC.stepOnTrap = g => { const q = g.lv.traps?.find(q => q.at === idx(g.p.x, g.p.y)); if (!q) return; q.seen = true; g.interrupt = true; TRAPS[q.kind].spring(g); };

  // ---- the Clockwork Vault ----
  branch('clock', {
    name: 'the Clockwork Vault', rune: 'Brass Rune', color: '#e0a860', hue: 345, guard: 'regulator', styles: ['gearworks', 'blocks', 'clockrune'], traps: [6, 10],
    smell: 'Behind the wall, something ticks. The Clockwork Vault opens here.', intro: 'Every corner is exact. Watch the floor: whoever built this did not want guests.', omen: 'All the ticking on this floor is in step.',
    fallen: 'The Regulator strikes thirteen, and stops.',
    stock(g, l, gen, { R }) { DC.setTraps(l, gen, R, this.traps); },
    theme: { liquid: 'lava', wall: 'brick', floor: 'plate', pal: { wall: [140, 104, 58], top: [58, 44, 30], floor: [128, 116, 98], accent: [230, 170, 80] }, light: '255,220,160', deco: ['crack', 'rune', 'pebble'] },
  });
  const BRASS = { pois: 2, necro: 2, elec: -1 };
  beast('clock', 'sentinel', 'brass sentinel', 'guard', { freq: 11, res: BRASS });
  beast('clock', 'springhound', 'spring hound', 'fast', { freq: 10, group: 2, traits: { charge: { every: 6, say: 'uncoils and leaps at you' } }, res: BRASS });
  beast('clock', 'repeater', 'repeater', 'caster', { freq: 9, ranged: { dmg: 8, name: 'steel bolt', color: '#e8d9a0' }, res: BRASS });
  beast('clock', 'mender', 'mender', 'caster', { freq: 7, traits: { heal: { every: 5, n: 0.25 } }, res: BRASS });
  beast('clock', 'shieldauto', 'shield automaton', 'guard', { freq: 8, traits: { front: {} }, res: BRASS });
  beast('clock', 'beetle', 'bomb beetle', 'swarm', { freq: 9, group: 3, traits: { bomb: {} }, res: BRASS });
  const turnOf = (m, foe) => Math.round(Math.atan2(foe.y - m.y, foe.x - m.x) / (Math.PI / 4)), off = (a, b) => ((a - b + 12) % 8) - 4; // eighths of a circle
  Object.assign(DC.TRAITS, {
    // Its shield covers the side it faces. It turns one eighth of a circle each turn.
    front: {
      onTurn(g, m, prm, foe) { if (!foe) return false; const to = turnOf(m, foe); if (m.f == null) m.f = to; else { const d = off(to, m.f); if (d) m.f += Math.sign(d); } return false; },
      soften: (g, m, prm, el, src) => (m.f != null && src && !m.st.stun && m.state !== 'sleep' && Math.abs(off(turnOf(m, src), m.f)) <= 1 ? 0.3 : 1),
    },
    bomb: { onDeath(g, m) { const hd = g.def(m).hd; g.telegraph({ x: m.x, y: m.y, turns: 2, rad: 1, cells: g.disc(m.x, m.y, 1), dmg: [hd, hd * 3], el: 'fire', color: '#ff8a2a', cause: 'blown up by a bomb beetle', what: 'A bomb beetle is about to blow up here!', hit: 'The beetle blows up beside you!' }, 'The beetle rolls over, hissing. It is about to blow up!'); } },
    // Six turns, always the same, so its rhythm can be learned.
    regulator: {
      onSee(g) { g.say('A tower of brass turns its one face to you. The Regulator begins to count.', 'boss'); g.say('It always strikes in the same order: cross, step, ring, step, bolt, rest. Hit it while it rests.', 'boss'); return true; },
      soften: (g, m) => (m.beat === 5 ? 1.75 : 1),
      onTurn(g, m, prm, foe) {
        if (!foe || !g.sees(m)) return false; m.beat = ((m.beat ?? -1) + 1) % 6; const f = g.isPlayer(foe) ? foe : g.p, tel = (cells, txt, rad) => g.telegraph({ x: f.x, y: f.y, turns: 3, rad, cells, share: 0.22, soft: true, el: 'phys', color: '#ffd9a0', cause: 'struck by the Regulator', what: 'The Regulator is about to strike here!', hit: 'The hammer comes down on you!' }, txt);
        if (m.beat === 0) { const cells = [[f.x, f.y]]; for (const [dx, dy] of DC.DIRS.slice(0, 4)) for (let x = f.x + dx, y = f.y + dy; walkable(g.tile(x, y)); x += dx, y += dy) cells.push([x, y]); tel(cells, 'One. Rails light up in the floor, crossing under you.', 0); return true; }
        if (m.beat === 2) { const cells = g.disc(m.x, m.y, 2).filter(([x, y]) => x !== m.x || y !== m.y); tel(cells, 'Three. Hammers rise in a ring around the Regulator.', 0); return true; }
        if (m.beat === 4) { g.monShoot(m, g.def(m), foe, 10 + g.def(m).hd * 1.6, 'elec', 'a white arc', '#fff27a'); return true; }
        if (m.beat === 5) { g.say('Six. The Regulator winds itself up. Its case stands open.', 'good'); return true; }
        return false;
      },
    },
  });
  guardian('clock', 'regulator', 'The Regulator', { regulator: {} }, { res: { pois: 2, necro: 2, elec: -1 } });
  art('clock', 'mainspring', 'arbalest', 'Mainspring', 6, {}, 'It shoots a quarter faster than any other.');
  art('clock', 'regplate', 'crystalplate', 'Regulator\'s Plate', 6, {}, 'Nothing can slow you.', { hue: 40 });
  art('clock', 'gaugering', 'ring', 'Gauge Ring', 0, { slay: 5 }, 'You see every trap.', { hue: 40 });

  // ---- the Bone Gardens ----
  // Graves lie in rows. When something living dies within 4 tiles, one opens and a dead thing climbs out.
  // Each opens once. Step on an open grave to fill it in.
  DC.setGraves = (l, gen, R, n) => {
    const free = R.shuffle([...l.t.keys()].filter(i => l.t[i] === T.FLOOR && gen.dist[i] > 3)), ok = i => l.t[i] === T.FLOOR && !l.graves.some(q => cheb({ x: q.at % W, y: (q.at / W) | 0 }, { x: i % W, y: (i / W) | 0 }) < 2) && !l.items.some(o => idx(o.x, o.y) === i) && gen.dist[i] > 2;
    l.graves = [];
    for (const c of free) { if (l.graves.length >= n) break; if (!ok(c)) continue; for (let row = 0; row < 2; row++) for (let k = 0; k < 4; k++) { const i = c + k * 2 + row * 2 * W; if (l.graves.length < n && i % W >= c % W && ok(i)) l.graves.push({ at: i, open: 0 }); } }
  };
  const graveAt = q => ({ x: q.at % W, y: (q.at / W) | 0 }), nearGrave = (g, o, r) => (g.lv.graves || []).filter(q => !q.open && cheb(graveAt(q), o) <= r && !g.monAt(q.at % W, (q.at / W) | 0) && q.at !== idx(g.p.x, g.p.y)).sort((a, b) => cheb(graveAt(a), o) - cheb(graveAt(b), o))[0];
  function openGrave(g, q, txt) {
    q.open = 1; const c = graveAt(q); g.lv.mons.push(g.makeMon('gravedead', c.x, c.y, { D: g.depth, state: 'hunt', met: true, summoned: true })); if (g.vis[q.at]) { g.say(txt || 'A grave splits open, and something climbs out!', 'warn'); g.interrupt = true; }
  }
  DC.graveDeath = (g, m) => { const d = g.def(m); if (d.undead || d.inert || m.image) return; const q = nearGrave(g, m, 4); if (q) openGrave(g, q); };
  DC.stepOnGrave = g => { const q = g.lv.graves.find(q => q.at === idx(g.p.x, g.p.y)); if (q?.open === 1) { q.open = 2; g.say('You kick the earth back into the grave. It is closed for good.', 'good'); } };
  branch('garden', {
    name: 'the Bone Gardens', rune: 'Pale Rune', color: '#d6f0a0', hue: 45, guard: 'gardener', styles: ['terraces', 'ring', 'gardenrune'], graves: [16, 24],
    smell: 'You smell turned earth and white flowers. The Bone Gardens open here.', intro: 'The hedges are bone, clipped square. The graves are in rows. Mind where you kill things.', omen: 'Somewhere ahead, shears open and close, without hurry.',
    fallen: 'The Last Gardener lays down his scythe, and lies down beside it, in the last empty row.',
    stock(g, l, gen, { R }) { DC.setGraves(l, gen, R, R.int(...this.graves)); },
    theme: { liquid: 'water', wall: 'rock', floor: 'earth', pal: { wall: [168, 162, 138], top: [78, 78, 64], floor: [92, 100, 78], accent: [190, 220, 140] }, light: '235,255,200', deco: ['bones', 'moss', 'pebble'] },
  });
  const DEAD = { undead: true, res: { pois: 2, cold: 1, necro: 2, holy: -1 } };
  Object.assign(DC.TRAITS, {
    dig: { onTurn(g, m, prm, foe) { const q = foe && g.sees(m) && nearGrave(g, m, prm.r || 6); if (!q || g.lv.mons.filter(o => o.summoned && !o.ally).length >= 6 || !ready(g, m, 'dig', prm.every || 10)) return false; openGrave(g, q, `${name(g, m)} strikes the earth, and a grave answers!`); return true; } },
    gardener: {
      onSee(g) { g.say('A tall thing in a ragged hat looks up from its flowers. The Last Gardener has been expecting you, in a way.', 'boss'); g.say('Every open grave feeds him. Step on an open grave to fill it in.', 'boss'); return true; },
      onTurn(g, m, prm, foe) {
        const n = Math.min(10, (g.lv.graves || []).filter(q => q.open === 1).length); if (n && m.hp < m.max) { m.hp = Math.min(m.max, m.hp + 2 * n); if (g.sees(m)) g.num(m, `+${2 * n}`, '#a8e05a'); }
        if (!foe || !g.isPlayer(foe) || !g.sees(m) || cheb(m, foe) > 3 || !ready(g, m, 'reap', 7)) return false;
        g.telegraph({ x: m.x, y: m.y, turns: 2, rad: 2, cells: g.disc(m.x, m.y, 2).filter(([x, y]) => x !== m.x || y !== m.y), share: 0.22, soft: true, el: 'phys', color: '#d6f0a0', cause: 'mown down by the Last Gardener', what: 'The great scythe is about to sweep here!', hit: 'The scythe goes through you like grass!' }, 'The Last Gardener draws back his scythe for a full sweep. Step away from him!'); return true;
      },
    },
  });
  DC.addMonster('gravedead', 'risen dead', 'm_skeleton', 'normal', 14, 'swarm', { depth: [99, 99], freq: 0, branch: 'garden', tint: M.zombie.tint, ...DEAD });
  beast('garden', 'gravedigger', 'gravedigger', null, { freq: 11, corpse: true, traits: { dig: {} } });
  beast('garden', 'bonehydra', 'bone hydra', 'brute', { freq: 8, scale: 1.3, regen: true, ...DEAD });
  beast('garden', 'mourner', 'mourner', 'caster', { freq: 9, spells: ['drainbolt'], drain: true, ...DEAD });
  beast('garden', 'ossuary', 'ossuary guard', 'guard', { freq: 9, ...DEAD });
  beast('garden', 'flock', 'carrion flock', 'swarm', { freq: 11, group: 3, fly: true, erratic: 0.2 });
  beast('garden', 'palegardener', 'pale gardener', 'caster', { freq: 8, traits: { raise: { n: 2, every: 8 } }, spells: ['drainbolt'], ...DEAD });
  guardian('garden', 'gardener', 'The Last Gardener', { gardener: {}, dig: { every: 11, r: 9 } }, DEAD);
  art('garden', 'reapersdue', 'sarissa', 'Reaper\'s Due', 6, {}, 'It reaches over one tile, and drinks what it cuts.', { brand: 'vampiric' });
  art('garden', 'petalshroud', 'robe', 'Shroud of Petals', 6, { rN: 1, regen: 3 }, 'White petals fall from it. There are always more.');
  art('garden', 'quietwreath', 'greathelm', 'Wreath of the Quiet', 4, { stealth: 8, int: 4 }, 'Nobody hears you think.', { hue: 60 });

  // ---- the Fae Wildwood ----
  branch('fae', {
    name: 'the Fae Wildwood', rune: 'Thornwood Rune', color: '#c08bff', hue: 235, guard: 'lady', styles: ['wildwood', 'forest', 'faerune'],
    smell: 'Wind comes up the stairs, and it smells of leaves. The Fae Wildwood opens here.', intro: 'There is a sky here, or something that enjoys being mistaken for one. Trust shadows, not faces.', omen: 'The birds stop, all at once, politely.',
    fallen: 'The Lady Under Leaves smiles with great courtesy, and is a heap of leaves, and always was.',
    theme: { tree: true, liquid: 'water', wall: 'rock', floor: 'earth', pal: { wall: [70, 92, 60], top: [34, 52, 36], floor: [98, 108, 66], accent: [210, 130, 220] }, light: '215,255,190', deco: ['shroom', 'moss', 'pebble'] },
  });
  // False copies: they look the same and share the same wounds, but they cast no shadow. One touch ends them.
  function conjure(g, m, n, txt) {
    for (let i = 0; i < n; i++) { const c = g.freeNear(m.x, m.y, m, g.rng, 4); if (c) g.lv.mons.push(g.makeMon(m.k, ...c, { D: m.D, hp: m.hp, max: m.max, state: 'hunt', met: true, summoned: true, image: true, of: m.id, home: m.home, ttl: 40 })); }
    swap(g, m); g.say(txt, 'warn'); g.interrupt = true;
  }
  const images = (g, m) => g.lv.mons.filter(o => o.of === m.id);
  // Changes places with one of the copies. The list is mixed too, so auto-attack cannot tell them apart.
  function swap(g, m) { const all = images(g, m); if (!all.length) return false; const o = g.rng.pick([m, ...all]); [m.x, m.y, o.x, o.y] = [o.x, o.y, m.x, m.y]; const set = g.rng.shuffle([m, ...all]); g.lv.mons = [...g.lv.mons.filter(x => !set.includes(x)), ...set]; g.floods = {}; return true; }
  DC.isGlamour = d => !!(d.traits?.copies || d.traits?.leaves);
  const same = (g, m) => { for (const o of images(g, m)) o.hp = m.hp; };
  Object.assign(DC.MSPELLS, { thornbolt: { dmg: 1.5, el: 'phys', name: 'a flight of thorns', color: '#a8d06a' } });
  Object.assign(DC.TRAITS, {
    copies: { onTurn(g, m, prm, foe) { if (!foe || !g.isPlayer(foe) || !g.sees(m) || images(g, m).length || !ready(g, m, 'copies', prm.every || 14)) return false; conjure(g, m, prm.n || 2, `${name(g, m)} turns round once, and there are ${(prm.n || 2) + 1} of it. Look for the shadow!`); return true; }, onHurt: same },
    leaves: {
      onSee(g) { g.say('Leaves lift from the ground and stand up as a woman. The Lady Under Leaves curtsies.', 'boss'); g.say('"Which of me would you like?" Only the true one casts a shadow.', 'boss'); return true; },
      onTurn(g, m, prm, foe) {
        if (!foe || !g.isPlayer(foe) || !g.sees(m)) return false;
        if (images(g, m).length < 2 && ready(g, m, 'copies', 10)) { conjure(g, m, 3 - images(g, m).length, 'The Lady steps apart from herself, again and again. Only one of her has a shadow.'); return true; }
        if (ready(g, m, 'thorns', 7)) { g.telegraph({ x: foe.x, y: foe.y, turns: 3, rad: 2, cells: g.disc(foe.x, foe.y, 2), share: 0.18, el: 'phys', color: '#c08bff', afflict: ['root', 2], cause: 'pulled under the leaves', what: 'Thorns are about to burst out here!', hit: 'Thorns burst out of the ground and hold you!' }, 'The leaves round your feet begin to turn, slowly. Move!'); return true; }
        return false;
      },
      onHurt(g, m) { same(g, m); if (images(g, m).length && ready(g, m, 'swap', 3) && swap(g, m) && g.sees(m)) g.say('The Lady laughs, and she is somewhere else.', 'warn'); },
    },
  });
  beast('fae', 'thornling', 'thornling', 'swarm', { freq: 12, group: 4, res: { fire: -1, pois: 1 } });
  beast('fae', 'willowisp', 'will-o\'-the-wisp', 'caster', { freq: 8, fly: true, spells: ['blink'], traits: { pull: { every: 4, n: 3, say: 'The light is so pretty. You follow it, a little way.' } }, res: { elec: 1, pois: 2 } });
  beast('fae', 'dryad', 'dryad', 'caster', { freq: 9, spells: ['thornbolt'], traits: { web: { color: '#7a9a4a', say: 'Roots come up round your ankles. You are held!' } }, res: { fire: -1, pois: 1 } });
  beast('fae', 'fox', 'glamour fox', 'fast', { freq: 9, corpse: true, traits: { copies: {} } });
  beast('fae', 'stag', 'moon stag', 'fast', { freq: 9, corpse: true, scale: 1.25, traits: { charge: { say: 'lowers its horns and charges' } } });
  beast('fae', 'faeknight', 'fae knight', 'fast', { freq: 10, corpse: true, spells: ['blink'], traits: { riposte: { p: 0.35 } } });
  guardian('fae', 'lady', 'The Lady Under Leaves', { leaves: {} }, { spells: ['thornbolt'], res: { fire: -1, pois: 1 } });
  art('fae', 'thornsong', 'longbow', 'Thornsong', 6, {}, 'Its arrows take root, and hold their target for a moment.', { brand: 'venom' });
  art('fae', 'seeming', 'leather', 'Cloak of Seeming', 6, { ev: 5 }, 'Now and then, a blow lands on someone who was never there.', { hue: 90 });
  art('fae', 'foxfire', 'knives', 'Foxfire Knives', 7, {}, 'You throw one. Two arrive.', { brand: 'flaming' });
})();
