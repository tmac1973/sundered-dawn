// Mutations, given by Quillith. `good` and `bad` add to properties; a flag is read by the rules.
(() => {
  const DC = globalThis.DC;
  DC.MUTATIONS = {
    claws: { name: 'Claws', desc: '+4 unarmed damage and +2 slaying', good: { slay: 2 }, flag: 'claws' },
    scales: { name: 'Scales', desc: '+4 AC', good: { ac: 4 } },
    thirdeye: { name: 'Third Eye', desc: 'You see sleeping and hidden monsters within 8 tiles', flag: 'thirdeye' },
    gills: { name: 'Gills', desc: 'Shallow water does not slow you, and gives +2 EV', flag: 'gills' },
    wings: { name: 'Wings', desc: '+4 EV', cost: '-2 AC', good: { ev: 4 }, bad: { ac: -2 } },
    fireblood: { name: 'Fire Blood', desc: 'Fire resistance', cost: 'less cold resistance', good: { rF: 1 }, bad: { rC: -1 } },
    coldblood: { name: 'Cold Blood', desc: 'Cold resistance', cost: 'less fire resistance', good: { rC: 1 }, bad: { rF: -1 } },
    venom: { name: 'Venom Glands', desc: 'One melee hit in four poisons', flag: 'venom' },
    longlegs: { name: 'Long Legs', desc: 'You move 10% faster', cost: '-3 stealth', bad: { stealth: -3 }, flag: 'longlegs' },
    thickskull: { name: 'Thick Skull', desc: 'Nothing confuses you', cost: '-2 Int', bad: { int: -2 }, flag: 'thickskull' },
    hearts: { name: 'Many Hearts', desc: '+20 health', cost: '-4 mana', good: { hp: 20 }, bad: { mp: -4 } },
    camouflage: { name: 'Camouflage', desc: '+5 stealth', good: { stealth: 5 } },
    horns: { name: 'Horns', desc: 'One attack in four adds a headbutt', flag: 'horns' },
    regrowth: { name: 'Regrowth', desc: '+3 regeneration', good: { regen: 3 } },
  };
})();
