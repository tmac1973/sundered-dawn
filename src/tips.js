// What the tooltips say. Every number here comes from the rules in game.js. No drawing, so the tests can read it.
// A tip is a list of lines: a string, or [string, class].
(() => {
  const DC = globalThis.DC, cap = DC.cap, pct = v => `${Math.round(v * 100)}%`, sign = v => (v > 0 ? '+' : '') + v;

  DC.PROP_INFO = {
    ac: () => 'takes a little off every physical hit.', ev: () => 'enemies miss you more often.',
    str: () => 'more weapon damage, and heavy armour hinders you less.', dex: () => 'better accuracy and dodging. Also the damage of short blades, bows and thrown weapons.', int: () => 'more spell power and mana, and fewer failed spells.',
    hp: () => 'maximum health.', mp: () => 'maximum mana.', slay: v => `every weapon hit does ${sign(v)} damage, and you hit more often.`,
    regen: v => (v > 0 ? `you heal about ${Math.round(v * 12)} more health every 100 turns.` : 'you heal more slowly.'), stealth: () => 'enemies take longer to notice you, or to wake.', power: () => 'all your spells hit harder, whatever their school.',
    rF: v => (v > 0 ? `fire does ${v > 1 ? 65 : 45}% less damage to you.` : 'fire does half again as much damage to you.'), rC: v => (v > 0 ? `cold does ${v > 1 ? 65 : 45}% less damage to you.` : 'cold does half again as much damage to you.'),
    rP: v => (v > 1 ? 'you cannot be poisoned.' : v > 0 ? 'you shrug off 7 in 10 poisonings.' : 'poison is worse for you.'), rN: v => (v > 0 ? `nothing can drain you, and death magic does ${v > 1 ? 65 : 45}% less damage.` : 'death magic hurts you more.'),
  };
  DC.BRAND_INFO = {
    flaming: 'each hit adds 35% fire damage.', freezing: 'each hit adds 35% cold damage, and one in five slows the target.', venom: 'each hit poisons. Useless against things with no blood.',
    vampiric: 'six hits in ten heal you for about a fifth of the damage. Not from the undead.', storm: 'three hits in ten add a heavy lightning shock, which grows with your level.', holy: 'each hit does 75% more to undead and demons.',
  };
  DC.WEAPON_INFO = {
    axes: 'Each swing also hits every other enemy next to you, for two thirds.', maces: 'Hits may stun for 2 turns. Skill makes it more likely.', long: 'One time in four, you strike back at an enemy that misses you.', short: 'Does triple damage or more to sleeping and helpless enemies.',
    staves: 'Your Staves skill adds to spell power while you hold it.', bows: 'Shoots from a distance. Weak against anything next to you.', polearms: 'Reaches enemies 2 tiles away.', throwing: 'Throw it, or fight with it. It comes back to your hand.', unarmed: 'Fists get faster as well as stronger.',
  };
  const WEAPON = 'Each level: 5.5% more damage, better accuracy and faster attacks. ', MAGIC = 'Stronger spells that fail less. New spells come at levels 1, 4, 7, 11 and 15.';
  DC.SKILL_INFO = {
    fighting: 'Each level: more health, 3% more weapon damage and better accuracy, with any weapon.', armour: 'Each level: 6% more AC from what you wear, and less hindrance from heavy armour.', dodging: 'Raises EV. Heavy armour takes most of it away.', shields: 'Each level makes your shield 7% stronger.',
    stealth: 'Enemies notice you later. Stabs on sleeping enemies do more.', spellcasting: 'More mana, and stronger, safer spells in every school.',
    ...Object.fromEntries(['short', 'long', 'axes', 'maces', 'staves', 'bows', 'unarmed', 'polearms', 'throwing'].map(k => [k, WEAPON + DC.WEAPON_INFO[k]])), ...Object.fromEntries(DC.SCHOOLS.map(k => [k, MAGIC])),
  };
  DC.STATUS = {
    might: ['Might', 'Your weapons do half again as much damage.'], haste: ['Haste', 'Everything you do takes a third less time.'], stone: ['Stoneskin', '+8 AC.'], rime: ['Rime mail', 'Ice gives you extra AC, more with Ice Magic.'], brill: ['Brilliant', 'Half again as much spell power.'],
    pois: ['Poisoned', 'You lose health every turn and do not heal by yourself. A mending potion cures it.', 1], conf: ['Confused', 'Four steps in ten go the wrong way.', 1], slow: ['Slowed', 'Everything you do takes 40% longer.', 1], root: ['Stuck', 'You cannot walk away. You can still act.', 1],
    drain: ['Drained', '20% less weapon damage, worse accuracy, and you do not heal by yourself.', 1], mute: ['Silenced', 'You cannot cast spells.', 1], dim: ['Dimmed', 'You cannot see far.', 1],
    redhour: ['Red Hour', 'Each kill heals a tenth of your health and costs no time.'], daybreak: ['Daybreak', 'The next blow that would kill you does not.'], vanish: ['Unseen', 'Nothing but a boss can see you. Your first hit counts as a stab in the back, and ends this.'], marked: ['Marked Hour', 'Every melee attack counts as a stab on a sleeping enemy.'],
    bulwark: ['Bulwark', 'You take half damage and cannot be moved, but you cannot walk.'], thorns: ['Earth Stands', 'Whatever hits you in melee takes half the damage back.'], perfect: ['Perfect Hour', 'Your shots take half the time and pass through everything in line.'], lichdom: ['Lichdom', 'Damage takes your mana before your health.'],
    static: ['Static', 'Whatever attacks you in melee gets a shock.'], tempest: ['Tempest', 'Lightning strikes two enemies in view each turn.'], reshape: ['Reshaped', 'Your body has another shape for a while, at double strength.'],
  };
  DC.STAT_INFO = {
    hp: 'Health. You die at 0. It comes back slowly by itself: rest with r.', mp: 'Mana pays for spells. It comes back by itself.', xp: 'Experience. When the bar is full you gain a level.',
    AC: 'Armour class. Takes a random amount, up to this number, off each physical hit.', EV: 'Evasion. The higher it is, the more often attacks miss you.', SH: 'The chance that your shield blocks an attack.', Str: 'Strength. More weapon damage, and heavy armour hinders you less.', Dex: 'Dexterity. Better accuracy and dodging, and more damage with short blades, bows and thrown weapons. Helps you see traps.', Int: 'Intelligence. More spell power and mana, and fewer failed spells.',
    Dmg: 'The most damage one hit can do, before the enemy\'s armour.', Spd: 'Turns for one attack. Lower is faster.', Gold: 'Offer 40 at your god\'s altar for piety. What is left adds to your score.',
  };

  // The numbers a piece of gear can change. Last entry: true when lower is better.
  const numbers = g => {
    const a = g.attackStats(!!g.weapon().range), known = g.spells(), hard = known.sort((x, y) => DC.SPELLS[y].tier - DC.SPELLS[x].tier)[0], school = hard && DC.SPELLS[hard].school, took = el => g.resist(g.p, 1000, el) / 1000;
    return [
      ['Most damage', Math.round(a.base * a.mult + a.bonus)], ['Turns per attack', a.delay / 100, v => v.toFixed(2), true], ['Accuracy', Math.round(a.acc)], ['AC', g.ac()], ['EV', g.ev()], ['Block', g.blockChance(), pct],
      ['Health', g.maxHp()], ['Mana', g.maxMp()], ['Healing per 100 turns', Math.round((0.07 + g.maxHp() * 0.0045 + g.prop('regen') * 0.12) * 100)], ['Str', g.stat('str')], ['Dex', g.stat('dex')], ['Int', g.stat('int')], ['Stealth', Math.round(g.stealth())],
      ...(hard ? [[`${DC.SKILLS[school]} power`, g.power(school)], [`${DC.SPELLS[hard].name} fails`, g.failChance(hard) / 100, pct, true]] : []),
      ['Fire damage taken', took('fire'), pct, true], ['Cold damage taken', took('cold'), pct, true], ['Death magic taken', took('necro'), pct, true], ['Poison resisted', [0, 0.7, 1][Math.max(0, Math.min(2, g.res('pois')))], pct],
    ];
  };
  // What changes if you put this on now. Looks only: your gear is back in place before this returns.
  DC.wearing = (g, it) => {
    const old = g.p.equip, eq = { ...old }, d = DC.ITEMS[it.k], before = numbers(g); let after;
    g.p.equip = eq; // a copy, so nothing of the real gear is touched
    try {
      if (d.slot === 'shield' && eq.weapon && DC.ITEMS[eq.weapon.k].hands === 2) eq.weapon = null;
      if (d.hands === 2) eq.shield = null;
      eq[d.slot] = it; after = numbers(g);
    } finally { g.p.equip = old; }
    const off = ['weapon', 'shield', d.slot].filter((s, i, a) => a.indexOf(s) === i && old[s] && (s === d.slot || (s === 'weapon' && d.slot === 'shield' && DC.ITEMS[old.weapon.k].hands === 2) || (s === 'shield' && d.hands === 2))).map(s => old[s]);
    const rows = before.map(([name, v, fmt = String, low], i) => ({ name, from: fmt(v), to: fmt(after[i][1]), good: low ? after[i][1] < v : after[i][1] > v })).filter(r => r.from !== r.to);
    return { off, rows };
  };

  const itemLines = (g, it) => {
    const d = DC.ITEMS[it.k], out = [];
    if (d.cat === 'potion' || d.cat === 'scroll') return g.known[it.k] ? [d.desc] : [`You do not know what this does yet. ${d.cat === 'potion' ? 'Drink' : 'Read'} it to find out, at full health and with no enemy near.`];
    if (it.fix) out.push([`${cap(d.name)}. ${DC.ARTIFACTS[it.fix].desc}`, 'gold']);
    if (d.desc) out.push(d.desc); if (it.am) out.push(DC.AMULETS[it.am].desc);
    if (d.slot === 'weapon') {
      out.push(`${DC.SKILLS[d.skill]}${d.hands === 2 ? ', two-handed (no shield)' : ''}. Damage ${d.dmg}, ${(d.delay / 100).toFixed(2)} turns per attack, accuracy ${sign(d.hit)}${d.range ? `, range ${d.range}` : ''}.`, DC.WEAPON_INFO[d.skill]);
      if (it.plus) out.push(`${sign(it.plus)}: that much more damage and accuracy.`);
    } else if (d.slot === 'shield') out.push(`Shield strength ${d.ac + it.plus}. Gives a chance to block attacks.`);
    else if (d.cat === 'armour') out.push(`Armour ${d.ac + it.plus}, before your skill.`);
    if (d.enc) out.push(`Encumbrance ${d.enc}: hurts dodging, stealth and spells until your strength and Armour skill make up for it.`);
    if (it.brand) out.push([`${cap(DC.BRANDS[it.brand].name)}: ${DC.BRAND_INFO[it.brand]}`, 'ego']);
    const props = { ...d.props }; for (const [k, v] of Object.entries(it.props || {})) props[k] = (props[k] || 0) + v;
    for (const [k, v] of Object.entries(props)) if (v) out.push([`${DC.PROPS[k]} ${sign(v)}: ${DC.PROP_INFO[k](v)}`, v > 0 ? 'ego' : 'bad']);
    return out;
  };
  DC.itemLines = itemLines;

  DC.tip = {
    item(g, it) {
      const d = DC.ITEMS[it.k], out = [[cap(g.itemName(it)), 'head'], ...itemLines(g, it)];
      if (!d.slot) return out;
      if (DC.RACES[g.p.race].noSlot === d.slot) return [...out, ['Your race cannot wear this.', 'bad']];
      if (g.p.equip[d.slot] === it) return [...out, ['You are using this now.', 'dim']];
      const { off, rows } = DC.wearing(g, it);
      out.push([`${d.slot === 'weapon' ? 'If you wield it' : 'If you put it on'}${off.length ? `, and take off ${off.map(o => g.itemName(o)).join(' and ')}` : ''}:`, 'rule']);
      return rows.length ? [...out, ...rows.map(r => [`${r.name} ${r.from} → ${r.to}`, r.good ? 'good' : 'bad'])] : [...out, ['No number changes.', 'dim']];
    },
    // A kind of item that nobody holds yet.
    kind(k) { const d = DC.ITEMS[k], g = { itemName: () => d.name, known: { [k]: true } }; return [[cap(d.name), 'head'], ...itemLines(g, { k, plus: 0 })]; },
    spell(g, k) {
      const s = DC.SPELLS[k], pw = g.power(s.school), known = g.spells().includes(k), out = [[s.name, 'head'], s.desc];
      if (s.dice) out.push(`Damage ${s.dice} to ${s.dice * Math.max(1, Math.round(s.die(pw)))}, at your spell power of ${pw}.`);
      if (s.rad) out.push(`Hits everything within ${s.rad} tile${s.rad > 1 ? 's' : ''} of the target.`);
      out.push([`${DC.SKILLS[s.school]}. Costs ${s.mp} mana. Fails ${g.failChance(k)}% of the time.`, 'dim']);
      if (!known) out.push([`Needs ${DC.SKILLS[s.school]} ${DC.TIER_SKILL[s.tier]}. You have ${g.p.skills[s.school]}.`, 'bad']); else if (g.p.mp < s.mp) out.push(['Not enough mana.', 'bad']);
      return out;
    },
    skill(g, k) { const a = g.apt(k); return [[`${DC.SKILLS[k]} ${g.p.skills[k]}`, 'head'], DC.SKILL_INFO[k], [`Aptitude ${sign(a)}: ${a ? `you learn this ${a > 0 ? 'faster' : 'more slowly'} than most.` : 'you learn this at the usual speed.'}`, a > 0 ? 'good' : a < 0 ? 'bad' : 'dim']]; },
    status(g, k) { const p = g.p, n = p.st[k], [name, desc] = DC.STATUS[k], m = k === 'reshape' && DC.MUTATIONS[p.shape]; return [[m ? m.name : name, 'head'], m ? `${m.desc}. ${desc}` : desc, [`${n} more turn${n === 1 ? '' : 's'}.`, 'dim']]; },
    ability(k, left) { const a = DC.ABILITIES[k]; return [[a.name, 'head'], a.desc, [left ? `Ready again in ${left} turns.` : `Ready. Then it needs ${a.cd} turns.`, left ? 'bad' : 'good']]; },
    god(k) { const d = DC.GODS[k]; return [[d.name, 'head'], `Always: ${d.passive}`, `${d.power}: ${d.desc}`, `${d.big}: ${d.bigDesc}`, [`Likes: ${d.like}`, 'good'], [`Dislikes: ${d.dislike}`, 'bad']]; },
    power(g, big) { const d = DC.GODS[g.p.god], n = Math.floor(g.p.piety), need = big ? 70 : 25; return [[big ? d.big : d.power, 'head'], big ? d.bigDesc : d.desc, [`${d.name}. Needs ${need} piety, costs ${big ? 50 : 25}. You have ${n}.`, n < need ? 'bad' : 'dim'], [`Likes: ${d.like}`, 'dim']]; },
    race(k) { const r = DC.RACES[k], a = DC.ABILITIES[r.ability]; return [[r.name, 'head'], r.blurb, [r.perk, 'gold'], `Str ${r.str}, Dex ${r.dex}, Int ${r.int}.`, `${a.name}: ${a.desc}`]; },
    background(k) { const b = DC.BACKGROUNDS[k]; return [[b.name, 'head'], b.blurb, `Str ${sign(b.str)}, Dex ${sign(b.dex)}, Int ${sign(b.int)}.`, `Skills: ${Object.entries(b.skills).map(([s, v]) => `${DC.SKILLS[s]} ${v}`).join(', ')}.`, ...(b.god ? [[`Follows ${DC.GODS[b.god].name}.`, 'god']] : [])]; },
  };
})();
