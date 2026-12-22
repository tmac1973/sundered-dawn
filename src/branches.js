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
  DC.meltTick = g => { const l = g.lv, due = l.melt?.filter(q => g.turn >= q.at); if (!due?.length) return; for (const { i, was } of due) if (l.t[i] === T.ICEWALL) l.t[i] = was; l.melt = l.melt.filter(q => g.turn < q.at); g.floods = {}; };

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
})();
