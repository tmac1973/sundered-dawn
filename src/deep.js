// The Sundered Deep: main floors 11 to 15, its monsters, the Eclipse, the runes' door and the escape.
(() => {
  const DC = globalThis.DC, { T, W, H, DIRS, idx, walkable, opaque } = DC, { ready, name, cheb } = DC.traitTools, M = DC.MONSTERS;
  const deep = (k, title, D, role, extra) => DC.addMonster(k, title, 'm_' + k, 'normal', D[0], role, { depth: D, ...extra });

  Object.assign(DC.TRAITS, {
    // While it is near and in view, you see less.
    dim: { onTurn(g, m, prm, foe) { if (g.sees(m) && cheb(m, g.p) <= 6) { if (!g.p.st.dim) g.say(`${name(g, m)} drinks the light around you.`, 'warn'); g.p.dimTo = prm.to || 5; g.p.st.dim = 3; } return false; } },
    pull: {
      onTurn(g, m, prm, foe) {
        if (!foe || !g.isPlayer(foe) || !g.sees(m) || cheb(m, foe) < 3 || !ready(g, m, 'pull', prm.every || 6)) return false;
        g.fx.push({ type: 'bolt', fx: foe.x, fy: foe.y, x: m.x, y: m.y, color: '#b48bff', wide: true }); g.pullPlayer(m, prm.n || 3, prm.say); return true;
      },
    },
    // Its blows carry the brand of your own weapon.
    copyweapon: {
      onHit(g, m, prm, foe, dmg) {
        const b = g.isPlayer(foe) && g.weapon().brand; if (!b || g.over) return;
        if (b === 'flaming') g.hurt(foe, dmg * 0.3, 'fire', m); if (b === 'storm') g.hurt(foe, dmg * 0.3, 'elec', m); if (b === 'freezing') g.afflict(foe, 'slow', 2); if (b === 'venom') g.poison(foe, 4); if (b === 'vampiric') m.hp = Math.min(m.max, m.hp + Math.round(dmg / 2));
      },
    },
    silence: { onTurn(g, m, prm, foe) { if (!foe || !g.isPlayer(foe) || !g.sees(m) || g.p.st.mute || !ready(g, m, 'mute', prm.every || 10)) return false; g.afflict(g.p, 'mute', prm.turns || 4); g.say(`${name(g, m)} opens a silence around you. You cannot cast!`, 'bad'); return !prm.free; } },

    // ---- the Eclipse ----
    eclipse: {
      onSee(g) { g.say('The hall has no ceiling. Something above it turns to look at you.', 'boss'); g.say('The Eclipse unfolds, and what light there was goes out.', 'boss'); return true; },
      onTurn(g, m, prm, foe) {
        const ph = m.hp > m.max * 0.66 ? 1 : 2, p = g.p;
        if (ph > (m.phase || 1)) { m.phase = 2; g.say('The Eclipse closes over the hall. The dark leans in.', 'boss'); }
        if (m.phase === 2) { p.dimTo = 4; p.st.dim = 3; if (ready(g, m, 'call', 18) && g.summon(m, 'lighteater', 2, 3, 'Pieces of the dark come loose, and they are hungry.', 80)) return true; }
        if (!foe || !g.sees(m) || !ready(g, m, 'beam', m.phase === 2 ? 5 : 6)) return false;
        beams(g, m.phase === 2); return true;
      },
      onHurt(g, m) { if (m.hp < m.max / 3) shatter(g, m); },
      // A single huge blow may not skip the last part of the fight.
      onDeath(g, m) { shatter(g, m); return true; },
    },
    shard: {
      onTurn(g, m, prm, foe) {
        const s = g.lv.shards; g.p.dimTo = 5; g.p.st.dim = 3;
        if (s?.until && g.turn >= s.until) {
          s.until = 0; s.hp = Math.max(20, Math.round(s.hp * 0.6)); for (let i = 0; i < s.fallen; i++) { const c = g.freeNear(m.x, m.y, m); if (c) g.lv.mons.push(g.makeMon('eclipseshard', ...c, { hp: s.hp, max: s.hp, state: 'hunt', met: true })); }
          g.say('The fallen shards rise again, but dimmer. They must all fall together!', 'boss'); s.fallen = 0; return true;
        }
        if (foe && g.sees(m) && ready(g, g.lv, 'beam', 7)) { beams(g, false); return true; }
        return false;
      },
      onDeath(g, m) {
        const s = (g.lv.shards ??= { fallen: 0, hp: m.max }), left = g.lv.mons.filter(o => o !== m && o.k === 'eclipseshard' && o.hp > 0).length; s.fallen++;
        if (!left) return win(g);
        if (!s.until) s.until = g.turn + 12;
        g.say(`A shard goes dark. ${left} left, and ${Math.max(0, s.until - g.turn)} turns before it wakes again!`, 'boss');
      },
    },
  });
  function beams(g, both) {
    const p = g.p, cells = [], add = (dx, dy) => { for (let x = p.x, y = p.y; !opaque(g.tile(x, y)); x += dx, y += dy) cells.push([x, y]); };
    const across = g.rng.chance(0.5); if (across || both) { add(1, 0); add(-1, 0); } if (!across || both) { add(0, 1); add(0, -1); }
    g.telegraph({ x: p.x, y: p.y, turns: 4, rad: 0, cells, share: 0.3, soft: true, el: 'holy', color: '#ffd24a', cause: 'burned away by the Eclipse', what: 'Burning light is about to fall here!', hit: 'The light of a dead sun falls on you!' }, 'A line of burning light opens in the floor. Get off it!');
  }
  function shatter(g, m) {
    if (!g.lv.mons.includes(m)) return;
    g.lv.mons.splice(g.lv.mons.indexOf(m), 1); m.hp = 0; const hp = Math.round(m.max / 4); g.lv.shards = { fallen: 0, hp, until: 0 };
    g.fx.push({ type: 'burst', x: m.x, y: m.y, rad: 4, color: '#ffd24a' });
    for (let i = 0; i < 3; i++) { const c = g.freeNear(m.x, m.y, null, g.rng, 12); if (c) g.lv.mons.push(g.makeMon('eclipseshard', ...c, { hp, max: hp, state: 'hunt', met: true })); }
    g.say('The Eclipse breaks into three burning shards! Put them all out within 12 turns of each other.', 'boss');
  }
  function win(g) {
    g.quest.boss = true; for (const x of g.lv.mons) if (!x.ally && x.summoned) x.hp = 0; g.lv.mons = g.lv.mons.filter(x => x.hp > 0 || x.k === 'eclipseshard');
    g.say('The last shard gutters out. In the quiet, the Orb of Sundered Dawn is still shining.', 'good');
  }

  deep('pilgrim', 'hollow pilgrim', [11, 13], null, { freq: 14, undead: true, res: { pois: 2, necro: 2, holy: -1 } });
  deep('shardhound', 'shard hound', [11, 14], 'swarm', { group: 4, freq: 11, own: {}, res: { pois: 2, elec: 1 } });
  deep('lighteater', 'light-eater', [11, 15], null, { fly: true, freq: 9, traits: { dim: {} }, res: { pois: 2, necro: 1, holy: -1 } });
  deep('unmade', 'unmade knight', [12, 15], 'guard', { undead: true, res: { pois: 2, cold: 1, necro: 2, holy: -1 } });
  deep('gwisp', 'gravity wisp', [12, 16], 'caster', { fly: true, freq: 8, traits: { pull: {} }, spells: ['starbolt'], res: { pois: 2, elec: 2 } });
  deep('mirrorshade', 'mirror shade', [13, 17], 'fast', { traits: { copyweapon: {} }, res: { pois: 2, elec: 1, cold: 1 } });
  deep('choir', 'dawnless choir', [13, 17], 'caster', { freq: 8, undead: true, traits: { silence: {} }, spells: ['drainbolt'], res: { pois: 2, necro: 2, holy: -1 } });
  deep('colossus', 'broken colossus', [14, 17], 'brute', { freq: 8, scale: 1.3, traits: { knockback: { p: 0.4 } }, res: { pois: 2, elec: 1, fire: 1, cold: 1, necro: 2 } });
  DC.MSPELLS.starbolt = { dmg: 1.7, el: 'arcane', name: 'a cold star', color: '#b48bff' };
  for (const k of ['golem', 'deathknight', 'demon', 'frostwraith']) M[k].depth = [M[k].depth[0], 13];
  const fixed = (k, title, spr, hd, hp, ac, ev, dmg, extra) => (M[k] = { name: title, spr, hd, hp, ac, ev, dmg, speed: 100, depth: [15, 15], freq: 0, ...extra });
  fixed('hunter', 'dusk hunter', 'm_hunter', 13, 90, 8, 14, 36, { speed: 110, noxp: true, traits: { relentless: {} }, res: { pois: 1, necro: 1 } });
  fixed('eclipse', 'The Eclipse', 'b_eclipse', 22, 1300, 14, 12, 66, { spells: ['starbolt'], unique: true, boss: true, scale: 2.1, traits: { eclipse: {} }, res: { fire: 1, cold: 1, pois: 2, necro: 1 } });
  fixed('eclipseshard', 'Shard of the Eclipse', 'm_eclipseshard', 17, 75, 10, 12, 24, { unique: true, fly: true, scale: 1.2, traits: { shard: {} }, res: { fire: 1, pois: 2 } });

  // ---- places ----
  DC.THEMES.push({ id: 'deep', name: 'The Sundered Deep', levels: [11, 12, 13, 14, 15], gens: ['shards', 'islands', 'ring', 'maze', 'river'], liquid: 'water', wall: 'rock', floor: 'slab', pal: { wall: [128, 122, 142], top: [30, 26, 42], floor: [142, 136, 150], accent: [170, 130, 255] }, light: '225,215,255', deco: ['crack', 'rune', 'pebble', 'bones'] });
  Object.assign(DC.PLACES.main, { floors: 15, style: n => (n === 15 ? 'eclipse' : null) });
  DC.dangerCap = (place, plan) => { const [b, n] = DC.splitPlace(place); return b === 'main' ? (n <= 10 ? 10 : 15) : DC.dangerOf(plan, place); };

  // Floor 15. The boss hall has walls that nothing breaks, and one door that only runes open.
  function genEclipse(t, R) {
    const { carveRoom, centre, corridor, genRooms } = DC.gen, hall = { x: 15, y: 2, w: 30, h: 19 };
    const lower = genRooms(t, R, { x: 2, y: 25, w: W - 4, h: 12 }, 120), side = x => { const r = { x, y: R.int(3, 6), w: R.int(6, 8), h: R.int(8, 12), shape: 'oval' }; carveRoom(t, r, R); return r; };
    const left = side(2), right = side(W - 11), near = r => lower.reduce((a, b) => (Math.abs(centre(b)[0] - centre(r)[0]) < Math.abs(centre(a)[0] - centre(r)[0]) ? b : a));
    for (const r of [left, right]) { const [x, y] = centre(r), [a, b] = centre(near(r)); for (let v = y; v <= b; v++) t[idx(x, v)] = T.FLOOR; for (let u = Math.min(x, a); u <= Math.max(x, a); u++) t[idx(u, b)] = T.FLOOR; }
    const cx = 30, porch = { x: cx - 3, y: 22, w: 7, h: 3, shape: 'rect' }; carveRoom(t, porch, R); corridor(t, R, centre(porch), centre(near(porch)));
    return { rooms: lower, extra: { startRoom: R.chance(0.5) ? left : right, hall, door: idx(cx, 21), orb: [cx, 4], boss: [cx, 9] } };
  }
  // Draws a sealed room over whatever is there. Called last, so nothing else touches it.
  DC.sealRoom = (t, { x, y, w, h }, door, tile) => {
    for (let b = y - 1; b <= y + h; b++) for (let a = x - 1; a <= x + w; a++) { const edge = b < y || a < x || b >= y + h || a >= x + w; if (edge && !DC.inside(a, b)) continue; t[idx(a, b)] = edge ? T.SEALED : T.FLOOR; }
    t[door] = tile;
  };
  DC.LAYOUTS.eclipse = {
    gen: genEclipse, lakes: [0, 1], doors: 0.2, designed: true,
    seal(t, R, { hall, door, orb }) {
      DC.sealRoom(t, hall, door, T.RUNEDOOR);
      for (const [dx, dy] of [[4, 4], [10, 4], [4, 10], [10, 10], [4, 15], [10, 15]]) for (const x of [hall.x + dx, hall.x + hall.w - dx]) t[idx(x, hall.y + dy)] = T.PILLAR;
    },
  };

  // ---- the escape ----
  // One turn of the flight upwards: hunters arrive, and the stone shakes. No tile is ever blocked for good.
  DC.escapeTick = g => {
    const q = g.quest, p = g.p, R = g.rng; q.flight = (q.flight || 0) + 1;
    if (q.flight % 25 === 0 && g.lv.mons.filter(m => m.k === 'hunter').length < 4) {
      const d = g.flood(p.x, p.y), far = []; d.forEach((v, i) => { if (v >= 8 && v <= 12 && !g.monAt(i % W, (i / W) | 0) && walkable(g.lv.t[i])) far.push(i); });
      if (far.length) { const i = R.pick(far.filter(i => !g.vis[i]).length ? far.filter(i => !g.vis[i]) : far); g.lv.mons.push(g.makeMon('hunter', i % W, (i / W) | 0, { state: 'hunt', summoned: true, tx: p.x, ty: p.y })); g.say('Somewhere close, a horn. A Dusk Hunter has your scent.', 'bad'); g.interrupt = true; }
    }
    if (q.flight % 8 === 0) {
      const x = Math.max(2, Math.min(W - 3, p.x + R.int(-1, 1))), y = Math.max(2, Math.min(H - 3, p.y + R.int(-1, 1)));
      const cells = []; for (let b = y - 1; b <= y + 1; b++) for (let a = x - 1; a <= x + 1; a++) if (walkable(g.tile(a, b))) cells.push([a, b]);
      g.telegraphs.push({ x, y, turns: 4, rad: 1, cells, share: 0.15, el: 'phys', color: '#c9b48a', cause: 'crushed in the falling Deep', what: 'The ceiling is about to fall here!', hit: 'Stone falls on you!' });
    }
  };
})();
