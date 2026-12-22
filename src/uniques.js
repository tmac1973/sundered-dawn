// Named monsters. Each game meets only some of them: see pickUniques.
(() => {
  const DC = globalThis.DC, M = DC.MONSTERS;
  // Stats come from the danger of the floor (statsFor), unless an entry gives its own.
  const ROLES = { swarmfast: { hp: 0.6, dmg: 0.8, speed: 130, ev: 3 }, swarm: { hp: 0.4, dmg: 0.6 }, fast: { hp: 0.7, dmg: 0.8, speed: 130, ev: 3 }, brute: { hp: 1.5, dmg: 1.3, ev: -4, speed: 90 }, caster: { hp: 0.7, dmg: 0.5 }, guard: { ac: 5, speed: 90 } };
  DC.statsFor = (rank, D, role) => {
    const r = ROLES[role] || {}, hd = rank === 'fair' ? D + 2 : rank === 'lethal' ? D + 4 : rank === 'guardian' ? D + 3 : D;
    const [hp, ac, dmg] = rank === 'fair' ? [7.5 * hd, 3 + hd / 2, 4 + 1.6 * hd] : rank === 'lethal' ? [9 * hd, 4 + hd / 2, 6 + 1.8 * hd] : rank === 'guardian' ? [300 * (1 + 0.08 * (D - 14)), 12, 28 * (1 + 0.06 * (D - 14))] : [6.5 * D, 4 + D / 2, 10 + D];
    return { hd, hp: Math.round(hp * (r.hp || 1)), ac: Math.round(ac + (r.ac || 0)), ev: (rank === 'guardian' ? 12 : 11) + (r.ev || 0), dmg: Math.round(dmg * (r.dmg || 1)), speed: r.speed || 100 };
  };
  const cache = {};
  // The numbers of a monster whose strength follows the floor it was placed on.
  // ahd: the hit dice of a summoned ally, which follow its summoner instead.
  DC.defAt = (k, D, ahd) => {
    if (ahd) return (cache[`${k}+${ahd}`] ??= (() => { const r = ROLES[M[k].role] || {}; return { ...M[k], hd: ahd, hp: Math.round(6 * ahd * (r.hp || 1)), ac: 2 + (ahd >> 1), ev: 9 + (ahd >> 2) + (r.ev || 0), dmg: Math.round((4 + 1.6 * ahd) * (r.dmg || 1)), speed: r.speed || 100 }; })());
    const d = M[k]; return !d.rank || !D ? d : (cache[`${k}|${D}`] ??= { ...d, ...DC.statsFor(d.rank, D, d.role), ...d.own });
  };
  // rank: normal, fair, lethal or guardian. own: numbers that replace the table.
  DC.addMonster = (k, name, spr, rank, D, role, extra = {}) => {
    M[k] = { name, spr, freq: 10, depth: [D, D], rank, role, ...DC.statsFor(rank, D, role), ...extra.own, ...extra };
  };
  const unique = (k, name, zone, range, rank, role, traits, lines, extra = {}) =>
    DC.addMonster(k, name, 'u_' + k, rank, Math.floor((range[0] + range[1]) / 2), role, { unique: true, zone, depth: range, lethal: rank === 'lethal', traits, lines, freq: 0, scale: 1.15, ...extra });
  const UND = { undead: true, res: { pois: 2, cold: 1, necro: 2, holy: -1 } };

  // The first four are older than this list and keep their own numbers.
  for (const [k, lines] of Object.entries({
    grubnak: ['Kneel! Or fall down. Same thing.', 'Not the crown! Not the crown!', 'Long... live... me.'],
    silk: ['Hush now. Mother has you.', 'My children will finish this.', 'Who will... feed them...'],
    ozma: ['Oh good. Kindling.', 'Burn, you wretched little candle!', 'I only wanted... to be warm.'],
    hodge: ['Hodge ate. Hodge eat again.', 'Food should not hit back!', 'Hodge... full.'],
  })) Object.assign(M[k], { zone: 'main', lines, freq: 0 });

  unique('pip', 'Pip Quickfinger', 'main', [1, 3], 'fair', 'fast', { steal: {} }, ['Mind your pockets, friend.', 'Keep it! Keep it! It was ugly anyway!', 'Should have... stuck to... cheese.'], { corpse: true });
  unique('snagtooth', 'Old Snagtooth', 'main', [1, 2], 'fair', null, { callkin: { k: 'rat', n: 1, every: 20, max: 3, say: 'Old Snagtooth shrieks, and the walls answer!' } }, null, { corpse: true, speed: 110, own: { speed: 110 } });
  unique('candle', 'Brother Candle', 'main', [2, 4], 'fair', 'caster', { heal: { n: 0.25 } }, ['The dark is a mercy. Let me show you.', 'You are blowing me out!', 'Ah. There it is. The dark.'], { spells: ['firebolt'], corpse: true, res: { fire: 1 } });
  unique('sable', 'Sable the Duellist', 'main', [3, 5], 'fair', 'fast', { riposte: {} }, ['En garde. Oh, do try to keep up.', 'First blood to you. Only the first.', 'Well... fenced.'], { corpse: true });
  unique('marrowanne', 'Marrow-Anne', 'main', [4, 6], 'fair', 'caster', { raise: { n: 2 } }, ['Such good bones. Are you using them?', 'Up, my darlings! Up!', 'Bury me... deep. Please.'], { spells: ['drainbolt'], corpse: true });
  unique('moth', 'The Twice-Born Moth', 'main', [4, 6], 'fair', 'fast', { splitdeath: { rebirth: true, say: 'The Twice-Born Moth splits down the middle, and a new one climbs out!' } }, null, { fly: true, erratic: 0.2, res: { fire: -1 } });
  unique('kettle', 'Kettle', 'main', [5, 7], 'fair', 'caster', { firebomb: {} }, ['Boom? Boom!', 'Too close! Too close! No boom!', 'Boom...'], { corpse: true, res: { fire: 1 } });
  unique('bride', 'The Drowned Bride', 'main', [5, 6], 'fair', null, { waterambush: {} }, ['You are late. The water is cold.', 'You promised. You promised!', 'At last... dry land.'], { ...UND, swim: true, drain: true });
  unique('harrow', 'Widow Harrow', 'main', [5, 7], 'fair', null, { web: {} }, ['Another husband. How nice.', 'You will not leave me too!', 'Eight times... a widow.'], { poison: 6, res: { pois: 2 } });
  unique('ruska', 'Captain Ruska', 'main', [5, 8], 'fair', null, { rally: {} }, ['Form up! One target, one funeral!', 'Hold the line, you dogs!', 'Dismissed...'], { escort: 'orc', escorts: 4, corpse: true });
  unique('cobb', 'Cobb the Patient', 'main', [7, 9], 'fair', 'guard', { disguise: {} }, ['Forty years I sat there. Worth it.', 'I can wait this out too.', 'Now I will sit... for good.'], { disguise: true, res: { pois: 2, elec: 1, cold: 1 } });
  unique('hunger', 'The Slow Hunger', 'main', [2, 5], 'lethal', 'brute', { relentless: {} }, null, { ...UND, own: { speed: 60 } });
  unique('tollkeeper', 'The Toll-Keeper', 'main', [3, 6], 'lethal', 'brute', { knockback: { n: 3 } }, ['Toll is due. Toll is always due.', 'You break my gate, I break you!', 'Paid... in full.'], { corpse: true });
  unique('huntsman', 'The Pale Huntsman', 'main', [3, 7], 'lethal', 'fast', { stalk: {} }, ['Run. It is better when you run.', 'Good. You have teeth.', 'A fair... hunt.'], { ranged: { dmg: 4, name: 'bone arrow', color: '#f2f2ff' }, own: { speed: 110 }, res: { cold: 1 } });
  unique('osk', 'Nine-Eyed Osk', 'main', [6, 8], 'lethal', 'caster', { gaze: { every: 5 } }, null, { fly: true, spells: ['drainbolt', 'frostbolt'], own: { speed: 80 } });
  unique('aldous', 'Sir Aldous the Late', 'main', [6, 8], 'lethal', 'guard', { riposte: { p: 0.8 } }, ['I am late. So, shortly, are you.', 'My oath outlives my flesh.', 'Relieved... of duty.'], { ...UND, drain: true });

  // Allies that are only ever summoned.
  const ally = (k, name, spr, role, extra) => (M[k] = { name, spr, role, hd: 3, hp: 20, ac: 3, ev: 10, dmg: 10, speed: 100, depth: [0, 0], freq: 0, ...extra });
  ally('warden', 'warden beast', 'm_warden', 'guard', { scale: 1.25 });
  ally('warbear', 'warbear', 'm_warbear', null, { scale: 1.15 });
  ally('whelp', 'whelp', 'm_whelp', null, { scale: 0.85 });
  ally('blade', 'spectral blade', 'm_blade', 'swarmfast', { fly: true });
  ally('avatar', 'avatar', 'm_avatar', 'brute', { scale: 1.4 });
  ally('wolf', 'pack wolf', 'm_wolf', 'fast');

  // Chooses who is in this run and where. Depends only on the seed.
  DC.pickUniques = seed => {
    const R = new DC.Rng(DC.hashSeed(seed, 'uniques')), out = {};
    const choose = (zone, n, maxLethal, places) => {
      let lethal = 0; const used = new Set();
      for (const k of R.shuffle(Object.keys(M).filter(k => M[k].unique && M[k].zone === zone))) {
        if (n <= 0) break; if (M[k].lethal && lethal >= maxLethal) continue;
        const free = places(M[k]).filter(p => !used.has(p)); if (!free.length) continue;
        const at = R.pick(free); out[k] = at; used.add(at); n--; if (M[k].lethal) lethal++;
      }
    };
    choose('main', R.int(5, 7), R.chance(0.35) ? 2 : 1, d => Array.from({ length: d.depth[1] - d.depth[0] + 1 }, (_, i) => `main:${d.depth[0] + i}`));
    return out;
  };
})();
