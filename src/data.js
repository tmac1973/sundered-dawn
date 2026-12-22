// All game content: races, backgrounds, skills, items, monsters, spells, gods and dungeon themes.
// Plain scripts share one global, DC, so index.html also works when opened straight from disk.
(() => {
  const DC = (globalThis.DC ??= {});

  DC.SKILLS = {
    fighting: 'Fighting', short: 'Short Blades', long: 'Long Blades', axes: 'Axes', maces: 'Maces',
    staves: 'Staves', bows: 'Bows', unarmed: 'Unarmed', armour: 'Armour', dodging: 'Dodging',
    shields: 'Shields', stealth: 'Stealth', spellcasting: 'Spellcasting', fire: 'Fire Magic',
    ice: 'Ice Magic', necro: 'Necromancy', arcane: 'Arcane Magic',
  };
  DC.SCHOOLS = ['fire', 'ice', 'necro', 'arcane'];

  // apt: skill aptitudes. +4 trains twice as fast, -4 half as fast.
  DC.RACES = {
    human: { name: 'Human', spr: 'player_human', str: 11, dex: 11, int: 11, hp: 1, mp: 1, apt: { all: 1 },
      ability: 'secondwind', blurb: 'Adaptable and stubborn. Learns every skill quickly.', perk: 'All skills train faster.' },
    dwarf: { name: 'Deep Dwarf', spr: 'player_dwarf', str: 14, dex: 8, int: 9, hp: 1.15, mp: 0.8,
      apt: { axes: 3, maces: 3, armour: 4, shields: 2, fighting: 2, stealth: -3, dodging: -2, spellcasting: -2 },
      props: { ac: 2, rP: 1 }, ability: 'stoneskin', blurb: 'Stone in the blood, ale in the beard.', perk: '+2 AC, resists poison.' },
    elf: { name: 'Dusk Elf', spr: 'player_elf', str: 8, dex: 13, int: 15, hp: 0.82, mp: 1.3,
      apt: { spellcasting: 3, fire: 2, ice: 2, necro: 2, arcane: 3, short: 2, bows: 2, dodging: 2, stealth: 2, fighting: -2, maces: -3, armour: -3 },
      ability: 'blink', blurb: 'Frail heirs of a sunless court, steeped in sorcery.', perk: 'Large mana pool, superb caster.' },
    minotaur: { name: 'Minotaur', spr: 'player_minotaur', str: 16, dex: 9, int: 6, hp: 1.2, mp: 0.5,
      apt: { fighting: 3, axes: 3, maces: 3, long: 2, unarmed: 3, armour: 1, spellcasting: -5, fire: -4, ice: -4, necro: -4, arcane: -4, stealth: -2 },
      noSlot: 'helm', headbutt: true, ability: 'charge', blurb: 'Mazes are home. Everyone else is trespassing.', perk: 'Headbutts after attacks. Cannot wear helms.' },
    mycon: { name: 'Mycon', spr: 'player_mycon', str: 10, dex: 8, int: 13, hp: 1.1, mp: 1.1,
      apt: { necro: 4, stealth: 3, unarmed: 1, maces: 1, fire: -4, dodging: -2, bows: -2 },
      props: { regen: 2, rP: 1, rF: -1 }, ability: 'spores', blurb: 'A walking colony with opinions.', perk: 'Regenerates fast, resists poison, burns easily.' },
    ratkin: { name: 'Ratkin', spr: 'player_ratkin', str: 8, dex: 16, int: 11, hp: 0.85, mp: 1,
      apt: { short: 4, stealth: 4, dodging: 4, bows: 2, fighting: -1, armour: -3, axes: -2, long: -1 },
      moveDelay: 80, ability: 'scurry', blurb: 'If you can hear one, it wanted you to.', perk: 'Moves 25% faster than anyone.' },
    revenant: { name: 'Revenant', spr: 'player_revenant', str: 13, dex: 9, int: 12, hp: 1.05, mp: 1,
      apt: { necro: 3, long: 2, armour: 1, dodging: -1, fire: -2 }, undead: true,
      props: { rC: 1, rP: 1, rN: 1, rF: -1 }, ability: 'siphon', blurb: 'Died here once already. Took it personally.',
      perk: 'Resists cold, poison and draining. Weak to fire. Potions heal half.' },
    drakeling: { name: 'Drakeling', spr: 'player_drakeling', str: 13, dex: 10, int: 11, hp: 1.05, mp: 1,
      apt: { fire: 4, unarmed: 2, ice: -4, stealth: -2, fighting: 1 },
      props: { ac: 1, rF: 1, rC: -1 }, ability: 'breath', blurb: 'Not a dragon yet. Do not bring it up.', perk: 'Fire breath, fire resistance, tough scales.' },
  };

  DC.BACKGROUNDS = {
    fighter: { name: 'Fighter', str: 3, dex: 1, int: -1, skills: { fighting: 3, long: 3, armour: 3, shields: 2 },
      gear: ['longsword', 'scalemail', 'buckler'], cons: [['p_heal', 1]], blurb: 'Sword, shield and scale. The dependable choice.' },
    reaver: { name: 'Reaver', str: 4, dex: 1, int: -2, skills: { fighting: 3, axes: 4, armour: 1, dodging: 2 },
      gear: ['waraxe', 'leather'], cons: [['p_might', 1]], god: 'kharos', blurb: 'Cleaves whole rooms in the name of the Red Howl.' },
    acolyte: { name: 'Acolyte', str: 2, dex: 0, int: 1, skills: { fighting: 3, maces: 3, armour: 2, shields: 2 },
      gear: ['mace', 'leather', 'buckler'], cons: [['p_heal', 1]], god: 'lumenna', blurb: 'Candle-bearer with a mace. Kills mend the faithful.' },
    rogue: { name: 'Rogue', str: 0, dex: 4, int: 0, skills: { short: 4, stealth: 4, dodging: 3, fighting: 1 },
      gear: ['dagger', 'leather', 'boots'], cons: [['s_blink', 2]], blurb: 'Stab the sleeping. Avoid the waking.' },
    ranger: { name: 'Ranger', str: 1, dex: 3, int: 0, skills: { bows: 4, dodging: 3, fighting: 2, stealth: 1 },
      gear: ['shortbow', 'leather'], cons: [['s_fear', 1]], blurb: 'Death at eight paces, trouble at one.' },
    monk: { name: 'Monk', str: 2, dex: 3, int: 0, skills: { unarmed: 5, dodging: 4, fighting: 2, stealth: 1 },
      gear: ['robe'], cons: [['p_haste', 1]], blurb: 'Bare fists that only get faster.' },
    pyromancer: { name: 'Pyromancer', str: 0, dex: 1, int: 4, skills: { fire: 4, spellcasting: 3, dodging: 2, staves: 1, fighting: 1 },
      gear: ['quarterstaff', 'robe'], cons: [['p_magic', 1]], blurb: 'Every problem is kindling.' },
    cryomancer: { name: 'Cryomancer', str: 0, dex: 1, int: 4, skills: { ice: 4, spellcasting: 3, dodging: 2, staves: 1, fighting: 1 },
      gear: ['quarterstaff', 'robe'], cons: [['p_magic', 1]], blurb: 'Slow them, chill them, shatter them.' },
    necromancer: { name: 'Necromancer', str: 0, dex: 0, int: 4, skills: { necro: 4, spellcasting: 3, dodging: 1, staves: 1, fighting: 1, stealth: 1 },
      gear: ['dagger', 'robe'], cons: [['p_magic', 1]], blurb: 'Yesterday\'s enemies are today\'s staff.' },
    arcanist: { name: 'Arcanist', str: 0, dex: 1, int: 4, skills: { arcane: 4, spellcasting: 3, dodging: 2, staves: 1, fighting: 1 },
      gear: ['quarterstaff', 'robe'], cons: [['p_magic', 1]], blurb: 'Unerring bolts and convenient absences.' },
  };

  // tier = the depth around which an item starts to appear.
  const W = (name, spr, skill, dmg, delay, hit, tier, extra) => ({ cat: 'weapon', slot: 'weapon', name, spr, skill, dmg, delay, hit, tier, ...extra });
  const A = (name, spr, slot, ac, enc, tier, extra) => ({ cat: 'armour', slot, name, spr, ac, enc, tier, ...extra });
  DC.ITEMS = {
    dagger: W('dagger', 'i_dagger', 'short', 6, 75, 4, 1),
    stiletto: W('moonsilver stiletto', 'i_dagger', 'short', 9, 70, 5, 5, { tint: 'hue-rotate(80deg) brightness(1.15)' }),
    longsword: W('longsword', 'i_sword', 'long', 10, 100, 2, 1),
    sabre: W('duelling sabre', 'i_sword', 'long', 12, 90, 3, 4, { tint: 'hue-rotate(150deg)' }),
    greatsword: W('greatsword', 'i_sword', 'long', 19, 125, 0, 5, { hands: 2, tint: 'hue-rotate(310deg) brightness(.9)' }),
    waraxe: W('war axe', 'i_axe', 'axes', 10, 105, 0, 1),
    broadaxe: W('broad axe', 'i_axe', 'axes', 14, 110, 0, 4, { tint: 'hue-rotate(170deg)' }),
    executioner: W('executioner\'s axe', 'i_axe', 'axes', 21, 135, -2, 6, { hands: 2, tint: 'sepia(.6) hue-rotate(310deg) saturate(1.8)' }),
    mace: W('mace', 'i_mace', 'maces', 11, 110, 1, 1),
    morningstar: W('morningstar', 'i_mace', 'maces', 15, 115, 0, 4, { tint: 'sepia(.7) saturate(1.8)' }),
    greatmace: W('great mace', 'i_mace', 'maces', 22, 140, -2, 6, { hands: 2, tint: 'sepia(.5) hue-rotate(180deg)' }),
    quarterstaff: W('quarterstaff', 'i_staff', 'staves', 9, 105, 2, 1, { hands: 2, props: { power: 5 } }),
    archstaff: W('archmage\'s staff', 'i_staff', 'staves', 13, 105, 2, 5, { hands: 2, props: { power: 18, mp: 5 }, tint: 'hue-rotate(80deg)' }),
    shortbow: W('shortbow', 'i_bow', 'bows', 9, 110, 2, 1, { hands: 2, range: 8 }),
    longbow: W('longbow', 'i_bow', 'bows', 14, 120, 2, 4, { hands: 2, range: 8, tint: 'hue-rotate(60deg)' }),
    arbalest: W('siege arbalest', 'i_bow', 'bows', 23, 150, 4, 7, { hands: 2, range: 8, tint: 'sepia(.6) hue-rotate(180deg)' }),

    robe: A('robe', 'i_robe', 'body', 2, 0, 1),
    leather: A('leather armour', 'i_leather', 'body', 4, 1, 1),
    drakehide: A('drakehide coat', 'i_leather', 'body', 7, 1, 5, { props: { rF: 1 }, tint: 'hue-rotate(320deg) saturate(2)' }),
    scalemail: A('scale mail', 'i_plate', 'body', 6, 3, 2, { tint: 'sepia(.6) brightness(.85)' }),
    plate: A('plate armour', 'i_plate', 'body', 10, 5, 4),
    crystalplate: A('crystal plate', 'i_plate', 'body', 14, 7, 8, { tint: 'sepia(.8) hue-rotate(150deg) saturate(2)' }),
    buckler: A('buckler', 'i_shield', 'shield', 5, 0, 1, { tint: 'sepia(.3)' }),
    kite: A('kite shield', 'i_shield', 'shield', 9, 2, 3, { tint: 'hue-rotate(180deg)' }),
    tower: A('tower shield', 'i_shield', 'shield', 14, 4, 6, { tint: 'grayscale(.8)' }),
    helm: A('helm', 'i_helm', 'helm', 2, 0, 2),
    greathelm: A('great helm', 'i_helm', 'helm', 3, 1, 5, { tint: 'sepia(.7) saturate(1.7)' }),
    boots: A('boots', 'i_boots', 'boots', 1, 0, 1),
    sabatons: A('sabatons', 'i_boots', 'boots', 3, 1, 4, { tint: 'grayscale(.9) brightness(1.2)' }),
    ring: { cat: 'ring', slot: 'ring', name: 'ring', spr: 'i_ring', tier: 1 },

    p_heal: { cat: 'potion', name: 'mending', freq: 34, good: 1, desc: 'Restores a lot of health and cures poison.' },
    p_magic: { cat: 'potion', name: 'magic', freq: 12, good: 1, desc: 'Refills your mana.' },
    p_might: { cat: 'potion', name: 'might', freq: 10, good: 1, desc: '+50% weapon damage for a while.' },
    p_haste: { cat: 'potion', name: 'haste', freq: 10, good: 1, desc: 'Everything you do takes two thirds the time.' },
    p_stone: { cat: 'potion', name: 'stoneskin', freq: 8, good: 1, desc: '+8 AC for a while.' },
    p_brill: { cat: 'potion', name: 'brilliance', freq: 8, good: 1, desc: 'Greatly boosts spell power for a while.' },
    p_xp: { cat: 'potion', name: 'experience', freq: 3, good: 1, desc: 'Grants a full level.' },
    p_conf: { cat: 'potion', name: 'confusion', freq: 7, desc: 'You stagger about. Drink only by accident.' },
    p_pois: { cat: 'potion', name: 'spoiled broth', freq: 7, desc: 'Poisons you.' },

    s_tele: { cat: 'scroll', name: 'teleportation', freq: 22, good: 1, desc: 'Moves you far away on this level.' },
    s_blink: { cat: 'scroll', name: 'blinking', freq: 14, good: 1, desc: 'Hops you a short way out of danger.' },
    s_enchw: { cat: 'scroll', name: 'enchant weapon', freq: 16, good: 1, desc: '+1 to your wielded weapon.' },
    s_encha: { cat: 'scroll', name: 'enchant armour', freq: 16, good: 1, desc: '+1 to a random worn piece of armour.' },
    s_map: { cat: 'scroll', name: 'magic mapping', freq: 12, good: 1, desc: 'Reveals the level.' },
    s_fear: { cat: 'scroll', name: 'fear', freq: 10, good: 1, desc: 'Everything that sees you flees.' },
    s_acq: { cat: 'scroll', name: 'acquirement', freq: 4, good: 1, desc: 'Drops an artifact at your feet.' },
    s_immo: { cat: 'scroll', name: 'immolation', freq: 8, desc: 'Flames erupt all around you.' },
    s_noise: { cat: 'scroll', name: 'noise', freq: 6, desc: 'Wakes the whole level.' },

    tome: { cat: 'tome', name: 'tome', spr: 'i_scroll', desc: 'Reading it teaches you two levels of its school of magic.' },
    gold: { cat: 'gold', name: 'gold', spr: 'i_gold' },
    orb: { cat: 'orb', name: 'the Orb of Sundered Dawn', spr: 'i_orb', desc: 'What you came for.' },
  };
  DC.POTION_LOOKS = [['ruby', 0], ['amber', 40], ['golden', 55], ['emerald', 120], ['teal', 170], ['azure', 205], ['indigo', 245], ['violet', 280], ['rose', 325]];
  DC.SCROLL_SYL = ['zor', 'mek', 'lum', 'ast', 'vri', 'oth', 'kha', 'ness', 'ul', 'phi', 'dra', 'sil', 'gon', 'ey', 'tur', 'bax', 'ith', 'qua'];

  DC.BRANDS = {
    flaming: { name: 'flaming', el: 'fire', desc: '+35% fire damage' }, freezing: { name: 'freezing', el: 'cold', desc: '+35% cold damage, may slow' },
    venom: { name: 'venom', desc: 'poisons' }, vampiric: { name: 'vampiric', desc: 'heals you on hit' },
    storm: { name: 'storms', el: 'elec', desc: 'sometimes shocks for heavy damage' }, holy: { name: 'dawn', el: 'holy', desc: '+75% against undead and demons' },
  };
  DC.PROPS = {
    ac: 'AC', ev: 'EV', str: 'Str', dex: 'Dex', int: 'Int', hp: 'HP', mp: 'MP', slay: 'Slaying', regen: 'Regeneration',
    stealth: 'Stealth', power: 'Spell power', rF: 'Fire resist', rC: 'Cold resist', rP: 'Poison resist', rN: 'Drain resist',
  };
  DC.EGOS = [['of fire resistance', { rF: 1 }], ['of cold resistance', { rC: 1 }], ['of vigour', { hp: 10 }], ['of the fox', { ev: 3 }],
    ['of the magi', { power: 12, mp: 4 }], ['of shadows', { stealth: 6 }], ['of mending', { regen: 2 }], ['of the serpent', { rP: 1 }]];
  DC.RINGS = [['protection', { ac: 3 }, 0], ['evasion', { ev: 4 }, 120], ['the bear', { str: 4 }, 30], ['the cat', { dex: 4 }, 90], ['the owl', { int: 4 }, 220],
    ['embers', { rF: 1, power: 5 }, 345], ['rime', { rC: 1, power: 5 }, 190], ['regeneration', { regen: 3 }, 300], ['the deep well', { mp: 9 }, 250], ['slaying', { slay: 3 }, 10], ['life', { hp: 15 }, 140]];
  DC.ARTNAMES = {
    pre: ['Grief', 'Dawn', 'Widow', 'Ember', 'Hollow', 'Thorn', 'Star', 'Gloom', 'Oath', 'Raven', 'Salt', 'Bone', 'Whisper', 'Iron'],
    post: { weapon: ['bite', 'song', 'reaver', 'fang', 'breaker', 'kiss', 'edge', 'reckoning'], armour: ['ward', 'shroud', 'mantle', 'bulwark', 'hide', 'vigil'], ring: ['loop', 'promise', 'eye', 'whorl', 'debt'] },
  };

  DC.SPELLS = {
    flamedart: { name: 'Flame Dart', school: 'fire', tier: 0, mp: 1, target: 'bolt', el: 'fire', dice: 2, die: p => 3 + p / 7, desc: 'A quick bolt of fire.' },
    ignite: { name: 'Ring of Cinders', school: 'fire', tier: 1, mp: 3, target: 'self', el: 'fire', desc: 'Burns everything adjacent and leaves flames.' },
    fireball: { name: 'Fireball', school: 'fire', tier: 2, mp: 5, target: 'ball', rad: 1, el: 'fire', dice: 3, die: p => 4 + p / 6, desc: 'Explodes on impact. Mind your own feet.' },
    firestorm: { name: 'Firestorm', school: 'fire', tier: 3, mp: 9, target: 'ball', rad: 2, el: 'fire', dice: 4, die: p => 5 + p / 5, cloud: 'fire', desc: 'A great blast that leaves the ground burning.' },
    frostshard: { name: 'Frost Shard', school: 'ice', tier: 0, mp: 1, target: 'bolt', el: 'cold', dice: 2, die: p => 3 + p / 8, slow: 3, desc: 'A shard of ice that may slow.' },
    icearmour: { name: 'Rime Mail', school: 'ice', tier: 1, mp: 3, target: 'self', desc: 'Encases you in ice for bonus AC.' },
    freezecloud: { name: 'Freezing Cloud', school: 'ice', tier: 2, mp: 5, target: 'ball', rad: 1, el: 'cold', dice: 1, die: p => 4 + p / 6, cloud: 'cold', desc: 'Leaves a lingering killing fog.' },
    glaciate: { name: 'Glaciate', school: 'ice', tier: 3, mp: 9, target: 'ball', rad: 2, el: 'cold', dice: 4, die: p => 4 + p / 5, slow: 6, desc: 'Shatters and slows everything in a wide burst.' },
    drainlife: { name: 'Siphon', school: 'necro', tier: 0, mp: 2, target: 'bolt', el: 'necro', dice: 2, die: p => 3 + p / 8, leech: 0.4, desc: 'Drains life and gives you some of it.' },
    raise: { name: 'Raise Dead', school: 'necro', tier: 1, mp: 3, target: 'self', desc: 'Corpses in view rise and fight for you.' },
    terror: { name: 'Terror', school: 'necro', tier: 2, mp: 5, target: 'self', desc: 'Everything in view flees or freezes.' },
    bonenova: { name: 'Harvest', school: 'necro', tier: 3, mp: 9, target: 'self', el: 'necro', desc: 'Rips the life from everything in view.' },
    missile: { name: 'Magic Missile', school: 'arcane', tier: 0, mp: 1, target: 'bolt', el: 'arcane', dice: 2, die: p => 2 + p / 8, sure: true, desc: 'Never misses. Nothing resists it.' },
    blink: { name: 'Blink', school: 'arcane', tier: 1, mp: 3, target: 'self', desc: 'Hop a short way, away from enemies.' },
    chain: { name: 'Chain Lightning', school: 'arcane', tier: 2, mp: 5, target: 'bolt', el: 'elec', dice: 3, die: p => 3 + p / 6, chain: 3, desc: 'Leaps between nearby enemies.' },
    orbspell: { name: 'Unmaking', school: 'arcane', tier: 3, mp: 8, target: 'beam', el: 'arcane', dice: 5, die: p => 4 + p / 5, desc: 'A beam that passes through everything in line.' },
  };
  DC.TIER_SKILL = [1, 4, 7, 11]; // school skill needed to know each tier of spell

  DC.ABILITIES = {
    secondwind: { name: 'Second Wind', cd: 350, desc: 'Recover 40% of your health.' },
    stoneskin: { name: 'Stoneskin', cd: 200, desc: '+8 AC for 15 turns.' },
    blink: { name: 'Duskstep', cd: 90, desc: 'Blink a short distance away from enemies.' },
    charge: { name: 'Bull Rush', cd: 60, target: 'bolt', desc: 'Charge at an enemy in view and strike it for double damage.' },
    spores: { name: 'Spore Burst', cd: 120, desc: 'Confuses everything within 2 tiles.' },
    scurry: { name: 'Scurry', cd: 160, desc: 'Haste for 10 turns.' },
    siphon: { name: 'Grave Hunger', cd: 140, desc: 'Drain every adjacent enemy and heal by the damage.' },
    breath: { name: 'Fire Breath', cd: 70, target: 'beam', desc: 'A beam of fire that burns everything in line.' },
    god: { name: 'Invoke god', cd: 0, desc: '' },
  };

  DC.GODS = {
    kharos: { name: 'Kharos, the Red Howl', tint: 'sepia(1) hue-rotate(310deg) saturate(3)', suits: 'Anyone who fights with weapons or fists.', passive: 'Your weapon damage grows with piety, up to +20%.', power: 'Berserk', desc: 'Might (+50% weapon damage) and haste for 12 turns.' },
    lumenna: { name: 'Lumenna, the Candle Mother', tint: 'sepia(.6) saturate(1.8)', suits: 'Front-line fighters, and anyone facing the undead.', passive: 'Kills heal you, more for tougher foes.', power: 'Kindle', desc: 'Heals half your health, cures you, and sears undead in view.' },
    nyxoth: { name: 'Nyx-Oth, the Hollow Choir', tint: 'sepia(1) hue-rotate(220deg) saturate(2)', suits: 'Spellcasters, and anyone who fights alone.', passive: 'Kills restore mana.', power: 'Sing the Hollow', desc: 'Calls three wraiths to fight for you for 30 turns.' },
    zimbel: { name: 'Zimbel, the Gilded Fool', tint: 'sepia(1) hue-rotate(60deg) saturate(2.5)', suits: 'Gamblers and treasure hunters.', passive: 'Monsters you kill drop treasure more than twice as often.', power: 'Roll the Bones', desc: 'Rolls a die: a full heal, might and haste, stunned enemies or a fine item. One roll in six confuses you instead.' },
  };

  // Resistances: 1 halves damage, 2 is immune, -1 takes half again.
  const M = (name, spr, hd, hp, ac, ev, dmg, depth, extra) => ({ name, spr, hd, hp, ac, ev, dmg, speed: 100, depth, freq: 10, ...extra });
  const UND = { undead: true, res: { pois: 2, cold: 1, necro: 2, holy: -1 } };
  DC.MONSTERS = {
    rat: M('sewer rat', 'm_rat', 1, 6, 0, 8, 4, [1, 3], { speed: 110, group: 2, corpse: true }),
    bat: M('cave bat', 'm_bat', 1, 5, 0, 14, 3, [1, 4], { speed: 160, fly: true, erratic: 0.35, corpse: true }),
    goblin: M('goblin', 'm_goblin', 1, 9, 1, 9, 6, [1, 4], { freq: 14, coward: true, corpse: true }),
    archer: M('goblin archer', 'm_goblin_archer', 2, 9, 1, 10, 5, [2, 5], { ranged: { dmg: 5, name: 'arrow', color: '#e8d9a0' }, corpse: true }),
    slime: M('gloom slime', 'm_slime', 2, 18, 0, 4, 6, [2, 5], { speed: 75, split: true, res: { pois: 2, elec: -1 } }),
    skeleton: M('skeleton', 'm_skeleton', 3, 18, 4, 8, 9, [3, 6], { ...UND, freq: 12 }),
    spider: M('green spider', 'm_spider', 3, 15, 2, 13, 6, [3, 6], { speed: 125, poison: 4, corpse: true, res: { pois: 1 } }),
    orc: M('orc warrior', 'm_orc', 4, 26, 5, 8, 13, [3, 7], { freq: 13, group: 2, corpse: true }),
    shaman: M('orc shaman', 'm_shaman', 4, 19, 2, 9, 7, [4, 7], { spells: ['firebolt', 'mend'], corpse: true }),
    mimic: M('mimic', 'm_mimic', 5, 34, 6, 5, 15, [3, 9], { freq: 0, disguise: true }),
    magmaslime: M('magma slime', 'm_slime', 6, 38, 2, 4, 14, [6, 9], { speed: 75, split: true, tint: 'hue-rotate(215deg) saturate(2.4)', res: { fire: 2, cold: -1, pois: 2 }, el: 'fire' }),
    wraith: M('wraith', 'm_wraith', 6, 30, 5, 13, 13, [5, 8], { ...UND, fly: true, drain: true }),
    ogre: M('ogre', 'm_ogre', 6, 50, 3, 6, 23, [5, 8], { corpse: true }),
    broodspider: M('widow spider', 'm_spider', 7, 34, 4, 15, 13, [6, 9], { speed: 130, poison: 7, tint: 'hue-rotate(230deg) brightness(.8)', corpse: true, res: { pois: 2 } }),
    necromancer: M('necromancer', 'm_necromancer', 7, 34, 3, 11, 9, [6, 9], { spells: ['drainbolt', 'summonbones', 'blink'], corpse: true }),
    frostwraith: M('rime wraith', 'm_wraith', 8, 40, 6, 14, 15, [7, 10], { ...UND, fly: true, tint: 'hue-rotate(320deg) brightness(1.2) saturate(1.6)', spells: ['frostbolt'], el: 'cold', res: { pois: 2, cold: 2, necro: 2, fire: -1, holy: -1 } }),
    golem: M('crystal golem', 'm_golem', 8, 62, 12, 3, 23, [7, 10], { speed: 80, res: { pois: 2, elec: 1, fire: 1, cold: 1, necro: 2 } }),
    salamander: M('salamander', 'm_salamander', 8, 48, 6, 11, 19, [7, 10], { spells: ['firebolt'], el: 'fire', res: { fire: 2, cold: -1 } }),
    troll: M('bog troll', 'm_ogre', 9, 70, 4, 8, 28, [8, 10], { regen: 3, tint: 'hue-rotate(70deg) saturate(1.3) brightness(.85)', corpse: true, res: { fire: -1 } }),
    deathknight: M('death knight', 'm_skeleton', 10, 62, 11, 11, 25, [8, 10], { ...UND, tint: 'sepia(.7) hue-rotate(180deg) brightness(.8) saturate(2)', spells: ['drainbolt'], drain: true }),
    demon: M('pit demon', 'm_demon', 10, 64, 8, 13, 24, [8, 10], { fly: true, demon: true, spells: ['firebolt', 'blink'], res: { fire: 2, holy: -1, necro: 1 } }),

    // Named foes: at most one each per game, always carrying good loot.
    grubnak: M('Grubnak, Goblin King', 'm_goblin', 4, 30, 4, 10, 10, [2, 3], { unique: true, escort: 'goblin', escorts: 3, tint: 'sepia(.5) saturate(2.2)', scale: 1.25, corpse: true }),
    silk: M('Mother Silk', 'm_spider', 6, 48, 4, 14, 11, [4, 5], { unique: true, poison: 6, escort: 'spider', escorts: 2, tint: 'hue-rotate(180deg) saturate(1.6)', scale: 1.3, corpse: true }),
    ozma: M('Ozma the Emberwitch', 'm_shaman', 8, 58, 5, 12, 13, [6, 7], { unique: true, spells: ['firebolt', 'blink', 'mend'], escort: 'orc', escorts: 3, tint: 'hue-rotate(300deg) saturate(2)', scale: 1.2, corpse: true, res: { fire: 2 } }),
    hodge: M('Hodge, Twice-Fed', 'm_ogre', 10, 95, 7, 7, 30, [8, 9], { unique: true, escort: 'ogre', escorts: 2, tint: 'hue-rotate(300deg)', scale: 1.35, corpse: true }),
    lich: M('Vorthas, the Lich King', 'm_boss', 15, 210, 11, 13, 28, [10, 10], { unique: true, boss: true, scale: 1.9, traits: { lichking: {} }, ...UND, drain: true, res: { pois: 2, cold: 2, necro: 2, holy: -1, elec: 1 } }),
    phylactery: M('phylactery', 'i_orb', 10, 45, 5, 0, 0, [10, 10], { freq: 0, inert: true, tint: 'hue-rotate(200deg) brightness(.8) saturate(2)', res: { pois: 2, necro: 2 } }),
    zombie: M('risen servant', 'm_skeleton', 3, 20, 3, 7, 8, [99, 99], { ...UND, freq: 0, tint: 'sepia(1) hue-rotate(70deg) saturate(2)' }),
  };
  DC.MSPELLS = {
    firebolt: { dmg: 2.0, el: 'fire', name: 'a bolt of fire', color: '#ff8a2a' }, frostbolt: { dmg: 1.8, el: 'cold', name: 'a shard of rime', color: '#9fe4ff', slow: 3 },
    drainbolt: { dmg: 1.8, el: 'necro', name: 'a draining ray', color: '#a86bff' }, mend: {}, summonbones: {}, blink: {},
  };

  DC.THEMES = [
    { id: 'cellars', name: 'The Forgotten Cellars', levels: [1, 2], gens: ['rooms', 'halls', 'maze', 'blocks'], liquid: 'water', wall: 'brick', floor: 'flag', pal: { wall: [92, 84, 80], top: [58, 52, 52], floor: [116, 108, 98], accent: [122, 140, 88] }, light: '255,214,150', deco: ['moss', 'crack', 'bones'] },
    { id: 'warrens', name: 'The Fungal Warrens', levels: [3, 4], gens: ['cave', 'mixed', 'forest', 'river'], liquid: 'water', wall: 'rock', floor: 'earth', pal: { wall: [84, 74, 58], top: [50, 44, 36], floor: [112, 102, 78], accent: [92, 170, 150] }, light: '190,255,210', deco: ['shroom', 'moss', 'pebble'] },
    { id: 'crypts', name: 'The Drowned Crypts', levels: [5, 6], gens: ['halls', 'ring', 'islands', 'greathall'], liquid: 'water', wall: 'block', floor: 'slab', pal: { wall: [70, 88, 96], top: [42, 54, 62], floor: [104, 118, 118], accent: [90, 160, 150] }, light: '170,220,255', deco: ['bones', 'crack', 'moss'] },
    { id: 'forge', name: 'The Emberforge', levels: [7, 8], gens: ['mixed', 'cave', 'river', 'shards'], liquid: 'lava', wall: 'rock', floor: 'plate', pal: { wall: [94, 58, 48], top: [56, 34, 30], floor: [118, 100, 92], accent: [230, 120, 50] }, light: '255,180,120', deco: ['ember', 'crack', 'pebble'] },
    { id: 'palace', name: 'The Obsidian Palace', levels: [9, 10], gens: ['greathall', 'ring', 'halls'], liquid: 'lava', wall: 'block', floor: 'tile', pal: { wall: [72, 56, 96], top: [40, 30, 56], floor: [112, 102, 126], accent: [190, 90, 200] }, light: '220,180,255', deco: ['bones', 'rune', 'crack'] },
  ];
  // A place is one floor of one branch, written 'branch:floor'. danger is what sets monsters and loot there.
  DC.PLACES = { main: { name: 'the dungeon', floors: 10, theme: n => DC.THEMES.find(t => t.levels?.includes(n)), danger: (plan, n) => n } };
  DC.splitPlace = place => { const [branch, n] = place.split(':'); return [branch, +n]; };
  DC.themeFor = place => { const [b, n] = DC.splitPlace(place); return DC.PLACES[b].theme(n); };
  DC.dangerOf = (plan, place) => { const [b, n] = DC.splitPlace(place); return DC.PLACES[b].danger(plan, n); };
  DC.isThrone = place => place === 'main:10';
  DC.dangerCap = place => 10; // out-of-depth monsters go no deeper than this. Never raise it for floors 1-10.
  DC.placeName = place => { const [b, n] = DC.splitPlace(place); return b === 'main' ? `floor ${n}` : `floor ${n} of ${DC.PLACES[b].name}`; };
})();
