// Every dungeon tile is drawn here by code, from the theme's palette nudged by the game seed,
// so no two games have quite the same stone. Also loads and recolours the sprites.
(() => {
  const DC = (globalThis.DC ??= {});
  const N = 32; // tiles are drawn on a 32px grid and scaled up without smoothing

  const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const mul = (c, f) => c.map(v => v * f);

  // Paint with fn(x, y) -> [r,g,b] or [r,g,b,a] or null.
  function paint(fn, base) {
    const c = canvas(N), g = c.getContext('2d');
    if (base) g.drawImage(base, 0, 0);
    const im = g.getImageData(0, 0, N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const v = fn(x, y); if (!v) continue;
      const i = (y * N + x) * 4, a = v[3] ?? 1;
      for (let k = 0; k < 3; k++) im.data[i + k] = im.data[i + k] * (1 - a) + Math.max(0, Math.min(255, v[k])) * a;
      im.data[i + 3] = Math.max(im.data[i + 3], a * 255);
    }
    g.putImageData(im, 0, 0);
    return c;
  }
  // Smooth noise that wraps at the tile edge.
  function noise(R, cells) {
    const g = Array.from({ length: cells * cells }, () => R.next()), s = N / cells;
    return (x, y) => {
      const fx = x / s, fy = y / s, x0 = Math.floor(fx), y0 = Math.floor(fy), u = fx - x0, v = fy - y0;
      const at = (a, b) => g[(((b % cells) + cells) % cells) * cells + (((a % cells) + cells) % cells)];
      return (at(x0, y0) * (1 - u) + at(x0 + 1, y0) * u) * (1 - v) + (at(x0, y0 + 1) * (1 - u) + at(x0 + 1, y0 + 1) * u) * v;
    };
  }
  const grainy = (R, c, amt) => { const f = R.next(); return mul(c, 1 + (f - 0.5) * amt); };

  function floorTile(kind, R, c) {
    const n = noise(R, 4), n2 = noise(R, 8), split = R.int(11, 20), split2 = R.int(11, 20), horiz = R.chance(0.5), tone = [0, 1, 2, 3].map(() => 0.93 + R.next() * 0.13);
    return paint((x, y) => {
      let f = 0.86 + n(x, y) * 0.16 + n2(x, y) * 0.1, edge = 0;
      if (kind === 'flag') {
        const a = horiz ? y : x, b = horiz ? x : y, s = a < 16 ? split : split2, q = (a < 16 ? 0 : 2) + (b < s ? 0 : 1);
        f *= tone[q]; if (a % 16 === 0 || b === s || b === 0) edge = 1; else if (a % 16 === 1 || b === s + 1 || b === 1) edge = -1;
      } else if (kind === 'slab') {
        f *= tone[0]; if (x === 0 || y === 0) edge = 1; else if (x === 1 || y === 1) edge = -1;
      } else if (kind === 'plate') {
        const a = x % 16, b = y % 16; f *= tone[(x >> 4) + (y >> 4) * 2];
        if (!a || !b) edge = 1; else if (a === 1 || b === 1) edge = -1;
        if ((a === 3 || a === 13) && (b === 3 || b === 13)) f *= 0.7;
      } else if (kind === 'tile') {
        const q = ((x >> 4) + (y >> 4)) % 2; f *= q ? 0.88 : 1.04;
        if (x % 16 === 0 || y % 16 === 0) edge = 1;
      } else f *= 0.92 + (n2(x + 5, y + 9) > 0.72 ? 0.14 : 0);
      return grainy(R, mul(c, f * (edge > 0 ? 0.74 : edge < 0 ? 1.08 : 1)), 0.07);
    });
  }
  function decorate(base, kind, R, pal) {
    const cx = R.int(9, 22), cy = R.int(9, 22), n = noise(R, 8), a = pal.accent;
    if (kind === 'moss') return paint((x, y) => (n(x, y) + 0.5 - Math.hypot(x - cx, y - cy) / 16 > 0.62 ? [...grainy(R, mix(a, pal.floor, 0.35), 0.2), 0.65] : null), base);
    if (kind === 'crack') {
      const set = new Set(); let x = R.int(4, 28), y = R.int(2, 8), d = R.chance(0.5) ? 1 : -1;
      for (let i = 0; i < 22; i++) { set.add(y * N + x); if (R.chance(0.6)) y++; if (R.chance(0.55)) x += R.chance(0.8) ? d : -d; if (x < 1 || x > 30 || y > 30) break; }
      return paint((x, y) => (set.has(y * N + x) ? mul(pal.floor, 0.5) : set.has(y * N + x - 1) ? [...mul(pal.floor, 1.15), 0.6] : null), base);
    }
    const c = canvas(N), g = c.getContext('2d'); g.drawImage(base, 0, 0);
    const css = (v, al = 1) => `rgba(${v.map(q => q | 0).join(',')},${al})`, px = (col, x, y, w = 1, h = 1) => { g.fillStyle = css(col); g.fillRect(x, y, w, h); };
    if (kind === 'bones') { const b = [196, 188, 162], d = [92, 84, 72]; px(d, cx - 5, cy + 1, 10, 1); px(b, cx - 5, cy, 9); px(b, cx - 6, cy - 1, 2, 3); px(b, cx + 3, cy - 1, 2, 3); px(b, cx - 1, cy + 4, 5, 4); px(d, cx, cy + 5); px(d, cx + 2, cy + 5); }
    if (kind === 'pebble') for (let i = 0; i < 6; i++) { const x = R.int(3, 27), y = R.int(3, 27); px(mul(pal.floor, 0.55), x, y + 1, 3, 2); px(mul(pal.floor, 1.2), x, y, 2, 2); }
    if (kind === 'shroom') for (let i = 0; i < 3; i++) { const x = R.int(4, 26), y = R.int(6, 25); px([200, 196, 170], x + 1, y + 2, 1, 3); px(mul(a, 1.2), x - 1, y, 5, 2); px(mul(a, 1.5), x, y - 1, 3, 1); }
    if (kind === 'ember') for (let i = 0; i < 7; i++) { const x = R.int(3, 28), y = R.int(3, 28); px([110, 40, 24], x, y, 2, 2); px(a, x, y); }
    if (kind === 'rune') { g.strokeStyle = css(a, 0.45); g.beginPath(); g.arc(16, 16, 10, 0, 7); g.moveTo(16, 6); g.lineTo(24, 22); g.lineTo(7, 12); g.lineTo(25, 12); g.lineTo(8, 22); g.closePath(); g.stroke(); }
    return c;
  }
  function wallTop(R, c) { const n = noise(R, 4), m = noise(R, 16); return paint((x, y) => grainy(R, mul(c, 0.8 + n(x, y) * 0.3 + (m(x, y) > 0.78 ? 0.14 : 0)), 0.08)); }
  function wallFace(kind, R, c, topc) {
    const n = noise(R, 4), n2 = noise(R, 8), tone = Array.from({ length: 24 }, () => 0.86 + R.next() * 0.26), off = R.int(0, 7);
    const pts = Array.from({ length: 9 }, () => [R.int(0, 31), R.int(8, 31), 0.82 + R.next() * 0.36]);
    return paint((x, y) => {
      if (y < 9) return grainy(R, mul(topc, y === 8 ? 0.6 : y === 7 ? 1.75 : 0.85 + n(x, y) * 0.25), 0.08);
      let f = 0.85 + n(x, y) * 0.15 + n2(x, y) * 0.14; const yy = y - 9;
      if (kind === 'brick' || kind === 'block') {
        const h = kind === 'brick' ? 6 : 12, w = kind === 'brick' ? 11 : 16, row = Math.floor(yy / h), xx = (x + off + (row % 2) * (w >> 1)) % N, col = Math.floor(xx / w);
        f *= tone[(row * 5 + col) % 24]; if (yy % h === h - 1 || xx % w === 0) f *= 0.55; else if (yy % h === 0) f *= 1.2;
      } else {
        const d = pts.map(p => [Math.hypot(Math.min(Math.abs(x - p[0]), N - Math.abs(x - p[0])), (y - p[1]) * 1.2), p[2]]).sort((a, b) => a[0] - b[0]);
        f *= d[0][1]; if (d[1][0] - d[0][0] < 1.3) f *= 0.6;
      }
      return grainy(R, mul(c, f * (1.12 - yy * 0.014)), 0.08);
    });
  }
  // Liquids repeat every 2x2 tiles: frames[f][quadrant].
  function liquidFrames(kind, R) {
    const p = [R.next() * 6, R.next() * 6], n = noise(R, 4), out = [];
    for (let f = 0; f < 4; f++) out.push([0, 1, 2, 3].map(q => {
      const t = (f / 4) * Math.PI * 2;
      return paint((x, y) => {
        const X = x + (q & 1) * N, Y = y + (q >> 1) * N, u = (X / N) * Math.PI, v = (Y / N) * Math.PI;
        const w = Math.sin(u * 2 + Math.sin(v * 3 + p[0]) * 1.6 + t) + Math.sin(v * 4 - u + p[1] - t) * 0.7 + Math.sin(u * 3 + v * 2 + p[0]) * 0.5 + n(X / 2, Y / 2) * 0.8;
        if (kind === 'lava') return w > 1.35 ? [255, 214, 92] : w > 0.6 ? [244, 122, 34] : w > -0.5 ? [198, 62, 22] : [112, 30, 20];
        return w > 1.6 ? [92, 146, 172] : w > 0.7 ? [54, 98, 134] : w > -0.6 ? [42, 80, 118] : [32, 62, 98];
      });
    }));
    return out;
  }
  function door(open, floor, pal) {
    const c = canvas(N), g = c.getContext('2d'); g.drawImage(floor, 0, 0);
    const r = (col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); }, stone = `rgb(${pal.wall.map(v => v * 1.15 | 0)})`;
    r(stone, 0, 0, 4, 32); r(stone, 28, 0, 4, 32); r('#1a1210', 4, 0, 1, 32); r('#1a1210', 27, 0, 1, 32);
    if (open) { r('#0008', 5, 0, 22, 32); g.drawImage(floor, 5, 4, 22, 28, 5, 4, 22, 28); r('#5a371c', 5, 2, 4, 28); r('#8a5a30', 5, 2, 2, 28); r('#c9a24a', 6, 16, 2, 2); }
    else {
      r('#1a1210', 4, 1, 24, 30); for (let i = 0; i < 4; i++) { r(i % 2 ? '#87552b' : '#7a4a24', 6 + i * 5, 3, 5, 26); r('#4c2c14', 6 + i * 5, 3, 1, 26); }
      r('#565a62', 5, 7, 22, 3); r('#565a62', 5, 22, 22, 3); r('#8b909a', 5, 7, 22, 1); r('#8b909a', 5, 22, 22, 1); r('#e0b64c', 22, 14, 3, 4); r('#7a5a18', 23, 16, 1, 1);
    }
    return c;
  }
  function stairs(down, floor, pal) {
    const c = canvas(N), g = c.getContext('2d'); g.drawImage(floor, 0, 0);
    const r = (v, x, y, w, h) => { g.fillStyle = `rgb(${v.map(q => q | 0)})`; g.fillRect(x, y, w, h); }, b = [190, 178, 156];
    r([14, 12, 16], 3, 3, 26, 26);
    for (let i = 0; i < 6; i++) { const f = down ? 1 - i * 0.16 : 0.35 + i * 0.14, y = down ? 4 + i * 4 : 24 - i * 4, ins = down ? i : 5 - i; r(mul(b, f), 4 + ins, y, 24 - ins * 2, 3); r(mul(b, f * 1.25), 4 + ins, y, 24 - ins * 2, 1); }
    g.strokeStyle = `rgb(${pal.accent.map(v => v | 0)})`; g.strokeRect(2.5, 2.5, 27, 27);
    return c;
  }
  function pillar(pal) {
    return paint((x, y) => {
      const d = (x - 16) / 8;
      if (y > 26 && Math.hypot((x - 16) / 13, (y - 27) / 4) < 1) return [0, 0, 0, 0.35];
      const w = y < 6 || y > 24 ? 11 : 8, u = (x - 16) / w; if (Math.abs(u) > 1 || y < 1 || y > 28) return null;
      return mul(mix(pal.wall, [220, 214, 200], 0.4), (1.1 - Math.abs(u + 0.3) * 0.7) * (y === 6 || y === 24 ? 0.6 : 1) * (Math.abs(d) < 1 && x % 4 === 0 && y > 6 && y < 24 ? 0.82 : 1));
    });
  }

  // Trees stand where other places have pillars.
  function tree(pal) {
    const leaf = mix(pal.wall, [48, 132, 36], 0.55);
    return paint((x, y) => {
      if (y > 26 && Math.hypot((x - 16) / 12, (y - 28) / 3.5) < 1) return [0, 0, 0, 0.35];
      const r = Math.hypot((x - 16) / 14, (y - 11.5) / 11.5) + 0.1 * Math.sin(x * 1.3 + y * 0.7) + 0.08 * Math.sin(y * 1.9 - x * 0.6);
      if (r < 1) return mul(leaf, (r > 0.86 ? 0.45 : 1.25 - y * 0.03 - x * 0.008) * ((x * 7 + y * 13) % 5 === 0 ? 0.78 : (x * 5 + y * 3) % 7 === 0 ? 1.2 : 1));
      return Math.abs(x - 16) < 3 && y > 18 && y < 30 ? mul([92, 68, 48], x < 15 ? 1.1 : 0.75) : null;
    });
  }

  function makeTileset(theme, seed) {
    const R = new DC.Rng(DC.hashSeed(seed, 'tiles', theme.id));
    const shift = [0, 1, 2].map(() => 0.93 + R.next() * 0.14), jig = c => c.map((v, i) => v * shift[i]);
    const pal = { wall: jig(theme.pal.wall), top: jig(theme.pal.top), floor: jig(theme.pal.floor), accent: theme.pal.accent };
    const floor = Array.from({ length: 6 }, () => floorTile(theme.floor, R, pal.floor));
    const deco = theme.deco.flatMap(k => [0, 1, 2].map(() => decorate(R.pick(floor), k, R, pal)));
    const water = liquidFrames('water', R);
    return {
      pal, floor, deco, top: Array.from({ length: 4 }, () => wallTop(R, pal.top)), face: Array.from({ length: 6 }, () => wallFace(theme.wall, R, pal.wall, pal.top)),
      water, lava: liquidFrames('lava', R),
      shallow: water.map(f => f.map(w => { const c = canvas(N), g = c.getContext('2d'); g.drawImage(floor[0], 0, 0); g.globalAlpha = 0.45; g.drawImage(w, 0, 0); return c; })),
      door: door(false, floor[1], pal), open: door(true, floor[1], pal), down: stairs(true, floor[2], pal), up: stairs(false, floor[2], pal), pillar: theme.tree ? tree(pal) : pillar(pal),
    };
  }

  // ---- sprites ----
  const raw = {}, cache = {};
  async function loadSprites() {
    await Promise.all(Object.entries(DC.SPRITES).map(([k, src]) => new Promise((ok, bad) => { const i = new Image(); i.onload = () => { raw[k] = i; ok(); }; i.onerror = () => bad(new Error('sprite ' + k)); i.src = src; })));
  }
  // CSS filter functions as colour matrices: canvas `filter` is missing in some browsers.
  function matrix(fn, v) {
    if (fn === 'brightness') return [v, 0, 0, 0, v, 0, 0, 0, v];
    if (fn === 'sepia') { const s = 1 - v; return [0.393 + 0.607 * s, 0.769 * (1 - s), 0.189 * (1 - s), 0.349 * (1 - s), 0.686 + 0.314 * s, 0.168 * (1 - s), 0.272 * (1 - s), 0.534 * (1 - s), 0.131 + 0.869 * s]; }
    if (fn === 'grayscale') { fn = 'saturate'; v = 1 - v; }
    if (fn === 'saturate') return [0.213 + 0.787 * v, 0.715 - 0.715 * v, 0.072 - 0.072 * v, 0.213 - 0.213 * v, 0.715 + 0.285 * v, 0.072 - 0.072 * v, 0.213 - 0.213 * v, 0.715 - 0.715 * v, 0.072 + 0.928 * v];
    const a = (v * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    return [0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928, 0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.14, 0.072 - c * 0.072 - s * 0.283, 0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072];
  }
  function sprite(name, tint = '') {
    const key = name + '|' + tint; if (cache[key]) return cache[key];
    const im = raw[name], w = im.width + 4, h = im.height + 4, c = canvas(w, h), g = c.getContext('2d');
    // A faint rim keeps dark sprites readable on dark floors.
    for (const [x, y] of [[1, 2], [3, 2], [2, 1], [2, 3]]) g.drawImage(im, x, y);
    g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgba(235,228,205,.42)'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
    const s = canvas(im.width, im.height), sg = s.getContext('2d'); sg.drawImage(im, 0, 0);
    if (tint) {
      const d = sg.getImageData(0, 0, s.width, s.height), a = d.data;
      for (const [, fn, v] of tint.matchAll(/([a-z-]+)\(([-\d.]+)/g)) {
        const m = matrix(fn, +v);
        for (let i = 0; i < a.length; i += 4) { const [r, q, b] = [a[i], a[i + 1], a[i + 2]]; a[i] = m[0] * r + m[1] * q + m[2] * b; a[i + 1] = m[3] * r + m[4] * q + m[5] * b; a[i + 2] = m[6] * r + m[7] * q + m[8] * b; }
      }
      sg.putImageData(d, 0, 0);
    }
    g.drawImage(s, 2, 2);
    return (cache[key] = c);
  }
  // What an item looks like: [sprite, tint].
  function itemLook(g, it) {
    const d = DC.ITEMS[it.k];
    if (d.cat === 'potion') return ['i_potion', `hue-rotate(${g.looks[it.k][1]}deg)`];
    if (it.k === 'tome') return ['i_scroll', { fire: 'sepia(1) hue-rotate(330deg) saturate(3)', ice: 'sepia(1) hue-rotate(160deg) saturate(2.5)', necro: 'sepia(1) hue-rotate(230deg) saturate(2.5)', arcane: 'sepia(1) hue-rotate(270deg) saturate(3)', storm: 'sepia(1) hue-rotate(10deg) saturate(4) brightness(1.2)', summon: 'sepia(1) hue-rotate(80deg) saturate(2)' }[it.school]];
    if (d.cat === 'scroll') return ['i_scroll', ''];
    if (it.k === 'rune') return ['i_rune', `hue-rotate(${DC.PLACES[it.branch].hue}deg)`];
    return [d.spr, it.hue ? `hue-rotate(${it.hue}deg)` : d.tint || ''];
  }
  const urls = {};
  const spriteURL = (n, t = '') => (urls[n + '|' + t] ??= sprite(n, t).toDataURL());
  Object.assign(DC, { makeTileset, loadSprites, sprite, spriteURL, itemLook });
})();
