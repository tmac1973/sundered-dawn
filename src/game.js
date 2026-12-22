// Rules and state. No drawing and no input, so tests and the bot can play it headless.
// State is plain data: save() is JSON, load() puts the prototype back on.
(() => {
  const DC = (globalThis.DC ??= {});
  const { T, W, H, DIRS, idx, walkable, opaque, Rng, hashSeed } = DC;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  const cap = s => s[0].toUpperCase() + s.slice(1);
  const VIEW = 8, BAG = 26, ALLIES = 6, JEWEL = ['ring', 'amulet'];
  const EL_COLOR = { fire: '#ff8a2a', cold: '#9fe4ff', necro: '#a86bff', arcane: '#ff9cf0', elec: '#fff27a', holy: '#fff3b0', pois: '#8fe05a', phys: '#ffffff' };
  const STEP = DIRS.map(([dx, dy]) => dx + dy * W);
  const pack = a => { let s = ''; for (let i = 0, n; i < a.length; i += n) { n = 1; while (a[i + n] === a[i]) n++; s += String.fromCharCode(65 + a[i]) + (n > 1 ? n : ''); } return s; };
  const unpack = s => { const a = []; for (const [, c, n] of s.matchAll(/([A-Z])(\d*)/g)) for (let k = +n || 1; k--;) a.push(c.charCodeAt(0) - 65); return a; };
  const xpFor = lvl => Math.round(14 * (lvl - 1) ** 2.3); // total XP needed to be this level
  // Deeper monsters outgrow their base numbers. These two lines are the difficulty dial; tools/bot.mjs measures it.
  const hpScale = d => 1.05 + d.hd * (DC.TUNE?.hp ?? 0.08), dmgScale = d => 1.05 + d.hd * (DC.TUNE?.dmg ?? 0.09);
  const SAVE_VERSION = 2;
  class OldSave extends Error {}
  const TRANSIENT = ['how', 'free', 'sensed', 'fx', 'vis', 'floods', 'rng'];

  class Game {
    constructor({ seed = (Math.random() * 1e9) | 0, race = 'human', bg = 'fighter', name = 'Nameless' } = {}) {
      Object.assign(this, { v: SAVE_VERSION, seed, turn: 0, time: 0, nextId: 1, place: null, levels: {}, log: [], over: null, kills: 0, killed: {}, telegraphs: [] });
      this.rng = new Rng(hashSeed(seed, 'play'));
      const S = new Rng(hashSeed(seed, 'setup'));
      const pots = Object.keys(DC.ITEMS).filter(k => DC.ITEMS[k].cat === 'potion'), looks = S.shuffle([...DC.POTION_LOOKS]);
      this.looks = {}; this.known = {};
      pots.forEach((k, i) => (this.looks[k] = looks[i]));
      for (const k of Object.keys(DC.ITEMS)) if (DC.ITEMS[k].cat === 'scroll')
        this.looks[k] = [[0, 0, S.int(0, 1)].map(() => S.pick(DC.SCROLL_SYL)).join('').toUpperCase(), 0];

      const ways = DC.pickBranches(seed); this.plan = { finale: 'deep', ...ways, uniques: DC.pickUniques(seed, ways.branches) };
      this.plan.altars = DC.pickAltars(seed, Array.from({ length: 8 }, (_, i) => [`main:${i + 2}`, i === 0]).concat([11, 12, 13, 14].map(n => [`main:${n}`]), this.plan.branches.flatMap(b => [1, 2].map(n => [`${b.id}:${n}`]))));
      this.quest = { key: false, runes: [], boss: false, orb: false }; // a game ends under the plan it began with

      const r = DC.RACES[race], b = DC.BACKGROUNDS[bg];
      const p = (this.p = {
        name, race, bg, x: 0, y: 0, lvl: 1, xp: 0, str: r.str + b.str, dex: r.dex + b.dex, int: r.int + b.int,
        hp: 1, mp: 1, skills: {}, sxp: {}, use: {}, focus: {}, equip: {}, inv: [], gold: 0, st: {}, cd: 0, statPts: 0,
        god: b.god || null, piety: b.god ? 25 : 0, quick: null, regenAcc: 0, mpAcc: 0,
      });
      for (const k of Object.keys(DC.SKILLS)) { p.skills[k] = b.skills[k] || 0; p.sxp[k] = 0; p.use[k] = (b.skills[k] || 0) * 2; }
      for (const k of b.gear) { const slot = DC.ITEMS[k].slot; if (r.noSlot !== slot) p.equip[slot] = this.makeItem(k); }
      for (const [k, n] of b.cons) { p.inv.push(this.makeItem(k, n)); this.known[k] = true; }
      const heal = p.inv.find(i => i.k === 'p_heal');
      if (heal) heal.n++; else p.inv.push(this.makeItem('p_heal'));
      this.known.p_heal = true;
      p.quick = this.spells()[0] || null;
      p.hp = this.maxHp(); p.mp = this.maxMp();
      this.transient();
      this.say(`Welcome, ${name} the ${r.name} ${b.name}. Ten floors down, a dead king guards a gate. The Orb of Sundered Dawn lies behind it.`, 'good');
      this.enter('main:1');
    }
    transient() { this.fx = []; this.floods = {}; this.vis ??= new Uint8Array(W * H); }

    // ---- saving ----
    // Maps are saved as runs: a letter for the tile, then how many, so 27 floors stay small.
    save() {
      const o = { rs: this.rng.s }; for (const k of Object.keys(this)) if (!TRANSIENT.includes(k)) o[k] = this[k];
      o.levels = {}; for (const k in this.levels) { const l = this.levels[k]; o.levels[k] = { ...l, t: pack(l.t), seen: pack(l.seen) }; }
      return JSON.stringify(o);
    }
    static load(json) {
      const o = JSON.parse(json);
      if (o.v !== SAVE_VERSION) throw new OldSave(`Save version ${o.v}`);
      const g = Object.create(Game.prototype);
      for (const l of Object.values(o.levels)) for (const k of ['t', 'seen']) if (typeof l[k] === 'string') l[k] = unpack(l[k]); // older saves hold plain lists
      Object.assign(g, o); g.rng = new Rng(0); g.rng.s = o.rs; delete g.rs;
      // Skills that are newer than the save. Chain Lightning moved to Storm, so whoever knew it gets half their skill there.
      const p = g.p, knew = p.skills.storm == null && p.skills.arcane >= DC.TIER_SKILL[2];
      for (const k of Object.keys(DC.SKILLS)) if (p.skills[k] == null) { p.skills[k] = 0; p.sxp[k] = 0; p.use[k] = 0; }
      if (knew) p.skills.storm = p.skills.arcane >> 1;
      if (!g.spells().includes(p.quick)) p.quick = g.spells()[0] || null;
      g.quest ??= { key: false, runes: [], boss: false, orb: false };
      g.transient(); g.look();
      return g;
    }

    // ---- helpers ----
    get lv() { return this.levels[this.place]; }
    get depth() { return DC.dangerOf(this.plan, this.place); } // how dangerous it is here
    exit(dir) { return this.lv.exits.find(e => e.dir === dir); }
    get deep() { return this.plan.finale === 'deep'; }
    orbFree() { return this.deep ? this.quest.boss : !!this.lichDead; }
    runesLeft() { return Math.max(0, this.plan.needs - this.quest.runes.length); }
    exitHere() { const i = idx(this.p.x, this.p.y); return this.lv.exits.find(e => e.at === i); }
    say(txt, cls = '') { this.log.push({ txt, cls, turn: this.turn }); if (this.log.length > 400) this.log.splice(0, 100); }
    def(m) { return DC.defAt(m.k, m.D, m.ahd); }
    // Calls one hook on each trait of a monster. True if any of them says so.
    hook(m, name, ...args) { let any = false; const ts = this.def(m).traits; for (const k in ts) if (DC.TRAITS[k][name]?.(this, m, ts[k], ...args)) any = true; return any; }
    speak(m, i) { const t = this.def(m).lines?.[i]; if (t) this.say(`${this.def(m).name}: "${t}"`, 'boss'); }
    tile(x, y) { return this.lv.t[idx(x, y)]; }
    setTile(x, y, v) { this.lv.t[idx(x, y)] = v; this.floods = {}; }
    monAt(x, y) { return this.lv.mons.find(m => m.x === x && m.y === y); }
    sees(o) { return !!this.vis[idx(o.x, o.y)]; }
    isPlayer(a) { return a === this.p; }
    hostiles() { return this.lv.mons.filter(m => !m.ally && !m.hidden && !m.sunk && this.sees(m)); }
    threats() { return this.hostiles().filter(m => !this.def(m).inert); }
    nearest() { return this.hostiles().sort((a, b) => cheb(a, this.p) - cheb(b, this.p) || a.hp - b.hp)[0]; }
    mname(m) { return (this.def(m).unique ? '' : m.ally ? 'your ' : 'the ') + this.def(m).name; }

    // ---- derived player numbers ----
    prop(k) {
      const p = this.p; let v = DC.RACES[p.race].props?.[k] || 0;
      for (const it of Object.values(p.equip)) if (it) v += (DC.ITEMS[it.k].props?.[k] || 0) + (it.props?.[k] || 0);
      for (const m of p.muts || []) v += (DC.MUTATIONS[m].good?.[k] || 0) + (DC.MUTATIONS[m].bad?.[k] || 0);
      if (p.st?.reshape) v += 2 * (DC.MUTATIONS[p.shape].good?.[k] || 0);
      return v;
    }
    // Wearing one of the fixed artifacts.
    worn(k) { return Object.values(this.p.equip).some(it => it?.fix === k); }
    amulet(k) { return this.p.equip.amulet?.am === k; }
    // How strongly a mutation works: 0 no, 1 yes, 2 from Reshape.
    mut(flag) { const p = this.p; return p.st.reshape && DC.MUTATIONS[p.shape].flag === flag ? 2 : (p.muts || []).some(m => DC.MUTATIONS[m].flag === flag) ? 1 : 0; }
    sight() { const p = this.p, s = VIEW + (p.god === 'isfara' ? 2 : 0); return p.st.dim ? Math.min(s, p.dimTo || 5) : s; }
    stat(k) { return this.p[k] + this.prop(k); }
    maxHp() { const p = this.p; return Math.round((13 + p.lvl * 5 + p.skills.fighting * (1.5 + p.lvl * 0.1)) * DC.RACES[p.race].hp) + this.prop('hp'); }
    maxMp() { const p = this.p; return Math.max(1, Math.round((p.lvl * 1.1 + p.skills.spellcasting * 1.5 + Math.max(0, p.skills.spellcasting - 10) * 3 + this.stat('int') / 4) * DC.RACES[p.race].mp) + this.prop('mp')); }
    enc() {
      let e = 0;
      for (const it of Object.values(this.p.equip)) if (it) e += DC.ITEMS[it.k].enc || 0;
      return Math.max(0, e - this.p.skills.armour * 0.3 - Math.max(0, this.stat('str') - 12) * 0.12);
    }
    ac() {
      const p = this.p; let a = this.prop('ac') + (p.st.stone ? 8 : 0) + (p.st.rime ? 5 + p.skills.ice * 0.6 : 0) + (p.god === 'brannoc' ? p.piety * 0.08 : 0);
      for (const s of ['body', 'helm', 'boots']) { const it = p.equip[s]; if (it) a += DC.ITEMS[it.k].ac * (1 + p.skills.armour * 0.06) + it.plus; }
      return Math.round(a);
    }
    ev() { const p = this.p, e = this.enc(); return Math.round(Math.max(1, 8 + (this.stat('dex') - 10) * 0.35 + p.skills.dodging * Math.max(0.2, 0.85 - e * 0.09) - e * 0.8 + this.prop('ev') + (this.mut('gills') && this.lv && this.tile(p.x, p.y) === T.SHALLOW ? 2 * this.mut('gills') : 0))); }
    blockChance() {
      const it = this.p.equip.shield; if (!it) return 0;
      const s = (DC.ITEMS[it.k].ac + it.plus) * (1 + this.p.skills.shields * 0.07);
      return s / (s + 32);
    }
    stealth() { return Math.max(0, 5 + this.p.skills.stealth * 1.6 + this.stat('dex') * 0.2 - this.enc() * 1.5 + this.prop('stealth') + (this.p.god === 'vesk' ? this.p.piety / 10 : 0)); }
    res(el) { return this.prop({ fire: 'rF', cold: 'rC', pois: 'rP', necro: 'rN' }[el]) || 0; }
    weapon() {
      const it = this.p.equip.weapon;
      if (it) return { ...DC.ITEMS[it.k], plus: it.plus, brand: it.brand, it };
      const u = this.p.skills.unarmed, s = Math.min(u, 14) + Math.max(0, u - 14) * 0.4; // fists grow slower past skill 14, or nothing in the Deep can stand up to them
      return { name: 'fists', skill: 'unarmed', dmg: 5 + s * 1.05 + 4 * this.mut('claws') + (this.p.race === 'drakeling' ? 2 : 0), delay: 95 - s * 2.5, hit: 3, plus: 0 };
    }
    attackStats(ranged = false) {
      const p = this.p, w = this.weapon(), sk = p.skills[w.skill], finesse = ['short', 'bows', 'throwing'].includes(w.skill);
      const bash = w.skill === 'bows' && !ranged, archer = ranged && this.amulet('the archer');
      const st = finesse ? Math.max(this.stat('dex'), this.stat('str')) : this.stat('str');
      let mult = (1 + sk * 0.055 + p.skills.fighting * 0.03) * (1 + (st - 10) * 0.025);
      if (p.st.might) mult *= 1.5;
      if (p.st.drain) mult *= 0.8;
      if (archer) mult *= 1.2;
      if (p.god === 'kharos') mult *= 1 + p.piety / 500;
      return {
        w, mult, base: bash ? 5 : w.dmg, bonus: w.plus + this.prop('slay'),
        acc: 9 + (this.stat('dex') - 10) * 0.25 + sk * 0.8 + p.skills.fighting * 0.4 + w.hit + w.plus + this.prop('slay') - (p.st.drain ? 3 : 0) + (ranged && p.god === 'isfara' ? p.piety * 0.06 : 0) + (archer ? 3 : 0),
        delay: Math.round(Math.max(w.skill === 'unarmed' ? 50 : w.delay * 0.55, w.delay - (w.skill === 'unarmed' ? 0 : sk * 2.5)) / (w.it?.fix === 'mainspring' ? 1.25 : 1)),
      };
    }
    spells() { return Object.keys(DC.SPELLS).filter(k => this.p.skills[DC.SPELLS[k].school] >= DC.TIER_SKILL[DC.SPELLS[k].tier]); }
    power(school) {
      const p = this.p;
      return Math.round((p.skills[school] * 5 + p.skills.spellcasting * 1.8 + (this.stat('int') - 8) * 1.5 + this.prop('power') + (p.equip.weapon && this.weapon().skill === 'staves' ? p.skills.staves : 0)) * (p.st.brill ? 1.5 : 1));
    }
    failChance(k) {
      const s = DC.SPELLS[k], p = this.p, sh = p.equip.shield ? 3 + (DC.ITEMS[p.equip.shield.k].enc || 0) * 3 : 0;
      return clamp(Math.round([8, 24, 42, 62, 84][s.tier] + this.enc() * 9 + sh - p.skills[s.school] * 3.2 - p.skills.spellcasting * 1.8 - (this.stat('int') - 10) * 1.6), 0, 95);
    }

    // ---- items ----
    makeItem(k, n = 1) { const d = DC.ITEMS[k], it = { k, id: this.nextId++ }; if (d.slot) it.plus = 0; else it.n = n; return it; }
    makeArt(key) { const a = DC.ARTIFACTS[key], it = this.makeItem(a.k); return Object.assign(it, { fix: key, art: a.art, plus: a.plus, props: { ...a.props }, brand: a.brand, hue: a.hue }); }
    // `R` is the level's own rng while it is being stocked, so a seed always holds the same treasure.
    randomGear(R, depth, quality = 0) {
      const keys = Object.keys(DC.ITEMS).filter(k => DC.ITEMS[k].slot && DC.ITEMS[k].tier <= depth + 1 + quality && (DC.ITEMS[k].min || 0) <= depth);
      const k = R.weighted(keys, x => { const d = DC.ITEMS[x]; return (d.slot === 'ring' ? (depth >= 4 ? 11.2 : 16) : d.slot === 'amulet' ? 4.8 : 10) / (1 + Math.max(0, depth - d.tier) * 0.45); });
      const it = this.makeItem(k), d = DC.ITEMS[k];
      if (d.slot === 'ring') { const [n, props, hue] = R.pick(DC.RINGS); Object.assign(it, { ego: 'of ' + n, props: { ...props }, hue }); }
      else if (d.slot === 'amulet') { const n = R.pick(Object.keys(DC.AMULETS)), a = DC.AMULETS[n]; Object.assign(it, { am: n, ego: 'of ' + n, props: { ...a.props }, hue: a.hue }); }
      else {
        it.plus = Math.max(0, R.int(-1, 1 + Math.floor(depth / 3)) + quality);
        if (R.chance(0.12 + depth * 0.03 + quality * 0.2)) {
          if (d.slot === 'weapon') it.brand = R.pick(Object.keys(DC.BRANDS));
          else { const [ego, props] = R.pick(DC.EGOS); it.ego = ego; it.props = { ...props }; }
        }
      }
      if (R.chance(0.02 + depth * 0.004 + (quality > 1 ? 1 : 0))) this.artify(it, R, depth);
      return it;
    }
    artify(it, R, depth) {
      const slot = DC.ITEMS[it.k].slot, kind = slot === 'weapon' ? slot : JEWEL.includes(slot) ? 'ring' : 'armour';
      it.art = R.pick(DC.ARTNAMES.pre) + R.pick(DC.ARTNAMES.post[kind]);
      if (!JEWEL.includes(slot)) it.plus = R.int(2, 3 + Math.floor(depth / 2));
      if (slot === 'weapon') it.brand ||= R.pick(Object.keys(DC.BRANDS));
      it.props = { ...it.props };
      for (let i = 0; i < R.int(2, 3); i++) {
        const [k, v] = R.pick([['str', 3], ['dex', 3], ['int', 3], ['ac', 3], ['ev', 3], ['hp', 12], ['mp', 6], ['slay', 3], ['regen', 2], ['rF', 1], ['rC', 1], ['rN', 1], ['rP', 1], ['stealth', 5], ['power', 12]]);
        it.props[k] = (it.props[k] || 0) + v;
      }
    }
    randomCons(R, depth) {
      if (R.chance(0.09)) { const it = this.makeItem('tome'); it.school = R.pick(DC.SCHOOLS); return it; }
      const pool = Object.keys(DC.ITEMS).filter(k => DC.ITEMS[k].freq && (k !== 's_acq' || depth > 2) && (k !== 'p_xp' || depth > 3));
      return this.makeItem(R.weighted(pool, k => DC.ITEMS[k].freq));
    }
    itemName(it, n = it.n) {
      const d = DC.ITEMS[it.k];
      if (it.k === 'gold') return `${n} gold`;
      if (it.k === 'orb') return d.name;
      if (d.cat === 'quest') return it.branch ? `the ${DC.PLACES[it.branch].rune}` : d.name;
      if (it.fix) return `${it.plus ? `+${it.plus} ` : ''}${it.art}`;
      if (it.k === 'tome') return `Tome of ${DC.SKILLS[it.school]}`;
      if (d.cat === 'potion' || d.cat === 'scroll') {
        const what = this.known[it.k] ? `${d.cat}${n > 1 ? 's' : ''} of ${d.name}`
          : d.cat === 'potion' ? `${this.looks[it.k][0]} potion${n > 1 ? 's' : ''}` : `scroll${n > 1 ? 's' : ''} labelled ${this.looks[it.k][0]}`;
        return n > 1 ? `${n} ${what}` : what;
      }
      if (it.art) return `${it.plus ? `+${it.plus} ` : ''}${d.name} "${it.art}"`;
      const brand = it.brand ? (it.brand === 'storm' || it.brand === 'holy' ? ` of ${DC.BRANDS[it.brand].name}` : '') : '';
      const pre = it.brand && !brand ? DC.BRANDS[it.brand].name + ' ' : '';
      return `${JEWEL.includes(d.slot) ? '' : `+${it.plus} `}${pre}${d.name}${brand}${it.ego ? ' ' + it.ego : ''}`;
    }
    itemInfo(it) {
      const d = DC.ITEMS[it.k], out = [];
      if (d.cat === 'potion' || d.cat === 'scroll') return [this.known[it.k] ? d.desc : 'You do not know what this does yet.'];
      if (it.fix) out.push(`${cap(d.name)}. ${DC.ARTIFACTS[it.fix].desc}`);
      if (d.desc) out.push(d.desc);
      if (it.am) out.push(DC.AMULETS[it.am].desc);
      if (d.slot === 'weapon') {
        out.push(`${DC.SKILLS[d.skill]}, damage ${d.dmg}, speed ${d.delay}%, accuracy +${d.hit}${d.hands === 2 ? ', two-handed' : ''}${d.range ? `, range ${d.range}` : ''}`);
        out.push({ axes: 'Hits every adjacent enemy.', maces: 'May stun.', long: 'Ripostes when enemies miss.', short: 'Deadly against the sleeping.', staves: 'Boosts spells.', bows: 'Weak in melee.', polearms: 'Hits from 2 tiles away.', throwing: 'Throw it, or fight with it. It always comes back.' }[d.skill]);
      } else if (d.slot === 'shield') out.push(`Shield strength ${d.ac}${d.enc ? `, encumbrance ${d.enc}` : ''}`);
      else if (d.slot && !JEWEL.includes(d.slot)) out.push(`AC ${d.ac}${d.enc ? `, encumbrance ${d.enc}` : ''}`);
      if (it.brand) out.push(`${cap(DC.BRANDS[it.brand].name)}: ${DC.BRANDS[it.brand].desc}`);
      const props = { ...d.props }; for (const [k, v] of Object.entries(it.props || {})) props[k] = (props[k] || 0) + v;
      for (const [k, v] of Object.entries(props)) out.push(`${DC.PROPS[k]} ${v > 0 ? '+' : ''}${v}`);
      return out;
    }
    // Drops land where the player can walk to them.
    dropAt(x, y, item) {
      const bad = t => !walkable(t) || t === T.LAVA || t === T.ICE; // nobody can stop on ice to pick things up
      if (bad(this.tile(x, y))) {
        const d = this.flood(this.p.x, this.p.y); let best = null;
        d.forEach((v, i) => { if (v >= 0 && !bad(this.lv.t[i])) { const r = cheb({ x, y }, { x: i % W, y: (i / W) | 0 }); if (!best || r < best.r) best = { r, i }; } });
        if (best) { x = best.i % W; y = (best.i / W) | 0; }
      }
      this.lv.items.push({ x, y, item });
    }
    pickup(forced = false) {
      const p = this.p, l = this.lv;
      for (const o of l.items.filter(o => o.x === p.x && o.y === p.y)) {
        const it = o.item, d = DC.ITEMS[it.k];
        if (o.dropped && !forced) { this.say(`You see here ${this.itemName(it)}.`); continue; }
        if (d.cat === 'orb') {
          if (!this.orbFree()) { this.say(this.deep ? 'You cannot come near it while the Eclipse burns.' : 'The Orb burns your hand. It still answers to the Lich King.', 'warn'); continue; }
          if (this.deep) this.takeOrb(); else {
          this.over = { win: true, cause: 'claimed the Orb of Sundered Dawn' };
          this.say('Dawn breaks underground. You have won!', 'good'); }
        } else if (d.cat === 'quest') this.takeQuest(it);
        else if (d.cat === 'gold') { p.gold += it.n; this.say(`You pick up ${it.n} gold.`, 'gold'); }
        else {
          const same = !d.slot && it.k !== 'tome' && p.inv.find(i => i.k === it.k);
          if (same) same.n += it.n;
          else if (p.inv.length >= BAG) { this.say(`Your bag is full. You leave ${this.itemName(it)}.`, 'warn'); o.dropped = true; continue; }
          else p.inv.push(it);
          this.say(`You pick up ${this.itemName(same || it)}.`, it.art ? 'art' : 'item');
        }
        l.items.splice(l.items.indexOf(o), 1);
      }
    }
    takeQuest(it) {
      if (it.k === 'key') { this.quest.key = true; this.say('You take the Jailer\'s Key. Behind the throne, something unlocks.', 'art'); }
      if (it.k === 'rune' && !this.quest.runes.includes(it.branch)) { this.quest.runes.push(it.branch); this.say(`You take the ${DC.PLACES[it.branch].rune}. ${this.runesLeft() ? `${this.runesLeft()} more will open the last door.` : 'You hold enough to open the last door.'}`, 'art'); }
    }
    takeOrb() {
      this.quest.orb = true; this.say('The Orb is yours. It is warm, and very loud. Every hunter in the Deep turns its head.', 'good'); this.say('RUN. Up, and out through the gate.', 'boss'); this.interrupt = true;
    }
    useUp(it) { if (--it.n <= 0) this.p.inv.splice(this.p.inv.indexOf(it), 1); }

    // ---- levels ----
    enter(place) {
      const from = this.place, old = this.lv, p = this.p, followers = [];
      if (old) {
        for (const m of old.mons.slice()) if (m.ally ? cheb(m, p) <= 4 : cheb(m, p) === 1 && m.state === 'hunt' && !this.def(m).boss && !this.def(m).inert && !this.def(m).only && !m.st.stun && !m.sunk) { followers.push(m); old.mons.splice(old.mons.indexOf(m), 1); }
        else if (this.def(m).traits?.stalk && m.state === 'hunt' && !m.st.fear && cheb(m, p) <= 12) { old.mons.splice(old.mons.indexOf(m), 1); (this.arrivals ??= []).push({ m, place, from, at: this.turn + 5 }); }
        old.left = this.turn;
      }
      this.place = place; this.telegraphs = [];
      delete p.st.dim;
      if (!this.levels[place]) {
        this.levels[place] = this.stock(place);
        const [b, n] = DC.splitPlace(place), P = DC.PLACES[b], way = DC.branchAt(this.plan, place);
        this.say(b === 'main' ? `${cap(DC.placeName(place))}: ${DC.themeFor(place).name}.` : `${DC.placeTitle(place)}.`, 'depth');
        if (way) this.say(DC.PLACES[way.id].smell, 'depth');
        if (b !== 'main' && n === 1) this.say(P.intro, 'depth'); if (b !== 'main' && n === P.floors) this.say(P.omen, 'boss');
        if (DC.isThrone(place)) this.say('A cold voice: "Ten floors to bring me one more servant. How generous."', 'boss');
        if (place === 'main:11') this.say('The gate closes behind you, but does not lock. Nothing down here was built. It broke this way.', 'boss');
        if (place === 'main:15') this.say('It is very bright here, and nothing casts the light.', 'boss');
      }
      const { at } = this.lv.exits.find(e => e.to === from) || this.exit('up');
      p.x = at % W; p.y = (at / W) | 0;
      const blocker = this.monAt(p.x, p.y);
      if (blocker) this.shove(blocker);
      for (const m of followers) { this.lv.mons.push(m); [m.x, m.y] = [-1, -1]; const c = this.freeNear(p.x, p.y, m); if (c) [m.x, m.y] = c; else this.lv.mons.pop(); }
      this.floods = {}; this.look(); this.interrupt = true;
    }
    freeNear(x, y, m = null, R = this.rng, max = 6) {
      const fly = m && (this.def(m).fly || this.def(m).swim), d = DC.flood(this.lv.t, x, y, fly), c = [];
      let best = max + 1;
      d.forEach((v, i) => {
        if (v < 0 || v > best || !walkable(this.lv.t[i], fly)) return;
        const X = i % W, Y = (i / W) | 0;
        if ((X === this.p.x && Y === this.p.y) || this.monAt(X, Y)) return;
        if (v < best) { best = v; c.length = 0; }
        c.push([X, Y]);
      });
      return c.length ? R.pick(c) : null;
    }
    shove(m) { const c = this.freeNear(m.x, m.y, m); if (c) [m.x, m.y] = c; else this.lv.mons.splice(this.lv.mons.indexOf(m), 1); }
    makeMon(k, x, y, extra = {}) {
      if (DC.MONSTERS[k].rank && extra.D == null && !extra.ahd) extra = { ...extra, D: this.depth };
      const d = DC.defAt(k, extra.D, extra.ahd);
      const hp = Math.round(d.hp * hpScale(d));
      return { id: this.nextId++, k, x, y, hp, max: hp, state: 'sleep', energy: 0, st: {}, ...extra };
    }
    pickMon(R, place) {
      const b = DC.splitPlace(place)[0];
      // Three in four of the wild monsters in a branch belong to it. The rest come from the Deep.
      if (b !== 'main') { const own = Object.keys(DC.MONSTERS).filter(k => DC.MONSTERS[k].branch === b && DC.MONSTERS[k].freq); if (R.chance(0.75)) return R.weighted(own, k => DC.MONSTERS[k].freq); }
      const depth = DC.dangerOf(this.plan, place), d = R.chance(0.07) ? Math.min(DC.dangerCap(place, this.plan), depth + 1) : depth;
      const keys = Object.keys(DC.MONSTERS).filter(k => { const m = DC.MONSTERS[k]; return m.freq && !m.unique && m.depth[0] <= d && m.depth[1] >= d; });
      return R.weighted(keys, k => DC.MONSTERS[k].freq);
    }
    stock(place) {
      const depth = DC.dangerOf(this.plan, place), throne = DC.isThrone(place);
      const g = DC.generate(this.seed, place, this.plan), R = new Rng(hashSeed(this.seed, 'stock', DC.seedKey(place)));
      const l = { place, theme: g.theme, seed: g.seed, t: g.t, exits: g.exits, seen: new Array(W * H).fill(0), mons: [], items: [], clouds: [], corpses: [], altars: {}, style: g.style };
      const free = [];
      g.t.forEach((v, i) => { if ((v === T.FLOOR || v === T.SHALLOW) && g.dist[i] > 1) free.push(i); });
      R.shuffle(free);
      const taken = new Set(g.exits.map(e => e.at));
      if (g.extra.orb) for (const c of [g.extra.orb, g.extra.boss, ...(g.extra.phyl || [])]) taken.add(idx(...c));
      const spot = (min = 0) => { const i = free.findIndex(c => g.dist[c] >= min && !taken.has(c)); const c = free.splice(Math.max(0, i), 1)[0]; taken.add(c); return c; };
      const put = (k, c, extra) => { const m = this.makeMon(k, c % W, (c / W) | 0, extra); l.mons.push(m); taken.add(c); return m; };
      const near = c => { const d = DC.flood(g.t, c % W, (c / W) | 0); let b = -1; d.forEach((v, i) => { if (v > 0 && walkable(g.t[i]) && !taken.has(i) && (b < 0 || v < d[b])) b = i; }); return b; };

      const [branch, floor] = DC.splitPlace(place), P = DC.PLACES[branch], runes = branch !== 'main' && floor === P.floors, roomy = c => DIRS.every(([a, b]) => [T.FLOOR, T.SHALLOW].includes(g.t[c + a + b * W]));
      const count = throne ? 9 : runes ? 11 : 8 + Math.round(depth * 0.7) + R.int(0, 2);
      // Vault slots are filled from the floor's normal share of monsters and loot, so vaults add no danger or riches.
      const slots = k => g.vaults.flatMap(v => v.slots[k]), guards = slots('M').filter(c => g.dist[c] >= 8), shelves = slots('$');
      for (const v of g.vaults) for (const c of v.cells) taken.add(c);
      for (let n = 0; n < count;) {
        if (guards.length) { put(this.pickMon(R, place), guards.pop(), { state: R.chance(0.65) ? 'sleep' : 'wander' }); n++; continue; }
        const k = this.pickMon(R, place); let c;
        if (DC.MONSTERS[k].inert) { const i = free.findIndex(c => g.dist[c] >= 10 && !taken.has(c) && roomy(c)); if (i < 0) continue; c = free.splice(i, 1)[0]; } else if (DC.MONSTERS[k].only) { const wets = []; g.t.forEach((v, i) => { if ((v === T.WATER || v === T.SHALLOW) && !taken.has(i) && (g.dist[i] < 0 || g.dist[i] >= 8)) wets.push(i); }); if (!wets.length) continue; c = R.pick(wets); } else c = spot(10);
        const state = R.chance(0.65) ? 'sleep' : 'wander';
        put(k, c, { state: DC.MONSTERS[k].traits?.sleeper ? 'sleep' : state }); n++;
        for (let j = 1; j < R.int(1, DC.MONSTERS[k].group || 1); j++, n++) put(k, near(c), { state });
      }
      const named = this.plan.uniques ? Object.entries(this.plan.uniques) : Object.entries(this.uniques || {}).map(([k, d]) => [k, `main:${d}`]);
      for (const [k, at] of named) if (at === place) {
        const wet = DC.MONSTERS[k].swim && g.t.findIndex((v, i) => v === T.WATER && g.dist[i] < 0), d = DC.MONSTERS[k];
        const c = wet > 0 ? wet : spot(14), m = put(k, c, { D: d.rank ? depth : undefined, hidden: !!d.disguise, state: d.lethal && R.chance(0.4) ? 'wander' : 'sleep' }); m.loot = true;
        for (let j = 0; j < DC.MONSTERS[k].escorts; j++) put(DC.MONSTERS[k].escort, near(c));
      }
      if (g.extra.door) l.hall = { ...g.extra.hall, door: g.extra.door };
      if (place === 'main:15') { l.items.push({ x: g.extra.orb[0], y: g.extra.orb[1], item: this.makeItem('orb') }); put('eclipse', idx(...g.extra.boss)).home = [...g.extra.boss]; }
      if (runes) { l.items.push({ x: g.extra.rune[0], y: g.extra.rune[1], item: { ...this.makeItem('rune'), branch } }); put(P.guard, idx(...g.extra.boss)).home = [...g.extra.boss]; for (const [k, c] of g.extra.put || []) put(k, walkable(g.t[idx(...c)]) && !taken.has(idx(...c)) ? idx(...c) : near(idx(...c))); }
      if (throne) {
        if (!this.deep) l.items.push({ x: g.extra.orb[0], y: g.extra.orb[1], item: this.makeItem('orb') });
        put('lich', idx(...g.extra.boss)).home = [...g.extra.boss];
        for (const c of g.extra.phyl) { put('phylactery', idx(...c)); for (let j = 0; j < 2; j++) put(this.pickMon(R, place), near(idx(...c))); }
      }
      const drop = item => { const c = shelves.pop() ?? spot(); l.items.push({ x: c % W, y: (c / W) | 0, item }); };
      // The second artifact of a branch lies in one of its vaults on floor 1 or 2, or else in a chest on floor 2.
      const prize = branch !== 'main' && !runes && this.plan.arts?.[branch]?.vault, trove = prize && !this.quest.arts?.includes(prize) && g.vaults.find(v => v.slots.$.length && DC.VAULTS.find(o => o.id === v.id).places.includes(branch));
      if (trove) { const c = trove.slots.$[0]; shelves.splice(shelves.indexOf(c), 1); l.items.push({ x: c % W, y: (c / W) | 0, item: this.makeArt(prize) }); (this.quest.arts ??= []).push(prize); }
      drop(this.makeItem('p_heal'));
      for (let i = R.int(4, 6); i--;) drop(this.randomCons(R, depth));
      for (let i = R.int(2, 3); i--;) drop(this.randomGear(R, depth));
      for (let i = R.int(2, 4); i--;) drop(this.makeItem('gold', R.int(8, 16) + depth * R.int(3, 8)));
      // Chests, altars. A solid chest must not block a corridor, so it needs open floor all round.
      const open = () => { const i = free.findIndex(c => g.t[c] === T.FLOOR && DIRS.every(([a, b]) => [T.FLOOR, T.SHALLOW].includes(g.t[c + a + b * W])) && !l.items.some(o => idx(o.x, o.y) === c) && !taken.has(c)); return i < 0 ? -1 : free.splice(i, 1)[0]; };
      for (const c of slots('C')) g.t[c] = T.CHEST;
      for (let i = R.int(1, 2) - slots('C').length; i-- > 0;) {
        const c = open(); if (c < 0) break;
        if (depth >= 3 && R.chance(0.22)) put('mimic', c, { hidden: true, loot: true }); else { g.t[c] = T.CHEST; taken.add(c); }
      }
      if (prize && floor === 2 && !this.quest.arts?.includes(prize)) { let c = open(); if (c < 0) c = free.find(c => !taken.has(c)); g.t[c] = T.CHEST; taken.add(c); l.prize = { [c]: prize }; (this.quest.arts ??= []).push(prize); }
      const shrine = slots('A')[0], alt = this.plan.altars, godHere = () => alt?.at[place] || (alt ? alt.order[(alt.next + hashSeed(place) % alt.order.length) % alt.order.length] : R.pick(Object.keys(DC.GODS)));
      if (shrine != null) { g.t[shrine] = T.ALTAR; l.altars[shrine] = godHere(); }
      else if (alt ? alt.at[place] : depth === 2 || (!throne && depth > 2 && R.chance(0.55))) { const c = open(); if (c >= 0) { g.t[c] = T.ALTAR; l.altars[c] = godHere(); } }
      P.stock?.(this, l, g, { R, put, taken, free, spot });
      return l;
    }
    look() {
      const p = this.p, l = this.lv;
      this.vis = DC.fov(l.t, p.x, p.y, this.sight());
      for (let i = 0; i < this.vis.length; i++) if (this.vis[i]) l.seen[i] = 1;
      this.sensed = null;
      if (this.mut('thirdeye')) {
        this.sensed = [];
        for (const m of l.mons) if (!m.ally && cheb(m, p) <= 8 * this.mut('thirdeye')) { if (m.hidden) { m.hidden = false; m.state = 'sleep'; } if (m.state === 'sleep') this.sensed.push(m.id); }
      }
      for (const m of l.mons) if (!m.met && !m.ally && !m.hidden && !m.sunk && this.sees(m)) {
        m.met = true; this.interrupt = true;
        if (!this.hook(m, 'onSee')) this.say(`${cap(this.mname(m).replace(/^the /, /^[aeiou]/.test(this.def(m).name) ? 'an ' : 'a '))} comes into view${m.state === 'sleep' && !this.def(m).inert ? ', asleep' : ''}.`, this.def(m).unique ? 'boss' : 'warn');
        if (!m.spoke && this.def(m).lines && m.state !== 'sleep') { m.spoke = true; this.speak(m, 0); }
        if (this.def(m).lethal && !m.warned) { m.warned = true; this.say(`*** ${this.def(m).name} is far beyond you. Run, hide, or come back stronger. ***`, 'bad'); }
      }
    }
    flood(x, y, fly) { const k = `${x},${y},${!!fly}`; return (this.floods[k] ??= DC.flood(this.lv.t, x, y, fly)); }

    // ---- damage ----
    dmgRoll(max) { return this.rng.int(Math.ceil(max * 0.35), Math.max(1, Math.round(max))); }
    resist(a, dmg, el) {
      if (!el || el === 'phys') return dmg;
      const r = this.isPlayer(a) ? this.res(el) : this.def(a).res?.[el] || 0;
      const f = r < 0 ? 1.5 : this.isPlayer(a) ? [1, 0.55, 0.35][Math.min(2, r)] : [1, 0.5, 0][Math.min(2, r)];
      return Math.round(dmg * f);
    }
    num(a, txt, color) { if (this.vis[idx(a.x, a.y)]) this.fx.push({ type: 'num', x: a.x, y: a.y, txt: String(txt), color }); }
    // src: the player, a monster, or null. Returns the damage dealt.
    hurt(a, dmg, el, src, cause) {
      if (this.over) return 0;
      dmg = this.resist(a, Math.max(0, Math.round(dmg)), el);
      if (!this.isPlayer(a) && dmg) { const f = this.softened(a, el, src); if (f !== 1) dmg = f ? Math.max(1, Math.round(dmg * f)) : 0; }
      if (this.isPlayer(src) && this.p.god === 'ashael' && ['fire', 'cold', 'elec'].includes(el)) dmg = Math.round(dmg * (1 + this.p.piety / 500));
      if (this.isPlayer(a)) {
        if (a.st.bulwark) dmg = Math.ceil(dmg / 2);
        if (this.amulet('warding')) dmg = Math.round(dmg * 0.9);
        if (a.st.lichdom && dmg > 0) { const n = Math.min(a.mp, dmg); a.mp -= n; dmg -= n; if (n) this.num(a, n, '#7d8bff'); }
        if (dmg > 0) { a.hp -= dmg; this.interrupt = true; this.num(a, dmg, '#ff5d5d'); }
        if (a.hp <= 0 && !this.cheatDeath()) this.die(cause || (src ? `slain by ${this.def(src).unique ? '' : /^[aeiou]/.test(this.def(src).name) ? 'an ' : 'a '}${this.def(src).name}` : 'killed'));
        else if (dmg && a.hp > 0 && a.hp < this.maxHp() * 0.3 && !this.warned) { this.warned = true; this.say('*** You are badly hurt! ***', 'bad'); }
        return dmg;
      }
      if (a.hp <= 0) return 0;
      if (!dmg) { this.num(a, 'immune', '#aaa'); return 0; }
      a.lastEl = el; a.hp -= dmg; this.num(a, dmg, EL_COLOR[el] || '#fff');
      if (!a.ally && !this.def(a).inert && a.state !== 'hunt') this.wake(a);
      if (a.hp <= 0 || a.image) this.slay(a, src);
      else { this.hook(a, 'onHurt', dmg, el, src); if (a.hp < a.max * 0.35 && !a.low && this.def(a).lines) { a.low = true; this.speak(a, 1); } }
      return dmg;
    }
    // The share of a blow that gets through a monster's own protection.
    softened(m, el, src) { let f = 1; const ts = this.def(m).traits; for (const k in ts) if (DC.TRAITS[k].soften) f *= DC.TRAITS[k].soften(this, m, ts[k], el, src); return f; }
    cheatDeath() {
      const p = this.p;
      if (p.st.daybreak) { delete p.st.daybreak; p.hp = Math.ceil(this.maxHp() / 2); this.say('Lumenna closes her hands around your flame. You live.', 'god'); return true; }
      if (this.amulet('last breath')) { p.equip.amulet = null; p.hp = Math.ceil(this.maxHp() * 0.4); this.say('Your amulet draws your last breath for you, and shatters.', 'good'); return true; }
      return false;
    }
    die(cause) {
      if (this.over) return;
      this.p.hp = 0; this.over = { win: false, cause };
      this.say(`You die... ${cause} on ${DC.placeName(this.place)}.`, 'bad');
    }
    slay(m, src) {
      const d = this.def(m), l = this.lv;
      m.hp = Math.min(m.hp, 0); // one blow can hit twice: never twice for a thing that is gone
      if (m.image) { l.mons = l.mons.filter(o => o !== m); if (this.sees(m)) { this.fx.push({ type: 'burst', x: m.x, y: m.y, rad: 0, color: '#c08bff' }); this.say('It was never there. A few leaves fall.', 'dim'); } return; }
      if (this.hook(m, 'onDeath', src)) return;
      if (l.mons.includes(m)) l.mons.splice(l.mons.indexOf(m), 1);
      if (l.mons.some(o => o.of === m.id)) l.mons = l.mons.filter(o => o.of !== m.id);
      if (l.graves) DC.graveDeath(this, m);
      if (m.ally) { this.say(`${cap(this.mname(m))} is destroyed.`, 'warn'); if (this.p.god === 'orumai') this.piety(-1); return; }
      const seen = this.sees(m), mine = this.isPlayer(src) || src?.ally;
      if (seen && !d.boss) this.say(`${cap(this.mname(m))} ${d.undead || d.inert || !d.corpse ? 'is destroyed' : 'dies'}.`, 'kill');
      if (d.split && m.max > 7) for (let i = 0; i < 2; i++) {
        const c = this.freeNear(m.x, m.y, m);
        if (c) l.mons.push(this.makeMon(m.k, ...c, { hp: Math.ceil(m.max / 3), max: Math.ceil(m.max / 3), state: 'hunt', met: true, small: true }));
      }
      if (d.corpse && !m.summoned) { l.corpses.push({ x: m.x, y: m.y, k: m.k, D: m.D, turn: this.turn }); }
      if (d.lines) this.speak(m, 2);
      for (const it of m.stolen || []) this.dropAt(m.x, m.y, it);
      if (m.k === 'phylactery') this.say('The phylactery bursts. Somewhere, a king flinches.', 'boss');
      if (m.summoned) return;
      const fool = mine && this.p.god === 'zimbel';
      if (m.loot) this.dropAt(m.x, m.y, this.randomGear(this.rng, this.depth, d.unique ? 2 : 1));
      else if (!m.small && this.rng.chance(fool ? 0.4 : 0.16)) this.dropAt(m.x, m.y, this.rng.chance(0.25) ? this.randomGear(this.rng, this.depth) : this.rng.chance(0.45) ? this.randomCons(this.rng, this.depth) : this.makeItem('gold', this.rng.int(4, 10) + this.depth * 3));
      if (mine && !d.noxp) {
        const first = !this.killed[m.k]; this.kills++; this.killed[m.k] = (this.killed[m.k] || 0) + 1;
        this.gainXp((3 + d.hd ** 2 * 1.5) * (d.unique ? 2 : 1) * (m.small ? 0.35 : 1) * (m.stray ? 0.3 : 1));
        const p = this.p;
        if (p.god) {
          this.piety((1 + d.hd * 0.25) * DC.GODS[p.god].kill(this, m, d, this.isPlayer(src) ? this.how || 'other' : 'other', src));
          if (p.god === 'quillith' && first) { this.piety(3); p.novel = this.turn; }
          if (p.god === 'lumenna') this.heal(1 + d.hd * 0.8);
          if (p.god === 'nyxoth') p.mp = Math.min(this.maxMp(), p.mp + 1 + (d.hd >> 2));
        }
        if (p.st.redhour) { this.heal(this.maxHp() * 0.1); this.free = true; }
      }
    }
    piety(n) {
      const p = this.p; if (!p.god) return;
      p.piety = clamp(p.piety + n, 0, 100);
      if (p.god === 'quillith') while ((p.muts ||= []).length < 3 && p.piety >= 30 * (p.muts.length + 1)) {
        const k = this.rng.pick(Object.keys(DC.MUTATIONS).filter(k => !p.muts.includes(k))); p.muts.push(k); this.fitVitals();
        this.say(`Quillith adds something to you: ${DC.MUTATIONS[k].name}. ${DC.MUTATIONS[k].desc}${DC.MUTATIONS[k].cost ? `, but ${DC.MUTATIONS[k].cost}` : ''}.`, 'god');
      }
    }
    heal(n) { const p = this.p, b = p.hp; p.hp = Math.min(this.maxHp(), p.hp + Math.round(this.amulet('the healer') ? n * 1.33 : n)); if (p.hp - b > 1) this.num(p, `+${p.hp - b}`, '#7dff8a'); if (p.hp > this.maxHp() * 0.5) this.warned = false; return p.hp - b; }

    // ---- experience ----
    apt(k) { const a = DC.RACES[this.p.race].apt; return (a[k] || 0) + (a.all || 0); }
    skillCost(k) { return Math.round((7 + (DC.TUNE?.sk ?? 7.5) * this.p.skills[k] ** 1.6) * 2 ** (-this.apt(k) / 4)); }
    train(k, n = 1) { this.p.use[k] += n; }
    gainXp(n) {
      const p = this.p; n = Math.round(n); p.xp += n;
      // XP flows to the skills you have been using; focused skills get a big share even unused.
      const w = {}; let tot = 0;
      const sum = Object.values(p.use).reduce((a, b) => a + b, 0) || 1;
      for (const k of Object.keys(DC.SKILLS)) if (p.focus[k] !== 'off') tot += w[k] = p.use[k] * (p.focus[k] ? 2 : 1) + (p.focus[k] ? sum * 0.35 : 0);
      for (const k of Object.keys(w)) {
        p.sxp[k] += tot ? (n * w[k]) / tot : 0; p.use[k] *= 0.93;
        while (p.skills[k] < 27 && p.sxp[k] >= this.skillCost(k)) {
          const before = this.spells().length;
          p.sxp[k] -= this.skillCost(k); p.skills[k]++;
          this.say(`Your ${DC.SKILLS[k]} skill rises to ${p.skills[k]}.`, 'skill');
          if (this.spells().length > before) this.newSpells(k);
        }
      }
      while (p.lvl < 27 && p.xp >= xpFor(p.lvl + 1)) this.levelUp();
    }
    newSpells(school) {
      const s = this.spells().filter(k => DC.SPELLS[k].school === school).pop();
      this.say(`You have mastered a new spell: ${DC.SPELLS[s].name}!`, 'good');
      this.p.quick ||= s;
    }
    levelUp() {
      const p = this.p, h = this.maxHp(), m = this.maxMp();
      p.lvl++; p.hp += this.maxHp() - h; p.mp += this.maxMp() - m;
      this.say(`You are now level ${p.lvl}!`, 'good'); this.fx.push({ type: 'burst', x: p.x, y: p.y, rad: 1, color: '#ffe27a' });
      if (p.lvl % 2 === 0) { p.statPts++; this.say('You may raise an attribute.', 'good'); }
    }

    // ---- player attacks ----
    hitChance(acc, ev) { return clamp(0.72 + (acc - ev) * 0.03, 0.12, 0.97); }
    strike(m, { ranged = false, mult = 1, sure = false } = {}) {
      const s = this.attackStats(ranged), d = this.def(m), w = s.w, p = this.p, R = this.rng;
      if (m.hidden) this.reveal(m);
      const helpless = !d.inert && (m.state === 'sleep' || p.st.vanish || (p.st.marked && !ranged)) || m.st.stun, wary = m.st.conf || m.state === 'flee';
      if (!helpless && !sure && !d.inert && !R.chance(this.hitChance(s.acc, d.ev))) { this.num(m, 'miss', '#aaa'); this.say(`You miss ${this.mname(m)}.`, 'dim'); if (m.state === 'sleep') this.wake(m); else if (!ranged) this.hook(m, 'onMissed'); return 0; }
      let dmg = this.dmgRoll(s.base) * s.mult * mult + s.bonus, verb = ranged ? 'shoot' : 'hit';
      if (helpless && !ranged) { dmg *= w.skill === 'short' ? 3 + p.skills.stealth * 0.1 : 1.8; verb = m.state === 'sleep' || p.st.vanish || p.st.marked ? 'stab' : 'crush'; this.train('stealth', 3); }
      else if (wary && w.skill === 'short') { dmg *= 1.6; verb = 'stab'; }
      dmg = Math.max(1, dmg - R.int(0, d.ac));
      let extra = 0;
      const el = w.brand && DC.BRANDS[w.brand].el;
      if (w.brand === 'flaming' || w.brand === 'freezing') extra = this.resist(m, dmg * 0.35, el);
      if (w.brand === 'holy' && d.res?.holy < 0) extra = dmg * 0.75;
      if (w.brand === 'storm' && R.chance(0.3)) { extra = this.resist(m, R.int(4, 12 + p.lvl), 'elec'); this.fx.push({ type: 'burst', x: m.x, y: m.y, rad: 0, color: EL_COLOR.elec }); }
      const total = Math.round(dmg + extra);
      this.say(`You ${verb} ${this.mname(m)} for ${total}.`, 'hit');
      this.how = ranged ? 'shot' : verb === 'stab' ? 'stab' : 'melee'; this.hurt(m, total, 'phys', p); this.how = null; delete p.st.vanish;
      if (this.mut('venom') && !ranged && m.hp > 0 && R.chance(0.25 * this.mut('venom'))) this.poison(m, 4);
      if (!ranged && !d.inert && this.amulet('the leech')) this.heal(total * 0.06);
      if (w.brand === 'vampiric' && !d.undead && !d.inert && R.chance(0.6)) this.heal(1 + total * 0.18);
      if (m.hp > 0) {
        if (w.brand === 'venom') this.poison(m, w.it?.fix === 'stinger' ? 7 : 3);
        if (w.it?.fix === 'thornsong' && !d.boss) m.held = this.turn + 2;
        if (w.it?.fix === 'hoarfang') this.afflict(m, 'slow', 3);
        if (w.brand === 'freezing' && R.chance(0.2)) this.afflict(m, 'slow', 3);
        if (w.skill === 'maces' && !ranged && !d.boss && R.chance(0.12 + p.skills.maces * 0.01)) { this.afflict(m, 'stun', 2); this.say(`${cap(this.mname(m))} is stunned!`, 'good'); }
      }
      return total;
    }
    melee(m) {
      const p = this.p, s = this.attackStats();
      this.fx.push({ type: 'lunge', who: 0, x: m.x, y: m.y });
      this.train(s.w.skill === 'bows' ? 'fighting' : s.w.skill, 2); this.train('fighting');
      this.strike(m);
      if (s.w.skill === 'axes') for (const o of this.lv.mons.slice()) if (o !== m && !o.ally && !o.hidden && cheb(o, p) === 1) this.strike(o, { mult: 0.65 });
      if (m.hp > 0 && this.rng.chance((DC.RACES[p.race].headbutt ? 0.3 : 0) + 0.25 * this.mut('horns'))) { const d = this.rng.int(3, 6 + p.lvl); this.say(`You headbutt ${this.mname(m)} for ${d}.`, 'hit'); this.hurt(m, d, 'phys', p); }
      this.noise(5);
      this.spend(s.delay);
    }
    inRange(m) { const r = this.weapon().range; return !!r && cheb(m, this.p) <= r + (this.p.god === 'isfara' ? 2 : 0); }
    // A polearm reaches over one tile.
    canReach(m) {
      const d = cheb(m, this.p); if (d === 1) return true;
      return d === 2 && this.weapon().skill === 'polearms' && this.sees(m) && DC.line(this.lv.t, this.p.x, this.p.y, m.x, m.y).slice(0, -1).every(([a, b]) => !opaque(this.tile(a, b)));
    }
    fire(x, y) {
      const p = this.p, s = this.attackStats(true);
      if (!s.w.range) { this.say('You have nothing to shoot or throw.', 'dim'); return false; }
      if (!this.inRange({ x, y })) { this.say('That is too far away.', 'dim'); return false; }
      if (x === p.x && y === p.y || !this.vis[idx(x, y)]) return false;
      this.shoot(x, y);
      this.noise(4); this.spend(s.delay * (p.st.perfect ? 0.5 : 1));
      return true;
    }
    // One shot, which takes no time by itself.
    shoot(x, y) {
      const p = this.p, s = this.attackStats(true), hits = [];
      this.train(s.w.skill, 2); this.train('fighting', 0.5);
      let end = { x, y };
      for (const [a, b] of p.st.perfect ? this.beamPath(x, y, this.sight()) : DC.line(this.lv.t, p.x, p.y, x, y)) {
        end = { x: a, y: b };
        if (opaque(this.tile(a, b))) break;
        const m = this.monAt(a, b);
        if (m && !m.ally && (m.state === 'sleep' || m.hidden || this.def(m).inert || this.rng.chance(this.hitChance(s.acc, this.def(m).ev)))) { hits.push(m); if (p.st.perfect) continue; break; }
        if (m && !m.ally) this.num(m, 'miss', '#aaa');
      }
      this.fx.push({ type: 'bolt', fx: p.x, fy: p.y, x: end.x, y: end.y, color: '#e8d9a0' });
      if (s.w.it?.fix === 'foxfire' && hits[0]) { const o = this.hostiles().filter(o => o !== hits[0] && !this.def(o).inert && cheb(o, hits[0]) <= 3).sort((a, b) => cheb(a, hits[0]) - cheb(b, hits[0]))[0]; if (o) { hits.push(o); this.fx.push({ type: 'bolt', fx: hits[0].x, fy: hits[0].y, x: o.x, y: o.y, color: '#ff9a4a' }); } }
      for (const m of hits) this.strike(m, { ranged: true, sure: true });
      if (!hits.length) this.say('Your shot flies wide.', 'dim');
    }

    // ---- statuses ----
    afflict(a, k, n) {
      if (!this.isPlayer(a)) { const d = this.def(a); if (d.inert) return; if (d.boss && ['stun', 'fear', 'conf'].includes(k)) return; if (d.unique) n = Math.ceil(n / 2); }
      if (k === 'slow' && this.isPlayer(a) && this.worn('regplate')) return;
      if (k === 'conf' && this.isPlayer(a) && (this.mut('thickskull') || this.amulet('clarity'))) return;
      a.st[k] = Math.max(a.st[k] || 0, n);
      if (this.isPlayer(a)) this.interrupt = true;
    }
    poison(a, n) {
      const r = this.isPlayer(a) ? this.res('pois') : this.def(a).res?.pois || 0;
      if (r > 1 || (r === 1 && this.rng.chance(0.7))) return;
      a.st.pois = Math.min(25, (a.st.pois || 0) + n);
    }
    // Marks an area that will be struck in a few turns.
    telegraph(q, txt) { this.telegraphs.push(q); this.say(txt, 'bad'); this.interrupt = true; }
    // Pushes the player straight away from a monster.
    shovePlayer(m, n) {
      if (this.amulet('the anchor') || this.p.st.bulwark) return;
      const p = this.p, dx = Math.sign(p.x - m.x), dy = Math.sign(p.y - m.y); let k = 0;
      while (k < n && walkable(this.tile(p.x + dx, p.y + dy)) && !this.monAt(p.x + dx, p.y + dy)) { p.x += dx; p.y += dy; k++; }
      if (!k) return;
      this.say(`${cap(this.mname(m))} knocks you flying!`, 'bad'); this.floods = {}; this.look(); this.interrupt = true;
    }
    pullPlayer(m, n, say) {
      const p = this.p; if (this.amulet('the anchor') || p.st.bulwark) return;
      let k = 0; for (const [x, y] of DC.line(this.lv.t, p.x, p.y, m.x, m.y).slice(0, n)) { if (cheb({ x, y }, m) < 1 || !walkable(this.tile(x, y)) || this.monAt(x, y)) break; p.x = x; p.y = y; k++; }
      if (k) { this.say(say || `${cap(this.mname(m))} drags you closer!`, 'bad'); this.floods = {}; this.look(); this.interrupt = true; }
    }
    shoveMon(m, n) {
      const p = this.p, dx = Math.sign(m.x - p.x), dy = Math.sign(m.y - p.y), swim = this.def(m).fly || this.def(m).swim;
      if (this.def(m).inert || this.def(m).boss) return;
      while (n-- > 0 && walkable(this.tile(m.x + dx, m.y + dy), swim) && !this.monAt(m.x + dx, m.y + dy)) { m.x += dx; m.y += dy; }
    }
    wake(m) { if (m.hidden || this.def(m).inert) return; m.state = 'hunt'; m.lost = 0; m.tx = this.p.x; m.ty = this.p.y; }
    noise(rad) { for (const m of this.lv.mons) if (!m.ally && cheb(m, this.p) <= rad && m.state !== 'hunt' && m.state !== 'flee' && this.rng.chance(rad > 20 ? 1 : 0.55)) this.wake(m); }
    reveal(m) { m.hidden = false; m.met = true; this.wake(m); this.interrupt = true; this.say('The chest grows teeth. It is ' + (this.def(m).unique ? this.def(m).name : 'a mimic') + '!', 'bad'); if (this.def(m).unique) { m.spoke = true; this.speak(m, 0); } }

    // ---- areas ----
    actorsIn(x, y, rad) { return [this.p, ...this.lv.mons].filter(a => cheb(a, { x, y }) <= rad && (rad < 2 || (a.x - x) ** 2 + (a.y - y) ** 2 <= rad * rad + 1)); }
    disc(x, y, rad) {
      const v = DC.fov(this.lv.t, x, y, rad + 1), out = [];
      for (let b = y - rad; b <= y + rad; b++) for (let a = x - rad; a <= x + rad; a++)
        if (DC.inside(a, b) && v[idx(a, b)] && !opaque(this.tile(a, b)) && (rad < 2 || (a - x) ** 2 + (b - y) ** 2 <= rad * rad + 1)) out.push([a, b]);
      return out;
    }
    cloud(x, y, el, turns, dmg, src, dice) {
      const l = this.lv, c = l.clouds.find(c => c.x === x && c.y === y);
      if (c) Object.assign(c, { el, turns, dmg, mine: src, dice }); else l.clouds.push({ x, y, el, turns, dmg, mine: src, dice });
    }
    teleport(a, min, max) {
      const d = this.flood(a.x, a.y), foes = this.isPlayer(a) ? this.threats() : [this.p];
      const c = [];
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const r = cheb(a, { x, y });
        if (r < min || r > max || d[idx(x, y)] < 0 || !walkable(this.tile(x, y)) || this.monAt(x, y) || (x === this.p.x && y === this.p.y)) continue;
        if (max < 20 && !this.vis[idx(x, y)] && this.isPlayer(a)) continue;
        if (this.lv.clouds.some(q => q.x === x && q.y === y)) continue;
        c.push({ x, y, s: Math.min(9, ...foes.map(f => cheb(f, { x, y }))) + this.rng.next() });
      }
      if (!c.length) return false;
      c.sort((p, q) => q.s - p.s);
      const to = max < 20 ? c[0] : this.rng.pick(c.slice(0, Math.ceil(c.length / 2)));
      this.fx.push({ type: 'burst', x: a.x, y: a.y, rad: 0, color: '#ff9cf0' }, { type: 'burst', x: to.x, y: to.y, rad: 0, color: '#ff9cf0' });
      a.x = to.x; a.y = to.y;
      if (this.isPlayer(a)) { this.floods = {}; this.look(); }
      return true;
    }

    // ---- magic ----
    beamPath(x, y, len = VIEW, dig = false) {
      const p = this.p, out = DC.line(this.lv.t, p.x, p.y, x, y), n = out.length;
      for (let i = n + 1; i <= len; i++) out.push([Math.round(p.x + ((x - p.x) * i) / n), Math.round(p.y + ((y - p.y) * i) / n)]);
      const stop = out.findIndex(([a, b]) => !DC.inside(a, b) || (opaque(this.tile(a, b)) && !(dig && [T.WALL, T.PILLAR, T.DOOR].includes(this.tile(a, b)))));
      return stop < 0 ? out : out.slice(0, stop);
    }
    cast(k, x, y) {
      const s = DC.SPELLS[k], p = this.p, R = this.rng;
      if (!s || !this.spells().includes(k)) return false;
      if (p.st.mute) { this.say('No sound leaves your mouth. You cannot cast.', 'warn'); return false; }
      if (p.mp < s.mp) { this.say(`You need ${s.mp} mana for ${s.name}.`, 'warn'); return false; }
      if (s.target !== 'self' && (x == null || !this.vis[idx(x, y)] || (x === p.x && y === p.y))) { this.say('You need a target in view.', 'dim'); return false; }
      if (k === 'raise' && !this.raisable().length) { this.say('There are no corpses in view.', 'dim'); return false; }
      p.mp -= s.mp; p.quick = s.target === 'self' ? p.quick : k;
      this.train(s.school, 2 + s.tier); this.train('spellcasting', 1 + s.tier / 2);
      if (p.equip.weapon && this.weapon().skill === 'staves') this.train('staves', 0.5);
      const loud = 3 + s.tier * 2; // heard after it lands, so a sleeper cannot wake in time to dodge
      if (R.chance(this.failChance(k) / 100)) { this.noise(loud); this.say(`You fumble ${s.name}.`, 'warn'); this.spend(100); return true; }
      const pw = this.power(s.school), color = EL_COLOR[s.el], roll = () => R.dice(s.dice, s.die(pw));
      const zap = (m, dmg) => {
        // A master of necromancy can hurt even the undead, for half.
        const grip = s.el === 'necro' && p.skills.necro >= 12 && this.def(m).res?.necro >= 2; if (grip) dmg /= 2;
        this.how = 'spell'; const got = this.hurt(m, Math.max(1, dmg - R.int(0, this.def(m).ac >> 1)), grip ? 'arcane' : s.el, p); this.how = null;
        if (s.slow && m.hp > 0 && R.chance(0.5)) this.afflict(m, 'slow', s.slow);
        if (s.leech && !this.def(m).undead) this.heal(got * s.leech);
        return got;
      };
      if (s.target === 'bolt') {
        let hit = null, end = [x, y];
        for (const [a, b] of DC.line(this.lv.t, p.x, p.y, x, y)) {
          end = [a, b];
          if (opaque(this.tile(a, b))) break;
          const m = this.monAt(a, b);
          if (m && !m.ally && !m.hidden && (s.sure || this.def(m).inert || m.state === 'sleep' || R.chance(clamp(0.86 + pw / 300 - this.def(m).ev * 0.012, 0.3, 0.98)))) { hit = m; break; }
          if (m && !m.ally) this.num(m, 'miss', '#aaa');
        }
        this.fx.push({ type: 'bolt', fx: p.x, fy: p.y, x: end[0], y: end[1], color });
        if (!hit) this.say(`${s.name} strikes nothing.`, 'dim');
        const done = new Set();
        for (let n = 0, m = hit; m && n <= (s.chain || 0); n++) {
          done.add(m.id);
          const at = { x: m.x, y: m.y }, dmg = zap(m, roll() * 0.8 ** n);
          this.say(`${s.name} hits ${this.mname(m)} for ${dmg}.`, 'hit');
          m = s.chain && this.hostiles().filter(o => !done.has(o.id) && cheb(o, at) <= 4).sort((a, b) => cheb(a, at) - cheb(b, at))[0];
          if (s.push && hit.hp > 0) this.shoveMon(hit, s.push);
          if (m) this.fx.push({ type: 'bolt', fx: at.x, fy: at.y, x: m.x, y: m.y, color });
        }
      } else if (s.target === 'beam') {
        const path = this.beamPath(x, y, VIEW, s.dig), last = path[path.length - 1];
        if (s.dig) { for (const [a, b] of path) if (opaque(this.tile(a, b))) this.setTile(a, b, T.FLOOR); this.look(); }
        if (last) this.fx.push({ type: 'bolt', fx: p.x, fy: p.y, x: last[0], y: last[1], color, wide: true });
        for (const [a, b] of path) { const m = this.monAt(a, b); if (m && !m.ally && !m.hidden) this.say(`${s.name} sears ${this.mname(m)} for ${zap(m, roll())}.`, 'hit'); }
      } else if (s.target === 'ball') {
        let c = [x, y];
        for (const [a, b] of DC.line(this.lv.t, p.x, p.y, x, y)) { if (opaque(this.tile(a, b))) break; c = [a, b]; const m = this.monAt(a, b); if (m && !m.ally) break; }
        this.fx.push({ type: 'bolt', fx: p.x, fy: p.y, x: c[0], y: c[1], color }, { type: 'burst', x: c[0], y: c[1], rad: s.delay ? 0 : s.rad, color });
        if (s.delay) { this.telegraphs.push({ x: c[0], y: c[1], turns: 2, rad: s.rad, cells: this.disc(c[0], c[1], s.rad), el: s.el, color, mine: s.name, roll: [s.dice, s.die(pw)], what: 'A small sun is about to land here.' }); this.say('A second sun appears overhead.', 'good'); }
        else if (k === 'thunderhead') { for (const [a, b] of this.disc(c[0], c[1], s.rad)) this.cloud(a, b, 'elec', 7, 0, true, [2, 4 + pw / 6]); this.say('A storm cloud gathers.', 'good'); }
        else for (const [a, b] of this.disc(c[0], c[1], s.rad)) {
          if (s.cloud) this.cloud(a, b, s.cloud, R.int(4, 7), 3 + pw / 12, true);
          if (a === p.x && b === p.y) { this.say(`You are caught in your own ${s.name}!`, 'bad'); this.hurt(p, roll() * 0.5, s.el, null, `consumed by ${s.name}`); continue; }
          const m = this.monAt(a, b); if (m && !m.ally) { if (m.hidden) this.reveal(m); this.say(`${s.name} hits ${this.mname(m)} for ${zap(m, roll())}.`, 'hit'); }
        }
      } else if (k === 'ignite') {
        this.fx.push({ type: 'burst', x: p.x, y: p.y, rad: 1, color });
        for (const [a, b] of this.disc(p.x, p.y, 1)) if (a !== p.x || b !== p.y) {
          if (R.chance(0.6)) this.cloud(a, b, 'fire', 3, 2 + pw / 14, true);
          const m = this.monAt(a, b); if (m && !m.ally) this.say(`Cinders burn ${this.mname(m)} for ${zap(m, R.dice(3, 3 + pw / 9))}.`, 'hit');
        }
      } else if (s.call) {
        // Summoning skill counts for more here than general learning does, so one tome does not make a summoner.
        const hd = Math.max(1, Math.round(s.call.hd(Math.min(pw, p.skills.summon * 9)))); let n = 0;
        for (let i = 0; i < s.call.n; i++) if (this.ally(s.call.k, s.call.ttl, { ahd: hd })) n++;
        this.say(n ? `${n > 1 ? n + ' allies answer' : 'An ally answers'} your call.` : 'There is no room for anyone.', n ? 'good' : 'dim');
      } else if (k === 'abszero') {
        this.fx.push({ type: 'burst', x: p.x, y: p.y, rad: 6, color });
        for (const m of this.hostiles()) { const u = this.def(m); zap(m, R.dice(2, 4 + pw / 6)); if (m.hp > 0 && !u.boss && !u.inert) m.st.stun = Math.max(m.st.stun || 0, u.unique ? 2 : 4); }
        this.say('For a moment, nothing moves at all.', 'good');
      } else if (k === 'lichdom') { p.st.lichdom = 21; this.say('Your heart stops. You hardly notice.', 'good'); }
      else if (k === 'static') { p.st.static = 16; p.shock = pw; this.say('Your hair stands on end.', 'good'); }
      else if (k === 'tempest') { p.st.tempest = 6; p.gale = pw; this.say('The air turns white.', 'good'); }
      else if (k === 'icearmour') { p.st.rime = 20 + (pw >> 1); this.say('Rime crackles over your skin.', 'good'); }
      else if (k === 'blink') { if (!this.teleport(p, 3, 6)) this.say('There is nowhere to go.', 'dim'); }
      else if (k === 'terror') { for (const m of this.threats()) if (R.chance(0.9 - this.def(m).hd * 0.04 + pw / 200)) this.afflict(m, 'fear', 6 + (pw >> 4)); this.say('A soundless scream rolls outward.', 'good'); }
      else if (k === 'bonenova') {
        this.fx.push({ type: 'burst', x: p.x, y: p.y, rad: 5, color });
        let got = 0; for (const m of this.hostiles()) got += zap(m, R.dice(4, 4 + pw / 6));
        this.say(`You reap ${got} life from everything in view.`, 'good'); this.heal(got * 0.2);
      } else if (k === 'raise') {
        let n = 0;
        for (const c of this.raisable()) {
          if (this.lv.mons.filter(m => m.ally).length >= Math.min(ALLIES, 3 + (pw / 25 | 0))) break;
          const at = this.monAt(c.x, c.y) || (c.x === p.x && c.y === p.y) ? this.freeNear(c.x, c.y) : [c.x, c.y];
          if (!at) continue;
          this.lv.corpses.splice(this.lv.corpses.indexOf(c), 1); n++;
          const hp = Math.round(this.def(c).hp * (0.7 + pw / 150));
          this.addAlly(this.makeMon(c.k, ...at, { ally: true, hp, max: hp, state: 'hunt', ttl: 50 + pw, raised: true, summoned: true }));
        }
        if (n && p.god === 'lumenna') { this.piety(-5); this.say('Lumenna turns her face away.', 'warn'); }
        this.say(`${n} corpse${n === 1 ? '' : 's'} stand${n === 1 ? 's' : ''} up, and look${n === 1 ? 's' : ''} to you.`, 'good');
      }
      this.noise(loud);
      this.spend(100);
      return true;
    }
    raisable() { return this.lv.corpses.filter(c => this.sees(c) && !DC.MONSTERS[c.k].unique).sort((a, b) => DC.MONSTERS[b.k].hd - DC.MONSTERS[a.k].hd); }

    ability(x, y) {
      const p = this.p, k = DC.RACES[p.race].ability, a = DC.ABILITIES[k], R = this.rng;
      if (p.cd > 0) { this.say(`${a.name} is ready in ${p.cd} turns.`, 'dim'); return false; }
      if (k === 'secondwind') { this.heal(this.maxHp() * 0.4); delete p.st.pois; }
      else if (k === 'stoneskin') p.st.stone = 15;
      else if (k === 'scurry') p.st.haste = 10;
      else if (k === 'blink') { if (!this.teleport(p, 3, 6)) return false; }
      else if (k === 'spores') { this.fx.push({ type: 'burst', x: p.x, y: p.y, rad: 2, color: '#b7e07a' }); for (const m of this.hostiles()) if (cheb(m, p) <= 2) { this.wake(m); this.afflict(m, 'conf', 7); } }
      else if (k === 'siphon') { let got = 0; for (const m of this.hostiles()) if (cheb(m, p) === 1) got += this.hurt(m, R.int(4, 8 + p.lvl * 2), 'arcane', p); if (!got) { this.say('Nothing adjacent to drain.', 'dim'); return false; } this.heal(got); }
      else if (k === 'breath') {
        if (x == null || (x === p.x && y === p.y)) return false;
        const path = this.beamPath(x, y, 6); if (!path.length) return false;
        const e = path[path.length - 1]; this.fx.push({ type: 'bolt', fx: p.x, fy: p.y, x: e[0], y: e[1], color: EL_COLOR.fire, wide: true });
        for (const [a, b] of path) { const m = this.monAt(a, b); if (m && !m.ally && !m.hidden) this.hurt(m, R.dice(2, 4 + p.lvl + p.skills.fire * 0.7), 'fire', p); }
      } else if (k === 'charge') {
        const m = x != null && this.monAt(x, y);
        if (!m || m.ally || !this.sees(m)) { this.say('Charge at an enemy in view.', 'dim'); return false; }
        if (cheb(m, p) > 1) {
          const path = DC.line(this.lv.t, p.x, p.y, m.x, m.y).slice(0, -1);
          if (path.some(([a, b]) => !walkable(this.tile(a, b)) || this.monAt(a, b))) { this.say('Something is in the way.', 'dim'); return false; }
          [p.x, p.y] = path[path.length - 1]; this.floods = {}; this.look();
        }
        this.strike(m, { mult: 2, sure: true }); if (m.hp > 0) this.afflict(m, 'stun', 1);
      }
      this.say(`You use ${a.name}.`, 'good');
      p.cd = a.cd; this.spend(100);
      return true;
    }
    // The small power, or the large one.
    invoke(large = false) {
      const p = this.p, d = DC.GODS[p.god], need = large ? 70 : 25;
      if (!d) { this.say('You follow no god. Find an altar.', 'dim'); return false; }
      if (p.piety < need) { this.say(`${d.name} is not impressed yet (needs ${need} piety).`, 'dim'); return false; }
      if (d[large ? 'large' : 'small'](this, p) === false) return false;
      p.piety -= large ? 50 : 25; this.say(`You invoke ${d.name}: ${large ? d.big : d.power}!`, 'god');
      this.spend(100);
      return true;
    }
    ally(k, ttl, extra) { const c = this.freeNear(this.p.x, this.p.y); return c && this.addAlly(this.makeMon(k, ...c, { ally: true, state: 'hunt', ttl, summoned: true, ...extra })); }
    // At most six allies serve at once. A new one takes the place of the oldest.
    addAlly(m) {
      const l = this.lv, mine = l.mons.filter(o => o.ally); if (mine.length >= ALLIES) l.mons.splice(l.mons.indexOf(mine.sort((a, b) => a.id - b.id)[0]), 1);
      if (this.p.god === 'orumai') m.hp = m.max = Math.round(m.max * (1 + this.p.piety / 200));
      if (this.amulet('the beastmaster')) m.hp = m.max = Math.round(m.max * 1.33);
      l.mons.push(m); return m;
    }
    pray() {
      const p = this.p, g = this.lv.altars[idx(p.x, p.y)];
      if (this.tile(p.x, p.y) !== T.ALTAR) { this.say('There is no altar here.', 'dim'); return false; }
      if (p.god === g) {
        if (p.gold < 40) { this.say('You need 40 gold for a worthy offering.', 'dim'); return false; }
        p.gold -= 40; this.piety(15); this.say(`${DC.GODS[g].name} accepts your gold.`, 'god');
      } else {
        if (p.god) this.say(`You abandon ${DC.GODS[p.god].name}.`, 'warn');
        p.god = g; p.piety = 25; p.muts = []; p.novel = this.turn; for (const k of ['reshape', 'redhour', 'daybreak', 'vanish', 'marked', 'bulwark', 'thorns', 'perfect']) delete p.st[k]; this.fitVitals(); this.say(`You kneel to ${DC.GODS[g].name}. ${DC.GODS[g].passive}`, 'god');
      }
      this.spend(100);
      return true;
    }

    // ---- items in use ----
    use(it) {
      const d = DC.ITEMS[it.k], p = this.p, R = this.rng, fresh = !this.known[it.k];
      if (d.slot) return this.equip(it);
      if (it.k === 'tome') {
        for (let i = 0; i < 2; i++) p.skills[it.school] = Math.min(27, p.skills[it.school] + 1);
        this.say(`The tome teaches you ${DC.SKILLS[it.school]} (now ${p.skills[it.school]}).`, 'good'); this.newSpells(it.school);
        p.use[it.school] += 3; this.useUp(it); this.spend(200); return true;
      }
      if (d.cat !== 'potion' && d.cat !== 'scroll') return false;
      this.useUp(it); this.known[it.k] = true;
      if (fresh && p.god === 'zimbel') this.piety(4);
      if (fresh) this.say(`It is a ${d.cat} of ${d.name}.`, 'item');
      const half = DC.RACES[p.race].undead ? 0.5 : 1;
      switch (it.k) {
        case 'p_heal': this.heal((12 + this.maxHp() * 0.45) * half); delete p.st.pois; this.say('Your wounds close.', 'good'); break;
        case 'p_magic': p.mp = this.maxMp(); this.say('Your mind brims with magic.', 'good'); break;
        case 'p_might': p.st.might = 25; this.say('You feel mighty.', 'good'); break;
        case 'p_haste': p.st.haste = 20; this.say('The world slows down.', 'good'); break;
        case 'p_stone': p.st.stone = 30; this.say('Your skin turns to stone.', 'good'); break;
        case 'p_brill': p.st.brill = 30; this.say('Everything is suddenly obvious.', 'good'); break;
        case 'p_xp': this.gainXp(xpFor(p.lvl + 1) - p.xp); break;
        case 'p_conf': this.afflict(p, 'conf', 7); this.say('The room spins.', 'bad'); break;
        case 'p_pois': this.poison(p, 6); this.say('That was not a potion.', 'bad'); break;
        case 's_tele': this.teleport(p, 14, 99); this.say('You are elsewhere.', 'good'); break;
        case 's_blink': this.teleport(p, 3, 7); this.say('You blink.', 'good'); break;
        case 's_enchw': { const w = p.equip.weapon; if (w && w.plus < 9) { w.plus++; this.say(`Your weapon glows: ${this.itemName(w)}.`, 'good'); } else this.say('Your hands glow briefly.', 'dim'); break; }
        case 's_encha': { const a = ['body', 'shield', 'helm', 'boots'].map(s => p.equip[s]).filter(a => a && a.plus < 9); if (a.length) { const w = R.pick(a); w.plus++; this.say(`Your armour glows: ${this.itemName(w)}.`, 'good'); } else this.say('Your skin glows briefly.', 'dim'); break; }
        case 's_map': this.lv.t.forEach((v, i) => { if (v !== T.WALL) for (const [a, b] of [[0, 0], ...DIRS]) this.lv.seen[i + a + b * W] ||= 2; }); this.say('The floor unrolls in your mind.', 'good'); break;
        case 's_fear': for (const m of this.threats()) this.afflict(m, 'fear', 12); this.say('Your enemies remember other appointments.', 'good'); break;
        case 's_acq': this.dropAt(p.x, p.y, this.randomGear(R, this.depth, 2)); this.pickup(); break;
        case 's_immo': this.fx.push({ type: 'burst', x: p.x, y: p.y, rad: 2, color: EL_COLOR.fire }); for (const [a, b] of this.disc(p.x, p.y, 2)) if (a !== p.x || b !== p.y) { this.cloud(a, b, 'fire', 5, 4 + this.depth, true); } this.say('Flames roar up around you!', 'bad'); break;
        case 's_noise': this.noise(99); this.say('A horrible shriek echoes through the halls.', 'bad'); break;
      }
      if (d.cat === 'potion') this.fx.push({ type: 'burst', x: p.x, y: p.y, rad: 0, color: `hsl(${this.looks[it.k][1]},80%,65%)` });
      this.spend(100);
      return true;
    }
    // Taking off the Pearl of Breath in deep water would be the end of you.
    drowning(it) { if (it?.fix !== 'pearl' || this.tile(this.p.x, this.p.y) !== T.WATER) return false; this.say('Not while the water is over your head!', 'warn'); return true; }
    equip(it) {
      const p = this.p, d = DC.ITEMS[it.k], r = DC.RACES[p.race];
      if (r.noSlot === d.slot) { this.say(`${r.name}s cannot wear that.`, 'warn'); return false; }
      if (this.drowning(p.equip[d.slot])) return false;
      const off = [p.equip[d.slot]];
      if (d.slot === 'shield' && p.equip.weapon && DC.ITEMS[p.equip.weapon.k].hands === 2) off.push(p.equip.weapon);
      if (d.hands === 2 && p.equip.shield) off.push(p.equip.shield);
      const real = off.filter(Boolean);
      if (p.inv.length - 1 + real.length > BAG) { this.say('Your bag is too full to swap that.', 'warn'); return false; }
      p.inv.splice(p.inv.indexOf(it), 1);
      for (const o of real) { p.equip[DC.ITEMS[o.k].slot] = null; p.inv.push(o); }
      p.equip[d.slot] = it; this.fitVitals();
      this.say(`You ${d.slot === 'weapon' ? 'wield' : 'put on'} ${this.itemName(it)}.`, 'item');
      this.spend(d.slot === 'body' ? 300 : 100);
      return true;
    }
    unequip(slot) {
      const p = this.p, it = p.equip[slot]; if (!it || this.drowning(it)) return false;
      if (p.inv.length >= BAG) { this.say('Your bag is full.', 'warn'); return false; }
      p.equip[slot] = null; p.inv.push(it); this.fitVitals(); this.say(`You remove ${this.itemName(it)}.`, 'item'); this.spend(100); return true;
    }
    fitVitals() { const p = this.p; p.hp = Math.min(p.hp, this.maxHp()); p.mp = Math.min(p.mp, this.maxMp()); }
    drop(it) {
      const p = this.p; p.inv.splice(p.inv.indexOf(it), 1);
      this.lv.items.push({ x: p.x, y: p.y, item: it, dropped: true }); this.say(`You drop ${this.itemName(it)}.`, 'dim'); this.spend(50); return true;
    }
    raiseStat(k) { const p = this.p; if (p.statPts < 1) return; p.statPts--; p[k] += 2; this.say(`Your ${DC.PROPS[k]} rises to ${p[k]}.`, 'good'); }

    // ---- movement ----
    move(dx, dy) {
      const p = this.p, R = this.rng;
      if (p.st.conf && R.chance(0.4)) [dx, dy] = R.pick(DIRS);
      let x = p.x + dx, y = p.y + dy, t = this.tile(x, y); const m = this.monAt(x, y);
      if (m?.sunk) { m.sunk = false; m.met = false; this.look(); }
      if (m && !m.ally) { if (m.hidden) { this.reveal(m); this.spend(100); return true; } this.melee(m); return true; }
      if (p.st.bulwark) { this.say('You are the wall. Walls do not walk.', 'dim'); return false; }
      if (p.st.root) { this.say('You strain, but you are stuck.', 'warn'); this.spend(100); return true; }
      if (t === T.CHEST) return this.openChest(x, y);
      if (t === T.RUNEDOOR) return this.touchDoor(x, y);
      if (!this.canWalk(t)) {
        if (p.st.conf) { this.say('You stumble.', 'dim'); this.spend(100); return true; }
        if (DC.isDeep(t)) this.say(t === T.LAVA ? 'You would rather not swim in lava.' : 'The water is too deep.', 'dim');
        return false;
      }
      if (t === T.DOOR) this.setTile(x, y, T.OPEN);
      if (m) { m.x = p.x; m.y = p.y; }
      this.fx.push({ type: 'step', who: 0, x: p.x, y: p.y });
      if (t === T.ICE && this.slides()) { const n = DC.slideEnd(this.lv.t, idx(p.x, p.y), dx, dy, i => this.monAt(i % W, (i / W) | 0)); if (n !== idx(x, y)) { x = n % W; y = (n / W) | 0; t = this.tile(x, y); this.say('You slide.', 'dim'); } }
      const beside = p.god === 'brannoc' && this.threats().some(m => m.state === 'hunt' && cheb(m, p) === 1 && cheb(m, { x, y }) > 1);
      p.x = x; p.y = y; this.floods = {};
      if (beside) this.piety(-1);
      this.train('stealth', 0.02); this.train('dodging', 0.02);
      this.look(); this.pickup();
      if (this.lv.traps) DC.stepOnTrap(this);
      if (this.lv.graves) DC.stepOnGrave(this);
      if (this.over) return true;
      if (t === T.ALTAR) this.say(`An altar of ${DC.GODS[this.lv.altars[idx(x, y)]].name}. Press p to ${this.p.god === this.lv.altars[idx(x, y)] ? 'make an offering' : 'see what this god offers'}.`, 'god');
      if (t === T.GATE) this.say(this.quest.key ? 'The gate stands open. Stairs lead down (>).' : 'A black gate, locked. The Lich King keeps the key.', 'dim');
      if (t === T.DOWN) this.say('Stairs lead down (>).', 'dim');
      if (t === T.BRANCH) { const e = this.exitHere(); this.say(`A way into ${DC.PLACES[DC.splitPlace(e.to)[0]].name} (>).`, 'depth'); }
      this.spend((DC.RACES[p.race].moveDelay || 100) * (1 - 0.1 * this.mut('longlegs')) * (t === T.SHALLOW && !this.mut('gills') ? 1.3 : 1));
      return true;
    }
    // What the player can walk on. The Pearl of Breath adds deep water.
    canWalk(t) { return walkable(t) || (t === T.WATER && this.worn('pearl')); }
    slides() { return !this.worn('stillwater'); }
    touchDoor(x, y) {
      const n = this.runesLeft();
      if (n) { this.say(`The door has no handle, only empty places for runes. It wants ${n} more.`, 'warn'); return false; }
      this.setTile(x, y, T.OPEN); this.say(this.plan.needs ? 'The runes leave your hand and sink into the door. It opens.' : 'The door knows you, and opens.', 'boss'); this.look(); this.spend(100); return true;
    }
    openChest(x, y) {
      this.setTile(x, y, T.FLOOR); const prize = this.lv.prize?.[idx(x, y)]; if (prize) { this.dropAt(x, y, this.makeArt(prize)); delete this.lv.prize; }
      const R = new Rng(hashSeed(this.lv.seed, 'chest', x, y));
      this.dropAt(x, y, this.randomGear(R, this.depth, 1)); this.dropAt(x, y, this.makeItem('gold', R.int(10, 25) + this.depth * 6));
      if (R.chance(0.5)) this.dropAt(x, y, this.randomCons(R, this.depth));
      this.say('The chest creaks open.', 'item'); this.spend(100); return true;
    }
    closeDoor() {
      for (const [dx, dy] of DIRS) { const x = this.p.x + dx, y = this.p.y + dy; if (this.tile(x, y) === T.OPEN && !this.monAt(x, y)) { this.setTile(x, y, T.DOOR); this.look(); this.say('You close the door.', 'dim'); this.spend(100); return true; } }
      this.say('No open door beside you.', 'dim'); return false;
    }
    stairs(dir) {
      const e = this.exitHere(); if (!e || (e.dir !== dir && !(dir === 'down' && e.dir === 'branch'))) return false;
      const q = this.quest;
      if (this.tile(this.p.x, this.p.y) === T.GATE && !q.key) { this.say('The gate is locked. The Lich King keeps the key.', 'warn'); return false; }
      if (q.orb && dir !== 'up') { this.say('Not down. Never down again. Run!', 'warn'); return false; }
      if (q.orb && this.place === 'main:11') { this.over = { win: true, cause: 'brought the Orb of Sundered Dawn back into the light' }; this.say('You throw the gate shut behind you. In your hands, for the first time in an age, it is morning. You have won!', 'good'); return true; }
      if (!e.to) { this.say('The way out is sealed. Only the Orb will open it.', 'warn'); return false; }
      this.enter(e.to); this.spend(100); return true; // costs a turn, so nobody can dance on the stairs for free
    }
    wait() { this.spend(100); return true; }
    rest(max = 250) {
      if (this.quest.orb) { this.say('There is no rest now. Run!', 'warn'); return false; }
      if (this.threats().length) { this.say('You cannot rest with enemies in view.', 'warn'); return false; }
      const p = this.p; this.interrupt = false;
      const full = () => p.hp >= this.maxHp() && p.mp >= this.maxMp() && !p.st.pois && !p.st.drain && !p.st.conf;
      if (full()) { this.wait(); return true; }
      const began = this.turn;
      for (let i = 0; i < max && !full() && !this.interrupt && !this.over; i++) this.spend(100);
      if (p.god === 'kharos' && this.turn - began > 50) this.piety(-2);
      return true;
    }

    // One step of a path over tiles the player knows. Returns false when there is no way.
    route(goals, brave) {
      const ice = this.slides(), wade = this.worn('pearl'), p = this.p, l = this.lv, from = new Int32Array(W * H).fill(-1), start = idx(p.x, p.y), q = [start];
      from[start] = start;
      const bad = new Set(l.clouds.map(c => idx(c.x, c.y)));
      if (!brave) for (const q of l.traps || []) if (q.seen) bad.add(q.at);
      for (const m of l.mons) if (!m.ally && (m.hidden || this.def(m).inert) && l.seen[idx(m.x, m.y)]) bad.add(idx(m.x, m.y));
      for (let h = 0; h < q.length; h++) {
        const c = q[h];
        if (c !== start && goals(c)) { let n = c; while (from[n] !== start) n = from[n]; return [Math.sign((n % W) - p.x), Math.sign(((n / W) | 0) - p.y)]; }
        if (c !== start && (l.t[c] === T.CHEST || bad.has(c))) continue;
        for (let k = 0; k < 8; k++) {
          let n = c + STEP[k]; if (from[n] >= 0 && l.t[n] !== T.ICE) continue;
          if (ice && l.t[n] === T.ICE && l.seen[n]) { n = DC.slideEnd(l.t, c, DIRS[k][0], DIRS[k][1]); if (from[n] < 0 && !l.seen[n] && goals(n)) { from[n] = c; q.push(n); continue; } }
          if (from[n] >= 0 || !l.seen[n]) continue;
          const t = l.t[n]; if (!(walkable(t) || t === T.CHEST || (wade && t === T.WATER) || (t === T.RUNEDOOR && goals(n))) || (bad.has(n) && !goals(n))) continue;
          from[n] = c; q.push(n);
        }
      }
      return null;
    }
    // Returns 'moved', 'blocked' (enemies in view) or 'done' (nothing left to find).
    explore() {
      if (this.threats().length) { this.say('Not with enemies in view. (Tab attacks.)', 'warn'); return 'blocked'; }
      const l = this.lv, want = new Set(l.items.filter(o => !o.dropped && (o.item.k !== 'orb' || this.orbFree())).map(o => idx(o.x, o.y)));
      for (const m of l.mons) if (m.hidden) want.add(idx(m.x, m.y));
      const traps = new Set((l.traps || []).filter(q => q.seen).map(q => q.at));
      const open = (c, n) => { for (let k = 0; k < n; k++) if (!l.seen[c + STEP[k]]) return true; return false; };
      const edge = n => c => !traps.has(c) && (!l.seen[c] || (l.seen[c] === 2 && walkable(l.t[c])) || (l.seen[c] && (want.has(c) || l.t[c] === T.CHEST || (walkable(l.t[c]) && open(c, n)))));
      const s = this.route(edge(4)) || this.route(edge(8));
      if (!s) return 'done';
      return this.move(...s) ? 'moved' : 'blocked';
    }
    travel(x, y) {
      if (this.threats().length) return false;
      const near = this.tile(x, y) === T.ICE && this.slides(); if (near && cheb(this.p, { x, y }) <= 1) return false;
      const goal = c => near ? cheb({ x: c % W, y: (c / W) | 0 }, { x, y }) <= 1 : c === idx(x, y), s = this.route(goal);
      if (!s && this.lv.traps?.some(q => q.seen) && this.route(goal, true)) this.say('The only way you know leads over a trap. Another way exists: explore to find it.', 'warn');
      return s ? this.move(...s) : false;
    }
    // The way out of this floor that leads towards another place, over floors the player has seen.
    exitTo(place) {
      const from = new Map([[this.place, null]]), q = [this.place];
      for (const a of q) for (const e of this.levels[a]?.exits || []) if (e.to && !from.has(e.to) && this.levels[a].seen[e.at] && (this.levels[a].t[e.at] !== T.GATE || this.quest.key)) { from.set(e.to, { a, e }); q.push(e.to); }
      let s = from.get(place); while (s && s.a !== this.place) s = from.get(s.a); return s?.e || null;
    }
    // One step of a journey to another place. Returns false when there is no way, or an enemy in view.
    journey(place) {
      if (place === this.place || this.threats().length) return false;
      const e = this.exitTo(place); if (!e) return false;
      return this.exitHere() === e ? this.stairs(e.dir) : this.travel(e.at % W, (e.at / W) | 0);
    }
    autofight() {
      const m = this.nearest(), p = this.p;
      if (!m) { this.say('No enemies in view.', 'dim'); return false; }
      const clear = DC.line(this.lv.t, p.x, p.y, m.x, m.y).slice(0, -1).every(([a, b]) => !opaque(this.tile(a, b))); // seen round a corner is not enough
      if (cheb(m, p) > 1 && this.inRange(m) && clear) return this.fire(m.x, m.y);
      if (cheb(m, p) === 1) return this.move(m.x - p.x, m.y - p.y);
      if (this.canReach(m)) { this.melee(m); return true; }
      const d = this.flood(m.x, m.y, this.worn('pearl')), best = this.stepBy(p, d, 1);
      if (!best) { this.say('You cannot reach it.', 'dim'); return false; }
      return this.move(best[0] - p.x, best[1] - p.y);
    }
    stepBy(a, d, sign, fly = false) {
      const here = d[idx(a.x, a.y)], opts = [], only = !this.isPlayer(a) && this.def(a).only;
      for (const [dx, dy] of DIRS) {
        const x = a.x + dx, y = a.y + dy, i = idx(x, y);
        if (d[i] < 0 || !(this.isPlayer(a) ? this.canWalk(this.lv.t[i]) : walkable(this.lv.t[i], fly)) || (only && !only(this, i))) continue;
        const o = this.monAt(x, y);
        if (o && !(this.isPlayer(a) && o.ally)) continue;
        if (!this.isPlayer(a) && x === this.p.x && y === this.p.y) continue;
        let s = (d[i] - here) * sign + this.rng.next() * 0.3;
        if (this.lv.clouds.some(c => c.x === x && c.y === y)) s += 1.5;
        if (s < 0.6) opts.push([x, y, s]);
      }
      return opts.sort((p, q) => p[2] - q[2])[0] || null;
    }

    // ---- time ----
    spend(delay) {
      const p = this.p; if (this.free) { this.free = false; if (!this.over) this.look(); return; }
      if (p.st.haste) delay *= 0.66;
      if (p.st.slow) delay *= 1.4;
      const before = Math.floor(this.time / 100); this.time += delay;
      for (const m of this.lv.mons.slice()) {
        if (this.over) return;
        m.energy += (delay * this.def(m).speed / 100) * (m.st.haste ? 1.5 : 1) * (m.st.slow ? 0.6 : 1);
        while (m.energy >= 100 && m.hp > 0 && !this.over) { m.energy -= 100; this.act(m); }
      }
      for (let i = before; i < Math.floor(this.time / 100) && !this.over; i++) this.tick();
      if (!this.over) this.look();
    }
    tick() {
      const p = this.p, l = this.lv, R = this.rng;
      this.turn++;
      if (p.st.pois) this.hurt(p, 1 + (p.st.pois >> 3), null, null, 'succumbed to poison');
      if (this.over) return;
      if (p.cd > 0) p.cd--;
      const mh = this.maxHp(), mm = this.maxMp();
      if (!p.st.drain && !p.st.pois) p.regenAcc += 0.07 + mh * 0.0045 + this.prop('regen') * 0.12;
      p.mpAcc += 0.05 + mm * 0.009;
      if (p.regenAcc >= 1) { const n = p.regenAcc | 0; p.regenAcc -= n; p.hp = Math.min(mh, p.hp + n); if (p.hp > mh * 0.5) this.warned = false; }
      if (p.mpAcc >= 1) { const n = p.mpAcc | 0; p.mpAcc -= n; p.mp = Math.min(mm, p.mp + n); }
      const names = { might: 'You feel less mighty.', haste: 'Time catches up with you.', stone: 'Your skin softens.', rime: 'Your rime mail melts.', conf: 'Your head clears.', brill: 'You feel ordinary again.', slow: 'You move freely again.', root: 'You tear yourself loose.', redhour: 'The red hour ends.', daybreak: 'The light around you fades.', vanish: 'You can be seen again.', marked: 'The marked hour ends.', bulwark: 'You can move again.', thorns: 'The earth is only earth again.', perfect: 'The perfect hour ends.', reshape: 'Your body forgets its other shape.', lichdom: 'Your heart starts again.', static: 'The static fades.', tempest: 'The tempest blows out.', drain: 'Warmth returns to you.', mute: 'You can speak again.' };
      for (const k of Object.keys(p.st)) if (--p.st[k] <= 0) { delete p.st[k]; if (k === 'reshape') this.fitVitals(); if (names[k]) this.say(names[k], 'dim'); }

      for (const c of l.clouds.slice()) {
        if (--c.turns <= 0) { l.clouds.splice(l.clouds.indexOf(c), 1); continue; }
        if (p.x === c.x && p.y === c.y) this.hurt(p, c.dice ? R.dice(...c.dice) / 2 : R.int(1, c.dmg), c.el, null, { fire: 'burned to death', elec: 'struck by lightning' }[c.el] || 'frozen to death');
        const m = this.monAt(c.x, c.y); if (m && !m.ally && !m.hidden) this.hurt(m, c.dice ? R.dice(...c.dice) : R.int(1, c.dmg), c.el, c.mine ? p : null);
        if (this.over) return;
      }
      for (const m of l.mons.slice()) {
        if (m.st.pois) this.hurt(m, 1 + (m.st.pois >> 3), null, p);
        if (m.hp <= 0) continue;
        for (const k of Object.keys(m.st)) if (--m.st[k] <= 0) delete m.st[k];
        if (this.def(m).regen) m.hp = Math.min(m.max, m.hp + this.def(m).regen);
        if (m.ttl && --m.ttl <= 0) { l.mons.splice(l.mons.indexOf(m), 1); if (this.sees(m)) this.say(`${cap(this.mname(m))} collapses into dust.`, 'dim'); }
      }
      if (p.st.tempest) for (const m of R.shuffle(this.hostiles()).slice(0, 2)) { this.fx.push({ type: 'bolt', fx: m.x, fy: m.y - 3, x: m.x, y: m.y, color: EL_COLOR.elec, wide: true }); this.say(`Lightning strikes ${this.mname(m)} for ${this.hurt(m, R.dice(3, 5 + p.gale / 5), 'elec', p)}.`, 'hit'); }
      for (const g of this.telegraphs.slice()) if (--g.turns <= 0) {
        this.telegraphs.splice(this.telegraphs.indexOf(g), 1);
        this.fx.push({ type: 'burst', x: g.x, y: g.y, rad: g.rad ?? 2, color: g.color || '#c04bff' });
        if (g.mine) {
          for (const [a, b] of g.cells) {
            const m = this.monAt(a, b); if (m && !m.ally && !m.hidden) this.say(`${g.mine} hits ${this.mname(m)} for ${this.hurt(m, R.dice(...g.roll), g.el, p)}.`, 'hit');
            if (p.x === a && p.y === b) { this.say(`You are caught in your own ${g.mine}!`, 'bad'); this.hurt(p, R.dice(...g.roll) / 2, g.el, null, `consumed by ${g.mine}`); }
          }
          continue;
        }
        for (const [a, b] of g.cells) {
          if (p.x === a && p.y === b) { this.say(g.hit || 'The grave-circle erupts beneath you!', 'bad'); this.hurt(p, g.share ? this.maxHp() * g.share * (g.soft ? 60 / (60 + this.ac()) : 1) : R.int(...(g.dmg || [20, 38])), g.el || 'necro', null, g.cause || 'buried in a grave-circle'); if (g.afflict && !this.over) this.afflict(p, ...g.afflict); }
          const m = this.monAt(a, b); if (m?.ally) this.hurt(m, 30, 'phys', null);
          if (g.cloud && walkable(this.tile(a, b))) this.cloud(a, b, g.cloud, R.int(3, 5), 4, false);
        }
        if (g.land && !this.over) DC.LAND[g.land](this, g);
      }
      for (const a of (this.arrivals || []).slice()) if (this.turn >= a.at && a.place === this.place) {
        this.arrivals.splice(this.arrivals.indexOf(a), 1);
        const e = l.exits.find(e => e.to === a.from) || l.exits[0], c = this.freeNear(e.at % W, (e.at / W) | 0, a.m); if (!c) continue;
        [a.m.x, a.m.y] = c; a.m.met = false; this.wake(a.m); l.mons.push(a.m); this.say(`Slow footsteps on the stairs. ${this.def(a.m).name} has followed you!`, 'bad'); this.interrupt = true;
      }
      if (p.god === 'quillith' && this.turn - (p.novel ||= this.turn) >= 500) { p.novel = this.turn; this.piety(-1); }
      if (this.quest.orb && !this.over) DC.escapeTick(this);
      DC.meltTick(this); DC.tideTick(this); DC.trapTick(this);
      l.corpses = l.corpses.filter(c => this.turn - c.turn < 200);
      // Wanderers keep long rests from being free.
      l.age = (l.age || 0) + 1;
      if (R.chance(l.age < 3000 ? 0.0025 : 0.0008) && l.mons.filter(m => !m.ally).length < 22) {
        const c = R.int(0, W * H - 1), x = c % W, y = (c / W) | 0;
        if (l.t[c] === T.FLOOR && !this.vis[c] && !this.monAt(x, y) && cheb({ x, y }, p) > 12) { const m = this.makeMon(this.pickMon(R, this.place), x, y, { state: 'hunt', stray: true }); m.tx = p.x; m.ty = p.y; l.mons.push(m); }
      }
    }

    // ---- monsters ----
    act(m) {
      const d = this.def(m), swim = d.fly || d.swim, p = this.p, R = this.rng;
      if (d.inert || m.hidden || m.st.stun) return;
      const hid = p.st.vanish && !d.boss, seesYou = this.sees(m) && !hid, dist = hid ? 99 : cheb(m, p);
      if (m.ally) return this.actAlly(m, d);
      if (m.state === 'sleep' && d.traits?.sleeper) { if (seesYou && dist <= 2) { this.wake(m); this.say(`${cap(this.mname(m))} tears itself out of the ice!`, 'bad'); this.interrupt = true; } return; }
      if (m.state === 'sleep' || m.state === 'wander') {
        if (seesYou) {
          const c = (m.state === 'sleep' ? 0.24 : 0.75) * (d.boss ? 9 : 1) * (1 - dist * 0.06) * (10 / (10 + this.stealth()));
          if (R.chance(c)) { this.wake(m); if (dist > 1) this.say(`${cap(this.mname(m))} notices you!`, 'warn'); if (p.god === 'vesk') this.piety(-1); for (const o of this.lv.mons) if (!o.ally && o.k === m.k && cheb(o, m) <= 4) this.wake(o); }
          else this.train('stealth', 0.25);
        }
        if (m.state === 'wander' && R.chance(0.5)) this.shuffle(m, d);
        return;
      }
      if (seesYou) { m.tx = p.x; m.ty = p.y; m.lost = 0; }
      else if (!d.traits?.relentless && (m.lost = (m.lost || 0) + 1) > 14) { if (!d.boss) { m.state = 'wander'; return; } [m.tx, m.ty] = m.home || [m.x, m.y]; m.hp = Math.min(m.max, m.hp + 1); }
      if (m.st.conf && R.chance(0.6)) return this.shuffle(m, d);
      if (m.st.fear || (d.coward && m.hp < m.max * 0.3 && !m.st.brave)) {
        if (d.coward && !m.st.fear && R.chance(0.08)) m.st.brave = 20;
        const s = this.stepBy(m, this.flood(p.x, p.y, swim), -1, swim);
        if (s) return this.step(m, s);
      }
      // Pick on whoever is closest: the player or a servant.
      const foe = this.lv.mons.filter(o => o.ally && cheb(o, m) <= 5).concat(seesYou || dist === 1 ? [p] : []).sort((a, b) => cheb(a, m) - cheb(b, m) || 0).sort((a, b) => (d.boss ? this.isPlayer(b) - this.isPlayer(a) : 0))[0];
      if (!m.image && this.hook(m, 'onTurn', foe)) return;
      if (m.image) { /* a false copy only walks about */ } else if (foe && this.isPlayer(foe) || (foe && d.ranged)) {
        const fd = cheb(foe, m);
        if (d.spells && fd <= 8 && R.chance(0.3) && this.monCast(m, d, foe, R.pick(d.spells))) return;
        if (d.ranged && fd > 1 && this.sees(m) && R.chance(0.75)) return this.monShoot(m, d, foe, d.ranged.dmg + d.hd * 0.8, 'phys', d.ranged.name, d.ranged.color, true);
      }
      if (foe && cheb(foe, m) === 1) {
        this.monHit(m, d, foe);
        if (this.isPlayer(foe) && p.st.static && m.hp > 0) this.say(`Static shocks ${this.mname(m)} for ${this.hurt(m, R.dice(1, 4 + p.shock / 5), 'elec', p)}.`, 'hit');
        return;
      }
      if (d.erratic && R.chance(d.erratic)) return this.shuffle(m, d);
      const to = foe || { x: m.tx ?? p.x, y: m.ty ?? p.y };
      const s = this.stepBy(m, this.flood(to.x, to.y, swim), 1, swim);
      if (s) this.step(m, s);
    }
    step(m, [x, y]) {
      if (m.held > this.turn) return; // rooted by Thornsong
      if (this.tile(x, y) === T.DOOR) this.setTile(x, y, T.OPEN);
      if (this.sees(m) || this.vis[idx(x, y)]) this.fx.push({ type: 'step', who: m.id, x: m.x, y: m.y });
      if (this.tile(x, y) === T.ICE) { const d = this.def(m); if (!d.fly && d.branch !== 'rime') { const n = DC.slideEnd(this.lv.t, idx(m.x, m.y), x - m.x, y - m.y, i => this.monAt(i % W, (i / W) | 0) || i === idx(this.p.x, this.p.y)); x = n % W; y = (n / W) | 0; } }
      m.x = x; m.y = y;
    }
    shuffle(m, d) {
      const o = DIRS.map(([a, b]) => [m.x + a, m.y + b]).filter(([x, y]) => walkable(this.tile(x, y), d.fly || d.swim) && (!d.only || d.only(this, idx(x, y))) && !this.monAt(x, y) && (x !== this.p.x || y !== this.p.y));
      if (o.length) this.step(m, this.rng.pick(o));
    }
    actAlly(m, d) {
      const p = this.p, foe = this.hostiles().filter(o => !this.def(o).inert && o.state !== 'sleep').sort((a, b) => cheb(a, m) - cheb(b, m))[0];
      if (foe && cheb(foe, m) === 1) {
        if (this.rng.chance(this.hitChance(9 + d.hd * 1.3, this.def(foe).ev))) {
          const n = Math.max(1, this.dmgRoll(d.dmg) * (p.god === 'orumai' ? 1 + p.piety / 200 : 1) * (this.amulet('the beastmaster') ? 1.33 : 1) - this.rng.int(0, this.def(foe).ac));
          this.fx.push({ type: 'lunge', who: m.id, x: foe.x, y: foe.y }); this.hurt(foe, n, 'phys', m);
        }
        return;
      }
      if (!foe && cheb(m, p) <= 2) return this.rng.chance(0.3) ? this.shuffle(m, d) : undefined;
      const to = foe || p, s = this.stepBy(m, this.flood(to.x, to.y, d.fly), 1, d.fly);
      if (s) this.step(m, s);
    }
    monHit(m, d, foe) {
      const p = this.p, R = this.rng; this.fx.push({ type: 'lunge', who: m.id, x: foe.x, y: foe.y });
      if (m.image) { if (this.isPlayer(foe)) this.say(`${cap(this.mname(m))} passes through you like smoke.`, 'dim'); return; }
      if (this.seemed(foe)) return;
      const acc = 9 + d.hd * 1.15;
      if (!this.isPlayer(foe)) { if (R.chance(this.hitChance(acc, this.def(foe).ev))) this.hurt(foe, Math.max(1, this.dmgRoll(d.dmg) - R.int(0, this.def(foe).ac)), 'phys', m); return; }
      this.train('dodging', 0.6 * (this.enc() < 2 ? 1 : 0.3)); if (p.equip.body && DC.ITEMS[p.equip.body.k].ac > 2) this.train('armour', 0.7);
      if (!R.chance(this.hitChance(acc, this.ev()))) {
        this.num(p, 'dodge', '#9fd0ff'); this.say(`${cap(this.mname(m))} misses you.`, 'dim');
        const w = this.weapon(); if (w.skill === 'long' && R.chance(0.25)) { this.say('You riposte!', 'good'); this.strike(m, { mult: 0.7 }); }
        return;
      }
      if (p.equip.shield) { this.train('shields', 1); if (R.chance(this.blockChance())) { this.num(p, 'block', '#d0d0ff'); this.say(`You block ${this.mname(m)}.`, 'dim'); if (p.god === 'brannoc') this.piety(0.5); return; } }
      let n = this.dmgRoll(d.dmg * dmgScale(d) * (m.small ? 0.6 : 1) * (m.surge ? 1.5 : 1)); m.surge = false; n = Math.max(0, n - R.int(0, Math.round(this.ac() * 0.8)));
      if (d.el) n += this.resist(p, n * 0.3, d.el);
      if (!n) { this.say(`${cap(this.mname(m))} hits your armour.`, 'dim'); if (p.god === 'brannoc') this.piety(0.5); this.num(p, '0', '#ccc'); return; }
      this.say(`${cap(this.mname(m))} hits you for ${Math.round(n)}.`, 'hurt');
      this.hurt(p, n, 'phys', m);
      if (this.over) return;
      this.hook(m, 'onHit', p, n);
      if (d.poison && R.chance(0.5)) this.poison(p, d.poison);
      if (d.drain && !this.res('necro') && R.chance(0.35)) { if (!p.st.drain) this.say('The cold touch drains you.', 'bad'); this.afflict(p, 'drain', 10); }
      if (p.st.thorns && m.hp > 0) this.hurt(m, n * 0.5, 'phys', p);
    }
    // The Cloak of Seeming: some attacks land on an image of you.
    seemed(foe) { if (!this.isPlayer(foe) || !this.worn('seeming') || !this.rng.chance(0.15)) return false; this.num(foe, 'image', '#c08bff'); this.say('The blow goes through an image of you.', 'good'); return true; }
    monShoot(m, d, foe, dmg, el, name, color, physical) {
      const R = this.rng;
      for (const [a, b] of DC.line(this.lv.t, m.x, m.y, foe.x, foe.y).slice(0, -1)) { const o = this.monAt(a, b); if (o && !o.ally) { const s = this.stepBy(m, this.flood(foe.x, foe.y, d.fly), 1, d.fly); if (s) this.step(m, s); return true; } }
      this.fx.push({ type: 'bolt', fx: m.x, fy: m.y, x: foe.x, y: foe.y, color });
      if (this.seemed(foe)) return true;
      const ev = this.isPlayer(foe) ? this.ev() : this.def(foe).ev;
      if (this.isPlayer(foe)) { this.train('dodging', 0.6); if (foe.equip.shield && physical && R.chance(this.blockChance())) { this.say(`You block the ${name}.`, 'dim'); return true; } }
      if (!R.chance(this.hitChance(12 + d.hd, ev))) { if (this.isPlayer(foe)) this.say(`${cap(this.mname(m))}: ${name} misses you.`, 'dim'); return true; }
      let n = this.dmgRoll(dmg * dmgScale(d));
      if (this.isPlayer(foe)) n = Math.max(1, n - R.int(0, physical ? this.ac() : this.ac() >> 2));
      n = this.hurt(foe, n, el, m);
      if (this.isPlayer(foe)) { this.say(`${cap(this.mname(m))} hits you with ${physical ? (/^[aeiou]/.test(name) ? 'an ' : 'a ') : ''}${name} for ${n}.`, 'hurt'); if (physical && d.ranged?.poison && !this.over) this.poison(foe, d.ranged.poison); }
      return true;
    }
    monCast(m, d, foe, k) {
      const s = DC.MSPELLS[k], R = this.rng; if (m.st.silence) return false;
      if (s.dmg) {
        if (!this.sees(m)) return false;
        this.monShoot(m, d, foe, 5 + d.hd * s.dmg, s.el, s.name, s.color);
        if (s.slow && this.isPlayer(foe) && R.chance(0.35)) this.afflict(foe, 'slow', s.slow);
        return true;
      }
      if (k === 'mend') { const o = this.lv.mons.find(o => !o.ally && o.hp < o.max * 0.7 && cheb(o, m) <= 6 && !this.def(o).undead); if (!o) return false; o.hp = Math.min(o.max, o.hp + 8 + d.hd * 2); this.num(o, '+', '#7dff8a'); this.say(`${cap(this.mname(m))} mends ${o === m ? 'itself' : this.mname(o)}.`, 'warn'); return true; }
      if (k === 'blink') { if (cheb(m, foe) > 2 && m.hp > m.max / 2) return false; return this.teleport(m, 3, 6); }
      if (k === 'summonbones') return this.summon(m, 'zombie', 2, 6);
      return false;
    }
    summon(m, k, n, max, txt, ttl = 60) {
      if (this.lv.mons.filter(o => o.summoned && !o.ally).length >= max) return false;
      for (let i = 0; i < n; i++) { const c = this.freeNear(m.x, m.y); if (c) this.lv.mons.push(this.makeMon(k, ...c, { state: 'hunt', summoned: true, met: true, ttl })); }
      this.say(txt || `${cap(this.mname(m))} calls the dead to its side!`, 'warn'); return true;
    }
    score() { return Math.round(this.p.gold + this.p.xp + Math.max(...Object.keys(this.levels).map(k => DC.dangerOf(this.plan, k))) * 250 + this.quest.runes.length * 1500 + (this.over?.win ? 10000 + Math.max(0, (this.deep ? 30000 : 15000) - this.turn) / 5 : 0)); }
  }
  Object.assign(DC, { Game, OldSave, xpFor, cheb, cap, EL_COLOR, VIEW, BAG });
})();
