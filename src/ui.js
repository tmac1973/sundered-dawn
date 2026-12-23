// Screens, keys, mouse, sound and saving.
(() => {
  const DC = globalThis.DC, { W, T, idx, cheb, cap } = DC;
  const $ = s => document.querySelector(s);
  const tips = new WeakMap(); // element -> tip lines, or a function that gives them
  const h = (tag, props = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) if (k === 'tip') { if (v) tips.set(e, v); } else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v; else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v);
    e.append(...kids.flat(9).filter(k => k != null && k !== false)); return e;
  };
  const fill = (el, ...kids) => el.replaceChildren(...kids.flat(9).filter(k => k != null && k !== false && k !== ''));
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('sundered.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('sundered.' + k, JSON.stringify(v)); } catch { /* private mode: play on without saving */ } }, del(k) { try { localStorage.removeItem('sundered.' + k); } catch { /* same */ } } };
  const icon = (n, t = '', cls = 'ic') => h('img', { src: DC.spriteURL(n, t), class: cls, alt: '' });
  const itemIcon = it => icon(...DC.itemLook(ui.g, it));

  // ---- sound: small synthesised blips ----
  const snd = {
    on: store.get('sound', true), ctx: null,
    play(freq, dur, type = 'square', vol = 0.05, slide = 1, delay = 0) {
      if (!this.on) return;
      try {
        this.ctx ??= new AudioContext(); if (this.ctx.state === 'suspended') this.ctx.resume();
        const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
        o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
        g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur);
      } catch { this.on = false; }
    },
    cue(cls) {
      const f = { hit: () => this.play(190, 0.08, 'square', 0.04, 0.5), hurt: () => this.play(110, 0.16, 'sawtooth', 0.06, 0.45), kill: () => { this.play(260, 0.1, 'square', 0.04, 0.4); this.play(120, 0.2, 'triangle', 0.08, 0.4, 0.05); },
        item: () => this.play(620, 0.09, 'triangle', 0.06, 1.5), gold: () => { this.play(980, 0.06, 'triangle', 0.05); this.play(1300, 0.09, 'triangle', 0.05, 1, 0.05); }, art: () => [523, 659, 784, 1046].forEach((n, i) => this.play(n, 0.18, 'triangle', 0.06, 1, i * 0.08)),
        good: () => { this.play(520, 0.12, 'triangle', 0.05, 1.2); this.play(780, 0.16, 'triangle', 0.05, 1.1, 0.08); }, skill: () => this.play(700, 0.12, 'sine', 0.04, 1.3), bad: () => this.play(170, 0.3, 'sawtooth', 0.05, 0.6), warn: () => this.play(330, 0.1, 'square', 0.025, 0.8),
        god: () => [392, 494, 587].forEach(n => this.play(n, 0.5, 'sine', 0.04)), boss: () => [98, 104, 147].forEach(n => this.play(n, 0.9, 'sawtooth', 0.035, 0.8)), depth: () => [196, 233, 294].forEach((n, i) => this.play(n, 0.4, 'triangle', 0.05, 1, i * 0.13)) }[cls];
      if (f) f();
    },
  };

  const ui = (DC.ui = { g: null, modal: null, auto: null, target: null, logged: 0, snd });
  let view;

  // ---- tooltips ----
  // One box for the whole page. It follows the mouse, or sits beside whatever the keyboard has reached.
  const hint = { el: h('div', { id: 'hint', role: 'tooltip' }), owner: null, tile: null, timer: 0, x: -1, y: -1 };
  const tipOwner = e => { while (e && !tips.has(e)) e = e.parentElement; return e; };
  function showHint(lines, x, y) {
    if (!lines?.length) return hideHint();
    fill(hint.el, lines.map(l => (Array.isArray(l) ? h('p', { class: l[1] }, l[0]) : h('p', {}, l)))); hint.el.classList.add('on'); placeHint(x, y);
  }
  function placeHint(x, y) {
    const r = hint.el.getBoundingClientRect(), gap = 16, left = x + gap + r.width > innerWidth - 6 ? x - gap - r.width : x + gap, top = y + gap + r.height > innerHeight - 6 && y - gap - r.height > 6 ? y - gap - r.height : y + gap;
    hint.el.style.left = Math.max(6, Math.min(innerWidth - r.width - 6, left)) + 'px'; hint.el.style.top = Math.max(6, Math.min(innerHeight - r.height - 6, top)) + 'px';
  }
  function hideHint() { clearTimeout(hint.timer); hint.owner = hint.tile = null; hint.el.classList.remove('on'); }
  function hintFor(e, x, y) { const o = tipOwner(e); if (!o) { if (hint.owner) hideHint(); return; } if (o === hint.owner) return placeHint(x, y); clearTimeout(hint.timer); hint.tile = null; hint.owner = o; const t = tips.get(o); showHint(typeof t === 'function' ? t() : t, x, y); }
  // The page redraws itself after each turn, so look again at what lies under the mouse.
  function hintSync() { if (hint.tile != null) hideHint(); if (hint.owner && (!hint.owner.isConnected || hint.owner.closest('[hidden]'))) { hint.owner = null; hint.el.classList.remove('on'); if (hint.x >= 0) hintFor(document.elementFromPoint(hint.x, hint.y), hint.x, hint.y); } }
  function hintBoot() {
    document.body.append(hint.el);
    addEventListener('mousemove', e => { hint.x = e.clientX; hint.y = e.clientY; if (e.target.id !== 'map') hintFor(e.target, e.clientX, e.clientY); });
    document.addEventListener('mouseleave', () => { hint.x = -1; hideHint(); });
    addEventListener('focusin', e => { if (e.target.matches(':focus-visible') && tipOwner(e.target)) { const r = e.target.getBoundingClientRect(); hintFor(e.target, r.right, r.top - 16); } });
    addEventListener('focusout', () => { if (hint.owner) hideHint(); });
  }
  // The map waits a moment first, so the box does not get in the way of a moving mouse.
  function hintTile(x, y, e) {
    const i = idx(x, y); if (hint.tile === i) { hint.x = e.clientX; hint.y = e.clientY; if (hint.el.classList.contains('on')) placeHint(e.clientX, e.clientY); return; }
    hideHint(); hint.tile = i;
    hint.timer = setTimeout(() => { if (hint.tile === i && ui.g && !ui.modal && !ui.target && !ui.auto) { const t = tileTip(x, y); if (t.length) { showHint(t, hint.x, hint.y); $('#tip').textContent = ''; } } }, 220);
  }
  function tileTip(x, y) {
    const g = ui.g, i = idx(x, y); if (x < 0 || y < 0 || x >= W || y >= DC.H || !g.lv.seen[i]) return [];
    const m = g.vis[i] && lookAt(x, y), items = g.lv.items.filter(o => o.x === x && o.y === y), out = m && !m.hidden ? monTip(m) : [];
    for (const o of items) out.push(...DC.tip.item(g, o.item));
    if (!m && !items.length && g.lv.t[i] === T.ALTAR) return [...DC.tip.god(g.lv.altars[i]), ['Stand on the altar to worship.', 'dim']];
    return out;
  }
  function monTip(m) {
    const g = ui.g, d = g.def(m), [name, ...rest] = describeMon(m).split(/(?<=\.) /), mood = m.ally ? '' : d.inert ? '' : m.st.stun ? 'Stunned. It cannot act, and your hits do far more.' : m.state === 'sleep' ? 'Asleep. Your first hit does far more damage.' : m.st.fear || m.state === 'flee' ? 'Running away.' : m.state === 'wander' ? 'It has not noticed you.' : `Hunting you. For your level: ${danger(m)}.`;
    return [[name, d.lethal ? 'head bad' : 'head'], ...(mood ? [[mood, d.lethal ? 'bad' : 'gold']] : []), rest.join(' ')];
  }

  // ---- modal windows ----
  function open(title, body, onKey, cls = '') {
    close(); stop();
    const el = h('div', { class: 'shade', onclick: e => e.target === el && ui.modal?.dismiss !== false && leave() }, h('section', { class: 'win ' + cls, role: 'dialog', 'aria-label': title }, h('header', {}, h('h2', {}, title), h('button', { class: 'x', onclick: leave, 'aria-label': 'Close' }, '×')), body));
    document.body.append(el); ui.modal = { el, onKey };
    return ui.modal;
  }
  // The player closes a window. Some windows have another one waiting behind them.
  function leave() { const next = ui.modal?.then; close(); next?.(); }
  function close() { ui.modal?.el.remove(); ui.modal = null; hideHint(); }

  // ---- title and character creation ----
  const ADJ = ['Bran', 'Isolde', 'Mirk', 'Tamsin', 'Orrin', 'Vesper', 'Hob', 'Ysolt', 'Garrick', 'Nettle', 'Quill', 'Sable', 'Wren', 'Corvin'];
  const pick = a => a[Math.floor(Math.random() * a.length)];
  function show(id) { for (const s of ['#title', '#create', '#play']) $(s).hidden = s !== id; }
  function title() {
    stop(); close(); ui.g = null; show('#title');
    const saved = store.get('save', null), scores = store.get('scores', []);
    let info = null, old = false; try { const s = saved && JSON.parse(saved); old = s && s.v !== 2; if (s && !old) info = `${s.p.name}, level ${s.p.lvl} ${DC.RACES[s.p.race].name} ${DC.BACKGROUNDS[s.p.bg].name}, ${DC.placeName(s.place)}, ${levelName(s.diff)}`; } catch { store.del('save'); }
    fill($('#title'), h('div', { class: 'hero' }, icon('m_boss', '', 'bossart'), h('div', {}, h('h1', {}, 'Sundered Dawn'), h('p', { class: 'sub' }, 'Ten floors down, a dead king guards a gate. Below it, something ate the dawn.'),
      old && h('p', { class: 'bad' }, 'Your save is from an older version of the dungeon and cannot continue. ', h('button', { onclick: () => { store.del('save'); title(); } }, 'Delete the old save')),
      h('nav', {}, info && h('button', { class: 'big', onclick: () => resume(saved) }, 'Continue', h('small', {}, info)), h('button', { class: 'big', onclick: creation }, 'New game'), h('button', { class: 'big', onclick: help }, 'How to play')))),
      scores.length ? h('div', { class: 'scores' }, h('h3', {}, 'Hall of the Fallen'), h('table', {}, scores.slice(0, 8).map((s, i) => h('tr', { class: s.win ? 'won' : '' }, h('td', {}, i + 1), h('td', {}, s.score), h('td', {}, `${s.name}, level ${s.lvl} ${s.who}`), h('td', {}, levelName(s.diff)), h('td', {}, `${s.cause}${s.win ? '' : `, ${s.where || `floor ${s.depth}`}`}`))))) : h('div'));
  }
  const choice = { race: store.get('race', 'human'), bg: store.get('bg', 'fighter'), diff: DC.DIFFICULTY[store.get('diff', '')] ? store.get('diff', '') : 'standard', name: '' };
  const levelName = d => DC.DIFFICULTY[d || 'easy'].name; // scores from before there was a choice were all on Easy
  function creation() {
    stop(); close(); show('#create'); choice.name ||= pick(ADJ);
    const r = DC.RACES[choice.race], b = DC.BACKGROUNDS[choice.bg], fmt = v => (v > 0 ? '+' + v : v);
    const best = Object.entries(r.apt).filter(([k, v]) => k !== 'all' && v > 0).sort((a, c) => c[1] - a[1]).slice(0, 5), worst = Object.entries(r.apt).filter(([k, v]) => k !== 'all' && v < 0).sort((a, c) => a[1] - c[1]).slice(0, 4);
    const card = (kind, k, name, pic) => h('button', { tip: DC.tip[kind === 'race' ? 'race' : 'background'](k), class: 'card' + (choice[kind] === k ? ' sel' : ''), 'aria-pressed': choice[kind] === k, onclick: () => { choice[kind] = k; creation(); } }, pic, h('span', {}, name));
    const seed = $('#seed')?.value || '', gear = b.gear.filter(k => DC.ITEMS[k].slot !== r.noSlot), apts = list => list.map(([k, v], i) => [i ? ', ' : '', h('span', { class: 'has', tip: [[DC.SKILLS[k], 'head'], DC.SKILL_INFO[k]] }, `${DC.SKILLS[k]} ${fmt(v)}`)]);
    fill($('#create'), 
      h('div', { class: 'cols' },
        h('section', {}, h('h2', {}, 'Race'), h('div', { class: 'grid' }, Object.entries(DC.RACES).map(([k, x]) => card('race', k, x.name, icon(x.spr, '', 'pic')))),
          h('h2', {}, 'Background'), h('div', { class: 'grid bgs' }, Object.entries(DC.BACKGROUNDS).map(([k, x]) => { const d = DC.ITEMS[{ monk: 'robe', pyromancer: 'tome', cryomancer: 'tome', necromancer: 'tome', arcanist: 'tome' }[k] || x.gear[0]]; const t = d.cat === 'tome' ? { pyromancer: 'sepia(1) hue-rotate(330deg) saturate(3)', cryomancer: 'sepia(1) hue-rotate(160deg) saturate(2.5)', necromancer: 'sepia(1) hue-rotate(230deg) saturate(2.5)', arcanist: 'sepia(1) hue-rotate(270deg) saturate(3)' }[k] : d.tint || ''; return card('bg', k, x.name, icon(d.spr, t, 'pic small')); }))),
        h('aside', {}, icon(r.spr, '', 'portrait'), h('h2', {}, `${r.name} ${b.name}`), h('p', {}, r.blurb), h('p', { class: 'gold' }, r.perk), h('p', {}, b.blurb),
          h('p', {}, ['Str', 'Dex', 'Int'].map(k => [h('span', { class: 'has', tip: [DC.STAT_INFO[k]] }, `${k} ${r[k.toLowerCase()] + b[k.toLowerCase()]}`), '   '])),
          h('p', {}, h('b', {}, DC.ABILITIES[r.ability].name + ': '), DC.ABILITIES[r.ability].desc),
          best.length > 0 && h('p', { class: 'good' }, 'Learns fast: ', apts(best)), worst.length > 0 && h('p', { class: 'bad' }, 'Struggles: ', apts(worst)),
          h('p', {}, 'Starts with: ', [...gear, ...b.cons.map(c => c[0])].map((k, i) => [i ? ', ' : '', h('span', { class: 'has', tip: DC.tip.kind(k) }, (DC.ITEMS[k].cat === 'armour' || DC.ITEMS[k].cat === 'weapon' ? '' : DC.ITEMS[k].cat + ' of ') + DC.ITEMS[k].name)])), b.god && h('p', { class: 'god' }, 'Follows ', h('span', { class: 'has', tip: DC.tip.god(b.god) }, DC.GODS[b.god].name)),
          h('h3', {}, 'Difficulty'), h('div', { class: 'levels' }, Object.entries(DC.DIFFICULTY).map(([k, d]) => h('button', { class: choice.diff === k ? 'sel' : '', 'aria-pressed': choice.diff === k, onclick: () => { choice.diff = k; creation(); } }, d.name))), h('p', { class: 'dim' }, DC.DIFFICULTY[choice.diff].blurb),
          h('label', {}, 'Name ', h('input', { id: 'pname', maxlength: 18, value: choice.name, oninput: e => (choice.name = e.target.value) })), h('label', {}, 'Seed ', h('input', { id: 'seed', maxlength: 12, placeholder: 'random', value: seed, inputmode: 'numeric' })),
          h('div', { class: 'row' }, h('button', { onclick: title }, 'Back'), h('button', { onclick: () => { choice.race = pick(Object.keys(DC.RACES)); choice.bg = pick(Object.keys(DC.BACKGROUNDS)); creation(); } }, 'Surprise me'), h('button', { class: 'go', onclick: start }, 'Descend')))));
  }
  function start() {
    const s = $('#seed').value.trim(), seed = s ? (/^\d+$/.test(s) ? Number(s) % 4294967296 : DC.hashSeed(s)) : (Math.random() * 1e9) | 0;
    store.set('race', choice.race); store.set('bg', choice.bg); store.set('diff', choice.diff);
    begin(new DC.Game({ seed, race: choice.race, bg: choice.bg, diff: choice.diff, name: choice.name.trim() || 'Nameless' }));
    const first = !store.get('skilled', false), then = store.get('helped', false) ? null : () => { store.set('helped', true); help(); };
    store.set('skilled', true); skillWin({ first, then });
  }
  function resume(json) { try { begin(DC.Game.load(json)); } catch (e) { console.error(e); if (!(e instanceof DC.OldSave)) store.del('save'); title(); } }
  function begin(g) { stop(); close(); ui.ended = false; ui.target = null; ui.g = g; ui.logged = Math.max(0, g.log.length - 8); fill($('#log')); view.reset(); show('#play'); hintSync(); refresh(); }
  function save() { const g = ui.g; if (g && !g.over) store.set('save', g.save()); }

  // ---- side panel and log ----
  const bar = (cls, v, max, label) => h('div', { class: 'bar ' + cls, tip: [DC.STAT_INFO[cls]] }, h('i', { style: `width:${Math.max(0, Math.min(100, (v / max) * 100))}%` }), h('span', {}, `${label} ${Math.max(0, v)}/${max}`));
  function refresh() {
    const g = ui.g; if (!g) return;
    const p = g.p, r = DC.RACES[p.race], ab = DC.ABILITIES[r.ability], a = g.attackStats(true), foes = g.hostiles().sort((x, y) => cheb(x, p) - cheb(y, p)), spells = g.spells();
    const st = Object.keys(DC.STATUS).filter(k => p.st[k]);
    const stat = (k, v) => h('div', { tip: [DC.STAT_INFO[k]] }, h('b', {}, k), ' ' + v);
    fill($('#who'), h('div', { class: 'id' }, icon(r.spr, '', 'face'), h('div', {}, h('strong', {}, p.name), h('div', {}, `${r.name} ${DC.BACKGROUNDS[p.bg].name}`), h('div', { class: 'dim' }, `Level ${p.lvl}, turn ${g.turn}`), h('div', { class: 'dim' }, levelName(g.diff)))),
      bar('hp', p.hp, g.maxHp(), 'HP'), bar('mp', p.mp, g.maxMp(), 'MP'), bar('xp', p.xp - DC.xpFor(p.lvl), DC.xpFor(p.lvl + 1) - DC.xpFor(p.lvl), 'XP'),
      h('div', { class: 'stats' }, stat('AC', g.ac()), stat('EV', g.ev()), stat('SH', Math.round(g.blockChance() * 100) + '%'), stat('Str', g.stat('str')), stat('Dex', g.stat('dex')), stat('Int', g.stat('int')), stat('Dmg', Math.round(a.base * a.mult + a.bonus)), stat('Spd', (a.delay / 100).toFixed(2)), stat('Gold', p.gold)),
      p.statPts > 0 && h('div', { class: 'raise' }, 'Raise by 2: ', ['str', 'dex', 'int'].map(k => h('button', { tip: [DC.STAT_INFO[cap(k)]], onclick: () => { g.raiseStat(k); refresh(); } }, DC.PROPS[k]))),
      h('div', { class: 'sts' }, st.map(k => h('span', { class: DC.STATUS[k][2] ? 'bad' : 'good', tip: () => DC.tip.status(g, k) }, `${k === 'reshape' ? DC.MUTATIONS[p.shape]?.name || 'Reshaped' : DC.STATUS[k][0]} ${p.st[k]}`))));
    fill($('#acts'), 
      p.equip.weapon?.k && a.w.range ? h('button', { onclick: () => act('f'), tip: () => [['Shoot or throw', 'head'], 'At the nearest enemy.', ...DC.tip.item(g, p.equip.weapon).slice(0, -1).map((l, i) => (i ? l : [l[0], 'gold']))] }, h('kbd', {}, 'f'), a.w.skill === 'throwing' ? 'Throw' : 'Fire bow') : null,
      ...spells.slice(0, 9).map((k, i) => { const s = DC.SPELLS[k]; return h('button', { class: `sp ${s.school}` + (p.mp < s.mp ? ' off' : ''), tip: () => DC.tip.spell(g, k), onclick: () => castSpell(k) }, h('kbd', {}, i + 1), s.name, h('small', {}, `${s.mp}mp`)); }),
      h('button', { class: p.cd ? 'off' : '', tip: () => DC.tip.ability(r.ability, p.cd), onclick: () => act('a') }, h('kbd', {}, 'a'), ab.name, p.cd ? h('small', {}, p.cd) : null),
      p.god ? h('button', { class: p.piety < 25 ? 'off' : '', tip: () => [...DC.tip.power(g), `Always: ${DC.GODS[p.god].passive}`], onclick: () => act('v') }, h('kbd', {}, 'v'), DC.GODS[p.god].power, h('small', {}, `${Math.floor(p.piety)}%`)) : null,
      p.god ? h('button', { class: p.piety < 70 ? 'off' : '', tip: () => DC.tip.power(g, true), onclick: () => act('V') }, h('kbd', {}, 'V'), DC.GODS[p.god].big) : '');
    fill($('#foes'), ...foes.slice(0, 7).map(m => { const d = g.def(m); return h('div', { class: 'foe' + (d.unique ? ' uniq' : ''), onmouseenter: () => (view.hover = { x: m.x, y: m.y }), tip: () => monTip(m) }, icon(d.spr, d.tint || ''), h('div', {}, d.name, h('div', { class: 'mini' }, h('i', { style: `width:${(m.hp / m.max) * 100}%` }))), h('small', {}, d.inert ? '' : m.state === 'sleep' ? 'asleep' : m.st.fear || m.state === 'flee' ? 'fleeing' : m.state === 'wander' ? 'unaware' : danger(m))); }));
    const boss = foes.find(m => g.def(m).unique); $('#boss').hidden = !boss; if (boss) fill($('#boss'), h('span', {}, g.def(boss).name), h('div', {}, h('i', { style: `width:${(boss.hp / boss.max) * 100}%` })));
    const flee = g.quest.orb && !g.over; $('#place').classList.toggle('flee', flee);
    $('#place').textContent = flee ? `The Orb is yours. RUN! ${g.depth - 10} floor${g.depth > 11 ? 's' : ''} to the gate.` : DC.placeTitle(g.place) + (g.plan.needs && g.lichDead ? `   Runes ${g.quest.runes.length}/${g.plan.needs}` : '') + (g.lv.tide ? `   Tide ${g.lv.tide.high ? 'high' : 'low'}, turns in ${Math.max(1, g.lv.tide.next - g.turn)}` : '');
    const log = $('#log'), fresh = g.log.slice(Math.min(ui.logged, g.log.length)), cues = new Set(fresh.map(m => m.cls));
    for (const m of fresh) log.append(h('p', { class: 'm-' + (m.cls || 'plain') }, m.txt));
    ui.logged = g.log.length; if (g.log.length >= 300) { g.log.splice(0, 150); ui.logged = g.log.length; }
    while (log.childElementCount > 120) log.firstChild.remove();
    if (fresh.length) log.scrollTop = log.scrollHeight;
    for (const c of ['boss', 'art', 'depth', 'god', 'bad', 'good', 'kill', 'hurt', 'hit', 'gold', 'item', 'skill', 'warn']) if (cues.has(c)) { snd.cue(c); break; }
    view.minimap(g); hintSync();
    if (g.over && !ui.ended) ending();
  }
  const danger = m => { const d = ui.g.def(m); if (d.lethal) return 'DEADLY'; const r = (d.hd + (d.unique ? 3 : 0)) / (ui.g.p.lvl + 1); return r > 1.25 ? 'deadly' : r > 0.8 ? 'dangerous' : r > 0.45 ? 'fair' : 'easy'; };
  function describeMon(m) {
    const g = ui.g, d = g.def(m), a = g.attackStats(g.weapon().range && cheb(m, g.p) > 1), res = Object.entries(d.res || {}).map(([k, v]) => `${v < 0 ? 'weak to' : v > 1 ? 'immune to' : 'resists'} ${{ pois: 'poison', necro: 'necromancy', elec: 'lightning', cold: 'cold', fire: 'fire', holy: 'holy' }[k]}`);
    const does = [d.ranged && 'shoots arrows', d.spells && 'casts spells', d.poison && 'poisonous', d.drain && 'drains', d.split && 'splits when killed', d.regen && 'regenerates', d.speed > 105 && 'fast', d.speed < 95 && 'slow', d.fly && 'flies', ...Object.keys(d.traits || {}).map(k => ({ steal: 'steals', callkin: 'calls for help', riposte: 'punishes missed blows', raise: 'raises the dead', knockback: 'knocks you back', rally: 'leads a band', splitdeath: 'does not die once', firebomb: 'throws fire', waterambush: 'hides in water', gaze: 'has a slowing gaze', stalk: 'follows you on stairs', heal: 'heals others', web: 'traps you', relentless: 'never loses your trail', mirror: 'reflects spells', phase: 'walks through walls', silence: 'silences spells', burrow: 'digs through walls', charm: 'turns your allies', overwind: 'gets faster all the time', dim: 'dims your sight', pull: 'pulls you in', copyweapon: 'copies the brand of your weapon', charge: 'charges', slowhit: 'slows you when it hits', sleeper: 'wakes when you come near', queen: 'calls drones while her brood sacs are whole', hoar: 'freezes the floor and raises walls of ice', guardian: 'guards a rune', grab: 'holds you with its claws', tidebound: 'cannot be hurt in deep water', dig: 'opens graves', gardener: 'heals for each open grave', copies: 'makes false copies of itself', leaves: 'hides among copies of herself', front: 'its shield stops most damage from the side it faces', bomb: 'blows up when it dies', regulator: 'repeats the same six turns, and is weak on the sixth', eclipse: 'burns lines across the floor', shard: 'returns unless all three fall together' })[k])].filter(Boolean);
    return `${cap(d.name)}. ${d.lethal ? 'DEADLY: far too strong for this floor. ' : ''}HP ${m.hp}/${m.max}, AC ${d.ac}, EV ${d.ev}. ${DC.isGlamour(d) ? (m.image ? 'It casts no shadow. ' : 'It casts a shadow. ') : ''}${m.ally ? 'Serves you.' : `You hit ${Math.round(g.hitChance(a.acc, d.ev) * 100)}% of the time.`}${does.length ? ' ' + cap(does.join(', ')) + '.' : ''}${res.length ? ' ' + cap(res.join(', ')) + '.' : ''}`;
  }
  const lookAt = (x, y) => { const m = ui.g.monAt(x, y); return m?.sunk ? null : m; };
  function describe(x, y) {
    const g = ui.g, i = idx(x, y); if (x < 0 || y < 0 || x >= W || y >= DC.H || !g.lv.seen[i]) return 'Unexplored.';
    const out = [], m = g.vis[i] && lookAt(x, y);
    if (x === g.p.x && y === g.p.y) out.push(`${g.p.name}. Still alive.`); if (m) out.push(m.hidden ? 'A treasure chest.' : describeMon(m));
    for (const o of g.lv.items) if (o.x === x && o.y === y) out.push(cap(g.itemName(o.item)) + '.', ...(ui.target?.look ? DC.itemLines(g, o.item).map(l => (Array.isArray(l) ? l[0] : l)) : []));
    const tele = g.telegraphs.find(t => t.cells.some(c => c[0] === x && c[1] === y)); if (tele) out.push(tele.what || 'A grave-circle, about to erupt!');
    const grave = g.lv.graves?.find(q => q.at === i); if (grave) out.push(['A grave. It will open if something living dies near it.', 'An open grave. Step on it to fill it in.', 'A grave, filled in for good.'][grave.open]);
    const trap = g.lv.traps?.find(q => q.at === i && q.seen); if (trap) out.push(cap(DC.TRAPS[trap.kind].name) + '. Auto-explore walks round it.');
    if (g.lv.tide?.cells.includes(i)) out.push(`Tidal water. ${g.lv.tide.high ? 'It falls' : 'It rises'} in ${Math.max(1, g.lv.tide.next - g.turn)} turns.`);
    const c = g.lv.clouds.find(c => c.x === x && c.y === y); if (c) out.push({ fire: 'Flames.', elec: 'A storm cloud.' }[c.el] || 'Freezing fog.');
    const t = g.lv.t[i]; if (!out.length || t > T.OPEN) out.push(t === T.ALTAR ? `Altar of ${DC.GODS[g.lv.altars[i]].name}. ${DC.GODS[g.lv.altars[i]].passive} Stand on it to read more.` : ['Wall.', 'Floor.', 'A door.', 'An open door.', 'Deep water.', 'Shallow water, slow going.', 'Lava.', 'Stairs down.', 'Stairs up.', '', 'A treasure chest.', 'A pillar.', g.quest.key ? 'A black gate, unlocked. Stairs lead down.' : 'A black gate, locked.', g.runesLeft() ? `A door with empty places for runes. It wants ${g.runesLeft()} more.` : 'A great door. It will open at your touch.', i === g.lv.hall?.door ? 'A sealed door. It answers only to the death of its guardian.' : 'A wall that no force can break.', t === T.BRANCH ? `A way into ${DC.PLACES[DC.splitPlace(g.lv.exits.find(e => e.at === i).to)[0]].name}.` : '', 'Ice. You slide until something stops you.', 'A wall of ice. It will melt soon.'][t]);
    return out.join(' ');
  }

  // ---- windows ----
  const LET = 'abcdefghijklmnopqrstuvwxyz';
  function inventory(note) {
    const g = ui.g, p = g.p, order = ['weapon', 'armour', 'ring', 'amulet', 'potion', 'scroll', 'tome'];
    p.inv.sort((a, b) => order.indexOf(DC.ITEMS[a.k].cat) - order.indexOf(DC.ITEMS[b.k].cat));
    const info = h('div', { class: 'info' }, note && h('p', { class: 'gold' }, note), h('p', {}, 'Hover an item to see what it does. Click it or press its letter to use it.'), h('p', {}, 'To drop an item, right-click it or press Shift and its letter.'));
    const doIt = fn => { close(); fn(); after(); };
    const row = (it, key, click, drop) => h('button', { class: 'it' + (it.art ? ' art' : it.brand || it.ego ? ' ego' : ''), tip: () => DC.tip.item(g, it), onclick: click, oncontextmenu: e => { e.preventDefault(); drop?.(); } }, h('kbd', {}, key), itemIcon(it), cap(g.itemName(it)));
    const use = it => it.k === 's_encha' && g.enchantable().length > 1 ? enchantWin(it) : doIt(() => g.use(it));
    // The bag stays open after a drop, unless something happens that the player must see.
    const drop = it => {
      const top = $('.bag').scrollTop, page = $('.win').scrollTop, name = g.itemName(it); g.interrupt = false; doIt(() => g.drop(it));
      if (g.over || g.interrupt || ui.modal) return;
      inventory(`You drop ${name}.`); $('.bag').scrollTop = top; $('.win').scrollTop = page;
    };
    open('Inventory', h('div', { class: 'inv' }, h('div', {}, h('h3', {}, 'Worn (click to remove)'), ['weapon', 'body', 'shield', 'helm', 'boots', 'ring', 'amulet'].map(s => p.equip[s] ? row(p.equip[s], '', () => doIt(() => g.unequip(s))) : h('div', { class: 'it none' }, cap(s) + ': none')), info),
      h('div', { class: 'bag' }, h('h3', {}, `Bag (${p.inv.length}/${DC.BAG})`), p.inv.length ? p.inv.map((it, i) => row(it, LET[i], () => use(it), () => drop(it))) : 'Empty.')), (k, shift) => { const it = k.length === 1 && p.inv[LET.indexOf(k.toLowerCase())]; if (it) (shift ? drop : use)(it); }, 'wide split');
  }
  // The scroll is only used up when a piece is chosen. An unknown scroll shows what it is first.
  function enchantWin(it) {
    const g = ui.g, list = g.enchantable(), choose = a => { close(); g.use(it, a); after(); };
    g.identify(it); after();
    open('Enchant which armour?', h('div', {}, list.map((a, i) => h('button', { class: 'it' + (a.art ? ' art' : a.ego ? ' ego' : ''), tip: () => DC.tip.item(g, a), onclick: () => choose(a) }, h('kbd', {}, LET[i]), itemIcon(a), h('span', { class: 'grow' }, cap(g.itemName(a))), h('small', {}, `becomes +${a.plus + 1}`))),
      h('p', { class: 'dim' }, 'Press Esc to keep the scroll for later.')), k => { const a = k.length === 1 && list[LET.indexOf(k)]; if (a) choose(a); });
  }
  function spellWin() {
    const g = ui.g, list = g.spells(), all = Object.entries(DC.SPELLS).filter(([k, s]) => !list.includes(k) && (g.p.skills[s.school] > 0 || !list.length)).slice(0, 8);
    const row = (k, i) => { const s = DC.SPELLS[k]; return h('button', { tip: () => DC.tip.spell(g, k), class: `it sp ${s.school}`, onclick: () => { close(); castSpell(k); } }, h('kbd', {}, LET[i]), h('b', {}, s.name), h('span', { class: 'grow' }, s.desc), h('small', {}, `${s.mp}mp, fail ${g.failChance(k)}%`)); };
    open('Spells', h('div', {}, list.length ? list.map(row) : h('p', {}, 'You know no spells. Find a tome to begin a school of magic.'), all.length ? h('h3', {}, 'Not yet learned') : null, all.map(([k, s]) => h('div', { class: 'it none', tip: () => DC.tip.spell(g, k) }, `${s.name}: ${DC.SKILLS[s.school]} ${DC.TIER_SKILL[s.tier]}. ${s.desc}`))), k => { const i = LET.indexOf(k); if (k.length === 1 && list[i]) { close(); castSpell(list[i]); } });
  }
  // `start` is set when a new game opens it: { first: true } also explains skills, once per browser.
  function skillWin(start) {
    const g = ui.g, p = g.p;
    const row = k => { const f = p.focus[k], apt = g.apt(k); return h('button', { tip: () => DC.tip.skill(g, k), class: 'it sk' + (f === 'on' ? ' foc' : f === 'off' ? ' offed' : ''), onclick: () => { p.focus[k] = f === 'on' ? 'off' : f === 'off' ? undefined : 'on'; const top = $('.win').scrollTop; skillWin(start); $('.win').scrollTop = top; } }, h('b', {}, p.skills[k]), h('span', { class: 'grow' }, DC.SKILLS[k]), h('div', { class: 'mini' }, h('i', { style: `width:${Math.min(100, (p.sxp[k] / g.skillCost(k)) * 100)}%` })), h('small', {}, `apt ${apt > 0 ? '+' : ''}${apt}`), h('small', {}, f === 'on' ? 'focused' : f === 'off' ? 'off' : 'auto')); };
    const began = Object.entries(DC.BACKGROUNDS[p.bg].skills).sort((a, b) => b[1] - a[1]).map(([k]) => DC.SKILLS[k]).join(', '), n = Object.values(p.focus).filter(f => f === 'on').length;
    const m = open(start ? 'Choose your focus' : 'Skills', h('div', {},
      start?.first && h('div', { class: 'info' }, h('p', {}, 'You get experience from kills. It turns into skill levels, and skills make you stronger: they decide how hard you hit, how well you dodge and which spells you know.'), h('p', {}, 'By itself, experience goes to the skills you use. A focused skill gets a larger share, even when you do not use it. A skill that is off gets nothing.'), h('p', {}, 'Two or three focused skills are a good start. More than that spreads you thin. You can change this at any time with m.')),
      start && h('p', { class: 'gold' }, `Pick the skills you want to grow first. A ${DC.BACKGROUNDS[p.bg].name} starts with ${began}.`),
      h('p', { class: 'dim' }, 'Click a skill to focus it, again to switch it off, and again for auto. Hover it to see what it does.'), h('div', { class: 'two' }, Object.keys(DC.SKILLS).map(row)),
      start && h('div', { class: 'row' }, h('button', { class: 'go', onclick: leave }, h('kbd', {}, 'Enter'), n ? `Begin with ${n} focused` : 'Begin without a focus'))), start ? k => k === 'Enter' && leave() : null, 'wide');
    m.then = start?.then;
  }
  // Goes to another place floor by floor. Stops when something comes into view.
  function goPlace(place) {
    stop(); const g = ui.g; if (g.threats().length) { g.say('Not with enemies in view.', 'warn'); return after(); }
    if (!g.exitTo(place)) { g.say('You know no way there from here.', 'dim'); return after(); }
    g.interrupt = false;
    const go = () => { ui.auto = null; if (ui.g !== g || g.over) return; const at = g.place, more = g.journey(place); if (g.place !== at) { view.cam = null; if (!g.threats().length) g.interrupt = false; } after(); if (more && !g.interrupt && g.place !== place) ui.auto = setTimeout(go, 30); };
    go();
  }
  function placesWin() {
    const g = ui.g, order = [...Object.keys(g.levels), ...g.plan.branches.filter(b => g.levels[`main:${b.from}`] && !g.levels[`${b.id}:1`]).map(b => `${b.id}:1`)], rank = pl => { const [b, n] = DC.splitPlace(pl); return b === 'main' ? n : g.plan.branches.find(x => x.id === b).from + n / 10; };
    const keys = {}, list = order.sort((a, b) => rank(a) - rank(b)).map((pl, i) => {
      const l = g.levels[pl], b = DC.splitPlace(pl)[0], notes = [], here = pl === g.place, go = () => { close(); goPlace(pl); };
      if (!l) notes.push('not yet entered');
      for (const [c, k] of Object.entries(l?.altars || {})) if (l.seen[c]) notes.push(`altar of ${DC.GODS[k].name}`);
      for (const m of l?.mons || []) if (m.met && !m.ally && !m.sunk && DC.MONSTERS[m.k].unique) notes.push(DC.MONSTERS[m.k].name);
      if (b !== 'main' && g.quest.runes.includes(b) && DC.isLast(pl)) notes.push(`${DC.PLACES[b].rune} taken`);
      if (!here) keys[LET[i]] = go;
      return h('button', { class: 'it', disabled: here, onclick: go }, h('kbd', {}, LET[i] || ''), h('span', { style: b === 'main' ? '' : `color:${DC.PLACES[b].color}` }, DC.placeTitle(pl)), h('small', { class: 'dim' }, (here ? 'you are here' : '') + (here && notes.length ? '; ' : '') + notes.join('; ')));
    });
    open('Places', h('div', { class: 'places' }, g.deep && g.plan.needs > 0 && h('p', { class: 'dim' }, `Runes: ${g.quest.runes.length ? g.quest.runes.map(r => DC.PLACES[r].rune).join(', ') : 'none yet'}. The last door wants ${g.plan.needs}.`), h('p', { class: 'dim' }, 'Click or press a letter to go there. You stop when an enemy comes into view.'), list), k => keys[k]?.(), 'wide');
  }
  function charWin() {
    const g = ui.g, p = g.p, res = ['rF', 'rC', 'rP', 'rN'].map((k, i) => { const v = g.prop(k); return [i ? ', ' : '', h('span', { class: 'has', tip: [[DC.PROPS[k], 'head'], v ? cap(DC.PROP_INFO[k](v)) : 'No resistance. You take the full effect.'] }, `${DC.PROPS[k]} ${v}`)]; }), god = p.god && DC.GODS[p.god];
    open('Character', h('div', {}, h('p', {}, `${p.name}, level ${p.lvl} ${DC.RACES[p.race].name} ${DC.BACKGROUNDS[p.bg].name}`), h('p', {}, DC.RACES[p.race].perk), h('p', {}, res), h('p', {}, `Encumbrance ${g.enc().toFixed(1)}, stealth ${g.stealth().toFixed(1)}, slaying ${g.prop('slay')}, regeneration ${g.prop('regen')}, kills ${g.kills}`),
      h('p', { class: 'god' }, god ? `${god.name}, piety ${Math.floor(p.piety)}. ${god.passive}` : 'You follow no god. Altars can change that.'),
      god && h('ul', {}, [`${god.power} (v, costs 25): ${god.desc}`, `${god.big} (V, needs 70, costs 50): ${god.bigDesc}`, `Likes: ${god.like}`, `Dislikes: ${god.dislike}`].map(t => h('li', {}, t))),
      p.muts?.length > 0 && h('p', {}, 'Mutations: ' + p.muts.map(k => `${DC.MUTATIONS[k].name} (${DC.MUTATIONS[k].desc}${DC.MUTATIONS[k].cost ? `, but ${DC.MUTATIONS[k].cost}` : ''})`).join(', ') + '.'), h('p', { class: 'dim' }, `${levelName(g.diff)}, seed ${g.seed}`)));
  }
  // Nothing is decided until the button is pressed, so reading an altar is free.
  function altarWin() {
    const g = ui.g, p = g.p, k = g.lv.altars[idx(p.x, p.y)], d = DC.GODS[k], mine = p.god === k, old = p.god && DC.GODS[p.god];
    const can = !mine || (p.gold >= 40 && p.piety < 100), yes = () => { if (can) { close(); g.pray(); after(); } };
    open(d.name, h('div', { class: 'altar' }, DC.SPRITES[d.spr] ? icon(d.spr, '', 'portrait') : icon('f_altar', d.tint, 'portrait'), h('div', {},
      h('p', {}, h('b', { class: 'gold' }, 'Always: '), d.passive), h('p', {}, h('b', { class: 'gold' }, `${d.power} (v, costs 25 piety): `), d.desc), h('p', {}, h('b', { class: 'gold' }, `${d.big} (V, needs 70 piety, costs 50): `), d.bigDesc), h('p', {}, h('b', { class: 'gold' }, 'Likes: '), d.like), h('p', {}, h('b', { class: 'gold' }, 'Dislikes: '), d.dislike), h('p', {}, h('b', { class: 'gold' }, 'Good for: '), d.suits),
      h('p', { class: 'dim' }, 'You start with 25 piety. Kills raise it, to 100 at most, and so does offering 40 gold at this god\'s altars.'),
      mine ? h('p', { class: 'god' }, `You already follow this god. Piety ${Math.floor(p.piety)}, gold ${p.gold}.`) : old && h('p', { class: 'bad' }, `You would leave ${old.name} and lose your ${Math.floor(p.piety)} piety. ${old.passive} ${old.power}: ${old.desc}`),
      h('div', { class: 'row' }, h('button', { class: 'go', disabled: !can, onclick: yes }, h('kbd', {}, 'y'), mine ? (p.piety >= 100 ? 'Piety is full' : p.gold < 40 ? 'Offering needs 40 gold' : 'Offer 40 gold (+15 piety)') : old ? 'Switch to this god' : 'Worship'), h('button', { onclick: close }, h('kbd', {}, 'n'), mine ? 'Leave' : 'Walk away')))), key => { if (key === 'y') yes(); else if (key === 'n') close(); });
  }
  function help() {
    const rows = [['Arrows, numpad, hjklyubn', 'Move and attack (yubn are diagonals)'], ['Mouse', 'Click to walk or attack, hover to inspect, right-click for details'], ['o', 'Auto-explore'], ['Tab', 'Attack the nearest enemy'], ['D', 'Places: where you have been, and quick travel'], ['f', 'Shoot, throw, or repeat your last attack spell'], ['1 to 9, or z', 'Cast a spell'], ['a', 'Racial ability'], ['v / V', 'Your god\'s small power (25 piety) / large power (needs 70, costs 50)'], ['r or 5', 'Rest until healed'], ['s or .', 'Wait one turn'], ['i', 'Inventory. There, a letter uses an item and Shift + letter drops it'], ['m / C', 'Skills / character'], ['> and <', 'Walk to the stairs, then use them'], ['g / c', 'Pick up / close a door'], ['p, or click yourself', 'At an altar: read about its god, then choose'], ['x', 'Look around'], ['Mouse wheel, + / -', 'Zoom the map'], ['M', 'Mute'], ['Esc', 'Menu']];
    open('How to play', h('div', {}, h('p', {}, 'Kill the Lich King on floor 10, take his key, and go through the gate behind his throne. Floors 11 to 14 each hide a way into a branch. Three branches give you the three runes that open the door on floor 15. Take the Orb from behind it, and carry it back up to the gate. Time passes only when you act. Death is permanent.'), h('table', { class: 'keys' }, rows.map(([k, v]) => h('tr', {}, h('td', {}, h('kbd', {}, k)), h('td', {}, v)))),
      h('ul', {}, ['Unknown potions and scrolls are best tried at full health, before you need them.', 'Sleeping monsters (z) take huge damage, most of all from short blades.', 'Fight in corridors and doorways. Leave by the stairs when a fight goes wrong.', 'Heavy armour hurts dodging, stealth and spellcasting until your skills catch up.', 'The Lich King will not stay dead while his phylacteries stand.', 'When the floor glows, move off it before it strikes.', 'A red warning names a monster that is far too strong for its floor. Nobody will think less of you for leaving.', 'A branch has three floors. The third holds a rune, behind a guardian. You need three runes; a fourth is worth points.', 'Each branch has its own rule: ice, tides, traps, graves or false faces. Look around with x when something seems odd.', 'Auto-explore walks round every trap you have seen. A quick eye (Dex) finds them sooner.', 'An amulet does one thing no other item does. Read it with i before you decide.', 'Polearms reach over one tile. Thrown weapons come back to your hand by themselves.', 'Once you hold the Orb, do not stand and fight. Run.'].map(t => h('li', {}, t)))), k => (k === 'Enter' || k === ' ') && close());
  }
  function menu() {
    open('Menu', h('div', { class: 'menu' }, h('button', { onclick: close }, 'Resume'), h('button', { onclick: help }, 'How to play'), h('button', { onclick: () => { mute(); menu(); } }, `Sound: ${snd.on ? 'on' : 'off'}`), h('button', { onclick: () => { save(); title(); } }, 'Save and quit to title'),
      h('button', { class: 'danger', onclick: () => open('Abandon this character?', h('div', { class: 'menu' }, h('p', {}, 'They will be lost for good.'), h('button', { onclick: menu }, 'Keep playing'), h('button', { class: 'danger', onclick: () => { close(); ui.g.over = { win: false, cause: 'gave up' }; refresh(); } }, 'Abandon'))) }, 'Abandon character')));
  }
  function mute() { snd.on = !snd.on; store.set('sound', snd.on); }
  function ending() {
    const g = ui.g, p = g.p, win = g.over.win; ui.ended = true; stop(); store.del('save');
    const rec = { score: g.score(), name: p.name, lvl: p.lvl, who: `${DC.RACES[p.race].name} ${DC.BACKGROUNDS[p.bg].name}`, cause: g.over.cause, depth: g.depth, where: DC.placeName(g.place), diff: g.diff, win };
    store.set('scores', [...store.get('scores', []), rec].sort((a, b) => b.score - a.score).slice(0, 20));
    if (win) snd.cue('art'); else [220, 185, 147, 98].forEach((n, i) => snd.play(n, 0.5, 'sawtooth', 0.05, 0.9, i * 0.22));
    const kills = Object.entries(g.killed).sort((a, b) => b[1] - a[1]).slice(0, 10), top = Object.entries(p.skills).filter(s => s[1]).sort((a, b) => b[1] - a[1]).slice(0, 5), unk = p.inv.filter(i => i.k === 'p_heal').reduce((a, i) => a + i.n, 0);
    setTimeout(() => {
      if (ui.g !== g) return;
      const m = open(win ? 'The dawn is yours' : 'You have died', h('div', { class: 'end' }, h('div', { class: 'endpic' }, win ? icon('i_orb', '', 'portrait') : icon(DC.RACES[p.race].spr, 'grayscale(1)', 'portrait')), h('p', { class: win ? 'good' : 'bad' }, `${p.name} the ${rec.who} ${g.over.cause} on ${DC.placeName(g.place)}, turn ${g.turn}.`), h('p', { class: 'score' }, `Score ${rec.score}`),
        h('p', {}, `Level ${p.lvl}, ${g.kills} kills, ${p.gold} gold. Best skills: ${top.map(([k, v]) => `${DC.SKILLS[k]} ${v}`).join(', ') || 'none'}.`), h('div', { class: 'kills' }, kills.map(([k, n]) => h('span', { tip: [[cap(DC.MONSTERS[k].name), 'head'], `You killed ${n}.`] }, icon(DC.MONSTERS[k].spr, DC.MONSTERS[k].tint || ''), `×${n}`))), !win && unk > 0 && h('p', { class: 'dim' }, `${unk} mending potion${unk > 1 ? 's' : ''} went undrunk.`), h('p', { class: 'dim' }, `${levelName(g.diff)}, seed ${g.seed}`),
        h('div', { class: 'row' }, h('button', { onclick: () => { ui.ended = false; title(); } }, 'Title'), h('button', { class: 'go', onclick: () => { ui.ended = false; creation(); } }, 'Try again'))));
      m.dismiss = false; m.el.querySelector('.x').remove();
    }, 900);
  }

  // ---- acting ----
  function zoom(px) { view.setZoom(px); store.set('zoom', view.zoom); view.hover = null; if (!ui.target) $('#tip').textContent = ''; }
  let saveT = 0;
  function after() { refresh(); clearTimeout(saveT); saveT = setTimeout(save, 400); }
  function stop() { clearTimeout(ui.auto); ui.auto = null; }
  // Repeats step() until it returns false or something interrupts.
  function run(step) {
    stop(); const g = ui.g; g.interrupt = false; let n = 0;
    const go = () => { ui.auto = null; if (ui.g !== g || g.over) return; const d = g.place, more = step(n++); after(); if (more && !g.interrupt && !g.over && g.place === d && n < 500) ui.auto = setTimeout(go, 38); };
    go();
  }
  const explore = () => run(() => { const g = ui.g, r = g.explore(); if (r === 'done') g.say(g.lv.seen[g.exit('down')?.at] ? 'Nothing left to explore. Press > for the stairs.' : DC.isThrone(g.place) ? (g.deep && g.lichDead ? 'Nothing left to explore. The gate is open (>).' : 'Nothing left to explore but the throne.') : g.place === 'main:15' && !g.quest.boss ? (g.runesLeft() ? `Only the great door is left. It wants ${g.runesLeft()} more runes.` : 'Only the great door is left. Walk into it when you are ready.') : 'Nothing left to explore here.', 'dim'); return r === 'moved'; });
  const walkTo = (x, y) => run(() => ui.g.travel(x, y) && !(ui.g.p.x === x && ui.g.p.y === y));
  function goStairs(dir) {
    const g = ui.g, here = g.exitHere(); if (dir === 'down' && here?.dir === 'branch') { g.stairs('down'); view.cam = null; return; }
    const s = g.exit(dir)?.at; if (s == null) return g.say('There is nothing below this.', 'dim');
    if (idx(g.p.x, g.p.y) === s) { g.stairs(dir); view.cam = null; return; }
    if (!g.lv.seen[s]) return g.say(`You have not found the stairs ${dir} yet.`, 'dim');
    if (g.threats().length) return g.say('Not with enemies in view.', 'warn');
    walkTo(s % W, (s / W) | 0); return 'auto';
  }
  function castSpell(k) {
    const g = ui.g, s = DC.SPELLS[k]; if (g.over) return;
    if (s.target === 'self') { g.cast(k); after(); return; }
    if (g.p.mp < s.mp) { g.say(`You need ${s.mp} mana for ${s.name}.`, 'warn'); after(); return; }
    aim(s.name, (x, y) => g.cast(k, x, y), s.rad);
  }
  // Targeting: arrows or mouse to move, Tab for the next enemy, Enter or click to confirm.
  function aim(label, fn, rad = 0, look = false) {
    stop(); const g = ui.g, foes = g.hostiles().sort((a, b) => cheb(a, g.p) - cheb(b, g.p)), f = foes[0] || g.p;
    ui.target = { label, fn, rad, look, foes, i: 0 }; view.cursor = {}; setCursor(f.x, f.y);
  }
  function setCursor(x, y) {
    const g = ui.g, t = ui.target; x = Math.max(0, Math.min(W - 1, x)); y = Math.max(0, Math.min(DC.H - 1, y));
    view.cursor = { x, y, rad: t.rad, path: t.look ? null : DC.line(g.lv.t, g.p.x, g.p.y, x, y) };
    $('#tip').textContent = (t.look ? 'Look: ' : `${t.label}: choose a target (Enter or click, Tab for next, Esc to cancel). `) + describe(x, y);
  }
  function endAim(fire) { const t = ui.target, c = view.cursor; ui.target = null; view.cursor = null; $('#tip').textContent = ''; if (fire && !t.look) { t.fn(c.x, c.y); after(); } }

  const MOVES = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], h: [-1, 0], j: [0, 1], k: [0, -1], l: [1, 0], y: [-1, -1], u: [1, -1], b: [-1, 1], n: [1, 1] };
  const PAD = { Numpad8: [0, -1], Numpad2: [0, 1], Numpad4: [-1, 0], Numpad6: [1, 0], Numpad7: [-1, -1], Numpad9: [1, -1], Numpad1: [-1, 1], Numpad3: [1, 1] };
  function act(key) {
    const g = ui.g; if (!g || g.over) return; stop();
    if (MOVES[key]) { g.move(...MOVES[key]); return after(); }
    if (/^[1-9]$/.test(key) && key !== '5' || (key === '5' && g.spells()[4])) { const s = g.spells()[key - 1]; if (s) castSpell(s); return; }
    switch (key) {
      case 'o': return explore();
      case 'Tab': g.autofight(); break;
      case 'f': {
        const m = g.nearest(), q = g.p.quick; if (!m) { g.say('No enemies in view.', 'dim'); break; }
        if (g.weapon().range) g.fire(m.x, m.y); else if (g.weapon().skill === 'polearms' && g.canReach(m)) g.melee(m); else if (q && g.spells().includes(q)) g.cast(q, m.x, m.y); else g.say('You have nothing to shoot or throw, and no attack spell ready.', 'dim'); break;
      }
      case 'z': return spellWin();
      case 'a': { const a = DC.ABILITIES[DC.RACES[g.p.race].ability]; if (a.target && !g.p.cd) return aim(a.name, (x, y) => g.ability(x, y)); g.ability(); break; }
      case 'v': g.invoke(); break;
      case 'V': g.invoke(true); break;
      case 'p': if (g.tile(g.p.x, g.p.y) === T.ALTAR) return altarWin(); g.pray(); break;
      case 'r': case '5': g.rest(); break;
      case 's': case '.': g.wait(); break;
      case 'g': case ',': { const n = g.lv.items.length; g.pickup(true); if (g.lv.items.length < n) { if (!g.over) g.spend(100); } else g.say('There is nothing to pick up here.', 'dim'); break; }
      case 'c': g.closeDoor(); break;
      case '>': if (goStairs('down') === 'auto') return; break;
      case '<': if (goStairs('up') === 'auto') return; break;
      case 'i': return inventory();
      case 'm': return skillWin();
      case 'C': case '@': return charWin();
      case 'D': return placesWin();
      case 'x': return aim('', null, 0, true);
      case '?': return help();
      case 'M': mute(); g.say(`Sound ${snd.on ? 'on' : 'off'}.`, 'dim'); break;
      case '+': case '=': zoom(view.size() + 8); break;
      case '-': zoom(view.size() - 8); break;
      case 'Escape': return menu();
      default: return;
    }
    after();
  }
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (ui.modal) { if (e.key === 'Escape' && ui.modal.dismiss !== false) { e.preventDefault(); leave(); } else if (ui.modal.onKey && e.key !== 'Tab') { if (e.key === 'Enter' && document.activeElement?.closest?.('.win button')) return; ui.modal.onKey(e.key, e.shiftKey); } return; }
    if (!ui.g || $('#play').hidden) return;
    const mv = e.code.startsWith('Numpad') ? PAD[e.code] : MOVES[e.key];
    if (ui.target) {
      e.preventDefault(); const c = view.cursor, t = ui.target;
      if (mv) setCursor(c.x + mv[0], c.y + mv[1]); else if (e.key === 'Escape' || (t.look && e.key === 'x')) endAim(false); else if (e.key === 'Enter' || e.key === 'f' || e.key === ' ') endAim(true);
      else if (e.key === 'Tab' && t.foes.length) { t.i = (t.i + 1) % t.foes.length; setCursor(t.foes[t.i].x, t.foes[t.i].y); }
      return;
    }
    if (e.key === 'Tab' || e.key.startsWith('Arrow') || e.key === ' ' || e.key === "'") e.preventDefault();
    if (document.activeElement?.tagName === 'BUTTON') document.activeElement.blur();
    if (ui.auto) { stop(); if (!mv) return; }
    if (e.code.startsWith('Numpad') && mv) { ui.g.over || (ui.g.move(...mv), after()); return; }
    act(e.code === 'Numpad5' ? 'r' : e.key);
  }
  function click(e) {
    const g = ui.g; if (!g || g.over || ui.modal) return; const [x, y] = view.toTile(e.clientX, e.clientY);
    if (ui.target) { setCursor(x, y); return endAim(true); }
    if (ui.auto) return stop();
    const m = g.vis[idx(x, y)] && lookAt(x, y), d = cheb(g.p, { x, y });
    if (m && !m.ally && !m.hidden) { if (g.weapon().range && d > 1 && g.inRange(m)) g.fire(x, y); else if (d === 2 && g.canReach(m)) g.melee(m); else if (d === 1) g.move(x - g.p.x, y - g.p.y); else { const s = g.stepBy(g.p, g.flood(x, y), 1); if (s) g.move(s[0] - g.p.x, s[1] - g.p.y); } return after(); }
    if (d === 0) { if (g.tile(x, y) === T.ALTAR) return altarWin(); const e = g.exitHere(); if (e?.to) goStairs(e.dir === 'up' ? 'up' : 'down'); else g.wait(); return after(); }
    if (d === 1) { g.move(x - g.p.x, y - g.p.y); return after(); }
    if (g.threats().length) { const s = g.stepBy(g.p, g.flood(x, y), 1); if (s) g.move(s[0] - g.p.x, s[1] - g.p.y); return after(); }
    walkTo(x, y);
  }

  async function boot() {
    view = ui.view = new DC.View($('#map'), $('#mini'));
    try { await DC.loadSprites(); } catch (e) { $('#title').textContent = `Could not load the art (${e.message}). Run "npm run sprites" and reload.`; return; }
    view.zoom = store.get('zoom', 0);
    addEventListener('keydown', onKey); addEventListener('pagehide', save);
    $('#map').addEventListener('click', click);
    $('#map').addEventListener('mousemove', e => { if (!ui.g) return; const [x, y] = view.toTile(e.clientX, e.clientY); if (ui.target) return setCursor(x, y); if (view.hover?.x === x && view.hover?.y === y) return hintTile(x, y, e); view.hover = { x, y }; hideHint(); $('#tip').textContent = describe(x, y); hintTile(x, y, e); });
    let wheel = 0;
    $('#map').addEventListener('wheel', e => {
      e.preventDefault(); if (!ui.g) return;
      wheel -= e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1) * (e.ctrlKey ? 6 : 1); // trackpad pinches arrive as small ctrl+wheel steps
      const px = Math.trunc(wheel / 12); if (px) { wheel -= px * 12; zoom(view.size() + Math.max(-12, Math.min(12, px))); }
    }, { passive: false });
    $('#map').addEventListener('mouseleave', () => { hideHint(); view.hover = null; if (!ui.target) $('#tip').textContent = ''; });
    $('#map').addEventListener('contextmenu', e => { e.preventDefault(); if (ui.target) return endAim(false); if (!ui.g) return; const [x, y] = view.toTile(e.clientX, e.clientY); const t = tileTip(x, y); open('You see', t.length ? h('div', { class: 'see' }, t.map(l => h('p', { class: Array.isArray(l) ? l[1] : '' }, Array.isArray(l) ? l[0] : l))) : h('p', {}, describe(x, y))); });
    $('#mini').addEventListener('click', e => { const g = ui.g, r = e.target.getBoundingClientRect(); if (g && !g.over && !g.threats().length) walkTo(Math.floor(((e.clientX - r.left) / r.width) * W), Math.floor(((e.clientY - r.top) / r.height) * DC.H)); });
    tips.set($('#mini'), ['The map so far. Click it to travel there.']);
    const KEYS = { o: 'Walks to what you have not seen yet. Stops when an enemy comes into view.', Tab: 'Attacks the nearest enemy, or walks up to it.', r: 'Rests until you are healed or something appears.', i: 'What you wear and carry.', z: 'The spells you know, and the next ones.', m: 'Your skills, and which of them to train.', '>': 'Walks to the stairs down. On the stairs, goes down.', '?': 'How to play, and every key.' };
    for (const b of document.querySelectorAll('[data-key]')) tips.set(b, [KEYS[b.dataset.key]]);
    hintBoot();
    for (const b of document.querySelectorAll('[data-key]')) b.addEventListener('click', () => { if (!ui.target) act(b.dataset.key); });
    const loop = now => { if (ui.g && !$('#play').hidden) view.draw(ui.g, now); requestAnimationFrame(loop); };
    requestAnimationFrame(loop); title();
  }
  ui.begin = begin; ui.act = act; ui.refresh = refresh; boot();
})();
