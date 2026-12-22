// The gods. Each has a passive, a small power (25 piety), a large power (70 needed, 50 spent), one like and one dislike.
//   small, large (g, p)      the powers; return false to refuse without spending anything
//   kill(g, m, d, how, src)  multiplies the piety of a kill. how: melee, stab, shot, spell or other
(() => {
  const DC = globalThis.DC, cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  const ELEM = ['fire', 'cold', 'elec'], hour = (g, k, n) => { g.p.st[k] = Math.max(g.p.st[k] || 0, n); };
  const burst = (g, rad, color) => g.fx.push({ type: 'burst', x: g.p.x, y: g.p.y, rad, color });
  const bones = [
    g => { g.heal(g.maxHp()); g.say('The bones show a cup. You are whole.', 'good'); },
    g => { g.afflict(g.p, 'haste', 20); g.afflict(g.p, 'might', 20); g.say('The bones show a crown. You feel unstoppable.', 'good'); },
    g => { for (const m of g.threats()) g.afflict(m, 'stun', 5); g.say('The bones show a jester. Everyone stops to stare.', 'good'); },
    g => { g.dropAt(g.p.x, g.p.y, g.randomGear(g.rng, g.depth, 2)); g.say('The bones show a purse. Something shiny lands at your feet.', 'good'); },
  ];
  DC.GODS = {
    kharos: {
      name: 'Kharos, the Red Howl', tint: 'sepia(1) hue-rotate(310deg) saturate(3)', suits: 'Anyone who fights with weapons or fists.',
      passive: 'Your weapon damage grows with piety, up to +20%.', power: 'Berserk', desc: 'Might (+50% weapon damage) and haste for 12 turns.',
      big: 'Red Hour', bigDesc: 'For 10 turns, each kill heals a tenth of your health and costs no time.',
      like: 'Kills while you are below half health give double piety.', dislike: 'A rest longer than 50 turns costs 2 piety.',
      small(g, p) { g.afflict(p, 'might', 12); g.afflict(p, 'haste', 12); }, large(g) { hour(g, 'redhour', 10); },
      kill: g => (g.p.hp < g.maxHp() / 2 ? 2 : 1),
    },
    lumenna: {
      name: 'Lumenna, the Candle Mother', tint: 'sepia(.6) saturate(1.8)', suits: 'Front-line fighters, and anyone facing the undead.',
      passive: 'Kills heal you, more for tougher foes.', power: 'Kindle', desc: 'Heals half your health, cures you, and sears undead in view.',
      big: 'Daybreak', bigDesc: 'Heals you fully and burns every enemy in view with holy light. The next blow that would kill you within 20 turns does not.',
      like: 'Killing undead and demons gives double piety.', dislike: 'Raising the dead costs 5 piety.',
      small(g, p) { g.heal(g.maxHp() / 2); for (const k of ['pois', 'conf', 'slow', 'drain']) delete p.st[k]; for (const m of g.hostiles()) if (g.def(m).undead) g.hurt(m, g.rng.int(8, 14 + p.lvl * 2), 'holy', p); },
      large(g, p) { g.heal(g.maxHp()); for (const k of ['pois', 'conf', 'slow', 'drain']) delete p.st[k]; hour(g, 'daybreak', 20); burst(g, 6, '#fff3b0'); for (const m of g.hostiles()) g.hurt(m, g.rng.dice(2, 10 + 2 * p.lvl), 'holy', p); },
      kill: (g, m, d) => (d.undead || d.demon || d.res?.holy < 0 ? 2 : 1),
    },
    nyxoth: {
      name: 'Nyx-Oth, the Hollow Choir', tint: 'sepia(1) hue-rotate(220deg) saturate(2)', suits: 'Spellcasters, and anyone who fights alone.',
      passive: 'Kills restore mana.', power: 'Sing the Hollow', desc: 'Calls three wraiths to fight for you for 30 turns.',
      big: 'The Long Silence', bigDesc: 'Fills your mana. Enemies in view cannot cast and are confused for 8 turns.',
      like: 'Kills by spell give double piety.', dislike: 'Kills give half piety while your encumbrance is above 3.',
      small(g) { for (let i = 0; i < 3; i++) g.ally('wraith', 30); },
      large(g, p) { p.mp = g.maxMp(); burst(g, 6, '#a86bff'); for (const m of g.threats()) { m.st.silence = 8; g.afflict(m, 'conf', 8); } },
      kill: (g, m, d, how) => (how === 'spell' ? 2 : 1) * (g.enc() > 3 ? 0.5 : 1),
    },
    zimbel: {
      name: 'Zimbel, the Gilded Fool', tint: 'sepia(1) hue-rotate(60deg) saturate(2.5)', suits: 'Gamblers and treasure hunters.',
      passive: 'Monsters you kill drop treasure more than twice as often.', power: 'Roll the Bones', desc: 'Rolls a die: a full heal, might and haste, stunned enemies or a fine item. One roll in six confuses you instead.',
      big: 'Double or Nothing', bigDesc: 'Three different good results of the die, all at once.',
      like: 'Using an unknown item gives 4 piety.', dislike: 'Kills give no piety while you carry more than 300 gold.',
      small(g, p) {
        const n = g.rng.int(1, 6); g.say(`You roll a ${n}.`, 'god');
        if (n === 1) { g.afflict(p, 'conf', 4); g.say('Zimbel laughs until he cries.', 'warn'); } else bones[{ 2: 0, 3: 0, 4: 1, 5: 2, 6: 3 }[n]](g);
      },
      large(g) { for (const f of g.rng.shuffle([...bones]).slice(0, 3)) f(g); },
      kill: g => (g.p.gold > 300 ? 0 : 1),
    },
    vesk: {
      name: 'Vesk, the Quiet Knife', tint: 'grayscale(1) brightness(.7)', suits: 'Thieves, and anyone with a short blade.',
      passive: 'Your stealth grows with piety, up to +10.', power: 'Vanish', desc: 'For 8 turns nothing can see you. Your next attack is a stab, and ends it.',
      big: 'Marked Hour', bigDesc: 'For 6 turns, every hit you land in melee counts as a stab.',
      like: 'Killing with a stab gives double piety.', dislike: 'Each time an enemy notices you, you lose 1 piety.',
      small(g) { hour(g, 'vanish', 8); for (const m of g.lv.mons) if (!m.ally && m.state === 'hunt' && !g.def(m).boss) { m.state = 'wander'; m.lost = 0; } }, large(g) { hour(g, 'marked', 6); },
      kill: (g, m, d, how) => (how === 'stab' ? 2 : 1),
    },
    orumai: {
      name: 'Oru-Mai, the Many Hands', tint: 'sepia(1) hue-rotate(70deg) saturate(1.6)', suits: 'Summoners and necromancers.',
      passive: 'Your allies gain health and damage with piety, up to +50%.', power: 'Call the Warden', desc: 'A warden beast fights for you for 40 turns.',
      big: 'Muster', bigDesc: 'Heals your allies and calls four strong ones for 40 turns.',
      like: 'Kills by your allies give double piety.', dislike: 'Each ally that dies costs 1 piety.',
      small(g, p) { g.ally('warden', 40, { ahd: Math.round(p.lvl / 2) + 2 }); },
      large(g, p) { for (const m of g.lv.mons) if (m.ally) m.hp = m.max; for (const k of ['warbear', 'wolf', 'warbear', 'wolf']) g.ally(k, 40, { ahd: Math.max(2, Math.round(p.lvl / 2)) }); },
      kill: (g, m, d, how, src) => (src?.ally ? 2 : 1),
    },
    ashael: {
      name: 'Ashael, the Twin Furnace', tint: 'hue-rotate(180deg) saturate(2)', suits: 'Masters of fire, ice and lightning.',
      passive: 'Your fire, cold and lightning damage grows with piety, up to +20%.', power: 'Sear and Shatter', desc: 'A burst of fire and cold strikes everything within 2 tiles.',
      big: 'Cataclysm', bigDesc: 'Strikes every enemy in view with the element it fears most.',
      like: 'Killing with fire, cold or lightning gives double piety.', dislike: 'Killing with a weapon gives half piety.',
      small(g, p) { burst(g, 2, '#ff8a2a'); for (const m of g.hostiles()) if (cheb(m, p) <= 2) { const n = g.rng.dice(3, 4 + p.lvl / 2); g.hurt(m, n / 2, 'fire', p); if (m.hp > 0) g.hurt(m, n / 2, 'cold', p); } },
      large(g, p) { burst(g, 6, '#fff27a'); for (const m of g.hostiles()) { const r = g.def(m).res || {}, el = [...ELEM].sort((a, b) => (r[a] || 0) - (r[b] || 0))[0]; g.hurt(m, g.rng.dice(5, 6 + p.lvl / 2), el, p); } },
      kill: (g, m, d, how) => (ELEM.includes(m.lastEl) ? 2 : how !== 'spell' && how !== 'other' ? 0.5 : 1),
    },
    brannoc: {
      name: 'Brannoc, the Unmoved', tint: 'grayscale(.8) brightness(1.1)', suits: 'Shield-bearers and heavy armour.',
      passive: 'Your AC grows with piety, up to +8.', power: 'Bulwark', desc: 'For 10 turns you take half damage, but you cannot move.',
      big: 'The Earth Stands', bigDesc: 'Stuns everything within 3 tiles for 3 turns. For 10 turns, half of the melee damage you take returns to the attacker.',
      like: 'Each blow you block or absorb gives half a point of piety.', dislike: 'Stepping away from an enemy beside you costs 1 piety.',
      small(g) { hour(g, 'bulwark', 10); }, large(g, p) { burst(g, 3, '#c9b48a'); for (const m of g.threats()) if (cheb(m, p) <= 3) g.afflict(m, 'stun', 3); hour(g, 'thorns', 10); },
      kill: () => 1,
    },
    isfara: {
      name: 'Isfara, the Long Sight', tint: 'hue-rotate(190deg) saturate(1.2)', suits: 'Archers and throwers.',
      passive: 'You see and shoot 2 tiles further. Your aim improves with piety, up to +6.', power: 'Volley', desc: 'Shoots every enemy in view once.',
      big: 'Perfect Hour', bigDesc: 'For 10 turns your shots pass through enemies and take half the time.',
      like: 'Kills from 4 or more tiles away give double piety.', dislike: 'Melee kills give no piety.',
      small(g) {
        if (!g.weapon().range) { g.say('Isfara waits for you to take up a bow.', 'dim'); return false; }
        const foes = g.hostiles().filter(m => g.inRange(m)); if (!foes.length) { g.say('There is nothing to shoot at.', 'dim'); return false; }
        for (const m of foes) if (m.hp > 0) g.shoot(m.x, m.y);
      },
      large(g) { if (!g.weapon().range) { g.say('Isfara waits for you to take up a bow.', 'dim'); return false; } hour(g, 'perfect', 10); },
      kill: (g, m, d, how) => (how === 'melee' || how === 'stab' ? 0 : cheb(m, g.p) >= 4 ? 2 : 1),
    },
    quillith: {
      name: 'Quillith, the Unfinished', tint: 'hue-rotate(290deg) saturate(1.8)', suits: 'The curious, and anyone tired of being only one thing.',
      passive: 'Gives you a lasting mutation at 30, 60 and 90 piety.', power: 'Reshape', desc: 'One mutation at double strength, with no drawback, for 30 turns.',
      big: 'Rebirth', bigDesc: 'Changes all of your mutations and heals you fully.',
      like: 'The first kill of each kind of monster gives 3 more piety.', dislike: 'Every 500 turns without a new kind costs 1 piety.',
      small(g, p) { p.shape = g.rng.pick(Object.keys(DC.MUTATIONS).filter(k => !(p.muts || []).includes(k))); hour(g, 'reshape', 30); g.say(`Your body remembers something else: ${DC.MUTATIONS[p.shape].name}!`, 'god'); },
      large(g, p) { const n = Math.max(1, (p.muts || []).length), old = p.muts || []; p.muts = g.rng.shuffle(Object.keys(DC.MUTATIONS).filter(k => !old.includes(k))).slice(0, n); g.heal(g.maxHp()); g.fitVitals(); g.say(`You come apart, and back together: ${p.muts.map(k => DC.MUTATIONS[k].name).join(', ')}.`, 'god'); },
      kill: () => 1,
    },
  };
  // Which god stands at which altar. All ten appear once before any appears again.
  DC.pickAltars = (seed, places) => {
    const R = new DC.Rng(DC.hashSeed(seed, 'altars')), order = R.shuffle(Object.keys(DC.GODS)), out = {}; let n = 0;
    for (const [place, sure] of places) if (sure || R.chance(0.55)) out[place] = order[n++ % order.length];
    return { at: out, order, next: n };
  };
  for (const [k, d] of Object.entries(DC.GODS)) d.spr = 'f_altar_' + k;
  DC.GOD_FOR = { // which gods suit each background best
    fighter: ['brannoc', 'kharos', 'lumenna'], reaver: ['kharos', 'lumenna'], acolyte: ['lumenna', 'brannoc'], rogue: ['vesk', 'kharos'], ranger: ['isfara', 'kharos'], monk: ['kharos', 'quillith', 'lumenna'],
    pyromancer: ['ashael', 'nyxoth'], cryomancer: ['ashael', 'nyxoth'], necromancer: ['orumai', 'nyxoth'], arcanist: ['nyxoth', 'ashael'], stormcaller: ['ashael', 'nyxoth'], summoner: ['orumai', 'nyxoth'],
  };
})();
