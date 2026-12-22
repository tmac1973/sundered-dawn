// Monster traits: small pieces of behaviour that monsters list in data. game.js calls the hooks.
//   onSee(g, m, prm)             first time the player sees it
//   onTurn(g, m, prm, foe)       before its normal turn; return true if it used the turn
//   onHit(g, m, prm, foe, dmg)   its melee attack did damage
//   onMissed(g, m, prm)          the player's melee attack missed it
//   onHurt(g, m, prm, dmg, el, src)   it was hurt and lives
//   onDeath(g, m, prm, src)      it is about to die; return true to prevent that
(() => {
  const DC = globalThis.DC, { T, W, idx, DIRS, walkable } = DC, cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  const cap = s => s[0].toUpperCase() + s.slice(1);
  // True once every n turns for this monster.
  const ready = (g, m, key, n) => { const c = (m.cds ??= {}); if (g.turn < (c[key] || 0)) return false; c[key] = g.turn + n; return true; };
  const name = (g, m) => cap(g.mname(m));
  const inLiquid = (g, m) => [T.WATER, T.SHALLOW].includes(g.tile(m.x, m.y));

  // ---- the Lich King ----
  function lichTurn(g, m, prm, foe) {
    const R = g.rng, p = g.p, d = g.def(m);
    m.cool = (m.cool || 0) - 1;
    const phase = m.hp > m.max * 0.66 ? 1 : m.hp > m.max * 0.33 ? 2 : 3;
    if (phase > (m.phase || 1)) {
      m.phase = phase;
      g.say(phase === 2 ? 'Vorthas: "Enough theatre. Rise."' : 'Vorthas: "Then we shall lie down together."', 'boss');
      g.summon(m, phase === 2 ? 'zombie' : 'skeleton', 3, 9); return true;
    }
    if (!foe) return false;
    if (m.cool <= 0 && g.sees(m)) {
      m.cool = phase === 3 ? 4 : 6;
      g.telegraph({ x: p.x, y: p.y, turns: 4, cells: g.disc(p.x, p.y, 2) }, 'A grave-circle opens beneath you. Move!'); return true;
    }
    if (cheb(m, foe) > 1 && g.sees(m) && R.chance(0.45)) { g.monShoot(m, d, foe, 24, R.chance(0.5) ? 'cold' : 'necro', 'a lance of grave-light', '#c04bff'); return true; }
    if (cheb(m, foe) > 3 && R.chance(0.2)) { const c = g.freeNear(foe.x, foe.y, m); if (c) { g.fx.push({ type: 'burst', x: m.x, y: m.y, rad: 1, color: '#c04bff' }); [m.x, m.y] = c; g.say('Vorthas folds the dark and steps through.', 'warn'); return true; } }
    return false;
  }

  DC.TRAITS = {
    lichking: {
      onSee: g => { g.say('Vorthas rises from his throne. While his phylacteries stand, he will not stay dead.', 'boss'); return true; },
      onTurn: lichTurn,
      onDeath(g, m) {
        const l = g.lv, ph = l.mons.find(x => x.k === 'phylactery');
        if (ph) {
          l.mons.splice(l.mons.indexOf(ph), 1); g.fx.push({ type: 'burst', x: m.x, y: m.y, rad: 2, color: '#a86bff' });
          m.hp = Math.round(m.max * 0.6); m.st = {}; [m.x, m.y] = [ph.x, ph.y]; m.met = false;
          g.say('A phylactery shatters! Vorthas gathers his bones around it and rises anew.', 'boss');
          return true;
        }
        g.lichDead = true;
        if (g.plan.finale === 'deep') { g.say('Vorthas crumbles. "I was not keeping the dawn from you," he says. "I was keeping you from what ate it." A black key falls from his ribs.', 'boss'); g.dropAt(m.x, m.y, g.makeItem('key')); }
        else g.say('Vorthas crumbles. "At last," he says, and means it. The Orb is yours to take!', 'good');
        for (const x of l.mons) if (!x.ally && x !== m && g.def(x).undead) x.hp = 0;
        l.mons = l.mons.filter(x => x.hp > 0 || x === m);
      },
    },

    // Takes gold or a potion or scroll, then runs. The goods drop when it dies.
    steal: {
      onHit(g, m, prm, foe) {
        const p = g.p; if (!g.isPlayer(foe) || m.stolen || !g.rng.chance(prm.p ?? 0.45)) return;
        const bag = p.inv.filter(i => ['potion', 'scroll'].includes(DC.ITEMS[i.k].cat));
        if (p.gold > 20 && (g.rng.chance(0.6) || !bag.length)) { const n = Math.ceil(p.gold * 0.5); p.gold -= n; m.stolen = [g.makeItem('gold', n)]; g.say(`${name(g, m)} cuts your purse and takes ${n} gold!`, 'bad'); }
        else if (bag.length) { const it = g.rng.pick(bag), n = it.n; p.inv.splice(p.inv.indexOf(it), 1); m.stolen = [it]; g.say(`${name(g, m)} snatches ${n > 1 ? 'all ' : ''}your ${g.itemName(it)}!`, 'bad'); }
        else return;
        m.st.fear = 40; g.teleport(m, 4, 8);
      },
    },
    // Calls others of a kind when it first fights, and again later.
    callkin: { onTurn(g, m, prm, foe) { if (!foe || !g.sees(m) || !ready(g, m, 'call', prm.every || 18)) return false; return g.summon(m, prm.k, prm.n || 2, prm.max || 5, prm.say || `${name(g, m)} calls for help!`, prm.ttl || 60); } },
    // Answers a missed melee attack with one of its own.
    riposte: { onMissed(g, m, prm) { if (cheb(m, g.p) > 1 || m.state === 'sleep' || m.st.stun || !g.rng.chance(prm.p ?? 0.6)) return; g.say(`${name(g, m)} turns your blade and strikes back!`, 'warn'); g.monHit(m, g.def(m), g.p); } },
    // Raises corpses in view.
    raise: {
      onTurn(g, m, prm, foe) {
        if (!foe || !g.lv.corpses.length) return false;
        const c = g.lv.corpses.filter(c => cheb(c, m) <= 7 && !DC.MONSTERS[c.k].unique && !g.monAt(c.x, c.y) && (c.x !== g.p.x || c.y !== g.p.y)).slice(0, prm.n || 2);
        if (!c.length || !ready(g, m, 'raise', prm.every || 6)) return false;
        for (const o of c) { g.lv.corpses.splice(g.lv.corpses.indexOf(o), 1); const hp = Math.max(4, Math.round(g.def(o).hp * 0.6)); g.lv.mons.push(g.makeMon(o.k, o.x, o.y, { D: o.D, hp, max: hp, state: 'hunt', raised: true, summoned: true, met: true, ttl: 80 })); }
        g.say(`${name(g, m)} whispers, and the dead get up.`, 'warn'); return true;
      },
    },
    knockback: { onHit(g, m, prm, foe) { if (g.isPlayer(foe) && !g.over && g.rng.chance(prm.p ?? 0.7)) g.shovePlayer(m, prm.n || 2); } },
    // Wakes and speeds up its band.
    rally: {
      onTurn(g, m, prm, foe) {
        const band = g.lv.mons.filter(o => o !== m && !o.ally && !g.def(o).inert && cheb(o, m) <= 7);
        if (!foe || !band.length || !ready(g, m, 'rally', 14)) return false;
        for (const o of band) { g.wake(o); o.st.haste = 8; } g.say(`${name(g, m)} bellows an order. Its band surges forward!`, 'warn'); return true;
      },
    },
    // Dies more than once, or breaks into others.
    splitdeath: {
      onDeath(g, m, prm) {
        if (prm.rebirth && !m.reborn) { m.reborn = true; m.hp = Math.round(m.max * 0.7); m.st = {}; g.fx.push({ type: 'burst', x: m.x, y: m.y, rad: 1, color: '#e8e0ff' }); g.say(prm.say || `${name(g, m)} bursts, and climbs out of itself!`, 'boss'); g.teleport(m, 2, 5); return true; }
        if (prm.k) for (let i = 0; i < (prm.n || 2); i++) { const c = g.freeNear(m.x, m.y); if (c) g.lv.mons.push(g.makeMon(prm.k, ...c, { D: m.D, state: 'hunt', met: true, summoned: true })); }
      },
    },
    // Throws fire. The ground is marked one turn before it lands.
    firebomb: {
      onTurn(g, m, prm, foe) {
        if (!foe || !g.isPlayer(foe) || !g.sees(m) || cheb(m, foe) < 2 || cheb(m, foe) > 7 || !ready(g, m, 'bomb', 5)) return false;
        const hd = g.def(m).hd;
        g.telegraph({ x: foe.x, y: foe.y, turns: 2, cells: g.disc(foe.x, foe.y, 1), dmg: [hd, hd * 3], el: 'fire', cloud: 'fire', color: '#ff8a2a', cause: `blown up by ${g.def(m).name}`, what: 'A firebomb, about to burst!', hit: 'The firebomb bursts over you!' }, `${name(g, m)} lobs a hissing firebomb. Move!`); return true;
      },
    },
    // Unseen while it is under water and not next to its prey. Its first blow from hiding is heavy.
    waterambush: {
      onTurn(g, m, prm, foe) {
        const under = inLiquid(g, m) && cheb(m, g.p) > 1 && !m.st.fear;
        if (under && !m.sunk) { if (g.sees(m) && m.met) g.say(`${name(g, m)} slips under the water.`, 'warn'); m.sunk = true; }
        else if (!under && m.sunk) { m.sunk = false; m.met = false; m.surge = true; g.say(`${name(g, m)} erupts from the water!`, 'bad'); g.interrupt = true; }
        return false;
      },
      onHurt(g, m) { m.sunk = false; },
    },
    // A look that slows and drains. Break the line of sight to stop it.
    gaze: {
      onTurn(g, m, prm, foe) {
        if (!foe || !g.isPlayer(foe) || !g.sees(m) || cheb(m, foe) < 2 || !ready(g, m, 'gaze', prm.every || 6)) return false;
        g.fx.push({ type: 'bolt', fx: m.x, fy: m.y, x: foe.x, y: foe.y, color: prm.color || '#d58bff', wide: true });
        g.say(`${name(g, m)} fixes you with its stare. Your limbs turn to lead.`, 'bad'); g.afflict(foe, 'slow', 5);
        g.hurt(foe, g.rng.int(2, 4 + g.def(m).hd * 2), prm.el || 'necro', m); return true;
      },
    },
    stalk: {}, // game.js: follows on stairs from further away, a few turns later
    relentless: { onTurn(g, m) { m.tx = g.p.x; m.ty = g.p.y; m.lost = 0; return false; } },
    disguise: {}, // game.js: starts hidden as a chest
    heal: {
      onTurn(g, m, prm) {
        const o = g.lv.mons.find(o => !o.ally && !g.def(o).inert && o.hp < o.max * 0.6 && cheb(o, m) <= 6);
        if (!o || !g.sees(m) || !ready(g, m, 'heal', prm.every || 7)) return false;
        const n = Math.round(o.max * (prm.n || 0.2)); o.hp = Math.min(o.max, o.hp + n); g.num(o, `+${n}`, '#7dff8a'); g.say(`${name(g, m)} mends ${o === m ? 'its own wounds' : g.mname(o)}.`, 'warn'); return true;
      },
    },
    web: {
      onTurn(g, m, prm, foe) {
        if (!foe || !g.isPlayer(foe) || !g.sees(m) || cheb(m, foe) < 2 || g.p.st.root || !ready(g, m, 'web', prm.every || 8)) return false;
        g.fx.push({ type: 'bolt', fx: m.x, fy: m.y, x: foe.x, y: foe.y, color: prm.color || '#eee' }); g.afflict(foe, 'root', prm.turns || 3); g.say(prm.say || `${name(g, m)} throws a web over you. You are stuck!`, 'bad'); return true;
      },
    },
  };

  // ---- traits of the named monsters below floor 10 ----
  const solid = v => v === T.WALL || v === T.PILLAR || v === T.DOOR, inner = (x, y) => x > 1 && y > 1 && x < W - 2 && y < DC.H - 2;
  // One step straight towards a target, through anything that pass() allows.
  function straight(g, m, to, pass) {
    const opts = DIRS.map(([dx, dy]) => [m.x + dx, m.y + dy]).filter(([x, y]) => inner(x, y) && pass(g.tile(x, y)) && !g.monAt(x, y) && (x !== g.p.x || y !== g.p.y));
    const d = ([x, y]) => Math.hypot(x - to.x, y - to.y); return opts.sort((a, b) => d(a) - d(b))[0];
  }
  Object.assign(DC.TRAITS, {
    // Sends part of a spell back at the one who cast it.
    mirror: { onHurt(g, m, prm, dmg, el, src) { if (g.how !== 'spell' || !g.isPlayer(src)) return; g.fx.push({ type: 'bolt', fx: m.x, fy: m.y, x: g.p.x, y: g.p.y, color: '#d8e8ff' }); const n = g.hurt(g.p, Math.max(1, dmg * (prm.share || 0.35)), el, m); g.say(`${name(g, m)} throws your spell back at you for ${n}!`, 'bad'); } },
    // Walks through walls, but always comes out to fight.
    phase: {
      onTurn(g, m, prm, foe) {
        const to = foe || { x: m.tx ?? g.p.x, y: m.ty ?? g.p.y }, inside = !walkable(g.tile(m.x, m.y)); if (!inside && cheb(m, to) <= 1) return false;
        if (!inside && foe && g.sees(m) && g.rng.chance(0.4)) return false; // cast instead
        const s = straight(g, m, to, v => walkable(v) || solid(v)), out = inside && cheb(m, to) <= 2 && straight(g, m, to, v => walkable(v)), n = out || s; if (!n) return false;
        if (g.sees(m)) g.fx.push({ type: 'step', who: m.id, x: m.x, y: m.y }); [m.x, m.y] = n; return true;
      },
      onDeath(g, m) {
        if (walkable(g.tile(m.x, m.y))) return; const d = DC.flood(g.lv.t, g.p.x, g.p.y); let best = -1;
        d.forEach((v, i) => { if (v > 0 && walkable(g.lv.t[i]) && !g.monAt(i % W, (i / W) | 0) && (best < 0 || cheb({ x: i % W, y: (i / W) | 0 }, m) < cheb({ x: best % W, y: (best / W) | 0 }, m))) best = i; });
        if (best >= 0) { m.x = best % W; m.y = (best / W) | 0; }
      },
    },
    // Digs its own way when the open way is long.
    burrow: {
      onTurn(g, m, prm, foe) {
        const to = foe || (m.tx == null ? null : { x: m.tx, y: m.ty }); if (!to || cheb(m, to) <= 1) return false;
        const way = g.flood(to.x, to.y)[idx(m.x, m.y)]; if (way >= 0 && way <= cheb(m, to) * 2) return false;
        const s = straight(g, m, to, v => walkable(v) || v === T.WALL || v === T.PILLAR || v === T.DOOR); if (!s) return false;
        if (!walkable(g.tile(...s))) { g.setTile(...s, T.FLOOR); if (g.vis[idx(...s)] || cheb(m, g.p) < 8) { g.say(`Stone cracks. ${name(g, m)} digs straight towards you!`, 'warn'); g.interrupt = true; } }
        g.step(m, s); g.look(); return true;
      },
    },
    // Turns one of the player's allies.
    charm: {
      onTurn(g, m, prm, foe) {
        const o = foe && g.lv.mons.filter(o => o.ally && cheb(o, m) <= 7 && g.sees(o)).sort((a, b) => b.hp - a.hp)[0]; if (!o || !ready(g, m, 'charm', prm.every || 7)) return false;
        const who = g.mname(o); o.ally = false; o.summoned = true; o.met = true; o.state = 'hunt'; o.ttl = Math.min(o.ttl || 40, 40); g.say(`${name(g, m)} raises one finger, and ${who} turns to face you!`, 'bad'); g.interrupt = true; return true;
      },
    },
    // Faster and faster while the hunt lasts.
    overwind: { onTurn(g, m, prm, foe) { m.wind = Math.min(prm.max || 70, (m.wind || 0) + 1.5); m.energy += m.wind; if (foe && m.wind >= 30 && !m.told) { m.told = true; g.say(`${name(g, m)} ticks faster, and faster.`, 'bad'); } return false; } },
  });

  DC.traitTools = { ready, name, cheb, inLiquid, cap };
})();
