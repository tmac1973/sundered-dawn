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

  // ---- named monsters of the Deep and of the branches ----
  const far = [11, 14], spot = [1, 2];
  unique('lamplighter', 'The Lamplighter', 'deep', far, 'fair', 'caster', { gaze: { el: 'fire', color: '#ffd24a' } }, ['One lamp left to light. Hold still.', 'You are guttering, friend. So am I.', 'Who will do... the rounds...'], { spells: ['firebolt'], res: { fire: 1 } });
  unique('hesper', 'Hesper Unborn', 'deep', far, 'fair', 'caster', { phase: {} }, ['Is this what a floor is?', 'I had not started yet! I had not started!', 'Oh. That was all of it?'], { ...UND, spells: ['drainbolt'], drain: true });
  unique('cartographer', 'The Cartographer', 'deep', far, 'fair', null, { relentless: {}, callkin: { k: 'shardhound', n: 2, max: 4, every: 20, say: 'The Cartographer marks you on the map, and something reads it.' } }, ['You are here. See? I drew you.', 'You are off the edge now!', 'Unmapped... at last.'], { corpse: true });
  unique('vey', 'Two-Shadow Vey', 'deep', far, 'fair', 'fast', { mirror: {} }, ['One of us is behind you.', 'Wrong one.', 'Both... of us...'], { corpse: true });
  unique('shardmother', 'Mother of Shards', 'deep', far, 'fair', 'brute', { splitdeath: { k: 'shardhound', n: 3 } }, null, { res: { pois: 2, elec: 1 } });
  unique('unlit', 'The Unlit Saint', 'deep', far, 'lethal', 'caster', { silence: { free: true, every: 9 }, dim: {} }, ['Hush. The light is asleep. Leave it so.', 'I prayed for this dark. Every day, I prayed.', 'Is that... morning?'], { spells: ['drainbolt'], drain: true, res: { pois: 2, necro: 2 } });
  unique('regret', 'Vorthas\'s Regret', 'deep', far, 'lethal', 'brute', { relentless: {} }, ['He made me carry it, so he could sit.', 'Heavier. You make it heavier.', 'Put it... down... now.'], { ...UND, own: { speed: 80 }, scale: 1.35 });

  const at = (zone, k, name, rank, role, traits, lines, extra = {}) => unique(k, name, zone, spot, rank, role, traits, lines, { branch: zone, ...extra });
  at('hive', 'honeycomb', 'Brother Honeycomb', 'fair', 'caster', { heal: { n: 0.25 } }, ['They let me stay. They will let you stay.', 'Sisters! He is spilling me!', 'So sweet. So... quiet.'], { ranged: { dmg: 4, name: 'gob of venom', color: '#a8e05a', poison: 4 }, res: { pois: 2 } });
  at('hive', 'splitdrone', 'The Split Drone', 'fair', null, { splitdeath: { rebirth: true, k: 'drone', n: 2, say: 'The Split Drone comes apart at the seam, and the other half gets up!' } }, null, { fly: true, poison: 4, res: { pois: 1 } });
  at('hive', 'vesperine', 'Vesperine', 'lethal', 'fast', { stalk: {} }, ['The queen asked for something fresh.', 'Good! Fight! It keeps the blood warm.', 'Tell her... I was fastest.'], { fly: true, poison: 6, res: { pois: 2 } });
  at('rime', 'yrsa', 'Yrsa Coldhands', 'fair', 'brute', { knockback: { n: 3 } }, ['Shake my hand, stranger.', 'Ha! That one I felt!', 'Warm... finally warm.'], { el: 'cold', corpse: true, res: { cold: 2, fire: -1 } });
  at('rime', 'glasshart', 'The Glass Hart', 'fair', 'fast', { mirror: {}, charge: { say: 'lowers its antlers of ice and charges' } }, null, { res: { cold: 2, fire: -1 } });
  at('rime', 'icething', 'The Thing in the Ice', 'lethal', 'guard', { burrow: {} }, null, { el: 'cold', scale: 1.35, res: { cold: 2, pois: 1 } });
  at('temple', 'bilge', 'Captain Bilge', 'fair', 'guard', { rally: {} }, ['All hands! All dead hands!', 'We have been sunk before, lads!', 'Down... with the ship.'], { ...UND, swim: true, escort: 'drowned', escorts: 3 });
  at('temple', 'undertow', 'Sister Undertow', 'fair', 'caster', { waterambush: {} }, ['Kneel at the edge, child. Closer.', 'The water forgives. I do not!', 'Under... and under...'], { swim: true, spells: ['waterbolt'], res: { cold: 1 } });
  at('temple', 'bell', 'The Bell Below', 'lethal', 'caster', { silence: { free: true, every: 8, turns: 5 } }, null, { swim: true, spells: ['waterbolt'], own: { speed: 70 }, res: { pois: 2, elec: 1, cold: 1 } });
  at('clock', 'marten', 'Tick-Tock Marten', 'fair', 'fast', { steal: {} }, ['Tick. Yours. Tock. Mine.', 'Hey! That spring was important!', 'Tick...'], { res: { pois: 2, elec: -1 } });
  at('clock', 'unitnine', 'Unit Nine', 'fair', 'guard', { riposte: { p: 0.75 } }, ['Intruder. Please miss me.', 'Damage noted. Damage noted. Damage noted.', 'Request... relief... unit.'], { res: { pois: 2, necro: 2, elec: -1 } });
  at('clock', 'overwound', 'The Overwound', 'lethal', null, { relentless: {}, overwind: {} }, null, { own: { speed: 70 }, res: { pois: 2, necro: 2, elec: -1 } });
  at('garden', 'holm', 'Digger Holm', 'fair', 'brute', { burrow: {}, dig: { every: 14 } }, ['Got your measurements already, I have.', 'Mind the edges! I just cut those!', 'Deeper... than I like.'], { corpse: true });
  at('garden', 'ossia', 'Lady Ossia', 'fair', 'caster', { raise: { n: 3 } }, ['A guest! Someone find him a chair. And a coffin.', 'My guests will see you out!', 'How rude... how very...'], { ...UND, spells: ['drainbolt'] });
  at('garden', 'choirmaster', 'The Choirmaster', 'lethal', 'caster', { charm: {}, raise: { n: 2, every: 9 } }, ['From the top. And this time, with feeling.', 'You are flat. I will fix that.', 'And... rest.'], { ...UND, spells: ['drainbolt'], drain: true });
  at('fae', 'puck', 'Puck-of-the-Pins', 'fair', 'fast', { steal: { p: 0.6 } }, ['Pins and pennies, pins and pennies! Yours!', 'Ow! No fair! I was cheating!', 'You win... keep the pins.'], { corpse: true });
  at('fae', 'greenteeth', 'Greenteeth', 'fair', null, { waterambush: {}, grab: {} }, ['Come and see the pretty weeds.', 'It bites! The little fish bites!', 'Cold... so cold up here.'], { swim: true, poison: 5, corpse: true });
  at('fae', 'lasthound', 'The Hunt\'s Last Hound', 'lethal', 'fast', { stalk: {}, relentless: {} }, null, { scale: 1.3, own: { speed: 115 }, res: { cold: 1 } });

  // Allies that are only ever summoned.
  const ally = (k, name, spr, role, extra) => (M[k] = { name, spr, role, hd: 3, hp: 20, ac: 3, ev: 10, dmg: 10, speed: 100, depth: [0, 0], freq: 0, ...extra });
  ally('warden', 'warden beast', 'm_warden', 'guard', { scale: 1.25 });
  ally('warbear', 'warbear', 'm_warbear', null, { scale: 1.15 });
  ally('whelp', 'whelp', 'm_whelp', null, { scale: 0.85 });
  ally('blade', 'spectral blade', 'm_blade', 'swarmfast', { fly: true });
  ally('avatar', 'avatar', 'm_avatar', 'brute', { scale: 1.4 });
  ally('wolf', 'pack wolf', 'm_wolf', 'fast');

  // Chooses who is in this run and where. Depends only on the seed.
  DC.pickUniques = (seed, branches = []) => {
    const R = new DC.Rng(DC.hashSeed(seed, 'uniques')), out = {};
    let lethal = 0;
    const choose = (zone, n, maxLethal, places) => {
      lethal = 0; const used = new Set();
      for (const k of R.shuffle(Object.keys(M).filter(k => M[k].unique && M[k].zone === zone))) {
        if (n <= 0) break; if (M[k].lethal && lethal >= maxLethal) continue;
        const free = places(M[k]).filter(p => !used.has(p)); if (!free.length) continue;
        const at = R.pick(free); out[k] = at; used.add(at); n--; if (M[k].lethal) lethal++;
      }
    };
    choose('main', R.int(5, 7), R.chance(0.35) ? 2 : 1, d => Array.from({ length: d.depth[1] - d.depth[0] + 1 }, (_, i) => `main:${d.depth[0] + i}`));
    // Below floor 10: two or three in the Deep, and one in each branch. At most one of the Deep and two of the branches are deadly.
    choose('deep', R.int(2, 3), 1, () => [11, 12, 13, 14].map(n => `main:${n}`));
    let deadly = 2; for (const { id } of branches) { choose(id, 1, deadly > 0 ? 1 : 0, () => [`${id}:1`, `${id}:2`]); deadly -= lethal; }
    return out;
  };
})();
