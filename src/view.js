// Draws the map: tiles, actors, effects, light. Reads the game and never changes it.
(() => {
  const DC = (globalThis.DC ??= {});
  const { T, W, H, idx, opaque } = DC;
  const hash = (x, y) => { let h = Math.imul(x * 374761393 + y * 668265263, 1274126177); return ((h ^ (h >>> 13)) >>> 0) % 997; };
  const FLOORISH = t => t !== T.WALL && t !== T.SEALED;

  class View {
    constructor(cv, mini) { this.cv = cv; this.c = cv.getContext('2d'); this.mini = mini; this.zoom = 0; this.sets = {}; this.fx = []; this.pos = {}; this.cam = null; this.cursor = null; this.hover = null; this.shake = 0; }
    reset() { this.fx = []; this.pos = {}; this.cam = null; this.cursor = this.hover = null; }
    size() { const w = this.cv.clientWidth; return this.zoom || (w >= 1000 ? 64 : 48); }
    // Whole pixels only, so tiles never show seams. The camera scales too, so the view does not jump.
    setZoom(px) {
      const old = this.size(), v = [this.cv.clientWidth, this.cv.clientHeight]; this.zoom = Math.round(Math.max(24, Math.min(128, px)));
      if (this.cam) this.cam = this.cam.map((c, i) => ((c + v[i] / 2) * this.zoom) / old - v[i] / 2);
    }
    set(g, theme) { const k = g.seed + theme.id; return (this.sets[k] ??= DC.makeTileset(theme, g.seed)); }

    // Pull effects out of the game and give them times.
    absorb(g, now) {
      for (const f of g.fx) {
        if (f.type === 'step') { this.pos[f.who] = { x: f.x, y: f.y, t: now, k: 'step' }; continue; }
        if (f.type === 'lunge') { this.pos[f.who] = { x: f.x, y: f.y, t: now, k: 'lunge' }; continue; }
        const same = this.fx.filter(o => f.type === 'num' && o.type === 'num' && o.x === f.x && o.y === f.y && now - o.t < 250).length;
        this.fx.push({ ...f, t: now + (f.type === 'num' ? same * 90 : f.type === 'burst' ? 60 : 0), dur: { num: 800, bolt: 190, burst: 330 }[f.type] });
        if (f.type === 'num' && f.color === '#ff5d5d') this.shake = Math.min(8, this.shake + (+f.txt / g.maxHp()) * 22);
      }
      g.fx.length = 0;
    }
    actorPos(id, x, y, now) {
      const p = this.pos[id]; if (!p) return [x, y];
      const u = (now - p.t) / 110;
      if (u >= 1) { delete this.pos[id]; return [x, y]; }
      if (p.k === 'lunge') { const s = Math.sin(u * Math.PI) * 0.35; return [x + (p.x - x) * s, y + (p.y - y) * s]; }
      if (Math.abs(p.x - x) > 2 || Math.abs(p.y - y) > 2) return [x, y];
      return [p.x + (x - p.x) * u, p.y + (y - p.y) * u];
    }
    toTile(px, py) { const r = this.cv.getBoundingClientRect(), S = this.size(); return [Math.floor((px - r.left + this.ox) / S), Math.floor((py - r.top + this.oy) / S)]; }

    draw(g, now) {
      const { cv, c } = this, dpr = window.devicePixelRatio || 1, vw = cv.clientWidth, vh = cv.clientHeight;
      if (!vw || !vh) return;
      if (cv.width !== Math.round(vw * dpr) || cv.height !== Math.round(vh * dpr)) { cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr); }
      this.absorb(g, now);
      const S = this.size(), l = g.lv, theme = DC.THEMES.find(t => t.id === l.theme), ts = this.set(g, theme), p = g.p;
      const [px, py] = this.actorPos(0, p.x, p.y, now), focus = this.cursor || { x: px, y: py };
      // Centre on the player, but stop at the map's edges.
      const lim = (v, view, map) => (map <= view ? (map - view) / 2 : Math.max(0, Math.min(map - view, v)));
      const tx = lim((px * 0.75 + focus.x * 0.25 + 0.5) * S - vw / 2, vw, W * S), ty = lim((py * 0.75 + focus.y * 0.25 + 0.5) * S - vh / 2, vh, H * S);
      if (!this.cam || Math.hypot(this.cam[0] - tx, this.cam[1] - ty) > S * 6) this.cam = [tx, ty];
      this.cam[0] += (tx - this.cam[0]) * 0.25; this.cam[1] += (ty - this.cam[1]) * 0.25;
      this.shake *= 0.85; if (this.shake < 0.3) this.shake = 0;
      const ox = (this.ox = Math.round(this.cam[0] + (Math.random() - 0.5) * this.shake)), oy = (this.oy = Math.round(this.cam[1] + (Math.random() - 0.5) * this.shake));
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.imageSmoothingEnabled = false;
      c.fillStyle = '#07060a'; c.fillRect(0, 0, vw, vh);
      const x0 = Math.max(0, Math.floor(ox / S)), y0 = Math.max(0, Math.floor(oy / S)), x1 = Math.min(W - 1, Math.floor((ox + vw) / S)), y1 = Math.min(H - 1, Math.floor((oy + vh) / S));
      const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? T.WALL : l.t[idx(x, y)]), seen = (x, y) => x >= 0 && y >= 0 && x < W && y < H && l.seen[idx(x, y)];
      const glows = [];

      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if (!seen(x, y)) continue;
        const t = at(x, y), h = hash(x, y), X = x * S - ox, Y = y * S - oy, frame = Math.floor(now / 380) % 4, quad = (x & 1) + (y & 1) * 2;
        const put = im => c.drawImage(im, X, Y, S, S);
        if (t === T.WALL || (t === T.SEALED && idx(x, y) !== l.hall?.door)) {
          const face = FLOORISH(at(x, y + 1)) && seen(x, y + 1);
          put(face ? ts.face[h % 6] : ts.top[h % 4]);
          c.fillStyle = 'rgba(255,255,255,.13)'; const e = Math.max(1, S / 24);
          if (FLOORISH(at(x, y - 1)) && seen(x, y - 1)) c.fillRect(X, Y, S, e);
          if (FLOORISH(at(x - 1, y)) && seen(x - 1, y)) c.fillRect(X, Y, e, S);
          c.fillStyle = 'rgba(0,0,0,.35)'; if (FLOORISH(at(x + 1, y)) && seen(x + 1, y)) c.fillRect(X + S - e, Y, e, S);
          if (t === T.SEALED) { c.fillStyle = 'rgba(150,110,255,.16)'; c.fillRect(X, Y, S, S); c.fillStyle = `rgba(200,170,255,${0.25 + 0.15 * Math.sin(now / 700 + h)})`; const q = S / 8; c.fillRect(X + q * (1 + h % 5), Y + q * (1 + (h >> 3) % 5), q, q / 2); c.fillRect(X + q * (2 + (h >> 5) % 4), Y + q * (2 + (h >> 7) % 4), q / 2, q); continue; }
          if (face && h % 13 === 0) { this.torch(c, X, Y, S, now + h * 50); if (g.vis[idx(x, y)]) glows.push([X + S / 2, Y + S * 0.6, S * 2, theme.id === 'warrens' ? '120,255,190' : '255,170,80', 0.2]); }
          continue;
        }
        if (t === T.WATER) put(ts.water[frame][quad]);
        else if (t === T.LAVA) { put(ts.lava[frame][quad]); if (g.vis[idx(x, y)] && h % 3 === 0) glows.push([X + S / 2, Y + S / 2, S * 1.8, '255,110,30', 0.13]); }
        else if (t === T.SHALLOW) put(ts.shallow[frame][quad]);
        else if (t === T.DOOR) put(ts.door); else if (t === T.OPEN) put(ts.open);
        else if (t === T.DOWN) put(ts.down); else if (t === T.UP) put(ts.up);
        else if (t === T.BRANCH) { const P = DC.PLACES[DC.splitPlace(l.exits.find(e => e.at === idx(x, y)).to)[0]]; put(ts.down); this.arch(c, X, Y, S, P.color, now); if (g.vis[idx(x, y)]) { const n = parseInt(P.color.slice(1), 16); glows.push([X + S / 2, Y + S / 2, S * 2.2, `${n >> 16},${(n >> 8) & 255},${n & 255}`, 0.3]); } }
        else if (t === T.SEALED) { put(ts.door); c.fillStyle = 'rgba(30,20,60,.6)'; c.fillRect(X, Y, S, S); c.strokeStyle = `rgba(200,170,255,${0.6 + 0.3 * Math.sin(now / 400)})`; c.lineWidth = Math.max(1, S / 12); c.strokeRect(X + S * 0.25, Y + S * 0.25, S * 0.5, S * 0.5); c.beginPath(); c.moveTo(X + S * 0.25, Y + S * 0.25); c.lineTo(X + S * 0.75, Y + S * 0.75); c.moveTo(X + S * 0.75, Y + S * 0.25); c.lineTo(X + S * 0.25, Y + S * 0.75); c.stroke(); }
        else if (t === T.ICE || t === T.ICEWALL) this.ice(c, X, Y, S, t === T.ICEWALL, h, put, ts, x, y, now);
        else if (t === T.GATE) { put(ts.down); this.arch(c, X, Y, S, '#a86bff', now); if (g.vis[idx(x, y)]) glows.push([X + S / 2, Y + S / 2, S * 2, '170,110,255', 0.25]); }
        else if (t === T.RUNEDOOR) { put(ts.door); c.fillStyle = 'rgba(20,10,40,.55)'; c.fillRect(X, Y, S, S); this.runes(c, X, Y, S, g, now); if (g.vis[idx(x, y)]) glows.push([X + S / 2, Y + S / 2, S * 2, '255,210,90', 0.25]); }
        else put(h % 9 === 0 ? ts.deco[h % ts.deco.length] : ts.floor[h % 6]);
        // Soft shade under and beside walls.
        if (FLOORISH(t) && t !== T.DOOR) {
          if (opaque(at(x, y - 1)) && at(x, y - 1) !== T.PILLAR) { const gr = c.createLinearGradient(0, Y, 0, Y + S * 0.4); gr.addColorStop(0, 'rgba(0,0,0,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(X, Y, S, S * 0.4); }
          if (at(x - 1, y) === T.WALL) { c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(X, Y, S * 0.1, S); }
        }
        if (t === T.PILLAR) put(ts.pillar);
        if (t === T.CHEST) this.spr(c, 'f_chest', '', X, Y, S, 0.9);
        if (t === T.ALTAR) { const d = DC.GODS[l.altars[idx(x, y)]], own = DC.SPRITES[d.spr]; this.spr(c, own ? d.spr : 'f_altar', own ? '' : d.tint, X, Y, S, 1); if (g.vis[idx(x, y)]) glows.push([X + S / 2, Y + S / 2, S * 1.6, '255,230,170', 0.16]); }
      }
      for (const q of l.graves || []) if (seen(q.at % W, (q.at / W) | 0)) {
        const X = (q.at % W) * S - ox, Y = ((q.at / W) | 0) * S - oy, u = S / 16; c.fillStyle = q.open === 1 ? '#0b0a0e' : '#4a4234'; c.fillRect(X + u * 3, Y + u * 6, u * 10, u * 8); c.fillStyle = q.open === 1 ? '#6b5c44' : '#5e5442'; c.fillRect(X + u * 3, Y + u * (q.open === 1 ? 13 : 7), u * 10, u * 1.5);
        c.fillStyle = q.open === 2 ? '#6f6c60' : '#b4b09c'; c.fillRect(X + u * 5, Y + u * 1.5, u * 6, u * 5); c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(X + u * 7.4, Y + u * 2.4, u * 1.2, u * 3.2); c.fillRect(X + u * 6.4, Y + u * 3.3, u * 3.2, u);
      }
      for (const q of l.traps || []) if (q.seen && seen(q.at % W, (q.at / W) | 0)) { const X = (q.at % W) * S - ox, Y = ((q.at / W) | 0) * S - oy, u = S / 16; c.fillStyle = 'rgba(10,8,16,.75)'; c.fillRect(X + u * 3, Y + u * 3, u * 10, u * 10); c.fillStyle = DC.TRAPS[q.kind].color; for (const [a, b, w, h] of { dart: [[7, 4, 2, 8], [5, 6, 6, 1]], blade: [[4, 4, 8, 2], [4, 7, 8, 2], [4, 10, 8, 2]], alarm: [[6, 4, 4, 5], [5, 9, 6, 2], [7, 11, 2, 1]], gate: [[4, 4, 1, 8], [7, 4, 1, 8], [10, 4, 1, 8], [4, 5, 7, 1], [4, 9, 7, 1]] }[q.kind]) c.fillRect(X + u * a, Y + u * b, u * w, u * h); }
      // Things lying about. Corpses and items stay drawn where last seen.
      for (const o of l.corpses) if (g.vis[idx(o.x, o.y)]) {
        const d = DC.MONSTERS[o.k]; c.save(); c.globalAlpha = 0.55; c.translate((o.x + 0.5) * S - ox, (o.y + 0.65) * S - oy); c.rotate(Math.PI / 2); c.scale(0.6, 0.75);
        this.spr(c, d.spr, 'grayscale(.7) brightness(.55)', -S / 2, -S / 2, S, 1); c.restore();
      }
      for (const o of l.items) if (seen(o.x, o.y)) {
        const [n, tint] = DC.itemLook(g, o.item), X = o.x * S - ox, Y = o.y * S - oy;
        if (o.item.art && g.vis[idx(o.x, o.y)]) glows.push([X + S / 2, Y + S / 2, S, '255,220,120', 0.35]);
        if (o.item.k === 'rune') glows.push([X + S / 2, Y + S / 2, S * 2, '255,215,110', 0.3 + Math.sin(now / 300) * 0.1]); if (o.item.k === 'orb') glows.push([X + S / 2, Y + S / 2, S * 2.5, '220,140,255', 0.3 + Math.sin(now / 300) * 0.1]);
        this.spr(c, n, tint, X, Y, S, 0.66);
      }
      for (const q of g.telegraphs) for (const [x, y] of q.cells) { c.fillStyle = `rgba(${q.el === 'fire' ? '255,120,40' : q.el === 'cold' ? '120,210,255' : q.el === 'holy' ? '255,210,90' : '190,60,255'},${0.22 + 0.16 * Math.sin(now / 90)})`; c.fillRect(x * S - ox + 1, y * S - oy + 1, S - 2, S - 2); }
      for (const q of l.clouds) if (g.vis[idx(q.x, q.y)]) this.cloud(c, q, q.x * S - ox, q.y * S - oy, S, now);

      const actors = l.mons.filter(m => (g.vis[idx(m.x, m.y)] || g.sensed?.includes(m.id)) && !m.sunk).map(m => ({ m, y: m.y, x: m.x })).concat({ me: true, x: p.x, y: p.y }).sort((a, b) => a.y - b.y);
      for (const a of actors) {
        const m = a.m, d = m && DC.MONSTERS[m.k];
        const [ax, ay] = a.me ? [px, py] : this.actorPos(m.id, m.x, m.y, now), X = ax * S - ox, Y = ay * S - oy;
        if (m?.hidden) { this.spr(c, 'f_chest', '', X, Y, S, 0.9); continue; }
        // A false copy casts no shadow. Beasts that make copies have a heavy one, so the difference shows at every size.
        const fae = d && DC.isGlamour(d);
        if (!m?.image) { c.fillStyle = fae ? 'rgba(0,0,0,.8)' : 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(X + S / 2, Y + S * (fae ? 0.93 : 0.9), S * (fae ? 0.6 : 0.34) * (d?.scale || 1) ** 0.5, S * (fae ? 0.17 : 0.1), 0, 0, 7); c.fill(); }
        if (a.me) {
          if (p.st.might) glows.push([X + S / 2, Y + S / 2, S, '255,80,60', 0.25]); if (p.st.haste) glows.push([X + S / 2, Y + S / 2, S, '90,200,255', 0.25]);
          if (p.st.rime || p.st.stone) glows.push([X + S / 2, Y + S / 2, S, '200,230,255', 0.2]);
          this.spr(c, DC.RACES[p.race].spr, '', X, Y, S, 1); continue;
        }
        const bob = d.fly ? Math.sin(now / 260 + m.id) * S * 0.05 : 0;
        c.globalAlpha = m.raised ? 0.85 : 1;
        this.spr(c, d.spr, m.raised ? 'sepia(1) hue-rotate(70deg) saturate(1.6)' : d.tint || '', X, Y + bob, S, (d.scale || 1) * (m.small ? 0.65 : 1));
        c.globalAlpha = 1;
        if (d.traits?.front && m.f != null && m.state !== 'sleep') { const a = m.f * Math.PI / 4; c.strokeStyle = '#ffd9a0'; c.lineWidth = Math.max(2, S / 10); c.beginPath(); c.arc(X + S / 2, Y + S / 2, S * 0.46, a - 0.95, a + 0.95); c.stroke(); } // the side its shield covers
        if (m.hp < m.max) { const w = S * 0.8; c.fillStyle = '#000a'; c.fillRect(X + S * 0.1, Y + S - 4, w, 4); const f = m.hp / m.max; c.fillStyle = m.ally ? '#5fd0a0' : f > 0.6 ? '#7ed957' : f > 0.3 ? '#f0b43c' : '#ee4b4b'; c.fillRect(X + S * 0.1 + 1, Y + S - 3, (w - 2) * f, 2); }
        const tag = m.ally ? ['♥', '#7dffb8'] : d.inert ? null : m.state === 'sleep' ? ['z', '#a9c7ff'] : m.state === 'wander' ? ['?', '#ffe27a'] : m.st.stun ? ['✶', '#ffe27a'] : m.st.fear ? ['!', '#fff'] : m.st.conf ? ['~', '#ff9cf0'] : null;
        if (tag) this.text(c, tag[0], X + S * 0.86, Y + S * 0.24, tag[1], S * 0.28);
        if (m.st.pois) this.text(c, '●', X + S * 0.12, Y + S * 0.24, '#8fe05a', S * 0.18);
      }

      // Light: remembered tiles go dark, seen ones fall off with distance.
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (seen(x, y)) {
        const v = g.vis[idx(x, y)], r = Math.hypot(x - px, y - py);
        const a = v ? Math.max(0, (r - 4) * 0.055) : 0.62; if (a > 0) { c.fillStyle = v ? `rgba(8,6,16,${a})` : `rgba(10,9,20,${a})`; c.fillRect(x * S - ox, y * S - oy, S, S); }
      }
      c.globalCompositeOperation = 'lighter';
      glows.push([(px + 0.5) * S - ox, (py + 0.5) * S - oy, S * 5, theme.light, 0.1 + Math.sin(now / 170) * 0.008]);
      for (const [x, y, r, col, a] of glows) { const gr = c.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`); c.fillStyle = gr; c.fillRect(x - r, y - r, r * 2, r * 2); }
      c.globalCompositeOperation = 'source-over';

      this.effects(c, S, ox, oy, now);
      const mark = (o, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.strokeRect(o.x * S - ox + w / 2, o.y * S - oy + w / 2, S - w, S - w); };
      if (this.hover && !this.cursor && seen(this.hover.x, this.hover.y)) mark(this.hover, 'rgba(255,240,200,.4)', 1);
      if (this.cursor) {
        if (this.cursor.path) for (const [x, y] of this.cursor.path) { c.fillStyle = 'rgba(255,226,122,.22)'; c.fillRect(x * S - ox, y * S - oy, S, S); }
        const r = this.cursor.rad || 0; if (r) { c.fillStyle = 'rgba(255,120,60,.18)'; c.fillRect((this.cursor.x - r) * S - ox, (this.cursor.y - r) * S - oy, S * (r * 2 + 1), S * (r * 2 + 1)); }
        mark(this.cursor, '#ffe27a', 2);
      }
    }
    spr(c, name, tint, X, Y, S, scale) {
      const im = DC.sprite(name, tint), s = S * scale;
      c.imageSmoothingEnabled = s < 64 || s % 64 !== 0;
      c.drawImage(im, X + (S - s) / 2, scale > 1 ? Y + S - s : Y + (S - s) / 2, s, s); // big things stand on their tile
      c.imageSmoothingEnabled = false;
    }
    text(c, s, x, y, col, size) { c.font = `bold ${Math.round(size)}px "Courier New", monospace`; c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = '#000c'; c.strokeText(s, x, y); c.fillStyle = col; c.fillText(s, x, y); }
    torch(c, X, Y, S, now) {
      const u = S / 32, f = Math.floor(now / 110) % 3; c.fillStyle = '#4c2c14'; c.fillRect(X + 15 * u, Y + 18 * u, 2 * u, 8 * u); c.fillStyle = '#777'; c.fillRect(X + 14 * u, Y + 18 * u, 4 * u, 2 * u);
      c.fillStyle = '#e8641e'; c.fillRect(X + 14 * u, Y + (13 - f) * u, 4 * u, (5 + f) * u); c.fillStyle = '#ffd75a'; c.fillRect(X + 15 * u, Y + (15 - (f & 1)) * u, 2 * u, 3 * u);
    }
    // Ice is a pale sheet with a moving gleam, so it reads at every zoom. A wall of it stands up from the floor.
    ice(c, X, Y, S, wall, h, put, ts, x, y, now) {
      put(ts.floor[h % 6]); const u = S / 16; c.fillStyle = wall ? 'rgba(150,215,255,.92)' : 'rgba(170,228,255,.72)'; c.fillRect(X, Y, S, S);
      if (wall) { c.fillStyle = 'rgba(235,250,255,.9)'; c.fillRect(X, Y, S, u * 4); c.fillStyle = 'rgba(60,120,170,.55)'; for (let i = 0; i < 4; i++) c.fillRect(X + u * (1 + i * 4), Y + u * (5 + ((h >> i) % 4)), u, u * 9); return; }
      c.fillStyle = 'rgba(255,255,255,.55)'; const g = ((x * 3 + y * 5 + now / 160) % 24) | 0; if (g < 13) for (let i = 0; i < 4; i++) c.fillRect(X + u * (g + i < 16 ? g + i : 15), Y + u * (12 - i * 3), u, u * 2);
      c.fillStyle = 'rgba(70,130,175,.5)'; if (h % 3 === 0) { c.fillRect(X + u * (2 + h % 6), Y + u * 4, u * 5, u / 2); c.fillRect(X + u * (6 + h % 6), Y + u * 4, u / 2, u * 5); }
    }
    // A stone arch with a glow of its own, for gates and branch entrances.
    arch(c, X, Y, S, color, now) {
      const u = S / 16; c.fillStyle = '#17131f'; c.fillRect(X, Y, u * 3, S); c.fillRect(X + S - u * 3, Y, u * 3, S); c.fillRect(X, Y, S, u * 3);
      c.globalAlpha = 0.65 + 0.3 * Math.sin(now / 400); c.fillStyle = color; c.fillRect(X + u, Y + u * 4, u, S - u * 5); c.fillRect(X + S - u * 2, Y + u * 4, u, S - u * 5); c.fillRect(X + u * 3, Y + u, S - u * 6, u); c.globalAlpha = 1;
    }
    // One mark for each rune the door wants, lit once you hold it.
    runes(c, X, Y, S, g, now) {
      const n = Math.max(1, g.plan.needs), have = g.quest.runes.length, u = S / 16;
      for (let i = 0; i < n; i++) { const x = X + (S * (i + 1)) / (n + 1), on = i < have || !g.plan.needs; c.fillStyle = on ? '#ffd24a' : '#5b4a78'; c.globalAlpha = on ? 0.7 + 0.3 * Math.sin(now / 300 + i) : 1; c.fillRect(x - u, Y + u * 5, u * 2, u * 2); c.fillRect(x - u / 2, Y + u * 7, u, u * 4); }
      c.globalAlpha = 1;
    }
    cloud(c, q, X, Y, S, now) {
      const u = S / 16; for (let i = 0; i < 14; i++) {
        const h = hash(q.x * 31 + i, q.y * 17 + i * 7), t = (now / (q.el === 'fire' ? 420 : 1100) + h / 100) % 1, x = X + (h % 14) * u + Math.sin(now / 300 + i) * u, y = Y + S - t * S;
        c.globalAlpha = (1 - t) * 0.85; c.fillStyle = q.el === 'fire' ? (t < 0.35 ? '#ffd75a' : t < 0.7 ? '#f4751f' : '#a3301a') : q.el === 'elec' ? (h % 5 ? '#6c7396' : '#fff9b0') : (t < 0.5 ? '#d8f6ff' : '#8fc8e8'); c.fillRect(x, y, u * (q.el === 'fire' ? 2.4 : 3.2), u * 2.4);
      } c.globalAlpha = 1;
    }
    effects(c, S, ox, oy, now) {
      this.fx = this.fx.filter(f => now < f.t + f.dur);
      for (const f of this.fx) {
        const u = (now - f.t) / f.dur; if (u < 0) continue;
        const X = (f.x + 0.5) * S - ox, Y = (f.y + 0.5) * S - oy;
        if (f.type === 'num') { c.globalAlpha = Math.min(1, 2.4 - u * 2.4); this.text(c, f.txt, X, Y - S * (0.25 + u * 0.7), f.color, S * (f.txt.length > 3 ? 0.27 : 0.36)); }
        else if (f.type === 'bolt') {
          const FX = (f.fx + 0.5) * S - ox, FY = (f.fy + 0.5) * S - oy;
          for (let i = 0; i < 9; i++) { const v = f.wide ? i / 8 : Math.max(0, Math.min(1, u * 1.25) - i * 0.045); c.globalAlpha = f.wide ? 1 - u : 1 - i / 9; c.fillStyle = i ? f.color : '#fff'; const r = S * (f.wide ? 0.17 : 0.11 - i * 0.008); if (!f.wide) c.fillRect(FX + (X - FX) * v - r, FY + (Y - FY) * v - r, r * 2, r * 2); }
          if (f.wide) { c.strokeStyle = f.color; c.lineWidth = S * 0.35 * (1 - u); c.beginPath(); c.moveTo(FX, FY); c.lineTo(X, Y); c.stroke(); c.strokeStyle = '#fff'; c.lineWidth *= 0.4; c.stroke(); }
        } else for (let i = 0; i < 12 + f.rad * 14; i++) {
          const a = i * 2.4, r = u * (f.rad + 0.6) * S * (0.5 + (i % 5) / 8), z = S * 0.12 * (1 - u); c.globalAlpha = 1 - u; c.fillStyle = i % 4 ? f.color : '#fff'; c.fillRect(X + Math.cos(a) * r - z / 2, Y + Math.sin(a) * r - z / 2, z, z);
        }
        c.globalAlpha = 1;
      }
    }
    minimap(g) {
      const cv = this.mini, l = g.lv, k = 4; if (cv.width !== W * k) { cv.width = W * k; cv.height = H * k; }
      const c = cv.getContext('2d'); c.fillStyle = '#0b0a10'; c.fillRect(0, 0, cv.width, cv.height);
      const col = { [T.WALL]: '#3d3850', [T.WATER]: '#2f5f92', [T.SHALLOW]: '#5a84a4', [T.LAVA]: '#d2551e', [T.DOOR]: '#a8713a', [T.OPEN]: '#a8713a', [T.DOWN]: '#ffe27a', [T.UP]: '#fff', [T.ALTAR]: '#d58bff', [T.CHEST]: '#ffb13c', [T.PILLAR]: '#5b5570', [T.GATE]: '#b48bff', [T.RUNEDOOR]: '#ffd24a', [T.SEALED]: '#6b559c', [T.ICE]: '#a9dcf2', [T.ICEWALL]: '#e4f6ff' };
      for (let i = 0; i < l.t.length; i++) if (l.seen[i]) { c.fillStyle = (l.t[i] === T.BRANCH && DC.PLACES[DC.splitPlace(l.exits.find(e => e.at === i).to)[0]].color) || col[l.t[i]] || (g.vis[i] ? '#a79c86' : '#6d665a'); c.fillRect((i % W) * k, ((i / W) | 0) * k, k, k); }
      const dot = (o, s, r = 0) => { c.fillStyle = s; c.fillRect(o.x * k - r, o.y * k - r, k + r * 2, k + r * 2); };
      for (const o of l.items) if (l.seen[idx(o.x, o.y)]) dot(o, '#6fd8ff');
      for (const m of l.mons) if ((g.vis[idx(m.x, m.y)] || g.sensed?.includes(m.id)) && !m.hidden && !m.sunk) dot(m, m.ally ? '#5fd0a0' : '#ff4d4d');
      dot(g.p, '#fff', 1);
    }
  }
  DC.View = View;
})();
